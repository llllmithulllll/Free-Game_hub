import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";

import { gameServiceBaseUrl } from "./game-catalog";
import { auth, db } from "@/lib/firebase";
import { doc, runTransaction, serverTimestamp, setDoc } from "firebase/firestore";

export const pingPrompts = ["Up for a game?", "Join my party?", "Voice chat?", "One more round?", "Hop in Discord", "Waiting for you, hurry up!"] as const;
export const pingReplies = ["I'm in!", "In 5 minutes", "Maybe later", "Busy now"] as const;

export async function dismissPingNotifications(sender: string, stamp: string, identifier?: string) {
  if (Platform.OS === "web") return;
  const shown = await Notifications.getPresentedNotificationsAsync().catch(() => []);
  const matches = shown.filter(notification => {
    const content = notification.request.content as typeof notification.request.content & { dataString?: string };
    let data = content.data;
    if (!data?.sender && content.dataString) {
      try { data = JSON.parse(content.dataString); } catch { return false; }
    }
    return data?.sender === sender && data?.pingStamp === stamp;
  });
  const identifiers = new Set([identifier, ...matches.map(item => item.request.identifier)].filter((value): value is string => !!value));
  await Promise.all([...identifiers].map(value => Notifications.dismissNotificationAsync(value).catch(() => {})));
}

export async function finishIncomingPing(uid: string, sender: string, stamp: string, index?: number) {
  if (auth.currentUser?.uid !== uid) throw new Error("Sign in to reply.");
  const incoming = doc(db, "users", uid, "pings", sender);
  const outgoing = doc(db, "users", sender, "pings", uid);
  const sent = await runTransaction(db, async tx => {
    const current = (await tx.get(incoming)).data();
    if (!current || String(Math.floor(current.sentAt.toMillis())) !== stamp) return false;
    if (index !== undefined) {
      if (current.replyTo || !Number.isInteger(index) || index < 0 || index >= pingReplies.length) return false;
      tx.set(outgoing, { index, replyTo: stamp, sentAt: serverTimestamp() });
    }
    tx.delete(incoming);
    return index !== undefined;
  });
  await dismissPingNotifications(sender, stamp);
  if (sent) await notifyPingRecipient(sender).catch(() => {
    throw new SavedPingReplyError("Reply saved. Phone delivery failed.");
  });
  return sent;
}

export class SavedPingReplyError extends Error {}

export async function sendPing(to: string, index: number, replyTo = "") {
  const user = auth.currentUser;
  if (!user) throw new Error("Sign in to ping a friend.");
  await setDoc(doc(db, "users", to, "pings", user.uid), {
    index, replyTo, sentAt: serverTimestamp(),
  });
  try { await notifyPingRecipient(to); }
  catch (error) {
    // A saved reply must still dismiss the invitation if phone delivery fails.
    if (replyTo) return false;
    console.warn("Ping saved, but phone alert could not be confirmed:", error);
    return false;
  }
  return true;
}

async function postPing(path:string, body:Record<string,string>) {
  const token=await auth.currentUser?.getIdToken();
  if(!token) throw new Error("Sign in first");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
  const response=await fetch(gameServiceBaseUrl+path,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body),signal:controller.signal});
  const result = await response.json().catch(() => ({}));
  if(!response.ok) throw new Error(result.message || "Ping notification service returned "+response.status);
  } finally { clearTimeout(timeout); }
}
const registrationKey = (uid: string) => "@ping-device:" + uid;

async function registerDevice(uid: string, token: string) {
  const previous = await AsyncStorage.getItem(registrationKey(uid));
  if (auth.currentUser?.uid !== uid || previous === token) return;
  await postPing("/ping-device", { token, previous: previous || "" });
  await AsyncStorage.setItem(registrationKey(uid), token);
}

export async function enablePingAlerts() {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error("Sign in first.");

  const token = Platform.OS === "android"
    ? "fcm:" + (await Notifications.getDevicePushTokenAsync()).data
    : (await Notifications.getExpoPushTokenAsync({ projectId: Constants.expoConfig?.extra?.eas?.projectId })).data;
  await registerDevice(uid, token);
}

export function watchPingToken() {
  if (Platform.OS !== "android") return;
  const subscription = Notifications.addPushTokenListener(({ data }) => {
    const uid = auth.currentUser?.uid;
    if (!uid) return;
    void AsyncStorage.getItem(registrationKey(uid)).then(previous => {
      if (previous && previous !== "fcm:" + data) return registerDevice(uid, "fcm:" + data);
    }).catch(() => console.warn("Could not refresh ping alerts"));
  });
  return () => subscription.remove();
}

export async function unregisterPingDevice() {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const token = await AsyncStorage.getItem(registrationKey(uid));
  if (!token) return;
  await postPing("/ping-device", { token, remove: "yes" });
  await AsyncStorage.removeItem(registrationKey(uid));
}

export async function notifyPingRecipient(to: string) { await postPing("/ping-send", { to }); }
