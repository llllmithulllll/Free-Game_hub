import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect,useState } from "react";
import { Alert, Linking, Platform, Pressable, Text, TextInput, View } from "react-native";
import { auth } from "@/lib/firebase";
import { useAppTheme } from "@/lib/theme";

export function DiscordShortcut({uid,id,handle}:{uid:string;id?:string;handle?:string}) {
  const {colors}=useAppTheme();
  const storageKey="discord.dm."+auth.currentUser?.uid+"."+uid;
  const [channel,setChannel]=useState("");
  const [editing,edit]=useState(false);
  const [draft,setDraft]=useState("");
  useEffect(()=>{let live=true;setChannel("");void AsyncStorage.getItem(storageKey).then(v=>{if(live)setChannel(v || "");});return ()=>{live=false;};},[storageKey]);
  async function save() {
    const match=draft.trim().match(/^https:\/\/(?:(?:canary|ptb)\.)?discord\.com\/channels\/@me\/(\d{17,20})(?:\/\d{17,20})?\/?$/);
    if (!match) return Alert.alert("Paste a Discord DM link","In your conversation with this friend, copy a message link.");
    await AsyncStorage.setItem(storageKey,match[1]);setChannel(match[1]);edit(false);
  }
  async function open() {
    if (!channel && !id) {edit(true);return;}
    const path=channel?"/channels/@me/"+channel:"/users/"+id;
    if(Platform.OS!=="web") {
      try {await Linking.openURL("discord://-"+path);return;} catch {}
    }
    await Linking.openURL("https://discord.com"+path);
  }
  return <View style={{gap:8,padding:10}}>
    <Pressable onPress={()=>void open().catch(()=>Alert.alert("Could not open Discord"))}><Text style={{color:colors.accentText,fontWeight:"700"}}>{channel?"Open Discord DM":"Open Discord"} {handle}</Text></Pressable>
    <Pressable onPress={()=>edit(!editing)}><Text style={{color:colors.textSecondary}}>{channel?"Change DM shortcut":"Link an existing DM"}</Text></Pressable>
    {editing && <><TextInput value={draft} onChangeText={setDraft} placeholder="Paste a message link from your Discord DM" placeholderTextColor={colors.muted} style={{color:colors.text}}/><Pressable onPress={()=>void save().catch(()=>Alert.alert("Could not save shortcut"))}><Text style={{color:colors.accentText}}>Save shortcut</Text></Pressable></>}
  </View>;
}
