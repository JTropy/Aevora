// Things of the open country beside houses and trees: boulders,
// burnt houses, relay posts, boats, bridges and stacks of straw. In metres.
// A front faces -y; what travels or spans looks along +x.
import {Builder,MAT,COLOR,box,gable,house,hall} from '../kit/mesh.mjs'
import {stream} from '../kit/plan.mjs'
const T=(u,v,z)=>[u,v,z],{TIMBER,THATCH,TILE,PLASTER,MUD,STONE,EARTH}=COLOR,ROCK=[[142,144,130],[131,134,123],[150,150,133],[125,128,119]]
const WET=[86,64,46]

export function boulder(){
  const b=new Builder(),rand=stream(37),n=7,loops=[[1.5,-.7],[1.75,.35],[1.35,1.15],[.6,1.65]].map(([r,z])=>Array.from({length:n},(_,i)=>{const a=i/n*6.2832,q=r*(.76+rand()*.42);return [Math.cos(a)*q*1.25,Math.sin(a)*q,z+(rand()-.5)*.35]}))
  for(let i=0;i<n;i++){
    const j=(i+1)%n,c=ROCK[i%4],k=.9+rand()*.18
    for(let r=0;r<3;r++)b.face([loops[r][i],loops[r][j],loops[r+1][j],loops[r+1][i]],c.map(v=>v*k*(1+r*.04)),MAT.rock)
    b.face([loops[3][i],loops[3][j],[0,0,1.75]],c,MAT.rock)
  }
  return b.done()
}
export function ruin(){
  const b=new Builder(),rand=stream(5),char=[44,38,33],ash=[92,84,74],w=10,d=5
  b.face([T(-6.4,-6.5,.12),T(6.4,-6.5,.12),T(6.4,5.6,.12),T(-6.4,5.6,.12)],[84,74,60],MAT.floor,[[0,0],[w,0],[w,12],[0,12]])
  for(let i=0;i<6;i++){box(b,T,-w/2+.85+i*1.66,2.6+d/2,0,1.66,.35,.5+rand()*1.8,ash,MAT.wall);if(i!==3)box(b,T,-w/2+.85+i*1.66,2.6-d/2,0,1.66,.35,.3+rand()*1.5,ash,MAT.wall)}
  for(const s of [-1,1])for(let i=0;i<3;i++)box(b,T,s*w/2,.9+i*1.66,0,.35,1.66,.5+rand()*1.7,ash,MAT.wall)
  for(let i=0;i<7;i++){const u=(rand()-.5)*8,v=2.6+(rand()-.5)*3.6;box(b,T,u,v,0,.24,.24,.8+rand()*2.3,char,MAT.wood);box(b,T,u*.8,v*.9,.12,2.2+rand()*2,.22,.22,char,MAT.wood)}
  return b.done()
}
// Gatehouse, hall and stables round a yard, with a lookout.
export function post(){
  const b=new Builder(),F=(x,y,f)=>f==='e'?(u,v,z)=>[x-v,y+u,z]:(u,v,z)=>[x+v,y-u,z],w=42,d=46
  b.face([T(-w/2,-d/2,.14),T(w/2,-d/2,.14),T(w/2,d/2,.14),T(-w/2,d/2,.14)],EARTH,MAT.floor,[[0,0],[w,0],[w,d],[0,d]])
  for(const s of [-1,1]){box(b,T,s*w/2,0,0,.6,d,2.6,MUD[0]);box(b,T,s*(w/4+2.4),-d/2,0,w/2-4.8,.6,2.6,MUD[0])}
  box(b,T,0,d/2,0,w,.6,2.6,MUD[0])
  house(b,T,0,-d/2+1.6,9,4.4,3.6,2.2,TILE[1],PLASTER[1]);hall(b,T,0,11,0,20,9,4.2,TILE[2],.8)
  for(const [s,f] of [[-1,'e'],[1,'w']]){house(b,F(s*(w/2-4),-3,f),0,0,22,5,2.9,1.9,TILE[s>0?0:3],PLASTER[3])}
  for(let i=0;i<5;i++)box(b,T,-8+i*4,-11,0,.18,.18,1.4,TIMBER,MAT.wood);box(b,T,0,-11,1.1,16,.14,.14,TIMBER,MAT.wood)
  for(const s of [-1,1])for(const t of [-1,1])box(b,T,16+s*1.5,-17+t*1.5,0,.3,.3,9,TIMBER,MAT.wood)
  box(b,T,16,-17,8.6,4.2,4.2,.25,TIMBER,MAT.wood);gable(b,T,16,-17,10.8,4,4,1.4,TILE[1],TIMBER)
  for(const s of [-1,1])for(const t of [-1,1])box(b,T,16+s*1.8,-17+t*1.8,8.8,.16,.16,2.1,TIMBER,MAT.wood)
  box(b,T,-6,-d/2-2.4,0,.14,.14,7,TIMBER,MAT.wood);box(b,T,-5.3,-d/2-2.4,4.4,1.3,.06,2.2,[168,69,47],MAT.cloth)
  return b.done()
}
// A flat river boat, wide enough for an ox cart.
export function boat(){
  const b=new Builder(),R=[[-6.2,.95,.75],[-4.6,1.65,.1],[0,1.9,-.1],[4.6,1.65,.1],[6.4,.85,.85]]
  for(let i=0;i+1<R.length;i++){
    const [x,w,z]=R[i],[X,W,Z]=R[i+1],c=TIMBER.map(v=>v*(i%2?.92:1.02))
    b.face([[x,-w*.8,z-.35],[X,-W*.8,Z-.35],[X,-W,Z+.75],[x,-w,z+.75]],c,MAT.wood,[[x,0],[X,0],[X,1],[x,1]])
    b.face([[X,W*.8,Z-.35],[x,w*.8,z-.35],[x,w,z+.75],[X,W,Z+.75]],c,MAT.wood,[[x,0],[X,0],[X,1],[x,1]])
    b.face([[x,-w*.9,z+.42],[X,-W*.9,Z+.42],[X,W*.9,Z+.42],[x,w*.9,z+.42]],[142,108,72],MAT.wood,[[x,0],[X,0],[X,3],[x,3]])
  }
  return b.done()
}
// Six metres of bridge: planks, rails and a pair of legs in the water.
export function deck(){
  const b=new Builder()
  for(let i=0;i<10;i++)box(b,T,-2.7+i*.6,0,1.05,.55,5.2,.14,[150-(i*7)%22,116-(i*7)%18,78],MAT.wood)
  for(const s of [-1,1]){
    box(b,T,0,s*2.35,.75,6,.28,.3,WET,MAT.wood);box(b,T,0,s*2.5,2.05,6,.12,.12,TIMBER,MAT.wood)
    for(const x of [-2.9,0])box(b,T,x,s*2.5,1.1,.14,.14,1,TIMBER,MAT.wood)
    box(b,T,-2.6,s*2,-4,.3,.3,5,WET,MAT.wood)
  }
  return b.done()
}
export function stack(){
  const b=new Builder(),n=8,loops=[[1.5,0],[1.8,1.1],[1.2,2.3]].map(([r,z])=>Array.from({length:n},(_,i)=>[Math.cos(i/n*6.2832)*r,Math.sin(i/n*6.2832)*r,z]))
  for(let i=0;i<n;i++){const j=(i+1)%n,c=THATCH[i%3];for(let r=0;r<2;r++)b.face([loops[r][i],loops[r][j],loops[r+1][j],loops[r+1][i]],c,MAT.roof,[[0,r],[1,r],[1,r+1],[0,r+1]]);b.face([loops[2][i],loops[2][j],[0,0,3.3]],c,MAT.roof,[[0,0],[1,0],[.5,1]])}
  return b.done()
}
