// Trees: which kinds grow where, how the year changes them, and their models.
// The mix follows climate and region by rule; no single tree is a record.
import {Builder,MAT} from '../kit/mesh.mjs'
import {stream} from '../kit/plan.mjs'
import {hash,UNITS} from './pattern.mjs'

// Height in metres of a grown tree, its summer colour, and what it does in the
// cold: `fall` is the colour before the leaves drop, null keeps them all year.
export const TREES={
  oak:{name:'栎树',tall:[9,15],leaf:'#66793f',fall:'#9c6538'},
  pine:{name:'松树',tall:[10,17],leaf:'#4f6d42',fall:null},
  cypress:{name:'柏树',tall:[8,14],leaf:'#486545',fall:null},
  fir:{name:'云杉',tall:[13,23],leaf:'#3f5d45',fall:null},
  birch:{name:'桦树',tall:[10,16],leaf:'#788b4c',fall:'#bd9a49'},
  poplar:{name:'杨树',tall:[13,22],leaf:'#6e8145',fall:'#bf9f48'},
  willow:{name:'柳树',tall:[7,12],leaf:'#82934a',fall:'#a99a50'},
  locust:{name:'槐树',tall:[9,15],leaf:'#5d7440',fall:'#a68f48'},
  fruit:{name:'杏树',tall:[4,7],leaf:'#6d8044',fall:'#a9673a',bloom:'#ecc3c4'},
  bamboo:{name:'竹丛',tall:[7,12],leaf:'#86a150',fall:null},
  camphor:{name:'樟树',tall:[11,18],leaf:'#577a3b',fall:null},
  jungle:{name:'雨林乔木',tall:[20,34],leaf:'#4b7338',fall:null},
  palm:{name:'棕榈',tall:[8,15],leaf:'#7b9447',fall:null},
  acacia:{name:'金合欢',tall:[6,11],leaf:'#8b954d',fall:null},
  olive:{name:'油橄榄',tall:[4,7],leaf:'#8f9a72',fall:null},
  eucalypt:{name:'桉树',tall:[13,25],leaf:'#7d9068',fall:null},
}
export const KINDS=Object.keys(TREES)
// Leafless forms stand in for every kind that sheds; the last two are what is
// left of a tree that was felled or burnt.
export const FORMS=['bare','bareTall','stump','snag']
export const CLUMPS=['clump','clumpFir']
// A tree of a few pixels: a tuft or a spire.
export const SPECKS=['tuft','spire']
export const speck=kind=>['fir','cypress','poplar'].includes(kind)?'spire':'tuft'
// The near model of each kind, then the plain one, then the forms.
export const MODELS=[...KINDS,...KINDS.map(k=>k+'~'),...FORMS,...FORMS.map(k=>k+'~'),...SPECKS,...CLUMPS]

const rgb=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)]
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),step=(a,b,v)=>{v=clamp((v-a)/(b-a),0,1);return v*v*(3-2*v)}
// Models are drawn with grey leaves of this brightness; the colour comes with
// each tree, so one model serves every season.
export const GREY=200
const COLOURS=Object.fromEntries(Object.entries(TREES).map(([k,t])=>[k,{leaf:rgb(t.leaf),fall:t.fall&&rgb(t.fall),bloom:t.bloom&&rgb(t.bloom)}]))

// Air over the year, roughly: mean and swing from latitude and height. `month`
// runs from 0 on the first of January to 12. The ground shader has the same.
export const warmth=(lat,h)=>27-.5*Math.max(0,Math.abs(lat)-15)-.006*Math.max(0,h)
export function air(lat,h,month){
  const a=(month-.9)/12*2*Math.PI+(lat<0?Math.PI:0)
  return {t:warmth(lat,h)-Math.min(20,.42*Math.abs(lat))*Math.cos(a),spring:Math.sin(a)>0}
}
export const AIR=`
vec2 air(float lat,float h,float month){
 float a=(month-.9)/12.*6.2831853+(lat<0.?3.14159265:0.);
 return vec2(27.-.5*max(0.,abs(lat)-15.)-.006*max(0.,h)-min(20.,.42*abs(lat))*cos(a),sin(a));
}`
export const SUMMER=6.6
// How a tree of this kind looks now: its colour, and whether it is bare. Each
// tree runs a little early or late.
export function dress(kind,lat,h,month,r){
  const c=COLOURS[kind],{t,spring}=air(lat,h,month),x=t+(r-.5)*3.4
  if(!c.fall)return {bare:false,tint:mix(c.leaf,[104,108,74],.3*step(4,-6,x))}
  if(x<(spring?5:5.5))return {bare:true,tint:c.leaf}
  if(spring){
    if(c.bloom&&x<11.5)return {bare:false,tint:c.bloom}
    return {bare:false,tint:mix([118,136,76],c.leaf,step(6,15,x))}
  }
  return {bare:false,tint:mix(c.fall,c.leaf,step(8.5,15.5,x+(r*7%1-.5)*3))}
}

// Which kinds grow at a spot, as a list of [kind, share].
const inside=(lng,lat,[a,b,c,d])=>lng>=a&&lng<=c&&lat>=b&&lat<=d
export function growth(lng,lat,h,forest,sand){
  const t=warmth(lat,h),asia=lng>88&&lng<150&&lat>-11
  if(inside(lng,lat,[112,-45,155,-10]))return [['eucalypt',8],['acacia',t>18?3:1]]
  const savanna=inside(lng,lat,[-19,-35,52,16])&&t>12
  if(savanna&&forest<=.72)return [['acacia',8],['palm',t>18?1:.2]]
  if(t<3)return [['fir',7],['birch',2],['pine',2]]
  if(t<8)return [['fir',3],['pine',4],['birch',3],['oak',3]]
  if(sand>.45&&t>16)return [['palm',4],['acacia',5]]
  if(inside(lng,lat,[-10,29,43,44.5])&&t>11)return [['olive',5],['pine',3],['cypress',3],['oak',3]]
  if(t<14.6)return asia?[['oak',7],['pine',4],['birch',1],['poplar',1],['cypress',1.5]]:[['oak',8],['birch',2],['pine',2]]
  if(t<20.5)return asia?[['camphor',5],['pine',4],['bamboo',4],['oak',2]]:[['oak',5],['pine',4],['camphor',1]]
  if(forest>.72)return asia?[['jungle',7],['palm',1],['bamboo',1.5]]:[['jungle',8],['palm',1.5]]
  return [['acacia',3],['palm',3],['camphor',3]]
}
// Those people plant round fields, lanes and houses, or that like the water.
export function planted(lng,lat,h,sand,place){
  const t=warmth(lat,h),asia=lng>70&&lng<150&&lat>0
  if(inside(lng,lat,[112,-45,155,-10]))return [['eucalypt',1]]
  if(inside(lng,lat,[-19,-35,52,16])&&t>12)return [['acacia',6],['palm',t>18?2:0]]
  if(t>20.5||sand>.45)return [['palm',3],['acacia',2],...asia?[['bamboo',2]]:[]]
  if(t<3)return [['birch',2],['fir',2]]
  if(inside(lng,lat,[-10,29,43,44.5])&&t>11)return [['olive',5],['cypress',3]]
  if(place==='water')return [['willow',7],['poplar',3]]
  if(!asia)return place==='home'?[['fruit',3],['oak',3]]:[['oak',3],['poplar',3],['willow',1]]
  if(t>14.6)return place==='home'?[['bamboo',4],['camphor',3],['fruit',3]]:[['camphor',2],['willow',3],['bamboo',2]]
  return place==='home'?[['locust',5],['fruit',4],['willow',1],['poplar',1]]:[['poplar',5],['willow',3],['locust',2]]
}
export function choose(list,r){
  let all=0;for(const p of list)all+=p[1]
  r*=all;for(const [k,w] of list)if((r-=w)<=0)return k
  return list.at(-1)[0]
}
// Woods grow in stands: neighbours are mostly of one kind.
export const standing=(x,y,r)=>r<.62?hash(Math.floor(x/420)+911,Math.floor(y/420)-377):(r-.62)/.38
export const degreesAt=(x,y)=>[(x/UNITS-.5)*360,Math.atan(Math.sinh(Math.PI*(1-2*y/UNITS)))*180/Math.PI]

// Models. Every one is built a metre-true tree of middling size, foot at zero.
const BARK={oak:[96,78,60],pine:[118,82,58],cypress:[112,88,68],fir:[92,74,60],birch:[214,208,194],poplar:[150,146,126],willow:[92,80,60],locust:[86,74,60],fruit:[88,66,54],camphor:[104,86,66],jungle:[134,120,100],palm:[134,112,82],acacia:[104,80,58],olive:[122,110,90],eucalypt:[190,178,156],bamboo:[142,158,84]}
const grey=k=>[GREY*k,GREY*k,GREY*k].map(v=>Math.min(255,v))
// A round limb from a to b, open at the ends.
function limb(b,a,c,r0,r1,n,col){
  const d=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],l=Math.hypot(...d)||1,z=d.map(v=>v/l),s=Math.abs(z[2])>.9?[1,0,0]:[0,0,1]
  let x=[s[1]*z[2]-s[2]*z[1],s[2]*z[0]-s[0]*z[2],s[0]*z[1]-s[1]*z[0]];const m=Math.hypot(...x);x=x.map(v=>v/m)
  const y=[z[1]*x[2]-z[2]*x[1],z[2]*x[0]-z[0]*x[2],z[0]*x[1]-z[1]*x[0]]
  const at=(p,r,i)=>{const t=i/n*6.2832,u=Math.cos(t)*r,v=Math.sin(t)*r;return p.map((q,k)=>q+x[k]*u+y[k]*v)}
  for(let i=0;i<n;i++)b.face([at(a,r0,i),at(a,r0,i+1),at(c,r1,i+1),at(c,r1,i)],col,MAT.wood,[[i,0],[i+1,0],[i+1,l],[i,l]])
}
// A lump of leaves. `flat` squashes it, `under` cuts off how far it hangs.
function lump(b,rand,[x,y,z],r,{flat=.82,seg=7,rows=3,rough=.3,light=1,open=false}={}){
  const rings=[]
  for(let i=1;i<=rows;i++){const t=i*Math.PI/(rows+1);rings.push(Array.from({length:seg},(_,j)=>{const a=(j+i*.5)*6.2832/seg,q=r*(1-rough/2+rand()*rough);return [x+Math.sin(t)*Math.cos(a)*q,y+Math.sin(t)*Math.sin(a)*q,z-Math.cos(t)*q*flat]}))}
  const shade=i=>grey(light*(.72+.32*i/rows)*(.92+rand()*.16))
  for(let j=0;j<seg;j++){
    const n=(j+1)%seg
    if(!open)b.face([rings[0][n],rings[0][j],[x,y,z-r*flat*.8]],grey(light*.6),MAT.leaf)
    for(let i=0;i+1<rows;i++)b.face([rings[i][j],rings[i][n],rings[i+1][n],rings[i+1][j]],shade(i+.7),MAT.leaf)
    b.face([rings.at(-1)[j],rings.at(-1)[n],[x,y,z+r*flat*.98]],shade(rows),MAT.leaf)
  }
}
// Loose sprays that break up the outline of a lump.
function sprays(b,rand,[x,y,z],r,n,size,{flat=.82,drop=0,light=1}={}){
  for(let k=0;k<n;k++){
    const a=rand()*6.2832,t=Math.acos(1-1.75*rand()),q=r*(.96+rand()*.16),p=[x+Math.sin(t)*Math.cos(a)*q,y+Math.sin(t)*Math.sin(a)*q,z+Math.cos(t)*q*flat],s=size*(.7+rand()*.6),w=rand()*6.2832
    const u=[Math.cos(w)*s,Math.sin(w)*s,(rand()-.4)*s],o=[Math.cos(a)*s*.9,Math.sin(a)*s*.9,(rand()*.7-drop)*s]
    b.face([p.map((v,i)=>v-u[i]*.5),p.map((v,i)=>v+u[i]*.5),p.map((v,i)=>v+o[i])],grey(light*(.82+.3*Math.max(0,Math.cos(t)))*(.9+rand()*.2)),MAT.leaf)
  }
}
const ring=(n,r,z,rand,rough=0,turn=0)=>Array.from({length:n},(_,j)=>{const a=(j+turn)*6.2832/n,q=r*(1-rough/2+rand()*rough);return [Math.cos(a)*q,Math.sin(a)*q,z+(rand()-.5)*rough]})
// Tiers of needles, each a ragged skirt.
function tiers(b,rand,list,n){
  list.forEach(([r,low,high,x=0,y=0],i)=>{
    const skirt=ring(n,r,low,rand,.42,i*.5).map(p=>[p[0]+x,p[1]+y,p[2]]),tip=[x,y,high]
    for(let j=0;j<n;j++){const k=(j+1)%n;b.face([skirt[j],skirt[k],tip],grey((.8+.24*i/list.length)*(.88+rand()*.22)),MAT.leaf);if(n>5)b.face([skirt[k],skirt[j],[x,y,low+.5]],grey(.56),MAT.leaf)}
  })
}
// Heights of the models; instances are scaled from these.
export const TALL={oak:11,pine:13,cypress:11,fir:17,birch:13,poplar:17,willow:9.5,locust:12,fruit:5.5,bamboo:9,camphor:14,jungle:27,palm:11,acacia:8,olive:5.4,eucalypt:18}
const BUILD={
  // Broad crowns differ in how high, wide and open they are.
  oak:(b,r,n)=>crown(b,r,n,'oak',{fork:3.4,trunk:.34,lumps:[[0,0,7.8,3.1],[2.1,.9,6.4,2.3],[-1.8,1.6,6.7,2.4],[-.7,-2.1,6.2,2.3],[1.3,-1.3,8.7,2]]}),
  locust:(b,r,n)=>crown(b,r,n,'locust',{fork:3.8,trunk:.42,lumps:[[0,0,9.3,2.8],[2.8,.5,7.4,2.5],[-2.6,1.2,7.7,2.6],[-.6,-2.8,7.2,2.4],[.7,2.8,7.5,2.3],[1.5,-1.2,9.4,2]]}),
  camphor:(b,r,n)=>crown(b,r,n,'camphor',{fork:3.6,trunk:.48,lumps:[[0,0,10.6,3.5],[3,.8,8.4,3],[-2.8,1.6,8.7,3],[-.8,-3,8.2,2.9],[.9,3,8.6,2.7]]}),
  birch:(b,r,n)=>crown(b,r,n,'birch',{fork:4.6,trunk:.2,flat:1.15,lumps:[[0,0,9,2],[.8,.5,6.6,1.7],[-.8,-.5,7.3,1.7],[.1,0,11.2,1.4]]}),
  fruit:(b,r,n)=>crown(b,r,n,'fruit',{fork:1.3,trunk:.17,lumps:[[0,0,3.9,1.5],[1.2,.3,3.1,1.2],[-1,.8,3.3,1.2],[-.2,-1.2,3.1,1.2]]}),
  olive:(b,r,n)=>crown(b,r,n,'olive',{fork:1.2,trunk:.36,lumps:[[.2,0,3.7,1.6],[1.3,.6,3,1.3],[-1.3,.3,3.2,1.4],[0,-1.3,2.9,1.2]]}),
  jungle:(b,r,n)=>crown(b,r,n,'jungle',{fork:17,trunk:.62,flat:.6,lumps:[[0,0,24,4.8],[4,1.2,22,3.7],[-3.6,2.2,22.6,3.8],[-.9,-4,21.8,3.6]]}),
  eucalypt:(b,r,n)=>crown(b,r,n,'eucalypt',{fork:8,trunk:.36,flat:.62,lumps:[[.4,0,16.4,2.4],[2.4,.7,13.4,2],[-2.1,1.4,14,2.1],[-.5,-2.2,12.2,1.9]]}),
  acacia:(b,r,n)=>crown(b,r,n,'acacia',{fork:2.6,trunk:.26,flat:.24,lumps:[[0,0,7.4,3.2],[2.7,.8,6.8,2.4],[-2.5,1.3,7,2.5],[-.4,-2.6,6.6,2.3]]}),
  poplar(b,r,near){
    limb(b,[0,0,0],[0,0,14],.3,.06,near?6:3,BARK.poplar)
    const rows=near?[[1.1,3.4],[1.75,6],[1.7,9.2],[1.25,12.6],[.6,15.6]]:[[1.2,3.4],[1.75,8],[1,13.4]],n=near?8:5
    column(b,r,rows,n,17,near?70:0,.75)
  },
  cypress(b,r,near){
    limb(b,[0,0,0],[0,0,8],.3,.08,near?6:3,BARK.cypress)
    column(b,r,near?[[.95,1.5],[1.6,3],[1.55,5.4],[1.1,8],[.5,10]]:[[1.1,1.5],[1.6,4],[.9,8.4]],near?8:5,11.2,near?60:0,.6)
  },
  fir(b,r,near){
    limb(b,[0,0,0],[0,0,12],.3,.08,near?6:3,BARK.fir)
    tiers(b,r,near?[[3.1,1.7,6],[2.75,3.9,8.4],[2.35,6.1,10.8],[1.95,8.4,12.9],[1.5,10.6,14.9],[1,12.8,17]]:[[3,1.8,8],[2.2,6,12.8],[1.3,11,17]],near?9:5)
  },
  pine(b,r,near){
    // An old mountain pine: a leaning bole and flat plates of needles.
    limb(b,[0,0,0],[.35,.1,6],.3,.22,near?6:3,BARK.pine);limb(b,[.35,.1,6],[.1,.3,11.4],.22,.07,near?5:3,BARK.pine)
    const plates=[[.1,.3,11.7,2.1],[1.9,.5,9.8,1.9],[-1.6,1,9,2],[.5,-1.8,8.1,1.9],[-1.2,-.9,6.6,1.7],[1.8,1.5,7.1,1.6]]
    for(const [x,y,z,s] of near?plates:plates.slice(0,3)){if(near)limb(b,[.25,.15,z-1],[x*.8,y*.8,z-.2],.1,.05,3,BARK.pine);lump(b,r,[x,y,z],near?s:s*1.35,{flat:.42,seg:near?8:5,rows:near?3:2,rough:.4});if(near)sprays(b,r,[x,y,z],s,16,.75,{flat:.42})}
  },
  willow(b,r,near){
    limb(b,[0,0,0],[.2,0,3.4],.36,.26,near?6:3,BARK.willow)
    if(!near){lump(b,r,[1,.4,5.7],2.2,{flat:1.15,seg:5,rows:2,rough:.5,light:.95});lump(b,r,[-1.1,-.3,6.1],2.1,{flat:1.2,seg:5,rows:2,rough:.5});return}
    for(const [x,y] of [[1.6,.6],[-1.3,1.2],[-.2,-1.6]])limb(b,[.2,0,3.3],[x,y,6.4],.18,.06,4,BARK.willow)
    for(const [x,y,z,s] of [[0,0,7.4,2],[1.6,.6,6.8,1.6],[-1.4,1.2,6.9,1.6],[-.2,-1.7,6.7,1.6]])lump(b,r,[x,y,z],s,{flat:.75})
    // Curtains of twigs.
    for(let k=0;k<74;k++){const a=k*2.39996,q=1.5+r()*2,x=Math.cos(a)*q,y=Math.sin(a)*q,z=7.7-q*.42,l=2.2+r()*2.8,w=.2+r()*.2,s=Math.sin(a),c=Math.cos(a),o=.35+r()*.3;b.face([[x-s*w,y+c*w,z],[x+s*w,y-c*w,z],[x+c*o+s*w*.5,y+s*o-c*w*.5,z-l],[x+c*o-s*w*.5,y+s*o+c*w*.5,z-l]],grey(.86+r()*.26),MAT.leaf)}
  },
  bamboo(b,r,near){
    const n=near?19:5
    for(let k=0;k<n;k++){
      const a=k*2.4,q=Math.sqrt(k/n)*1.9,x=Math.cos(a)*q,y=Math.sin(a)*q,h=6.6+r()*2.6,o=.5+r()*.9,t=[x+Math.cos(a)*o,y+Math.sin(a)*o,h]
      limb(b,[x,y,0],t,near?.06:.12,.03,3,BARK.bamboo)
      if(near)for(let i=0;i<9;i++){const z=h*(.42+.58*r()),f=z/h,p=[x+Math.cos(a)*o*f,y+Math.sin(a)*o*f,z],w=r()*6.28,l=.8+r()*.8;b.face([p,[p[0]+Math.cos(w)*l,p[1]+Math.sin(w)*l,z-.1+r()*.3],[p[0]+Math.cos(w+.55)*l*.8,p[1]+Math.sin(w+.55)*l*.8,z-.75]],grey(.8+r()*.34),MAT.leaf)}
      else lump(b,r,[t[0],t[1],h*.72],1.5,{flat:1.5,seg:5,rows:2})
    }
  },
  palm(b,r,near){
    limb(b,[0,0,0],[.5,.2,5.4],.24,.18,near?6:3,BARK.palm);limb(b,[.5,.2,5.4],[.7,.3,9.6],.18,.15,near?6:3,BARK.palm)
    const n=near?17:8
    for(let k=0;k<n;k++){
      const a=k*2.4,up=(k%3-.4)*.75,l=3+r()*.8,c=Math.cos(a),s=Math.sin(a),w=near?.42:.7,p=[[0,0],[l*.5,up+.55],[l,up-.9]].map(([q,z])=>[.7+c*q,.3+s*q,9.6+z]),g=grey(.82+r()*.3)
      for(let i=0;i<2;i++){const x=i?w*.9:.1,y=i?.05:w*.9;b.face([[p[i][0]-s*x,p[i][1]+c*x,p[i][2]-.12],[p[i][0]+s*x,p[i][1]-c*x,p[i][2]-.12],[p[i+1][0]+s*y,p[i+1][1]-c*y,p[i+1][2]],[p[i+1][0]-s*y,p[i+1][1]+c*y,p[i+1][2]]],g,MAT.leaf)}
    }
  },
  bare:(b,r,n)=>branches(b,r,[96,82,68],10,.3,3.2,3.6,n),
  bareTall:(b,r,n)=>branches(b,r,[128,118,102],15,.26,4.4,1.9,n),
  stump(b,r){
    limb(b,[0,0,0],[0,0,.55],.42,.34,7,[92,72,54])
    const top=ring(7,.34,.55,r,0);for(let i=1;i<6;i++)b.face([top[0],top[i],top[i+1]],[196,164,116],MAT.wood,[[0,0],[.3,0],[.3,.3]])
    for(let k=0;k<3;k++){const a=k*2.1+.4;limb(b,[Math.cos(a)*.9,Math.sin(a)*.9,.1],[Math.cos(a+.5)*2,Math.sin(a+.5)*2,.16],.09,.05,3,[112,90,64])}
  },
  snag:(b,r,n)=>branches(b,r,[42,36,32],7,.28,2.6,1.3,n,true),
}
// A tall crown closed in rows round the trunk.
function column(b,rand,rows,n,top,loose,size){
  const rings=rows.map(([r,z],i)=>ring(n,r,z,rand,.34,i*.5))
  for(let i=0;i<rings.length;i++)for(let j=0;j<n;j++){
    const k=(j+1)%n,g=grey((.74+.34*i/rings.length)*(.88+rand()*.22))
    if(!i)b.face([rings[0][k],rings[0][j],[0,0,rows[0][1]+.4]],grey(.58),MAT.leaf)
    if(i+1<rings.length)b.face([rings[i][j],rings[i][k],rings[i+1][k],rings[i+1][j]],g,MAT.leaf);else b.face([rings[i][j],rings[i][k],[0,0,top]],g,MAT.leaf)
  }
  for(let k=0;k<loose;k++){
    const t=rand(),i=Math.min(rows.length-2,Math.floor(t*(rows.length-1))),f=t*(rows.length-1)-i,r=rows[i][0]*(1-f)+rows[i+1][0]*f,z=rows[i][1]*(1-f)+rows[i+1][1]*f,a=rand()*6.2832,c=Math.cos(a),s=Math.sin(a),q=r*.94
    b.face([[c*q-s*.28,s*q+c*.28,z],[c*q+s*.28,s*q-c*.28,z],[c*(q+.3),s*(q+.3),z+size*(.8+rand())]],grey(.84+rand()*.3),MAT.leaf)
  }
}
function crown(b,rand,near,kind,{fork,trunk,lumps,flat=.82}){
  const bark=BARK[kind]
  limb(b,[0,0,0],[.1,0,fork],trunk*1.15,trunk*.78,near?7:3,bark)
  if(!near){
    // Three uneven lumps, set apart, take the room of all the others.
    const top=lumps[0],side=lumps[1],back=lumps[2],z=(side[2]+back[2])/2
    limb(b,[.1,0,fork],[0,0,z],trunk*.7,trunk*.4,3,bark)
    lump(b,rand,[side[0]*.75,side[1]-.5,side[2]-.2],side[3]*1.12,{flat,seg:5,rows:2,rough:.5,light:.94})
    lump(b,rand,[back[0]*.75,back[1]*.7,back[2]-.3],back[3]*1.12,{flat,seg:5,rows:2,rough:.5,light:.88})
    lump(b,rand,[top[0],top[1]-.4,top[2]+.4],top[3]*.86,{flat,seg:5,rows:2,rough:.45,light:1.03});return
  }
  for(const [x,y,z,r] of lumps){
    limb(b,[.1,0,fork-.2],[x*.75,y*.75,z-r*.25],trunk*.5,trunk*.16,4,bark)
    lump(b,rand,[x,y,z],r,{flat,light:.93+.1*(z-lumps[1][2])/4});sprays(b,rand,[x,y,z],r,Math.round(15+r*4),.5+r*.16,{flat})
  }
}
// A trunk that forks and forks again, without leaves.
function branches(b,rand,col,tall,thick,fork,wide,near,broken=false){
  const grow=(p,dir,l,r,deep)=>{
    const q=p.map((v,i)=>v+dir[i]*l);limb(b,p,q,r,r*.62,deep>2&&near?6:3,col.map(c=>c*(.9+rand()*.2)))
    if(!deep||!near&&deep<2||broken&&rand()<.42)return
    const n=deep>2?4:3;for(let k=0;k<n;k++){const a=k/n*6.2832+rand()*1.3,s=wide/tall*(1.1+rand()*.9),d=[dir[0]*.6+Math.cos(a)*s,dir[1]*.6+Math.sin(a)*s,.72+rand()*.4],m=Math.hypot(...d);grow(q,d.map(v=>v/m),l*(deep>2?.72:.68),r*.56,deep-1)}
  }
  grow([0,0,0],[.02,.01,1],fork,thick,3)
}
export const TALL_FORM={bare:7.7,bareTall:11.1,stump:1,snag:6.5}
export function model(name){
  const near=!name.endsWith('~'),kind=near?name:name.slice(0,-1),b=new Builder(),rand=stream([...kind].reduce((n,c)=>n*31+c.charCodeAt(0),near?7:8)>>>0)
  if(SPECKS.includes(kind)){
    // Ten metres tall, to be scaled.
    const cone=(x,y,n,r0,z0,r1,z1,top,shade)=>{
      const at=(r,z,turn)=>ring(n,r,z,rand,.3,turn).map(p=>[p[0]+x,p[1]+y,p[2]]),low=at(r0,z0,0),mid=at(r1,z1,.5)
      for(let j=0;j<n;j++){const k=(j+1)%n;b.face([low[j],low[k],mid[k],mid[j]],grey(shade*(.66+rand()*.14)),MAT.leaf);b.face([mid[j],mid[k],[x,y,top]],grey(shade*(.88+rand()*.16)),MAT.leaf)}
    }
    if(kind==='spire')cone(0,0,5,1.5,1.4,1.1,5,10,1)
    else{
      for(const [x,y] of [[.2,.2]])b.face([[-x,-y,0],[x,y,0],[x*.7,y*.7,4.6],[-x*.7,-y*.7,4.6]],[86,72,56],MAT.wood)
      cone(.7,.5,5,1.9,4.7,2.3,7.4,10,1);cone(-1.4,-.8,3,1.3,3.7,1.8,5.8,8.2,.9)
    }
  }else if(CLUMPS.includes(kind))woods(b,rand,kind==='clumpFir');else BUILD[kind](b,rand,near)
  return b.done()
}
// Sixty metres of closed wood, for the far slopes.
function woods(b,rand,fir){
  for(let k=0;k<11;k++){
    const a=k*2.4,q=Math.sqrt((k+.4)/11)*37,x=Math.cos(a)*q,y=Math.sin(a)*q
    if(fir)tiers(b,rand,[[5.5,1,14+rand()*6,x,y]],5)
    else lump(b,rand,[x,y,4.6+rand()*2.4],7+rand()*2.4,{flat:.72,seg:5,rows:2,rough:.4,open:true})
  }
}
// Named trees are each built on their own: girth, height, spread and habit in
// metres, with a seed, so that no two are alike.
export function veteran({habit,tall,spread,girth,seed}){
  const b=new Builder(),rand=stream(seed),r=girth/6.2832,fork=tall*({fir:.4,cypress:.24,pine:.42}[habit]??.22),kind=BARK[habit]?habit:'oak',bark=BARK[kind]
  // The foot spreads into roots, the bole is ribbed and leans a little.
  for(let k=0;k<7;k++){const a=k/7*6.2832+rand()*.4,l=r*(1.5+rand()*.7);limb(b,[Math.cos(a)*l,Math.sin(a)*l,-.3],[Math.cos(a)*r*.55,Math.sin(a)*r*.55,r*1.5+rand()],r*.2,r*.34,5,bark.map(c=>c*(.86+rand()*.22)))}
  const lean=[(rand()-.5)*r,(rand()-.5)*r]
  limb(b,[0,0,-.3],[lean[0],lean[1],fork],r,r*.72,11,bark)
  if(habit==='fir'){
    limb(b,[lean[0],lean[1],fork],[0,0,tall*.94],r*.72,r*.14,9,bark)
    for(let k=0;k<15;k++){const t=k/14,z=fork+(tall-fork)*t*.9,a=k*2.4,q=spread/2*(1-t*.72)*(.45+rand()*.25),p=[Math.cos(a)*q,Math.sin(a)*q,z],s=spread*.2*(1-t*.4);limb(b,[0,0,z-s*.4],p,r*.16*(1-t*.5),.06,4,bark);lump(b,rand,p,s,{flat:.62,rough:.42});sprays(b,rand,p,s,22,s*.34,{flat:.62})}
    lump(b,rand,[0,0,tall-spread*.14],spread*.17,{flat:.9});return b.done()
  }
  const limbs=habit==='cypress'?9:11
  for(let k=0;k<limbs;k++){
    const a=k*2.4+rand()*.5,t=habit==='cypress'?.2+k/limbs*.78:.42+rand()*.5,z=fork+(tall-fork)*t,q=spread/2*(habit==='cypress'?(1-t*.55)*.56:habit==='acacia'?.7:.36+.36*(1-Math.abs(t-.55)))*(.8+rand()*.3),p=[lean[0]+Math.cos(a)*q,lean[1]+Math.sin(a)*q,z],m=[lean[0]+Math.cos(a)*q*.5,lean[1]+Math.sin(a)*q*.5,fork+(z-fork)*.62],s=spread*(habit==='cypress'?.13:.17)*(.85+rand()*.35)
    limb(b,[lean[0]*.9,lean[1]*.9,fork*.92],m,r*.34,r*.2,6,bark);limb(b,m,p,r*.2,.07,4,bark)
    const flat=habit==='pine'||habit==='acacia'?.36:.72
    // Old cypresses carry some dead wood.
    if(habit==='cypress'&&rand()<.2){limb(b,p,[p[0]*1.25,p[1]*1.25,z+s],.09,.03,3,[166,152,132]);continue}
    lump(b,rand,p,s,{flat,rough:.4});sprays(b,rand,p,s,26,Math.min(1.5,s*.36),{flat})
  }
  lump(b,rand,[lean[0],lean[1],tall-spread*.1],spread*.17,{flat:habit==='pine'?.4:.75});sprays(b,rand,[lean[0],lean[1],tall-spread*.1],spread*.17,26,.9)
  return b.done()
}
