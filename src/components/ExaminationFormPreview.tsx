import React,{useState} from "react";
import {Image,ScrollView,StyleSheet,Text,useWindowDimensions,View} from "react-native";
import {examinationForms,examinationType} from "../lib/examinations";
import {examinationEntries,type ExaminationPrintData} from "../lib/examinationPrint";
type Props=ExaminationPrintData&{showForm?:boolean;questions:readonly (readonly [string,string])[]};
export default function ExaminationFormPreview({showForm=true,questions,...data}:Props){
  const {width:viewport}=useWindowDimensions(),[available,setAvailable]=useState(0);
  if(!showForm)return null;
  const type=examinationType(data),form=examinationForms[type],width=available||Math.max(1,viewport-32);
  const box=(x:number,y:number,w:number,h:number)=>({position:"absolute" as const,left:(x/form.width*100+"%") as `${number}%`,top:(y/form.height*100+"%") as `${number}%`,width:(w/form.width*100+"%") as `${number}%`,height:(h/form.height*100+"%") as `${number}%`});
  const fontSize=Math.max(6,width/form.width*10.5);
  const hasNotes=Boolean(data.physicalAssessment.remarks?.trim()||Object.values(data.medicalHistoryDetails).some(value=>value?.trim())||data.medicalHistory.otherMedicalCondition==="yes");
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{width:"100%",marginTop:8}} onLayout={e=>setAvailable(Math.round(e.nativeEvent.layout.width))}>
    <View accessibilityLabel={"Read-only preview of the completed Alphastar "+form.label+" form"} style={{width,aspectRatio:form.width/form.height,position:"relative",backgroundColor:"#fff",overflow:"hidden"}}>
      <Image accessibilityLabel={"Original Alphastar "+form.label+" form"} source={type==="mape"?require("../../assets/MAPE.jpg"):require("../../assets/SMAPE.jpg")} resizeMode="contain" style={StyleSheet.absoluteFill}/>
      {examinationEntries(data).map(v=>v.value?<Text key={v.key} accessibilityLabel={v.key+": "+v.value} adjustsFontSizeToFit minimumFontScale={.55} numberOfLines={1} style={[styles.entry,{fontSize},box(v.x,v.y,v.width,v.height)]}>{v.value}</Text>:null)}
      {questions.map(([key],i)=>{const answer=data.medicalHistory[key];if(answer!=="yes"&&answer!=="no")return null;const c=i>=13?2:0,row=i>=13?i-13:i,center=form.history.centers[c+(answer==="no"?1:0)];return <Text key={key} style={[styles.entry,styles.center,{fontSize},box(center-9,form.history.top+row*form.history.row,18,form.history.height)]}>X</Text>;})}
      {form.vitals.map(([key,x,y,w,h])=><Text key={key} adjustsFontSizeToFit minimumFontScale={.55} numberOfLines={1} style={[styles.entry,styles.center,{fontSize},box(x,y,w,h)]}>{data.physicalAssessment[key as keyof typeof data.physicalAssessment]||""}</Text>)}
      {hasNotes&&<Text style={[styles.entry,{fontSize},box(form.remarks[0],form.remarks[1],form.remarks[2],form.remarks[3])]}>See notes</Text>}
    </View>
  </ScrollView>;
}
const styles=StyleSheet.create({entry:{color:"#151515",fontWeight:"500",includeFontPadding:false,textAlignVertical:"center"},center:{textAlign:"center",fontWeight:"600"}});
