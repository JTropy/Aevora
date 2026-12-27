// Shaders and buffers for everything that stands on the ground: city houses,
// walls, villages, trees, people and smoke. One sun and one shadow map serve
// all of it and the ground itself.
import {MAT,NONE,STRIDE} from '../kit/mesh.mjs'
import {OK,FIRE,RUIN,WORK,CLEAR} from '../kit/lots.mjs'
import {WARP} from '../kit/warp.mjs'
import {SUN as sun,SHADOW} from './ground.mjs'
import {POSE,BONE} from './people.mjs'

// The city keeps its own small height net, raw metres over 2 x EXTENT.
export const EXTENT=2000,GRID=65
export const COLS=128

export const HEAD=`#version 300 es
precision highp float;precision highp int;precision highp sampler2DShadow;
`
const NOISE=`
float hash(vec2 p){p=fract(p*vec2(.1031,.1130));p+=dot(p,p.yx+33.33);return fract((p.x+p.y)*p.x*37.);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}`
// Stand a point on the terrain. The shadow pass works on flat ground.
const PLACE=WARP+`
uniform sampler2D uLand;uniform float uRise,uGround;uniform int uFlat,uBent;
// Where the current site lies in the frame, its scale there, and the width and
// cells of its height net. Only a city laid out on a plan is bent.
uniform vec3 uShift;uniform vec2 uNet;
vec2 bend(vec2 p){return uBent==1?warp(p):p;}
vec2 place(vec2 p){return p*uShift.z+uShift.xy;}
float land(vec2 p){
 vec2 q=clamp((p/uNet.x+.5)*(uNet.y-1.),vec2(0),vec2(uNet.y-1.001));ivec2 i=ivec2(q);vec2 f=q-vec2(i);
 return mix(mix(texelFetch(uLand,i,0).r,texelFetch(uLand,i+ivec2(1,0),0).r,f.x),mix(texelFetch(uLand,i+ivec2(0,1),0).r,texelFetch(uLand,i+ivec2(1,1),0).r,f.x),f.y);
}
vec4 stand(vec3 p,float base){return uFlat==1?vec4(p,1):vec4(p.xy,p.z*uRise+base*uGround,1);}`
// Shared by colour and shadow passes, so a ruin also casts the shadow of a ruin.
const GONE=`
bool gone(int code,float prog,int mat,vec3 p){
 if(mat==${MAT.floor})return false;
 if(code==${CLEAR})return true;
 if(code==${RUIN})return mat==${MAT.roof}||mat==${MAT.leaf}||mat==${MAT.cloth}||p.z>.35+2.1*hash(floor(p.xy*1.1))*hash(floor(p.yx*.31));
 if(code==${WORK})return mat==${MAT.roof}&&prog<.72||mat==${MAT.leaf}||p.z>.4+prog*11.;
 if(code==${FIRE})return mat==${MAT.roof}&&noise(p.xy*.55)<prog*1.15-.18;
 return false;
}`
export const MESH_V=HEAD+PLACE+`
layout(location=0)in vec3 aPos;layout(location=1)in vec2 aUv;layout(location=2)in vec3 aNor;layout(location=3)in vec4 aCol;layout(location=4)in uint aLot;
layout(location=5)in vec4 iPos;layout(location=6)in vec4 iCol;layout(location=7)in vec4 iAct;
// People are bent at the joints; the arms they bear decide how they hold them.
uniform int uArms;`+POSE+`
uniform mat4 uView,uSun;uniform sampler2D uState,uOver;uniform int uPass,uFigure;uniform vec3 uFocus,uPlane;uniform vec4 uTown;
// Trees: how far they give in the wind, and a hole in the middle for the far woods.
uniform float uTime,uSway,uInner;
out vec3 vPos,vNor;out vec2 vUv;out vec4 vSun;flat out vec3 vCol;flat out int vMat,vCode;flat out vec3 vInfo;flat out vec4 vOver;flat out int vLot;
void main(){
 vec3 p=aPos,n=aNor;vMat=int(aCol.a*255.+.5);vCol=aCol.rgb;vCode=0;bool pinned=aLot>=2147483648u;vInfo=vec3(0,1,0);vOver=vec4(0);vLot=pinned?${NONE}:int(aLot);
 float base=0.;
 if(uFigure==3){mat2 r=mat2(uTown.z,uTown.w,-uTown.w,uTown.z);vec2 at=r*p.xy;n.xy=r*n.xy;base=uPlane.x+dot(uPlane.yz,at);p.xy=at+uTown.xy;}
 else if(uFigure>0){
  float c=cos(iPos.w),s=sin(iPos.w),size=iCol.a;mat2 r=mat2(c,s,-s,c);vec2 at=uFigure==1?bend(iPos.xy):iPos.xy;
  // Cover thins out towards the edge of its circle instead of popping up.
  if(uFigure==2){float away=distance(at,uFocus.xy);size*=1.-smoothstep(.72,1.,away/uFocus.z);if(uInner>0.)size*=smoothstep(.66,.94,away/uInner);}
  if(size<=.01){gl_Position=vec4(2,2,2,1);return;}
  bool dim=uArms>0&&vLot==${BONE.shade},robe=vCol.r>.99;
  vec2 spot=at;
  if(dim){vec2 l=vec2(${(-sun[0]/Math.hypot(sun[0],sun[1])).toFixed(4)},${(-sun[1]/Math.hypot(sun[0],sun[1])).toFixed(4)});float len=int(iAct.z+.5)==4?.7:${(1.72*Math.hypot(sun[0],sun[1])/sun[2]).toFixed(3)};p=vec3(l*(p.x*len-.1)+vec2(-l.y,l.x)*p.y,.03);spot=at+p.xy;p.xy=spot;if(uFigure==1&&iPos.z>1.)p.z-=1e3;}
  else{if(uArms>0)pose(p,n,vLot,iAct);p.xy=r*p.xy;n.xy=r*n.xy;p=p*size;
   if(uSway>1e-4&&uFlat==0){float gust=.55+.45*sin(uTime*.41+at.x*.011+at.y*.007),q=uTime*1.7+dot(at,vec2(.09,.13)),k=uSway*p.z*p.z*.00115*gust;p.xy+=vec2(.8,.35)*k*(1.+.7*sin(q))+vec2(-.4,.8)*k*.5*sin(q*1.31+1.);if(vMat==${MAT.leaf})p.xy+=uSway*.045*gust*sin(uTime*3.3+vec2(p.x+p.z,p.y-p.z)*2.3);}
   p.xy+=at;}
  if(robe)vCol=iCol.rgb*vCol.g;else if(uArms>0&&vMat==${MAT.plate})vCol=mix(vCol,iCol.rgb,.27);else if(uFigure==2&&uArms==0&&(vMat!=${MAT.wood}||uSway<=0.))vCol*=iCol.rgb;
  vLot=${NONE};
  if(uFigure==1){base=land(spot);p.z+=iPos.z;}else base=iPos.z;
 }else if(vLot<${NONE}){
  ivec2 at=ivec2(vLot%${COLS},vLot/${COLS});vec4 t=texelFetch(uState,at,0);
  vCode=int(t.r*255.+.5);vInfo=t.gba;vOver=texelFetch(uOver,at,0);
  if((t.a>.5)!=(uPass==1)){gl_Position=vec4(2,2,2,1);return;}
 }
 // A pinned vertex takes the ground height of a named spot, so that a tower
 // stands level and a wall top is level across but climbs with the hill.
 if(uFigure==0){p.xy=bend(p.xy);base=land(pinned?vec2(float((aLot>>15)&32767u),float(aLot&32767u))*.1-1638.4:p.xy);}
 vPos=p;if(uFigure<2)p.xy=place(p.xy);
 vNor=n;vUv=aUv;vSun=uSun*vec4(p+n*.35,1);gl_Position=uView*stand(p,base);
}`
const LIGHT=`
${SHADOW}
uniform float uHeight,uFade;uniform float uDim;
const vec3 SUN=vec3(${sun.map(x=>x.toFixed(5)).join()});
vec3 shade(vec3 c,vec3 n,vec3 p,vec4 s){
 float f=max(0.,dot(n,SUN)),l=f*lit(s,f);
 vec3 sky=mix(vec3(.40,.39,.37),vec3(.55,.62,.68),n.z*.5+.5);
 return c*(sky*.84+vec3(1.10,.98,.78)*l)*uDim;
}
vec3 grade(vec3 c){
 c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.07);
 return pow(clamp(c,0.,1.),vec3(.96));
}`
export const MESH_F=HEAD+NOISE+GONE+LIGHT+`
in vec3 vPos,vNor;in vec2 vUv;in vec4 vSun;flat in vec3 vCol;flat in int vMat,vCode;flat in vec3 vInfo;flat in vec4 vOver;flat in int vLot;
uniform float uTime;uniform int uPick,uHover;out vec4 o;
float line(float x,float w){float f=fwidth(x);float a=abs(fract(x-.5)-.5);return (1.-smoothstep(w,w+f*1.5,a))*clamp(1.-f*1.6,0.,1.);}
void main(){
 if(gone(vCode,vInfo.x,vMat,vPos)||uFade<1.&&hash(gl_FragCoord.xy*.37)>uFade)discard;
 vec3 c=vCol,n=normalize(vNor);if(!gl_FrontFacing)n=-n;float glow=0.;
 float g=noise(vPos.xy*.7+vPos.z*1.9);
 if(vMat==${MAT.roof}){
  float f=fwidth(vUv.x/.42),k=clamp(1.2-f*1.5,0.,1.);
  c*=1.-k*.24*(.5+.5*cos(vUv.x/.42*6.2832));
  c*=1.-.13*line(vUv.y/.55,.14);
  c*=.86+.27*noise(vUv*vec2(.8,1.6)+float(vLot%97));
  if(vLot<${NONE}&&vInfo.y<.02&&vCode==0){c=mix(c,vec3(.36,.40,.25),.45*smoothstep(.35,.75,noise(vPos.xy*.55)));c*=.80;}
 }else if(vMat==${MAT.front}){
  float bay=vUv.x/3.1,post=line(bay,.045);float in_=abs(fract(bay)-.5);
  float door=step(.55,fract(floor(bay)*.618+.31));
  float open=step(in_,.36)*step(door>.5?.1:.95,vUv.y)*step(vUv.y,2.35);
  vec3 lattice=mix(vec3(.24,.16,.11),vec3(.55,.42,.27),max(line(vUv.x/.3,.13),line(vUv.y/.3,.13))*.8);
  c=mix(c*(.93+.1*g),lattice,open);c=mix(c,vec3(.36,.20,.14),max(post,step(2.4,vUv.y)*step(vUv.y,2.75)));
 }else if(vMat==${MAT.wall}){
  c*=.88+.18*noise(vUv*vec2(.5,1.3)+float(vLot%53));c*=.80+.20*smoothstep(0.,.9,vPos.z);
 }else if(vMat==${MAT.stone}){
  c*=.88+.2*g;float row=floor(vUv.y/.42);
  c*=1.-.15*max(line(vUv.y/.42,.05),line(vUv.x/.9+row*.5,.03));
 }else if(vMat==${MAT.wood})c*=.86+.24*noise(vUv*vec2(4.,.8));
 else if(vMat==${MAT.cloth})c*=.9+.16*step(.5,fract(vUv.x/.9));
 else if(vMat==${MAT.shade}){vec2 e=vUv*2.-1.;o=vec4(0,0,0,.46*(1.-smoothstep(.5,1.,abs(e.y)))*(1.-smoothstep(.55,1.,vUv.x))*uFade);return;}
 else if(vMat==${MAT.plate}){
  // Rows of laced plates, lost with distance.
  float row=floor(vUv.y/.062),k=clamp(1.3-fwidth(vUv.y/.062)*1.8,0.,1.);
  c*=1.-k*(.42*(1.-smoothstep(0.,.35,fract(vUv.y/.062)))+.25*step(.8,fract(vUv.x/.038+row*.5)));
  c+=k*.10*step(.72,fract(vUv.y/.062));c+=vec3(.95,.92,.82)*.34*pow(max(0.,dot(n,normalize(SUN+vec3(0,0,.5)))),9.);
 }else if(vMat==${MAT.steel})c+=vec3(1.,.97,.88)*.55*pow(max(0.,dot(n,normalize(SUN+vec3(0,0,.5)))),12.);
 else if(vMat==${MAT.rock}){float k=noise(vec2(vUv.y*1.7+noise(vPos.xy*.21)*2.,3.));c*=.82+.26*k+.3*(g-.4);c=mix(c,vec3(.33,.36,.22),.55*smoothstep(.45,.9,vNor.z)*smoothstep(.3,.6,noise(vPos.xy*.4)));}
 else if(vMat==${MAT.leaf}){c*=.78+.42*noise(vPos.xy*2.1+vPos.z*1.7);n=normalize(n+vec3(0,0,.35));}
 else if(vMat==${MAT.floor}){
  c*=.84+.26*g;
  if(vCode==${RUIN})c=mix(c*.42,vec3(.10,.09,.08),smoothstep(.3,.7,noise(vPos.xy*.42)));
  if(vCode==${CLEAR})c=mix(c,vec3(.66,.55,.38)*(.82+.3*g),.7);
  if(vCode==${FIRE})glow=.25;
 }
 if(vCode==${RUIN}&&vMat!=${MAT.floor})c=mix(vec3(.09,.08,.075),c*.35,g*.6);
 if(vCode==${WORK}&&vMat!=${MAT.floor})c=mix(c,vec3(.72,.54,.33)*(.8+.3*g),.6);
 if(vCode==${FIRE}){
  float q=noise(vPos.xy*.8+vec2(uTime*1.3,-uTime*2.1)+vPos.z);
  c*=1.-.65*vInfo.x;glow+=smoothstep(.45,.85,q)*(vMat==${MAT.floor}?.5:1.25);
 }
 c=shade(c,n,vPos,vSun)+vec3(1.5,.52,.10)*glow;
 if(vOver.a>0.)c=mix(c,vOver.rgb*(.45+.75*dot(c,vec3(.33))),vOver.a);
 if(vLot==uPick&&vLot<${NONE}){vec2 e=abs(vUv);c=mix(c,vec3(1.,.82,.42),vMat==${MAT.floor}?.72:.24);}
 else if(vLot==uHover&&vLot<${NONE})c=mix(c,vec3(1.,.9,.62),.17);
 o=vec4(grade(c),1);
}`
export const DEPTH_F=HEAD+NOISE+GONE+`
in vec3 vPos;flat in int vMat,vCode;flat in vec3 vInfo;void main(){if(vMat==${MAT.floor}||gone(vCode,vInfo.x,vMat,vPos))discard;}`
export const PUFF_V=HEAD+PLACE+`layout(location=0)in vec4 aAt;uniform mat4 uView;uniform vec3 uRight,uUp;uniform vec2 uWind;uniform float uTime;uniform int uFlame,uOpen;
out vec2 vUv;out float vAge,vKind;
void main(){
 vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;float seed=aAt.w,life=uFlame==1?.95:7.;
 float age=fract(uTime/life+seed*7.31),a=seed*39.;vAge=age;vUv=q;vKind=fract(seed*17.);
 // In open country a fire brings its own ground height.
 vec3 p=vec3(bend(aAt.xy),uOpen==1?0.:aAt.z)+vec3(cos(a),sin(a),0)*fract(seed*91.)*4.6;float r;
 if(uFlame==1){r=(2.8+2.8*vKind)*(1.-age*.6);p.z+=2.+age*11.;p.xy+=uWind*age*3.;}
 else{r=4.+age*24.;p.z+=6.+age*62.;p.xy+=uWind*age*(45.+age*90.);}
 p+=(uRight*q.x+uUp*q.y*(uFlame==1?1.5:1.))*r;p.xy=place(p.xy);gl_Position=uView*stand(p,uOpen==1?aAt.z:land(bend(aAt.xy)));
}`
export const PUFF_F=HEAD+NOISE+`in vec2 vUv;in float vAge,vKind;uniform int uFlame;uniform float uTime;out vec4 o;
void main(){
 float d=length(vUv),n=noise(vUv*2.3+vec2(vKind*50.,-uTime*(uFlame==1?3.:.35)));float a=1.-smoothstep(.15,1.,d+n*.55-.12);
 if(uFlame==1){a*=1.-vAge;o=vec4(mix(vec3(1.,.27,.04),vec3(1.,.82,.36),a*(1.-vAge))*a,0.);}
 else{a*=.72*smoothstep(0.,.08,vAge)*(1.-vAge);o=vec4(mix(vec3(.10,.09,.085),vec3(.40,.38,.36),vAge*.8+n*.2)*a,a);}
}`

export function program(gl,v,f){
  const p=gl.createProgram()
  for(const [type,text] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,f]]){
    const s=gl.createShader(type)
    gl.shaderSource(s,text);gl.compileShader(s)
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error('着色器　'+gl.getShaderInfoLog(s))
    gl.attachShader(p,s)
  }
  gl.linkProgram(p)
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error('着色器　'+gl.getProgramInfoLog(p))
  const u={}
  for(let i=0;i<gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS);i++){const {name}=gl.getActiveUniform(p,i);u[name]=gl.getUniformLocation(p,name)}
  return {p,u}
}

// Rows of eight numbers place an instance; people have four more for the pose.
export function upload(gl,data,instanced,live=false){
  const vao=gl.createVertexArray(),buffers=[gl.createBuffer(),gl.createBuffer()]
  gl.bindVertexArray(vao)
  gl.bindBuffer(gl.ARRAY_BUFFER,buffers[0]);gl.bufferData(gl.ARRAY_BUFFER,data.vertices,gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,buffers[1]);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,data.indices,gl.STATIC_DRAW)
  for(let i=0;i<5;i++)gl.enableVertexAttribArray(i)
  gl.vertexAttribPointer(0,3,gl.FLOAT,false,STRIDE,0)
  gl.vertexAttribPointer(1,2,gl.FLOAT,false,STRIDE,12)
  gl.vertexAttribPointer(2,3,gl.BYTE,true,STRIDE,20)
  gl.vertexAttribPointer(3,4,gl.UNSIGNED_BYTE,true,STRIDE,24)
  gl.vertexAttribIPointer(4,1,gl.UNSIGNED_INT,STRIDE,28)
  let instances=null
  if(instanced){
    instances=gl.createBuffer();buffers.push(instances)
    gl.bindBuffer(gl.ARRAY_BUFFER,instances);gl.bufferData(gl.ARRAY_BUFFER,instanced*(live?48:32),gl.DYNAMIC_DRAW)
    for(const i of live?[5,6,7]:[5,6]){gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,live?48:32,(i-5)*16);gl.vertexAttribDivisor(i,1)}
  }
  gl.bindVertexArray(null)
  return {vao,count:data.count,instances,free(){gl.deleteVertexArray(vao);buffers.forEach(b=>gl.deleteBuffer(b))}}
}
// Runs `make` and remembers every buffer and texture it asks for, so that the
// scene it returns can give them all back at once.
export function owned(gl,make){
  const kept=[],kinds=['Buffer','Texture','VertexArray','Framebuffer','Program']
  for(const k of kinds)gl['create'+k]=function(){const v=Object.getPrototypeOf(gl)['create'+k].call(gl);kept.push([k,v]);return v}
  let scene
  try{scene=make()}finally{for(const k of kinds)delete gl['create'+k]}
  return Object.assign(scene,{free(){for(const [k,v] of kept.splice(0))gl['delete'+k](v)}})
}
