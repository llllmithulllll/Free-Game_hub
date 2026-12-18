import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Platform, Pressable, Text, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme, useThemedAlert } from "@/lib/theme";
import { pingPrompts, sendPing } from "@/lib/pings";

const options = [0, 4, 3, 5];
const icons = ["game-controller-outline", "logo-discord", "repeat-outline", "time-outline"] as const;
type Wheel = { uid:string; name:string; x:number; y:number; selected:number };
type Controls = { begin:(uid:string,name:string,x:number,y:number)=>void; move:(x:number,y:number)=>void; end:()=>void; cancel:()=>void };
const Context = createContext<Controls | null>(null);
const Feedback = createContext<(message: string) => void>(() => {});
export const usePingFeedback = () => useContext(Feedback);
const Messages = createContext<{id: number; text: string}[]>([]);
export const usePingMessages = () => useContext(Messages);

export function PingWheelProvider({children}:{children:ReactNode}) {
  const {colors}=useAppTheme();
  const [messages,setMessages] = useState<{id: number; text: string}[]>([]);
  const sequence = useRef(0);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    const activeTimers = timers.current;
    return () => activeTimers.forEach(clearTimeout);
  }, []);
  const feedback = (value: string) => {
    const id = ++sequence.current;
    setMessages(current => [...current, {id, text: value}]);
    timers.current.set(id, setTimeout(() => {
      timers.current.delete(id);
      setMessages(current => current.filter(message => message.id !== id));
    }, 4200));
  };
  const {width,height}=useWindowDimensions();
  const [wheel,setWheel]=useState<Wheel|null>(null);
  const active=useRef<Wheel|null>(null);
  const sending=useRef(false);
  const update=(value:Wheel|null)=>{active.current=value;setWheel(value);};
  const cancel=()=>update(null);
  const controls:Controls={
    begin:(uid,name,x,y)=>{
      if(sending.current)return;
      update({uid,name,x:Math.max(146,Math.min(width-146,x)),y:Math.max(180,Math.min(height-180,y)),selected:-1});
    },
    move:(x,y)=>{
      const current=active.current;
      if(!current)return;
      const dx=x-current.x,dy=y-current.y;
      const radius=Math.hypot(dx,dy);
      const selected=radius<38||radius>150?-1:Math.floor(((Math.atan2(dy,dx)*180/Math.PI+135+360)%360)/90);
      if(selected!==current.selected)update({...current,selected});
    },
    end:()=>{
      const current=active.current;
      cancel();
      if(!current||current.selected<0||sending.current)return;
      sending.current=true;
      void sendPing(current.uid,options[current.selected])
        .then(delivered=>feedback(delivered ? "Ping sent to "+current.name : "Ping saved. Phone alert unconfirmed."))
        .catch(error=>feedback(error.message))
        .finally(()=>{sending.current=false;});
    },
    cancel,
  };
  return <Feedback.Provider value={feedback}><Context.Provider value={controls}>
    <Messages.Provider value={messages}>{children}</Messages.Provider>
    {wheel && <View pointerEvents="none" style={{position:"absolute",top:0,bottom:0,left:0,right:0,backgroundColor:colors.overlay}}>
      <Text style={{position:"absolute",top:wheel.y-175,left:12,right:12,textAlign:"center",color:colors.text,fontWeight:"800",fontSize:17}}>Ping {wheel.name}</Text>
      <View style={{position:"absolute",left:wheel.x-140,top:wheel.y-140,width:280,height:280,borderRadius:140,overflow:"hidden",backgroundColor:colors.surface,borderWidth:2,borderColor:colors.border}}>
        <View style={{width:280,height:280,transform:[{rotate:"45deg"}]}}>{options.map((index,i)=><View key={index} style={{position:"absolute",width:140,height:140,left:[0,140,140,0][i],top:[0,0,140,140][i],backgroundColor:wheel.selected===i?colors.accent:colors.surfaceRaised,borderWidth:1,borderColor:colors.border}}/>)}</View>
        {options.map((index,i)=><View key={index} style={{position:"absolute",width:100,height:66,left:[90,177,90,3][i],top:[14,107,200,107][i],alignItems:"center",justifyContent:"center",gap:4}}>
          <Ionicons name={icons[i]} size={22} color={wheel.selected===i?colors.onAccent:colors.accentText}/>
          <Text style={{color:wheel.selected===i?colors.onAccent:colors.text,fontSize:12,fontWeight:"700",textAlign:"center"}}>{pingPrompts[index]}</Text>
        </View>)}
        <View style={{position:"absolute",left:104,top:104,width:72,height:72,borderRadius:36,backgroundColor:colors.surface,alignItems:"center",justifyContent:"center"}}>
          <Ionicons name={wheel.selected<0?"close":"send"} size={22} color={colors.accentText}/>
        </View>
      </View>
      <Text style={{position:"absolute",top:wheel.y+150,left:12,right:12,textAlign:"center",color:colors.textSecondary}}>Drag to highlight · release to send · centre to cancel</Text>
    </View>}
  </Context.Provider></Feedback.Provider>;
}
export function DragPingButton({uid,name}:{uid:string;name:string}) {
  const controls=useContext(Context)!;
  const feedback=usePingFeedback();
  const latest=useRef(controls);latest.current=controls;
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const opened=useRef(false);
  const {colors}=useAppTheme();
  const alert=useThemedAlert();
  useEffect(()=>()=>{if(timer.current)clearTimeout(timer.current);},[]);
  const choose=()=>alert("Ping "+name,Platform.OS === "web" ? "Choose a message." : "Choose a message, or hold and drag the ping icon.",[
    ...pingPrompts.map((text,index)=>({text,onPress:()=>{void sendPing(uid,index).then(delivered=>feedback(delivered ? "Ping sent to "+name : "Ping saved. Phone alert unconfirmed.")).catch(error=>feedback(error.message));}})),
    {text:"Cancel",style:"cancel" as const},
  ]);
  const stop=()=>{if(timer.current)clearTimeout(timer.current);timer.current=null;};
  if (Platform.OS === "web") return <Pressable accessibilityLabel={"Ping "+name} accessibilityRole="button" onPress={choose} style={{padding:10}}><Ionicons name="radio-outline" size={22} color={colors.accentText}/></Pressable>;
  return <View accessibilityRole="button" accessibilityLabel={"Hold to ping "+name}
    accessibilityActions={[{name:"activate",label:"Choose ping message"}]}
    onAccessibilityAction={choose}
    onStartShouldSetResponder={()=>true}
    onResponderGrant={e=>{const {pageX,pageY}=e.nativeEvent;stop();opened.current=false;timer.current=setTimeout(()=>{opened.current=true;latest.current.begin(uid,name,pageX,pageY);},220);}}
    onResponderMove={e=>latest.current.move(e.nativeEvent.pageX,e.nativeEvent.pageY)}
    onResponderRelease={()=>{stop();if(opened.current)latest.current.end();else choose();}}
    onResponderTerminate={()=>{stop();latest.current.cancel();}}
    onResponderTerminationRequest={()=>false}
    style={{width:44,height:44,borderRadius:14,backgroundColor:colors.surfaceRaised,borderWidth:1,borderColor:colors.border,alignItems:"center",justifyContent:"center"}}>
    <Ionicons name="radio-outline" size={25} color={colors.accentText}/>
  </View>;
}
