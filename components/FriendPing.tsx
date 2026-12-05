import { useEffect, useState } from "react";
import { Platform, Modal, Pressable, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { onAuthStateChanged } from "firebase/auth";
import { collection, runTransaction, doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { enablePingAlerts, pingPrompts, pingReplies, sendPing } from "@/lib/pings";
import { useAppTheme, useThemedAlert } from "@/lib/theme";

const wheelIcons = ["game-controller-outline", "logo-discord", "repeat-outline", "time-outline"] as const;
export function PingWheel({ uid, name }: { uid: string; name: string }) {
  const [open, setOpen] = useState(false);
  const { colors } = useAppTheme();
  const showAlert = useThemedAlert();
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={"Ping " + name} onPress={() => setOpen(true)} onLongPress={() => setOpen(true)} style={{ width:44,height:44,alignItems:"center",justifyContent:"center",borderRadius:14,backgroundColor:colors.surfaceRaised,borderWidth:1,borderColor:colors.border }}>
      <Ionicons name="radio-outline" size={25} color={colors.accentText}/>
    </Pressable>
    {open && <Modal visible transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.overlay }}>
        <Text style={{color:colors.text,backgroundColor:colors.surface,borderRadius:14,paddingHorizontal:16,paddingVertical:8,marginBottom:12,fontWeight:"700"}}>Ping {name}</Text>
        <View style={{ width: 284, height: 284, borderRadius: 142, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }}>
          {[0,4,3,5].map((index,i) => <Pressable key={index} accessibilityRole="button" onPress={() => { setOpen(false); void sendPing(uid,index).then(()=>showAlert("Ping sent", name + " · " + pingPrompts[index])).catch(() => showAlert("Ping could not be sent","Check your connection and friendship, or try again in 15 seconds.")); }} style={{ position:"absolute", left:[88,174,88,2][i], top:[12,111,210,111][i], width:108,height:62,borderRadius:24,backgroundColor:colors.surfaceRaised,alignItems:"center",justifyContent:"center" }}>
            <Ionicons name={wheelIcons[i]} size={18} color={colors.accentText}/>
            <Text style={{ color:colors.text, textAlign:"center",fontSize:13,fontWeight:"700" }}>{pingPrompts[index]}</Text>
          </Pressable>)}
          <Pressable accessibilityLabel="Close ping wheel" onPress={() => setOpen(false)} style={{ position:"absolute",left:120,top:120,padding:8 }}><Ionicons name="close" size={26} color={colors.muted}/></Pressable>
        </View>
        {Platform.OS !== "web" && <Pressable style={{marginTop:16,padding:12,backgroundColor:colors.surface,borderRadius:12}} onPress={()=>void enablePingAlerts().then(()=>showAlert("Ping alerts enabled")).catch(e=>showAlert("Could not enable alerts",e.message))}><Text style={{color:colors.text}}>Enable device ping alerts</Text></Pressable>}
      </View>
    </Modal>}
  </>;
}

type Incoming = { sender:string; index:number; replyTo:string; stamp:string };
export function PingNotice() {
  const { colors } = useAppTheme();
  const showAlert = useThemedAlert();
  const [uid,setUid] = useState("");
  const [rows,setRows] = useState<Incoming[]>([]);
  const [busy,setBusy] = useState(false);
  useEffect(() => onAuthStateChanged(auth,user => { setRows([]); setUid(user?.uid || ""); }),[]);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(collection(db,"users",uid,"pings"), snap => {
      setRows(snap.docs.flatMap(d => {
        const v=d.data();
        return v.sentAt ? [{sender:d.id,index:v.index,replyTo:v.replyTo,stamp:String(v.sentAt.toMillis())}] : [];
      }));
    }, () => setRows([]));
  },[uid]);
  const ping=rows[0];
  const [name,setName]=useState("");
  useEffect(() => {
    setName("");
    if (!ping) return;
    return onSnapshot(doc(db,"publicProfiles",ping.sender), s => setName(s.data()?.displayName || s.data()?.username || ""), () => setName(""));
  },[ping?.sender]);
  if (!ping || !uid) return null;
  const finish=async (reply?:number) => {
    if (busy) return;
    setBusy(true);
    try {
      if (reply !== undefined) await sendPing(ping.sender,reply,String(Math.floor(Number(ping.stamp))));
      const ref = doc(db,"users",uid,"pings",ping.sender);
      await runTransaction(db, async tx => {
        const current = await tx.get(ref);
        if (String(current.data()?.sentAt?.toMillis()) === ping.stamp) tx.delete(ref);
      });
    } catch { showAlert("Could not finish ping","Check your connection and try again."); }
    finally { setBusy(false); }
  };
  return <View style={{ backgroundColor:colors.surface, margin:10, borderRadius:18,borderWidth:1,borderColor:colors.border,padding:14,gap:8 }}>
    <View style={{flexDirection:"row",alignItems:"center",gap:7}}><Ionicons name="radio-outline" size={18} color={colors.accentText}/><Text style={{color:colors.accentText,fontWeight:"700"}}>{ping.replyTo ? "Ping reply" : "Friend ping"}</Text></View>
    <Text accessibilityLiveRegion="polite" style={{ color:colors.text,fontWeight:"700" }}>{name || "Friend"} · {(ping.replyTo ? pingReplies : pingPrompts)[ping.index]}</Text>
    <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>
      {!ping.replyTo && pingReplies.map((v,i)=><Pressable disabled={busy} key={v} onPress={()=>void finish(i)} style={{padding:9,borderRadius:12,backgroundColor:colors.surfaceRaised}}><Text style={{color:colors.accentText}}>{v}</Text></Pressable>)}
      <Pressable disabled={busy} onPress={()=>void finish()} style={{padding:7}}><Text style={{color:colors.muted}}>Dismiss</Text></Pressable>
    </View>
  </View>;
}
