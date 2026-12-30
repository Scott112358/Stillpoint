// A compact response for painted (sRGB) sprites. The paint already contains
// diffuse light. Apply just the change from a flat normal plus a rough specular
// lobe. Raised kerbs use the same surface tag as the road below.
import { SURFACE_IDS } from './surfaces.js';
export const MATERIALS = /*glsl*/`
${SURFACE_IDS}
uniform sampler2D tCanopy;
uniform float uDetail;

float localWet(vec2 uv,vec2 p,float mat,float shade,float cover,out float pool){
  pool=0.;
  float dry=1.-uWet;
  float exposed=1.-cover*.86;
#if FX_Q > 0
  // A narrow strip below eaves dries differently to open paving. The rain
  // leans with the wind. Don't use a solar shadow as a rain shelter.
  vec2 up=vec2(-uWeather.w*4.,7.)/uRes;
  float wallTag=floor(texture(tData,uv+up).g*255.+.5);
  if(wallTag==S_masonry || wallTag==S_glazing || wallTag==S_trim) exposed*=.22;
#endif
  float film=clamp(uWet*exposed+dry*uWet*(shade*.52-.38*uMisc.z)*exposed,0.,1.);
  vec2 q=p*vec2(.026,.053);
  float hollow=vn(q);
#if FX_Q>0
  hollow=.72*hollow+.28*vn(q*3.2)+.06*(h12(p)-.5);
#endif
  // The wet film darkens every exposed stone. Only the deeper hollows
  // should ever mirror a complete window or a passing car.
  float edge=hollow+film*.45-(mat>=7.?1.:1.065);
  pool=smoothstep(0.,.058,edge)*film;
  return film;
}

vec3 surfaceLight(vec3 alb,vec2 uv,vec2 p,float mat,float wet,float lit,vec3 lamp,float by){
  bool leaf=mat==S_canopy;
  bool glass=mat==S_glazing;
  bool roof=mat==S_roof;
  bool vehicle=mat==S_body || mat==S_boat;
  bool metal=mat==S_lamp || mat==S_trim;
  bool cloth=mat==S_drape || mat==S_cloth;
  bool stone=mat>=4. && mat<=8.;
  if(!(leaf||glass||roof||vehicle||metal||cloth||stone||mat==S_board||mat==S_masonry)) return vec3(0.);
  float rough=leaf?.47:glass?.15:metal?.28:vehicle?.29:roof?.63:stone?.72:cloth?.94:.82;
  float metallic=metal?.83:vehicle?.42:roof?.08:0.;
  float grain=h12(p)-.5;
  rough=clamp(rough+(stone?.19:.09)*grain-wet*(stone?.46:.17),.095,.97);
  vec2 relief=vec2(grain*.14,fract(grain*7.31)*.12-.06);
#if FX_Q>=2
  if (uDetail>=2.) {
  // The slope follows the artist's actual joints, seams and leaf clusters.
  vec2 dx=vec2(1./uRes.x,0.),dy=vec2(0.,1./uRes.y);
  vec2 slope=vec2(lum(texture(tInput,uv-dx).rgb),lum(texture(tInput,uv+dy).rgb));
#if FX_Q>=3
  if(uDetail>=3.) slope-=vec2(lum(texture(tInput,uv+dx).rgb),lum(texture(tInput,uv-dy).rgb));
  else
#endif
  slope-=lum(alb);
  relief+=clamp(slope,vec2(-.26),vec2(.26))*(glass?.25:cloth?.44:leaf?1.65:1.1);
  }
#endif
  if(roof)relief.y-=.15;
  if(leaf)relief+=vec2(.13,-.11);
  vec3 N=normalize(vec3(relief,1.));
  float h=clamp(uSunDir.y,.045,.96);
  vec3 L=normalize(vec3(uSunScr.x,uSunScr.y-.5*h,.36+.96*h));
  vec3 V=vec3(0.,-.45,.893);
  vec3 H=normalize(L+V);
  float nl=max(0.,dot(N,L));
  float nh=max(0.,dot(N,H));
  float shininess=2./(rough*rough)-1.;
  float lobe=pow(nh,shininess);
  vec3 F=mix(vec3(.04),alb,metallic);
  F+=(1.-F)*pow(clamp(1.-dot(N,V),0.,1.),5.);
  vec3 key=mix(vec3(1.,.96,.87),vec3(1.,.69,.33),uGP2.x);
  vec3 diffuse=alb*(nl-L.z)*(1.-metallic)*.55;
  vec3 specular=F*(1.18+wet*.82)*lobe*nl;
  vec3 incident=lit*(diffuse+specular)*key;
  incident+=lamp*F*(.23+wet)*(.55+grain*.67);
  if(glass||vehicle||metal){
    float skyFacing=smoothstep(.37,.69,dot(N,V)-.31);
    incident+=uSky*skyFacing*(glass?.28:.135)*(1.-rough);
  }
  if(leaf){
    float dew=max(uMisc.y,wet);
    incident+=key*max(0.,nl-L.z)*lit*vec3(.43,.53,.16);
    if(dew>.1&&grain>.492)incident+=key*dew*lit*.59;
  }
  return clamp(incident,vec3(-.145),vec3(.285));
}

vec3 shafts(vec3 c,vec3 mask,vec2 p,float mat,float by,float cloud,bool grounded){
  if(uMisc.w<.5 || uMisc.z<.005)return c;
  // Foreground foliage and buildings terminate a shaft. A little light
  // catches the canopy edges. Keep portraits clean in the final blit.
  float receive=grounded ? 1. : mat==S_canopy?.16 : mat==S_roof||mat==S_masonry||mat==S_glazing?.045:.23;
  float dawn=uMisc.y;
  float haze=uMisc.z*mask.b*(.065+dawn*.19+uWeather.y*.26)*receive;
  float gold=max(dawn*.76,uGP2.x);
  vec3 light=mix(vec3(1.,.964,.75),vec3(1.,.74,.34),gold);
  float density=uMisc.z*(.32+.32*gold+.15*dawn)*(1.-cloud);
  float shaft=mask.r*receive*density;
  c=mix(c,uFogCol,haze);
  c+=light*qd(shaft,32.,by)*(1.-.44*c);
#if FX_Q >= 2
  // A sparse layer of wind-borne motes is visible only in a shaft.
  if(uDetail>=2.&&mask.r>.1&&receive>.5){
    vec2 drift=vec2(5.+uWeather.w*16.,-2.2)*uSimTime;
    vec2 q=p-drift;
    q.y+=sin(q.x*.079+uSimTime)*3.;
    vec2 k=floor(q/vec2(19.,13.));
    float h=h12(k);
    vec2 motes=mod(floor(q),vec2(19.,13.))-floor(vec2(h,fract(h*7.7))*vec2(19.,13.));
    if(motes==vec2(0.))c+=light*min(.86,shaft*2.);
  }
#endif
  return c;
}
`;
