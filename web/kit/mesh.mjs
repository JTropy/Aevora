// Procedural buildings in metres. Every vertex carries the index of its lot,
// so the renderer can burn, empty or hide one house without a new mesh.
import {X,Y,GATES,stream} from './plan.mjs'
export const MAT={wall:0,front:1,roof:2,wood:3,stone:4,leaf:5,floor:6,cloth:7,dark:8,skin:9,plate:10,steel:11,shade:12,rock:13}
export const NONE=65535
export const STRIDE=32

const rgb=h=>[parseInt(h.slice(1,3),16),parseInt(h.slice(3,5),16),parseInt(h.slice(5,7),16)]
const TILE=['#5b6264','#666b69','#525b60','#6f7069'].map(rgb),THATCH=['#a88a57','#96794a','#b2965f'].map(rgb)
const GREEN=rgb('#3f6f5c'),GOLD=rgb('#a5813c'),PLASTER=['#d9cba9','#cdbb95','#e0d5b8','#c2ab82'].map(rgb),MUD=['#b0915f','#a88a5b'].map(rgb)
const RED=rgb('#8a3a28'),TIMBER=rgb('#6b4631'),STONE=rgb('#a59c86'),BRICK=rgb('#8b877b'),EARTH=rgb('#b79a6d'),DARK=rgb('#2b2520')
export const COLOR={TILE,THATCH,GREEN,GOLD,PLASTER,MUD,RED,TIMBER,STONE,BRICK,EARTH,DARK}
const LEAVES=['#5f7f3a','#71893f','#4f7340','#86964a','#66823c'].map(rgb),WILLOW=rgb('#8ea34d'),BLOSSOM=rgb('#d8a3a0')
const YARD=['#b9a47c','#b09a72','#c0ac86'].map(rgb)
const CLOTH=['#a8452f','#c98a35','#3f6670','#d6c79d','#6d5a80'].map(rgb)

export class Builder{
  constructor(){this.size=1<<14;this.n=0;this.index=[];this.lot=NONE;this.grow()}
  grow(){
    const next=new ArrayBuffer(this.size*STRIDE)
    if(this.buf)new Uint8Array(next).set(new Uint8Array(this.buf))
    this.buf=next;this.f=new Float32Array(next);this.b=new Int8Array(next);this.c=new Uint8Array(next);this.u=new Uint32Array(next)
  }
  vertex(p,uv,nor,col,mat){
    if(this.n===this.size){this.size*=2;this.grow()}
    const o=this.n*8,q=o*4
    this.f[o]=p[0];this.f[o+1]=p[1];this.f[o+2]=p[2];this.f[o+3]=uv[0];this.f[o+4]=uv[1]
    this.b[q+20]=nor[0]*127;this.b[q+21]=nor[1]*127;this.b[q+22]=nor[2]*127
    this.c[q+24]=col[0];this.c[q+25]=col[1];this.c[q+26]=col[2];this.c[q+27]=mat
    this.u[o+7]=this.pin?this.pin(p):this.lot
    return this.n++
  }
  // Points run counter-clockwise from outside. Three points make a triangle.
  face(points,col,mat,uvs){
    const [a,b,c]=points,u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]]
    let n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]]
    const l=Math.hypot(...n)||1
    n=n.map(x=>x/l)
    const at=points.map((p,i)=>this.vertex(p,uvs?uvs[i]:[0,0],n,col,mat))
    this.index.push(at[0],at[1],at[2])
    if(at.length>3)this.index.push(at[0],at[2],at[3])
  }
  done(){return {vertices:new Uint8Array(this.buf,0,this.n*STRIDE).slice(),indices:new Uint32Array(this.index),count:this.index.length}}
}

// Local frame: u runs along the street, v away from it, the front faces -v.
function frame(cx,cy,face='s'){
  const put={s:(u,v)=>[cx+u,cy+v],n:(u,v)=>[cx-u,cy-v],e:(u,v)=>[cx-v,cy+u],w:(u,v)=>[cx+v,cy-u]}[face]
  return (u,v,z)=>[...put(u,v),z]
}
export function box(b,T,u,v,z,w,d,h,col,mat=MAT.wall,front=mat,top=col){
  const a=u-w/2,c=u+w/2,e=v-d/2,f=v+d/2,t=z+h
  b.face([T(a,e,z),T(c,e,z),T(c,e,t),T(a,e,t)],col,front,[[0,0],[w,0],[w,h],[0,h]])
  b.face([T(c,f,z),T(a,f,z),T(a,f,t),T(c,f,t)],col,mat,[[0,0],[w,0],[w,h],[0,h]])
  b.face([T(c,e,z),T(c,f,z),T(c,f,t),T(c,e,t)],col,mat,[[0,0],[d,0],[d,h],[0,h]])
  b.face([T(a,f,z),T(a,e,z),T(a,e,t),T(a,f,t)],col,mat,[[0,0],[d,0],[d,h],[0,h]])
  b.face([T(a,e,t),T(c,e,t),T(c,f,t),T(a,f,t)],top,mat===MAT.leaf?MAT.leaf:mat===MAT.cloth?mat:MAT.stone,[[a,e],[c,e],[c,f],[a,f]])
}
// Two slopes with a slightly hollow profile, gable ends and a tiled ridge.
export function gable(b,T,u,v,z,w,d,rise,col,wall,over=.7){
  const l=w/2+over*.7,e=d/2+over,m=d*.23
  const profile=[[e,z-.28],[m,z+rise*.42],[0,z+rise]]
  const run=Math.hypot(e-m,rise*.42+.28),all=run+Math.hypot(m,rise*.58)
  for(const s of [-1,1])for(let i=0;i<2;i++){
    const [v0,z0]=profile[i],[v1,z1]=profile[i+1],p=[T(u-l*s*-1,v+v0*s,z0),T(u-l*s,v+v0*s,z0),T(u-l*s,v+v1*s,z1),T(u+l*s,v+v1*s,z1)]
    const a=i?run:0,c=i?all:run
    b.face(s<0?[T(u-l,v-v0,z0),T(u+l,v-v0,z0),T(u+l,v-v1,z1),T(u-l,v-v1,z1)]:p,col,MAT.roof,[[0,a],[2*l,a],[2*l,c],[0,c]])
  }
  for(const s of [-1,1]){
    const x=u+s*w/2,g=[T(x,v-s*d/2,z),T(x,v+s*d/2,z),T(x,v,z+rise*.93)]
    b.face(g,wall,MAT.wall,[[0,0],[d,0],[d/2,rise]])
  }
  if(col!==THATCH[0]&&col!==THATCH[1]&&col!==THATCH[2])box(b,T,u,v,z+rise-.12,2*l,.42,.42,col.map(c=>c*.72),MAT.roof)
}
export function house(b,T,u,v,w,d,h,rise,roof,wall,front=true){
  box(b,T,u,v,0,w,d,h,wall,MAT.wall,front?MAT.front:MAT.wall)
  gable(b,T,u,v,h,w,d,rise,roof,wall)
}
// Hip-and-gable hall on a stone platform.
export function hall(b,T,u,v,z,w,d,h,roof,base=1.2){
  if(base){
    box(b,T,u,v,z,w+4,d+4,base,STONE,MAT.stone)
    for(let i=0;i<3;i++)box(b,T,u,v-d/2-2.3-i*.6,z,w*.26,.6,base*(1-(i+.5)/3.5),STONE,MAT.stone)
  }
  z+=base
  box(b,T,u,v,z,w,d,h,RED,MAT.wood,MAT.front)
  const o=2.3,a=w/2+o,c=d/2+o,p=w/2-d*.16,q=d*.27,e=z+h-.35,m=z+h+d*.15,lift=.75
  const E=[T(u-a,v-c,e+lift),T(u+a,v-c,e+lift),T(u+a,v+c,e+lift),T(u-a,v+c,e+lift)]
  const I=[T(u-p,v-q,m),T(u+p,v-q,m),T(u+p,v+q,m),T(u-p,v+q,m)]
  const mid=[T(u,v-c,e),T(u+a,v,e),T(u,v+c,e),T(u-a,v,e)],len=[a,c,a,c]
  for(let i=0;i<4;i++){
    const j=(i+1)%4,inner=I[i].map((x,k)=>(x+I[j][k])/2),s=c-q
    b.face([E[i],mid[i],inner,I[i]],roof,MAT.roof,[[0,0],[len[i],0],[len[i],s],[a-p,s]])
    b.face([mid[i],E[j],I[j],inner],roof,MAT.roof,[[0,0],[len[i],0],[len[i]-a+p,s],[0,s]])
  }
  gable(b,T,u,v,m,2*p-.4,2*q,d*.2,roof,PLASTER[2],.35)
  return m+d*.2
}
function tree(b,rand,x,y,size=1,col=LEAVES[Math.floor(rand()*LEAVES.length)]){
  const T=frame(x,y),h=(2.2+rand()*1.2)*size
  box(b,T,0,0,0,.35*size,.35*size,h+1,TIMBER,MAT.wood)
  const lumps=2+Math.floor(rand()*2)
  for(let k=0;k<lumps;k++){
    const r=(1.5+rand()*.9)*size,cx=k?(rand()-.5)*2.1*size:0,cy=k?(rand()-.5)*2.1*size:0,cz=h+r*.55+(k?rand()*1.2:.5)*size
    const tint=col.map(c=>Math.min(255,c*(.86+rand()*.26))),rings=[]
    for(let i=1;i<4;i++)rings.push(Array.from({length:7},(_,j)=>{
      const t=i*Math.PI/4,a=(j+i*.5)*2*Math.PI/7,q=r*(.84+rand()*.32)
      return T(cx+Math.sin(t)*Math.cos(a)*q,cy+Math.sin(t)*Math.sin(a)*q,cz-Math.cos(t)*q*.85)
    }))
    const top=T(cx,cy,cz+r*.86)
    for(let j=0;j<7;j++){
      const n=(j+1)%7
      for(let i=0;i<2;i++)b.face([rings[i][j],rings[i][n],rings[i+1][n],rings[i+1][j]],tint,MAT.leaf)
      b.face([rings[2][j],rings[2][n],top],tint,MAT.leaf)
    }
  }
}
function floor(b,l,col,z=.07){
  const T=frame(l.x,l.y)
  b.face([T(-l.ex,-l.ey,z),T(l.ex,-l.ey,z),T(l.ex,l.ey,z),T(-l.ex,l.ey,z)],col,MAT.floor,[[-l.ex,-l.ey],[l.ex,-l.ey],[l.ex,l.ey],[-l.ex,l.ey]])
}
function fence(b,T,w,d,col,gate=2.2,h=2){
  const t=.32
  box(b,T,0,d/2-t/2,0,w,t,h,col)
  for(const s of [-1,1]){
    box(b,T,s*(w/2-t/2),0,0,t,d,h,col)
    box(b,T,s*(w/4+gate/4),-d/2+t/2,0,w/2-gate/2,t,h,col)
  }
}

const pickOf=rand=>list=>list[Math.floor(rand()*list.length)]
function home(b,l){
  const rand=stream(l.seed),pick=pickOf(rand),T=frame(l.x,l.y,l.face),{w,d,rich}=l
  const thatch=rich===0&&rand()<.55,wall=rich?pick(PLASTER):pick(MUD)
  const roof=()=>thatch?pick(THATCH):pick(TILE)
  floor(b,l,pick(YARD))
  fence(b,T,w,d,wall.map(c=>c*.9))
  const deep=[5,6,7][rich]
  house(b,T,0,d/2-deep/2-.7,w-1.5,deep,[2.7,3.1,3.7][rich],[2,2.3,2.8][rich],roof(),wall)
  const left=d-deep-2.4
  if(w>9.5&&left>8)for(const s of [-1,1]){
    if(rand()>[.45,.72,.9][rich])continue
    const wing=frame(...T(s*(w/2-2.35),-1.2-rand(),0).slice(0,2),{s:s<0?'e':'w',n:s<0?'w':'e',e:s<0?'n':'s',w:s<0?'s':'n'}[l.face])
    house(b,wing,0,0,Math.min(left-3.8,5+rand()*3.5),3.5,2.5,1.5,roof(),wall)
  }
  if(rich>0&&rand()<.5+rich*.2)house(b,T,0,-d/2+2,w-1.3,3,2.6,1.4,roof(),wall)
  if(rand()<[.22,.34,.6][rich])tree(b,rand,...T((rand()-.5)*w*.3,-d*.1,0).slice(0,2),.8+rand()*.3,rand()<.12?BLOSSOM:undefined)
}
function shop(b,l){
  const rand=stream(l.seed),pick=pickOf(rand),T=frame(l.x,l.y,l.face),{w,d}=l
  const wall=pick(PLASTER),roof=pick(TILE),front=Math.min(9,d*.42),v=-d/2+front/2+1.1
  floor(b,l,pick(YARD))
  const tall=rand()<.36
  house(b,T,0,v,w-.4,front,3.4,tall?1:2.3,roof,TIMBER)
  if(tall)house(b,T,0,v+.3,w-1.6,front-1.8,6.5,2.2,pick(TILE),wall)
  const cloth=pick(CLOTH),a=(w-1.6)/2,e=-d/2+1.1
  b.face([T(-a,e-1.9,2.35),T(a,e-1.9,2.35),T(a,e,3),T(-a,e,3)],cloth,MAT.cloth,[[0,0],[2*a,0],[2*a,2],[0,2]])
  if(rand()<.55){
    box(b,T,a,e-1.2,0,.16,.16,5.2,TIMBER,MAT.wood)
    box(b,T,a-.55,e-1.2,3,.95,.06,2,pick(CLOTH),MAT.cloth)
  }
  if(d-front>9)house(b,T,0,d/2-3.3,w-1.4,5,2.9,2,pick(TILE),wall)
}
function granary(b,l){
  const rand=stream(l.seed),T=frame(l.x,l.y,l.face),{w,d}=l
  floor(b,l,YARD[2]);fence(b,T,w,d,MUD[0],3.4,2.4)
  const cols=Math.max(1,Math.floor((w-3)/14)),rows=Math.max(1,Math.floor((d-5)/15))
  const cw=(w-3)/cols,rd=(d-5)/rows
  for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
    const u=(i-(cols-1)/2)*cw,v=(j-(rows-1)/2)*rd+1.3,ww=Math.min(12.5,cw-2),dd=Math.min(8.5,rd-4)
    box(b,T,u,v,0,ww+.8,dd+.8,.9,STONE,MAT.stone)
    box(b,T,u,v,.9,ww,dd,4.2,PLASTER[0],MAT.wall)
    gable(b,T,u,v,5.1,ww,dd,2.8,TILE[0],PLASTER[0])
    for(const s of [-1,1])box(b,T,u+s*ww*.22,v,7.4,1.4,1.4,1.1,TIMBER,MAT.wood)
    box(b,T,u,v-dd/2-.1,1,1.8,.2,2.5,TIMBER,MAT.wood)
  }
  if(w>40)for(let k=0;k<5;k++)tree(b,rand,...T((k-2)*w*.2,-d/2-3,0).slice(0,2),.9)
}
function market(b,l){
  const rand=stream(l.seed),pick=pickOf(rand),T=frame(l.x,l.y,l.face),{w,d}=l
  floor(b,l,rgb('#c3aa7c'))
  const nx=Math.max(2,Math.floor(w/8.5)),ny=Math.max(2,Math.floor(d/8.5))
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
    if(w>50&&(i===Math.floor(nx/2)&&j>0)||rand()<.08)continue
    const u=(i-(nx-1)/2)*w/nx,v=(j-(ny-1)/2)*d/ny,a=2.5+rand()*.6,c=1.7,col=pick(CLOTH)
    for(const s of [-1,1])for(const t of [-1,1])box(b,T,u+s*a*.9,v+t*c*.9,0,.14,.14,2.5,TIMBER,MAT.wood)
    b.face([T(u-a,v-c,2.3),T(u+a,v-c,2.3),T(u+a,v,3.2),T(u-a,v,3.2)],col,MAT.cloth,[[0,0],[2*a,0],[2*a,2],[0,2]])
    b.face([T(u+a,v+c,2.3),T(u-a,v+c,2.3),T(u-a,v,3.2),T(u+a,v,3.2)],col,MAT.cloth,[[0,0],[2*a,0],[2*a,2],[0,2]])
    box(b,T,u,v+.3,0,a*1.5,1.1,.9,TIMBER,MAT.wood,MAT.wood,pick([GOLD,EARTH,LEAVES[1],RED]))
    if(rand()<.5)box(b,T,u-a*.8,v-1.8,0,1,.8,.8,EARTH,MAT.cloth)
  }
}
function tower(b,l){
  const T=frame(l.x,l.y,l.face)
  floor(b,l,YARD[1])
  box(b,T,0,0,0,6.4,6.4,3.4,BRICK,MAT.stone)
  for(const s of [-1,1])for(const t of [-1,1])box(b,T,s*2.2,t*2.2,3.4,.45,.45,10,RED,MAT.wood)
  for(const z of [6.6,9.8])box(b,T,0,0,z,4.9,4.9,.25,TIMBER,MAT.wood)
  box(b,T,0,0,13.2,6.2,6.2,.35,TIMBER,MAT.wood)
  box(b,T,0,0,13.5,3.6,3.6,2.3,RED,MAT.wood,MAT.front)
  gable(b,T,0,0,15.8,4.6,4.6,2.2,GREEN,RED)
}
function yamen(b,l){
  const rand=stream(l.seed),T=frame(l.x,l.y),{w,d}=l
  floor(b,l,rgb('#c0ad88'));fence(b,T,w,d,rgb('#a85c40'),16,3.6)
  hall(b,T,0,-d/2+6,0,30,10,5,TILE[2],1)
  b.face([T(-5,-d/2+14,.12),T(5,-d/2+14,.12),T(5,d/2-24,.12),T(-5,d/2-24,.12)],STONE,MAT.stone,[[0,0],[10,0],[10,170],[0,170]])
  hall(b,T,0,-26,0,44,18,7,GREEN,2)
  hall(b,T,0,26,0,36,15,6,GREEN,1.6)
  hall(b,T,0,68,0,32,14,6,TILE[1],1.2)
  for(const s of [-1,1]){
    for(let j=0;j<5;j++)house(b,frame(...T(s*37,-72+j*32,0).slice(0,2),s<0?'e':'w'),0,0,24,7,3.6,2.4,TILE[j%4],PLASTER[1])
    for(let i=0;i<2;i++)for(let j=0;j<5;j++){
      const u=s*(70+i*36),v=-80+j*39
      house(b,T,u,v+9,27,7.5,3.8,2.6,TILE[(i+j)%4],PLASTER[2])
      for(const t of [-1,1])house(b,frame(...T(u+t*12,v-4,0).slice(0,2),t<0?'e':'w'),0,0,12,4.5,3,1.9,TILE[(i+j+1)%4],PLASTER[1])
      tree(b,rand,...T(u+rand()*6-3,v-5,0).slice(0,2),1.1)
    }
    for(let j=0;j<9;j++)tree(b,rand,...T(s*17,-58+j*15+(j>4?6:0),0).slice(0,2),1.25,LEAVES[2])
  }
}
function temple(b,l){
  const rand=stream(l.seed),T=frame(l.x,l.y),{w,d}=l
  floor(b,l,rgb('#b9a884'));fence(b,T,w,d,rgb('#b4694b'),9,3.2)
  hall(b,T,0,-d/2+6,0,20,8,4.5,TILE[0],.8)
  hall(b,T,0,-2,0,30,15,6.5,GOLD,1.8)
  hall(b,T,0,38,0,26,12,5.5,TILE[2],1.3)
  let z=0
  box(b,T,-32,-34,0,17,17,1.8,STONE,MAT.stone);z=1.8
  for(let k=0;k<7;k++){
    const r=11-k*.95,h=4.7-k*.3,e=r/2+1.7
    box(b,T,-32,-34,z,r,r,h,PLASTER[0],MAT.wall,MAT.front);z+=h
    const p=[[-e,-e],[e,-e],[e,e],[-e,e]],q=r/2-.4
    for(let i=0;i<4;i++){
      const [a,c]=p[i],[f,g]=p[(i+1)%4],t=q/e
      b.face([T(-32+a,-34+c,z-.2),T(-32+f,-34+g,z-.2),T(-32+f*t,-34+g*t,z+1.1),T(-32+a*t,-34+c*t,z+1.1)],TILE[2],MAT.roof,[[0,0],[2*e,0],[2*e-1,2],[1,2]])
    }
    z+=1
  }
  box(b,T,-32,-34,z,.6,.6,5,GOLD,MAT.wood)
  for(const s of [-1,1])for(let j=0;j<4;j++)house(b,frame(...T(s*43,-30+j*27,0).slice(0,2),s<0?'e':'w'),0,0,19,6,3.2,2.1,TILE[j%4],PLASTER[3])
  for(let k=0;k<14;k++)tree(b,rand,...T((k%2?1:-1)*(21+rand()*7),-50+k*7.5,0).slice(0,2),1.35,LEAVES[2])
}
function barracks(b,l){
  const T=frame(l.x,l.y),{w,d}=l
  floor(b,l,rgb('#c2a878'));fence(b,T,w,d,MUD[0],8,2.8)
  for(const s of [-1,1])for(let j=0;j<8;j++)house(b,T,s*w*.27,d/2-9-j*13,w*.4,6,3,2,TILE[(j+(s>0))%4],PLASTER[3])
  hall(b,T,0,-d*.09,0,20,9,4.6,TILE[1],1)
  for(let i=0;i<8;i++){
    const u=(i-3.5)*w*.105
    box(b,T,u,-d/2+9,0,.16,.16,8,TIMBER,MAT.wood)
    box(b,T,u+.85,-d/2+9,5.4,1.6,.07,2.3,CLOTH[i%2?0:1],MAT.cloth)
    box(b,T,u,-d*.3,0,.9,.35,1.8,EARTH,MAT.cloth)
  }
}
function garden(b,l){
  const rand=stream(l.seed)
  floor(b,l,rgb('#8f8f55'))
  for(let i=0;i<4;i++)tree(b,rand,l.x+(rand()-.5)*l.ex*1.5,l.y+(rand()-.5)*l.ey*1.5,.8+rand()*.4,rand()<.2?BLOSSOM:undefined)
}
function office(b,l){
  const rand=stream(l.seed),T=frame(l.x,l.y),{w,d}=l
  floor(b,l,rgb('#c0ad88'));fence(b,T,w,d,rgb('#a85c40'),9,3)
  hall(b,T,0,-d/2+5,0,17,7,4,TILE[2],.7);hall(b,T,0,2,0,24,11,5.4,GREEN,1.3);hall(b,T,0,d/2-13,0,20,9,4.6,TILE[1],1)
  for(const s of [-1,1]){
    for(let j=0;j<2;j++)house(b,frame(...T(s*(w/2-8),-d*.2+j*d*.36,0).slice(0,2),s<0?'e':'w'),0,0,d*.27,6,3.3,2.2,TILE[j],PLASTER[1])
    tree(b,rand,...T(s*15,-d*.2,0).slice(0,2),1.1)
  }
}
const makers={office,home,shop,garden,granary,market,tower,yamen,temple,barracks}

export function lotMesh(items){
  const b=new Builder()
  for(const {lot,kind} of items){b.lot=lot.i;makers[kind](b,lot)}
  return b.done()
}

function walls(b,X,Y,GATES,h=10.5){
  const small=h<9
  const sides=[[-X,-Y,X,-Y,[0]],[X,-Y,X,Y,[60]],[X,Y,-X,Y,[-160]],[-X,Y,-X,-Y,[60]]]
  for(const [x0,y0,x1,y1] of sides){
    const len=Math.hypot(x1-x0,y1-y0),dx=(x1-x0)/len,dy=(y1-y0)/len
    // t runs along the side, o points outward.
    const P=(t,o,z)=>[x0+dx*t+dy*o,y0+dy*t-dx*o,z]
    const parts=Math.round(len/50)
    for(let i=0;i<parts;i++){
      const a=len*i/parts,c=len*(i+1)/parts,w=c-a
      b.face([P(a,7,0),P(c,7,0),P(c,4.6,h),P(a,4.6,h)],EARTH,MAT.stone,[[a,0],[c,0],[c,h],[a,h]])
      b.face([P(c,-7,0),P(a,-7,0),P(a,-4,h),P(c,-4,h)],EARTH,MAT.stone,[[a,0],[c,0],[c,h],[a,h]])
      b.face([P(a,4.6,h),P(c,4.6,h),P(c,-4,h),P(a,-4,h)],rgb('#c4ab80'),MAT.stone,[[0,0],[w,0],[w,8],[0,8]])
    }
    const T=(u,v,z)=>P(u,-v,z)
    for(let t=2;t<len;t+=3.6)box(b,T,t,-4.2,h,2.1,.7,1.5,BRICK,MAT.stone)
    for(let t=95;t<len-60;t+=95)if(!GATES.some(g=>Math.hypot(...[P(t,0,0)[0]-g.x,P(t,0,0)[1]-g.y])<48))
      box(b,T,t,-8,0,13,9,h+.4,EARTH.map(c=>c*.95),MAT.stone)
  }
  for(const sx of [-1,1])for(const sy of [-1,1]){
    const T=frame(sx*X,sy*Y,sy>0?'n':'s')
    box(b,T,0,0,0,22,22,h+1.5,BRICK,MAT.stone)
    hall(b,T,0,0,h+1.5,13,11,4.5,TILE[2],.4)
  }
  for(const g of GATES){
    const T=frame(g.x,g.y,g.key)
    box(b,T,0,0,0,46,21,h+2.5,BRICK,MAT.stone)
    for(const s of [-1,1]){
      const v=s*10.6,q=[T(-4,v,0),T(4,v,0),T(4,v,5.2),T(-4,v,5.2)],arch=[T(-4,v,5.2),T(4,v,5.2),T(2,v,7.3),T(-2,v,7.3)]
      b.face(q,DARK,MAT.dark);b.face(arch,DARK,MAT.dark)
    }
    for(let u=-21;u<=21;u+=3.5)box(b,T,u,-10,h+2.5,2.1,.7,1.5,BRICK,MAT.stone)
    hall(b,T,0,1,h+2.5,31,11,5.4,GREEN,.6)
    if(!small)hall(b,T,0,1,h+11,23,7.5,3.6,GREEN,.2)
    box(b,T,0,-31,0,10,28,.75,STONE,MAT.stone)
    for(const s of [-1,1])box(b,T,s*4.8,-31,.75,.35,28,1.1,STONE,MAT.stone)
  }
}
export const LAKE={x:965,y:-190,rx:135,ry:235}
export function sceneryMesh(){
  const b=new Builder(),rand=stream(4242),pick=pickOf(rand)
  walls(b,X,Y,GATES)
  // Willows by the moat and lake.
  for(let t=0;t<5200;t+=13+rand()*9){
    const out=52+rand()*4,W=X+out,H=Y+out
    let x,y
    if(t<1400)[x,y]=[-X+t,-H];else if(t<2600)[x,y]=[W,-Y+t-1400];else if(t<4000)[x,y]=[X-(t-2600),H];else [x,y]=[-W,Y-(t-4000)]
    if(GATES.some(g=>Math.hypot(g.x-x,g.y-y)<75)||Math.hypot((x-LAKE.x)/LAKE.rx,(y-LAKE.y)/LAKE.ry)<1.1)continue
    tree(b,rand,x,y,1.2+rand()*.5,rand()<.6?WILLOW:undefined)
  }
  for(let a=0;a<6.28;a+=.055)tree(b,rand,LAKE.x+Math.cos(a)*(LAKE.rx+9+rand()*7),LAKE.y+Math.sin(a)*(LAKE.ry+9+rand()*7),1.2+rand()*.5,rand()<.7?WILLOW:BLOSSOM)
  const pavilion=frame(LAKE.x,LAKE.y+20)
  hall(b,pavilion,0,0,.1,13,11,4,GREEN,1.4)
  for(let i=0;i<9;i++)tree(b,rand,LAKE.x+Math.cos(i*.7)*21,LAKE.y+20+Math.sin(i*.7)*18,1.1,WILLOW)
  for(let t=-560;t<40;t+=24)for(const s of [-1,1])if(Math.abs(t+270)>12)tree(b,rand,s*10.6,t,.95,LEAVES[1])
  return b.done()
}
export function wallMesh(x,y,gates,h){const b=new Builder();walls(b,x,y,gates,h);return b.done()}
