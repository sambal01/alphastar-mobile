import { useEffect, useRef, useState } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import AppIcon from "./AppIcon";
import type { ExaminationType } from "../lib/examinations";
const options = [{value:"smape" as const,label:"Student"},{value:"mape" as const,label:"Non-student"}];
export default function ExaminationKindSelector({value,onChange}:{value:ExaminationType|null;onChange:(type:ExaminationType)=>void}) {
  const [open,setOpen]=useState(false), progress=useRef(new Animated.Value(0)).current;
  useEffect(()=>{Animated.timing(progress,{toValue:open?1:0,duration:180,useNativeDriver:false}).start();},[open,progress]);
  return <View style={s.host}>
    <Text style={s.label}>Patient type</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Choose patient type" accessibilityState={{expanded:open}} onPress={()=>setOpen(!open)} style={s.select}>
      <Text style={s.value}>{options.find(row=>row.value===value)?.label || "Choose student or non-student"}</Text><AppIcon name={open?"chevron-up":"chevron-down"} size={18} color="#175e55"/>
    </Pressable>
    <Animated.View pointerEvents={open?"auto":"none"} accessibilityElementsHidden={!open} importantForAccessibility={open?"auto":"no-hide-descendants"} style={{height:progress.interpolate({inputRange:[0,1],outputRange:[0,100]}),opacity:progress,overflow:"hidden"}}>
      {options.map(row=><Pressable key={row.value} accessibilityRole="button" accessibilityState={{selected:row.value===value}} onPress={()=>{setOpen(false);onChange(row.value);}} style={[s.option,row.value===value&&s.chosen]}><Text style={s.value}>{row.label}</Text>{row.value===value&&<AppIcon name="check" size={17} color="#0f766e"/>}</Pressable>)}
    </Animated.View>
  </View>;
}
const s=StyleSheet.create({host:{backgroundColor:"#fff",borderRadius:14,padding:18,gap:8,borderWidth:1,borderColor:"#d6e9e4",width:"100%"},label:{color:"#426b62",fontSize:13,fontWeight:"600"},select:{minHeight:48,borderWidth:1,borderColor:"#c8e6dd",borderRadius:5,paddingHorizontal:12,flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:10},value:{color:"#175e55",fontSize:14,flexShrink:1},option:{minHeight:50,paddingHorizontal:14,flexDirection:"row",alignItems:"center",justifyContent:"space-between"},chosen:{backgroundColor:"#e7f7f2"}});
