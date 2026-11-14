import React,{useState} from "react";
import {Image,ScrollView,StyleSheet,Text,useWindowDimensions,View} from "react-native";
import {examinationType} from "../lib/examinations";
import {examinationLayout,examinationPrintData,type ExaminationPrintData} from "../lib/examinationPrint";
type Props=ExaminationPrintData&{showForm?:boolean;questions:readonly (readonly [string,string])[]};
export default function ExaminationFormPreview({showForm=true,questions,...data}:Props){
  const {width:viewport}=useWindowDimensions(),[available,setAvailable]=useState(0);
  if(!showForm)return null;
  const type=examinationType(data),layout=examinationLayout(examinationPrintData(data),questions),{form}=layout,width=available||Math.max(1,viewport-32),scale=width/form.width;
  const source=type==="mape"?require("../../assets/MAPE-preview.png"):require("../../assets/SMAPE-preview.png");
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{width:"100%",marginTop:8}} onLayout={e=>setAvailable(Math.round(e.nativeEvent.layout.width))}>
    <View accessibilityLabel={"Read-only preview of the completed Alphastar "+form.label+" form"} style={{width,height:layout.height*scale,position:"relative",backgroundColor:"#fff"}}>
      {layout.bands.map((band,i)=><View key={i} style={{position:"absolute",left:0,top:band.top*scale,width,height:band.height*scale,overflow:"hidden",backgroundColor:"#fff"}}>
        {band.source!==undefined?<Image accessibilityLabel={"Original Alphastar "+form.label+" form"} source={source} resizeMode="stretch" style={{position:"absolute",left:0,top:-band.source*scale,width,height:form.height*scale}}/>:band.borders?.map(x=><View key={x} style={{position:"absolute",left:x*scale,top:0,bottom:0,width:Math.max(.5,scale),backgroundColor:"#151515"}}/>)}
      </View>)}
      {data.patientPhoto && <Image accessibilityLabel="Patient 1 by 1 photo" source={{uri:data.patientPhoto}} style={{position:"absolute",left:(form.photo[0]+1)*scale,top:(form.photo[1]+1)*scale,width:70*scale,height:70*scale}} />}
      {layout.entries.filter(entry=>entry.value).map(entry=><Text key={entry.key} accessibilityLabel={entry.key+": "+entry.value} style={[styles.entry,entry.kind!=="entry"&&entry.kind!=="remarks"&&styles.center,{left:entry.x*scale,top:entry.y*scale,width:entry.width*scale,height:entry.height*scale,paddingHorizontal:2*scale,fontSize:entry.font*scale,lineHeight:entry.font*1.15*scale,backgroundColor:entry.key==="bloodPressure"?"#fff":undefined}]}>{entry.lines.join("\n")}</Text>)}
    </View>
  </ScrollView>;
}
const styles=StyleSheet.create({entry:{position:"absolute",color:"#151515",fontWeight:"500",includeFontPadding:false,textAlignVertical:"center"},center:{textAlign:"center",fontWeight:"600"}});
