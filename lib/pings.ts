import * as Notifications from "expo-notifications";
import Constants from "expo-constants";
import { requestLocalNotificationPermission } from "./local-notifications";
import { gameServiceBaseUrl } from "./game-catalog";
import { auth, db } from "@/lib/firebase";
import { doc, serverTimestamp, setDoc } from "firebase/firestore";

export const pingPrompts = ["Up for a game?", "Join my party?", "Voice chat?", "One more round?", "Hop in Discord", "Waiting for you, hurry up!"] as const;
export const pingReplies = ["I'm in!", "In 5 minutes", "Maybe later", "Busy now"] as const;

export async function sendPing(to: string, index: number, replyTo = "") {
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in to ping a friend.");
  await setDoc(doc(db, "users", to, "pings", user.uid), {
    index, replyTo, sentAt: serverTimestamp(),
  });
  void postPing("/ping-send",{to}).catch(error => console.warn("Ping saved, push unavailable",error));
}

async function postPing(path:string, body:Record<string,string>) {
  const token=await auth.currentUser?.getIdToken();
  if(!token) throw new Error("Sign in first");
  const response=await fetch(gameServiceBaseUrl+path,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)});
  if(!response.ok) throw new Error("Ping notification service returned "+response.status);
}
export async function enablePingAlerts() {
  if(!await requestLocalNotificationPermission()) throw new Error("Allow notifications in device settings.");
  const projectId=Constants.expoConfig?.extra?.eas?.projectId;
  const {data}=await Notifications.getExpoPushTokenAsync({projectId});
  await postPing("/ping-device",{token:data});
}
