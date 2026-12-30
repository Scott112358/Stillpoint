// Hand-turned timber, brass and cork. The engraved sign hugs the curved face
// of the stand and remains part of the object when the camera moves.
import * as T from 'three';
import {canvas,group,mesh,random,texture} from './craft.js';

function surface(type){
 const g=canvas(1024,160),rand=random(137),bark=type==='cork',earth=type==='soil';
 g.fillStyle=bark?'#c78041':earth?'#4f3325':'#683627';g.fillRect(0,0,1024,160);
 if(!bark){
   for(let i=0;i<1500;i++){
     const y=rand()*160,phi=rand()*6;
     g.strokeStyle=i%2?'#1c070e42':'#ffac4e29';g.lineWidth=.3+rand();
     g.beginPath();
     for(let x=0;x<=1024;x+=9)g.lineTo(x,y+3*Math.sin(x/60+phi)+Math.sin(x/26+phi));
     g.stroke();
   }
 }
 for(let i=0;i<(bark||earth?11000:900);i++){
   g.fillStyle=i%3?'#36171266':'#fff08844';
   g.fillRect(rand()*1024,rand()*160,rand()*6+.5,rand()*(earth?9:4)+.4);
 }
 const map=texture(g);map.wrapS=T.RepeatWrapping;map.repeat.x=bark?4:5;
 return map;
}

function engrave(g,name){
 const grad=g.createLinearGradient(0,0,1024,160);
 ['#96632c','#f8c777','#efaa50','#ffda8c','#ad622d'].forEach((col,i)=>grad.addColorStop(i/4,col));
 g.fillStyle=grad;g.fillRect(0,0,1024,160);
 for(let i=0;i<130;i++){g.fillStyle=i%2?'#f9b46633':'#431c170e';g.fillRect(0,Math.sin(i)*80+80,1024,2)}
 g.lineWidth=4;g.strokeStyle='#835428';g.strokeRect(10,9,1004,142);
 g.lineWidth=2;g.strokeRect(18,16,988,128);
 for(const x of [53,971]){
   g.fillStyle='#6a3519';g.beginPath();g.arc(x,80,17,0,2*Math.PI);g.fill();
   g.fillStyle='#ffe6aa';g.beginPath();g.arc(x-3,76,10,0,2*Math.PI);g.fill();
   g.strokeStyle='#864020';g.lineWidth=5;g.beginPath();g.moveTo(x-12,68);g.lineTo(x+5,86);g.stroke();
 }
 g.textAlign='center';g.textBaseline='middle';g.font='bold 104px Georgia, serif';
 g.fillStyle='#ffdf93';g.fillText(name,512,89,846);
 g.fillStyle='#341b16';g.fillText(name,512,85,846);
}

export function vessel(scene){
 const object=group(scene);
 function ring(parent,y,r,material,size=.009){
   const o=mesh(parent,new T.TorusGeometry(r,size,9,128),material,0,y,0);o.rotation.x=Math.PI/2;
 }
 function turned(parent,mat,points){
   const profile=points.map(([r,y])=>new T.Vector2(r,y));
   return mesh(parent,new T.LatheGeometry(profile,128),mat);
 }
 const wood=new T.MeshStandardMaterial({map:surface('wood'),roughness:.56,name:'walnut'});
 const brass=new T.MeshStandardMaterial({color:0xe7ad5e,roughness:.32,metalness:.82,name:'brass'});
 const gold=new T.MeshStandardMaterial({color:0xffdf94,roughness:.22,metalness:.86,name:'gold'});
 const green=new T.MeshStandardMaterial({color:0x21584e,roughness:.43,metalness:.48,name:'enamel'});
 const rim=new T.MeshPhongMaterial({color:0x9ce5d9,specular:0xffffff,shininess:58,transparent:true,opacity:.59});
 turned(object,wood,[[0,0],[.972,0],[.998,.015],[1,.028],[.993,.044],[.975,.053],[.97,.115],[.982,.123],[.986,.14],[.97,.152],[0,.152]]);
 ring(object,.05,.978,brass,.006);ring(object,.024,.998,brass,.004);
 ring(object,.113,.972,green,.006);
 ring(object,.121,.978,brass,.005);ring(object,.15,.956,gold,.008);
 turned(object,new T.MeshLambertMaterial({map:surface('soil')}),[[.934,.141],[.921,.24],[0,.24]]);
 ring(object,.17,.937,rim,.012);ring(object,.185,.935,rim,.006);
 const sign=canvas(1024,160),map=texture(sign);
 const plaque=mesh(object,new T.CylinderGeometry(.995,.995,.117,60,1,true,-.392,.784),
   new T.MeshBasicMaterial({map}),0,.081,0);
 const lid=group(object);
 turned(lid,new T.MeshLambertMaterial({map:surface('cork')}),[[0,1.46],[.38,1.46],[.402,1.59],[.455,1.598],[.46,1.641],[.45,1.66],[0,1.66]]);
 ring(lid,1.585,.439,brass,.012);
 ring(lid,1.57,.432,green,.008);
 ring(lid,1.54,.432,gold,.006);
 ring(lid,1.523,.435,rim,.024);
 ring(lid,1.56,.434,rim,.022);
 const top=canvas(512);
 const grain=surface('cork');
 top.drawImage(grain.image,0,0,512,512);grain.dispose();
 for(let r=59;r<246;r+=8){top.strokeStyle='#38211225';top.beginPath();top.arc(256,256,r,0,7);top.stroke()}
 const disc=mesh(lid,new T.CircleGeometry(.449,100),new T.MeshLambertMaterial({map:texture(top)}),0,1.661,0);
 disc.rotation.x=-Math.PI/2;
 ring(lid,1.664,.367,brass,.004);
 ring(lid,1.664,.104,brass,.008);
 turned(lid,green,[[0,1.662],[.098,1.662],[.09,1.673],[0,1.673]]);
 let last;
 return {lid,plaque,update(name,amount){
   if(name!==last){last=name;engrave(sign,name);map.needsUpdate=true}
   lid.position.y=amount*2.8;lid.visible=amount<.79;
 }};
}
