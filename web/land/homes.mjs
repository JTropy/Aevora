// Farmhouses of the open country, closed and with the roof of the main house
// taken off. Six kinds: thatched hut, tiled house, the half-gabled sheds of
// Guanzhong, a walled court, a rich man's house and a vaulted earth dwelling.
// Forms are typical, not copies of any surviving building. In metres; the front
// faces -y.
import {Builder,MAT,COLOR,box,gable,house} from '../kit/mesh.mjs'
const {TIMBER,THATCH,TILE,PLASTER,MUD,STONE,EARTH,DARK,BRICK}=COLOR
const T=(u,v,z)=>[u,v,z],turned=(x,y,f)=>f==='e'?(u,v,z)=>[x-v,y+u,z]:(u,v,z)=>[x+v,y-u,z]
export const HOMES=['hut','farm','hall','shed','court','cave']
export const HOME_NAME={hut:'茅屋',farm:'瓦房',hall:'大户瓦房',shed:'厦房',court:'合院',cave:'箍窑'}
// Main house: middle v, width, depth, wall height.
const MAIN={hut:[2.6,10,5,2.6],farm:[2.6,10,5,2.6],hall:[2.6,13,5.4,3.2],shed:[4.4,10.6,4.6,2.8],court:[5.2,13,5.4,3.1],cave:[2.8,11.4,5.6,3.5]}
export const mainOf=k=>MAIN[k]
const CLOTH=[[168,69,47],[78,104,118],[201,138,53],[132,120,96]]

// One slope only: high at the back, the eaves over the yard.
function pent(b,F,w,d,h,rise,roof,wall){
  box(b,F,0,0,0,w,d,h,wall,MAT.wall,MAT.front)
  const l=w/2+.35,e=d/2
  b.face([F(-l,-e-.7,h-.2),F(l,-e-.7,h-.2),F(l,e+.12,h+rise),F(-l,e+.12,h+rise)],roof,MAT.roof,[[0,0],[2*l,0],[2*l,d+1],[0,d+1]])
  b.face([F(l,e+.12,h+rise),F(l,e,h),F(-l,e,h),F(-l,e+.12,h+rise)],wall,MAT.wall,[[0,rise],[0,0],[w,0],[w,rise]])
  for(const s of [-1,1])b.face(s>0?[F(s*w/2,-e,h),F(s*w/2,e,h),F(s*w/2,e,h+rise)]:[F(s*w/2,e,h),F(s*w/2,-e,h),F(s*w/2,e,h+rise)],wall,MAT.wall,[[0,0],[d,0],[d,rise]])
}
function jar(b,x,y,r,h,c=[96,72,54]){
  const n=8,loops=[[.62,0],[1,.45],[.72,.92],[.8,1]].map(([k,z])=>Array.from({length:n},(_,i)=>[x+Math.cos(i/n*6.2832)*r*k,y+Math.sin(i/n*6.2832)*r*k,.12+z*h]))
  for(let i=0;i<n;i++){const j=(i+1)%n;for(let k=0;k<3;k++)b.face([loops[k][i],loops[k][j],loops[k+1][j],loops[k+1][i]],c,MAT.wood);b.face([loops[3][i],loops[3][j],[x,y,.12+h*.97]],[196,164,96],MAT.cloth)}
}
// What a household lives with: a heated bed, a stove, a table before the
// ancestors, jars of grain, a spinning wheel.
function rooms(b,kind){
  const [v0,w,d]=MAIN[kind],rich=kind==='hall'||kind==='court',x=w/2-.4,back=v0+d/2-.4,front=v0-d/2+.4,wood=rich?[112,62,40]:TIMBER
  // The left room: bed under the window, quilts, the stove that warms it.
  box(b,T,-x+1.05,front+1.75,0,2.1,3.3,.68,MUD[0],MAT.wall,MAT.wall,[205,184,128])
  for(let i=0;i<(rich?3:2);i++)box(b,T,-x+1.05,front+.75+i*.95,.68,1.7,.8,.13,CLOTH[i],MAT.cloth);box(b,T,-x+.32,front+1.75,.68,.35,2.6,.22,PLASTER[2],MAT.cloth)
  box(b,T,-x+.8,back-.5,0,1.5,.95,.78,BRICK,MAT.stone);for(const s of [-.36,.36])jarlid(b,-x+.8+s,back-.5,.79);box(b,T,-x+.8,back-.99,.08,.4,.05,.36,DARK,MAT.dark)
  // The middle: altar table and tablets, a table and stools.
  box(b,T,0,back-.3,.82,1.9,.5,.08,wood,MAT.wood);for(const s of [-1,1])box(b,T,s*.85,back-.3,0,.1,.45,.82,wood,MAT.wood)
  for(let i=-1;i<2;i++)box(b,T,i*.4,back-.24,.9,.2,.06,.4-Math.abs(i)*.08,[138,58,40],MAT.wood);box(b,T,0,back-.42,.9,.16,.16,.14,[150,120,60],MAT.stone)
  box(b,T,0,v0-.35,.66,1.15,1.15,.08,wood,MAT.wood);for(const s of [-1,1])for(const t of [-1,1])box(b,T,s*.48,v0-.35+t*.48,0,.09,.09,.66,wood,MAT.wood)
  for(const [p,q] of [[-.95,0],[.95,0],[0,-.95],...rich?[[0,.95]]:[]])box(b,T,p,v0-.35+q,.36,.42,.42,.07,wood,MAT.wood),box(b,T,p,v0-.35+q,0,.3,.3,.36,wood.map(c=>c*.7),MAT.wood)
  for(const [p,q] of [[-.2,.15],[.22,-.1]])box(b,T,p,v0-.35+q,.74,.2,.2,.08,PLASTER[2],MAT.stone)
  // The right room: jars, sacks, tools, and the wheel.
  for(let i=0;i<(rich?4:3);i++)jar(b,x-.45-(i%2)*.95,back-.5-(i>>1)*.95,.4,.95)
  for(let i=0;i<3;i++)box(b,T,x-.5,front+.6+i*.62,0,.75,.5,.42+(i%2)*.12,[178,156,112],MAT.cloth)
  const wx=x-1.75,wy=front+1.1;box(b,T,wx,wy,.16,1.2,.14,.08,wood,MAT.wood)
  for(let i=0;i<8;i++){const a=i/8*6.2832,c=(i+1)/8*6.2832,p=(q,r)=>[wx+.3+Math.cos(q)*r,wy,.68+Math.sin(q)*r];b.face([p(a,.42),p(c,.42),p(c,.36),p(a,.36)],wood,MAT.wood);b.face([p(a,.36),p(c,.36),p(c,.42),p(a,.42)],wood,MAT.wood)}
  box(b,T,wx+.3,wy,.16,.07,.12,.52,wood,MAT.wood);box(b,T,wx-.45,wy,.24,.1,.1,.3,PLASTER[2],MAT.cloth)
}
function jarlid(b,x,y,z){const n=8;for(let i=0;i<n;i++){const a=i/n*6.2832,c=(i+1)/n*6.2832;b.face([[x+Math.cos(a)*.3,y+Math.sin(a)*.3,z],[x+Math.cos(c)*.3,y+Math.sin(c)*.3,z],[x,y,z+.1]],[58,54,50],MAT.wood)}}
// Walls without a roof, a door and two windows in front, two inner walls.
function shell(b,kind,wall){
  const [v,w,d,h]=MAIN[kind],t=.32,f=v-d/2+t/2,third=w/6,cut=h-.15
  b.face([T(-w/2,v-d/2,.12),T(w/2,v-d/2,.12),T(w/2,v+d/2,.12),T(-w/2,v+d/2,.12)],[168,142,102],MAT.floor,[[0,0],[w,0],[w,d],[0,d]])
  box(b,T,0,v+d/2-t/2,0,w,t,cut,wall);for(const s of [-1,1])box(b,T,s*(w/2-t/2),v,0,t,d-2*t,cut,wall)
  for(const s of [-1,1]){
    const o=s*third*2,ww=third*2-.7
    box(b,T,o+s*.05,f,0,ww+.8,t,.95,wall)
    box(b,T,s*.78,f,.95,.3,t,cut-.95,wall);box(b,T,s*(w/2-.35),f,.95,.7,t,cut-.95,wall)
    const a=.93,c=w/2-.7;for(let i=0;i<=5;i++)box(b,T,s*(a+(c-a)*i/5),f,.95,.06,.08,1.15,TIMBER,MAT.wood)
    for(const z of [1.3,1.7,2.1])box(b,T,s*(a+c)/2,f,z,c-a,.07,.06,TIMBER,MAT.wood)
    box(b,T,s*third,v+.75,0,.2,d-2.2,cut,wall.map(c=>c*.96))
    box(b,T,s*third,v,cut,.26,d,.26,TIMBER,MAT.wood)
  }
  box(b,T,0,v+d/2-.5,cut+.02,w,.2,.2,TIMBER,MAT.wood)
  box(b,T,.95,f-.55,0,.09,1,2.1,[92,52,36],MAT.wood)
  rooms(b,kind)
}
function yard(b,w,front,back,col=[176,154,114]){b.face([T(-w/2,front,.1),T(w/2,front,.1),T(w/2,back,.1),T(-w/2,back,.1)],col,MAT.floor,[[0,0],[w,0],[w,back-front],[0,back-front]])}
export function home(kind,open=false){
  const b=new Builder(),[v,w,d,h]=MAIN[kind]
  if(kind==='hut'||kind==='farm'||kind==='hall'){
    const wall=kind==='hall'?PLASTER[1]:MUD[kind==='hut'?1:0];yard(b,w*1.24,-6.5,5.5)
    if(open)shell(b,kind,wall);else house(b,T,0,v,w,d,h,2.1,kind==='hut'?THATCH[0]:TILE[kind==='hall'?0:3],wall)
    if(kind!=='hut')house(b,turned(-w/2+1.6,-2.8,'e'),0,0,5.4,3.2,2.2,1.4,kind==='hall'?TILE[1]:THATCH[1],wall)
    if(kind==='hall')house(b,turned(w/2-1.6,-2.8,'w'),0,0,5.4,3.2,2.2,1.4,TILE[2],wall)
    for(const s of [-1,1])box(b,T,s*w*.6,-1,0,.3,10.5,1.4,wall)
    if(kind==='hut'){box(b,T,3.4,-4.3,0,2.2,1.7,.9,MUD[1]);gable(b,T,3.4,-4.3,.9,2.2,1.7,.8,THATCH[2],MUD[1],.3)}
  }else if(kind==='shed'){
    // Two sheds face each other over a narrow yard; the main house closes it.
    const wall=MUD[0];yard(b,11.4,-7,7)
    if(open)shell(b,kind,wall);else house(b,T,0,v,w,d,h,2,TILE[1],wall)
    pent(b,turned(-w/2+1.7,-2.2,'e'),7,3.4,2.4,1.9,TILE[3],wall);pent(b,turned(w/2-1.7,-2.2,'w'),7,3.4,2.4,1.9,TILE[0],wall)
    for(const s of [-1,1])box(b,T,s*3.2,-6.4,0,w/2-1.9,.35,2.1,wall);house(b,T,0,-6.4,2.8,1.5,2.3,.9,TILE[2],wall)
  }else if(kind==='court'){
    const wall=PLASTER[3];yard(b,14.4,-8.6,8.2,[184,166,130])
    if(open)shell(b,kind,wall);else house(b,T,0,v,w,d,h,2.6,TILE[0],wall)
    house(b,turned(-w/2+1.7,-2,'e'),0,0,7,3.5,2.5,1.6,TILE[2],wall);house(b,turned(w/2-1.7,-2,'w'),0,0,7,3.5,2.5,1.6,TILE[1],wall)
    house(b,T,0,-7.1,w+.6,2.9,2.6,1.5,TILE[3],wall);box(b,T,2.6,-8.62,0,1.7,.12,2.2,[110,48,34],MAT.wood)
    for(const s of [-1,1])box(b,T,s*(w/2+.1),1.9,0,.3,1.6,2.2,wall);box(b,T,0,-1.6,.1,1.1,1.1,.5,STONE,MAT.stone);box(b,T,0,-1.6,.55,.7,.7,.1,DARK,MAT.dark)
  }else{
    // Three vaults of rammed earth side by side under a flat earthen roof.
    const wall=[190,152,98];yard(b,13.4,-6.6,6.2,[182,150,104])
    if(open)shell(b,kind,wall);else{
      box(b,T,0,v,0,w,d,h+.5,wall);box(b,T,0,v,h+.5,w+.5,d+.5,.22,[150,128,82],MAT.stone)
      const f=v-d/2-.04
      for(let i=-1;i<2;i++){
        const u=i*3.6,r=1.28,arc=k=>{const a=Math.PI*k/8;return T(u+Math.cos(a)*r,f,1.5+Math.sin(a)*r)}
        b.face([T(u-r,f,.1),T(u+r,f,.1),T(u+r,f,1.5),T(u-r,f,1.5)],i?[126,92,62]:[70,48,36],MAT.wood,[[0,0],[2.5,0],[2.5,1.4],[0,1.4]])
        for(let k=0;k<8;k++)b.face([T(u,f,1.5),arc(k),arc(k+1)],[206,190,150],MAT.wood,[[0,0],[1,0],[1,1]])
        for(let k=0;k<8;k++){const a=Math.PI*k/8,c=Math.PI*(k+1)/8,p=(q,s)=>T(u+Math.cos(q)*s,f-.03,1.5+Math.sin(q)*s);b.face([p(a,r),p(a,r+.22),p(c,r+.22),p(c,r)],BRICK,MAT.stone,[[0,0],[1,0],[1,1],[0,1]])}
      }
    }
    for(const s of [-1,1])box(b,T,s*6.5,-1.6,0,.35,9.8,1.5,wall);box(b,T,-4.6,-4.6,0,2.6,2.2,1.5,wall);box(b,T,-4.6,-4.6,1.5,3,2.6,.18,THATCH[1],MAT.stone)
  }
  return b.done()
}
