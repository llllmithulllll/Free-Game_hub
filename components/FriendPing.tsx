import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { onAuthStateChanged } from "firebase/auth";
import { collection, doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { pingPrompts, pingReplies, finishIncomingPing, SavedPingReplyError } from "@/lib/pings";
import { useAppTheme } from "@/lib/theme";
import { usePingFeedback, usePingMessages } from "./PingWheel";

export { DragPingButton as PingWheel } from "./PingWheel";

type Incoming = { sender:string; index:number; replyTo:string; stamp:string };
export function PingNotice() {
  const { colors } = useAppTheme();
  const messages = usePingMessages();
  const {width,height} = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const scroll = useRef<ScrollView>(null);
  const following = useRef(true);
  const [uid,setUid] = useState("");
  const [rows,setRows] = useState<Incoming[]>([]);
  useEffect(() => onAuthStateChanged(auth,user => { setRows([]); setUid(user?.uid || ""); }),[]);
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(collection(db,"users",uid,"pings"), snap => {
      setRows(snap.docs.flatMap(d => {
        const v=d.data();
        return v.sentAt ? [{sender:d.id,index:v.index,replyTo:v.replyTo,stamp:String(v.sentAt.toMillis())}] : [];
      }).sort((a,b) => Number(a.stamp) - Number(b.stamp)));
    }, () => setRows([]));
  },[uid]);
  if (!rows.length && !messages.length) return null;
  return <ScrollView ref={scroll} keyboardShouldPersistTaps="handled"
    onScroll={({nativeEvent: e}) => {
      following.current = e.contentOffset.y + e.layoutMeasurement.height >= e.contentSize.height - 24;
    }}
    onContentSizeChange={() => { if (following.current) scroll.current?.scrollToEnd({animated:false}); }}
    style={{position:"absolute", right:insets.right+12, bottom:insets.bottom+(Platform.OS === "web" ? 16 : 84),
      width:Math.min(360,width-insets.left-insets.right-24), maxHeight:height*0.5, zIndex:20}}
    contentContainerStyle={{gap:8}}>
    {uid && rows.map(ping => <IncomingCard key={[uid,ping.sender,ping.stamp].join(":")} uid={uid} ping={ping} />)}
    {messages.map(message => <View key={message.id} style={{alignSelf:"flex-end",backgroundColor:colors.surfaceRaised,borderColor:colors.border,borderWidth:1,borderRadius:14,padding:12}}>
      <Text accessibilityLiveRegion="polite" style={{color:colors.text}}>{message.text}</Text>
    </View>)}
  </ScrollView>;
}

function IncomingCard({uid,ping}:{uid:string;ping:Incoming}) {
  const {colors} = useAppTheme();
  const feedback = usePingFeedback();
  const lock = useRef(false);
  const [busy,setBusy] = useState(false);
  const [name,setName]=useState("");
  useEffect(() => {
    setName("");
    return onSnapshot(doc(db,"publicProfiles",ping.sender), s => setName(s.data()?.displayName || s.data()?.username || ""), () => setName(""));
  },[ping.sender]);
  if (busy) return null;
  const finish=async (reply?:number) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const sent = await finishIncomingPing(uid, ping.sender, String(Math.floor(Number(ping.stamp))), reply);
      if (sent) feedback("Reply sent");
    } catch (error) {
      feedback(error instanceof SavedPingReplyError ? error.message : "Couldn’t update this ping. Try again.");
    } finally { lock.current = false; setBusy(false); }
  };
  return <View style={{ backgroundColor:colors.surface, borderRadius:18,borderWidth:1,borderColor:colors.border,padding:14,gap:8 }}>
    <View style={{flexDirection:"row",alignItems:"center",gap:7}}><Ionicons name="radio-outline" size={18} color={colors.accentText}/><Text style={{color:colors.accentText,fontWeight:"700"}}>{ping.replyTo ? "Ping reply" : "Friend ping"}</Text></View>
    <Text accessibilityLiveRegion="polite" style={{ color:colors.text,fontWeight:"700" }}>{name || "Friend"} · {(ping.replyTo ? pingReplies : pingPrompts)[ping.index]}</Text>
    <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>
      {!ping.replyTo && pingReplies.map((v,i)=><Pressable disabled={busy} key={v} onPress={()=>void finish(i)} style={{padding:9,borderRadius:12,backgroundColor:colors.surfaceRaised}}><Text style={{color:colors.accentText}}>{v}</Text></Pressable>)}
      <Pressable disabled={busy} onPress={()=>void finish()} style={{padding:7}}><Text style={{color:colors.muted}}>Dismiss</Text></Pressable>
    </View>
  </View>;
}
