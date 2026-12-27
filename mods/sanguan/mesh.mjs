// The fort, the two camps and the men, modelled in metres. Buildings are one
// mesh: every vertex is pinned to the ground at a named spot, so that towers
// stand level on a slope and wall tops climb with the hill.
import {REST} from './ai.mjs'
import {Builder,MAT,NONE,COLOR,box,gable,hall} from '../../web/kit/mesh.mjs'
import {WALLS,CORNERS,YARD,CAMPS,ROAD,STREAM,WEST,EAST,inFort,toWall,toLine,slope} from './field.mjs'
import {stream} from '../../web/kit/plan.mjs'
const {TILE,THATCH,GREEN,PLASTER,RED,TIMBER,STONE,BRICK,EARTH,DARK}=COLOR,WHITE=[255,255,255]
export const TOP=8.6
const pin=(x,y)=>(2**31+Math.round((x+1638.4)*10)*32768+Math.round((y+1638.4)*10))>>>0
// A local frame turned by any angle: u along the front, v away from it.
const turned=(x,y,a)=>{const c=Math.cos(a),s=Math.sin(a);return (u,v,z)=>[x+u*c-v*s,y+u*s+v*c,z]}
const fixed=(b,x,y,make)=>{const code=pin(x,y);b.pin=()=>code;make();b.pin=null}

function curtain(b,w){
  const tx=(w.b[0]-w.a[0])/w.len,ty=(w.b[1]-w.a[1])/w.len
  const P=(t,o,z)=>[w.a[0]+tx*t-w.inward[0]*o,w.a[1]+ty*t-w.inward[1]*o,z]
  b.pin=p=>{const t=Math.max(0,Math.min(w.len,(p[0]-w.a[0])*tx+(p[1]-w.a[1])*ty));return pin(w.a[0]+tx*t,w.a[1]+ty*t)}
  const n=Math.ceil(w.len/4)
  for(let i=0;i<n;i++){
    const a=w.len*i/n,c=w.len*(i+1)/n,uv=(z0,z1)=>[[a,z0],[c,z0],[c,z1],[a,z1]]
    b.face([P(a,5.6,-9),P(c,5.6,-9),P(c,3.2,TOP),P(a,3.2,TOP)],EARTH,MAT.stone,uv(0,TOP+9))
    b.face([P(c,-5,-9),P(a,-5,-9),P(a,-3,TOP),P(c,-3,TOP)],EARTH.map(v=>v*.94),MAT.stone,uv(0,TOP+9))
    b.face([P(a,3.2,TOP),P(c,3.2,TOP),P(c,-3,TOP),P(a,-3,TOP)],[196,171,128],MAT.stone,[[a,0],[c,0],[c,6],[a,6]])
    b.face([P(a,3.2,TOP),P(c,3.2,TOP),P(c,3.2,TOP+.9),P(a,3.2,TOP+.9)],BRICK,MAT.stone,uv(0,.9))
    b.face([P(c,2.6,TOP),P(a,2.6,TOP),P(a,2.6,TOP+.9),P(c,2.6,TOP+.9)],BRICK,MAT.stone,uv(0,.9))
    b.face([P(a,3.2,TOP+.9),P(c,3.2,TOP+.9),P(c,2.6,TOP+.9),P(a,2.6,TOP+.9)],BRICK,MAT.stone,uv(0,.6))
  }
  const T=(u,v,z)=>P(u,-v,z)
  for(let t=1.6;t<w.len-1;t+=3.1)box(b,T,t,-2.9,TOP+.9,1.7,.6,.9,BRICK,MAT.stone)
  b.pin=null
}
function gateTower(b,w){
  // The front of the model, -v, looks out over the enemy.
  const T=turned(...w.at,Math.atan2(w.b[1]-w.a[1],w.b[0]-w.a[0]))
  fixed(b,...w.at,()=>{
    box(b,T,0,0,-8,24,14,TOP+10,BRICK,MAT.stone)
    for(const v of [-7.06,7.06]){
      b.face([T(-3.1,v,-1),T(3.1,v,-1),T(3.1,v,4.4),T(-3.1,v,4.4)],DARK,MAT.dark);b.face([T(-3.1,v,4.4),T(3.1,v,4.4),T(1.5,v,6),T(-1.5,v,6)],DARK,MAT.dark)
    }
    for(let u=-11;u<=11;u+=2.75)box(b,T,u,-6.6,TOP+2,1.6,.6,1.3,BRICK,MAT.stone)
    hall(b,T,0,.6,TOP+2,17,8,4.4,GREEN,.4)
  })
}
function tent(b,T,w,d,h,col){
  b.face([T(-w/2,-d/2,.05),T(w/2,-d/2,.05),T(w/2,0,h),T(-w/2,0,h)],col,MAT.cloth,[[0,0],[w,0],[w,h],[0,h]])
  b.face([T(w/2,d/2,.05),T(-w/2,d/2,.05),T(-w/2,0,h),T(w/2,0,h)],col,MAT.cloth,[[0,0],[w,0],[w,h],[0,h]])
  for(const s of [-1,1]){const p=[T(s*w/2,-s*d/2,.05),T(s*w/2,s*d/2,.05),T(s*w/2,0,h)];b.face(p,col.map(c=>c*.8),MAT.cloth)}
  box(b,T,0,0,h-.1,w+.8,.14,.14,TIMBER,MAT.wood)
}
const roadAngle=(x,y)=>{let best=Infinity,a=0;for(let i=1;i<ROAD.length;i++){const p=ROAD[i-1],q=ROAD[i],d=Math.hypot((p[0]+q[0])/2-x,(p[1]+q[1])/2-y);if(d<best){best=d;a=Math.atan2(q[1]-p[1],q[0]-p[0])}}return a}
export const HALL=[-224,-166]
export function fortMesh(){
  const b=new Builder(),rand=stream(1131)
  b.lot=NONE
  for(const w of WALLS.slice(1))curtain(b,w)
  gateTower(b,WALLS[WEST]);gateTower(b,WALLS[EAST])
  CORNERS.forEach(([x,y],i)=>{
    const [p,q]=[CORNERS.at(i-1),CORNERS[(i+1)%6]],T=turned(x,y,Math.atan2(q[1]-p[1],q[0]-p[0]))
    fixed(b,x,y,()=>{
      box(b,T,0,0,-11,12.5,12.5,TOP+12.4,EARTH.map(v=>v*.95),MAT.stone)
      for(let u=-5.4;u<6;u+=2.7)for(const s of [-1,1]){box(b,T,u,s*5.9,TOP+1.4,1.5,.6,1.2,BRICK,MAT.stone);box(b,T,s*5.9,u,TOP+1.4,.6,1.5,1.2,BRICK,MAT.stone)}
      if(i%2===0)hall(b,T,0,0,TOP+1.4,6.5,5.5,3.2,TILE[2],.3)
      else for(const s of [-1,1])box(b,T,s*1.4,0,TOP+1.4,.3,.3,3.6,TIMBER,MAT.wood)
    })
  })
  // Stakes across the stream to the cliff north of it.
  const w=WALLS[0],n=Math.floor(w.len/1.15)
  for(let i=0;i<=n;i++){
    const t=i/n,x=w.a[0]+(w.b[0]-w.a[0])*t,y=w.a[1]+(w.b[1]-w.a[1])*t,T=turned(x,y,Math.atan2(w.b[1]-w.a[1],w.b[0]-w.a[0]))
    fixed(b,x,y,()=>{box(b,T,0,0,-3,.5,.5,7.2+rand()*.7,TIMBER,MAT.wood);if(i%9===0)box(b,T,0,1.4,-3,.42,.42,6,TIMBER,MAT.wood);box(b,T,0,.4,2.6,1.3,.16,.22,TIMBER.map(c=>c*1.2),MAT.wood)})
  }
  const house=(x,y,a,w,d,h,rise,roof,wall)=>{const T=turned(x,y,a);fixed(b,x,y,()=>{box(b,T,0,0,-4,w+1,d+1,4.25,STONE,MAT.stone);box(b,T,0,0,.25,w,d,h,wall,MAT.wall,MAT.front);gable(b,T,0,0,h+.25,w,d,rise,roof,wall)})}
  const hq=turned(...HALL,.42)
  fixed(b,...HALL,()=>{box(b,hq,0,0,-5,27,16,5.3,STONE,MAT.stone);hall(b,hq,0,.5,.3,20,9,5,GREEN,1)})
  // Barracks and stores fill what the road, the yard and the walls leave free.
  const taken=[[...HALL,21],[...YARD,33]]
  for(let y=-320;y<-110;y+=4.5)for(let x=-395;x<-95;x+=4.5){
    if(!inFort(x,y)||WALLS.some((_,i)=>i&&toWall(x,y,i)<13.5)||toLine(x,y,ROAD)<13||slope(x,y)>.42||taken.some(([u,v,r])=>Math.hypot(u-x,v-y)<r+9.5))continue
    taken.push([x,y,8])
    const a=roadAngle(x,y)+(rand()-.5)*.08,store=rand()<.18
    house(x,y,a,13+rand()*3,5.6,store?3.8:2.9,store?2.4:2,rand()<.25?THATCH[1]:TILE[taken.length%4],PLASTER[taken.length%4])
  }
  // The camp by the stream.
  const spots=[]
  for(let k=0;k<4000&&spots.length<96;k++){
    const a=rand()*6.283,r=Math.sqrt(rand()),x=CAMPS.a[0]+Math.cos(a)*r*185,y=CAMPS.a[1]+Math.sin(a)*r*125
    // Leave the ground clear where the ranks form up.
    if(REST.some(([u,v])=>Math.hypot(CAMPS.a[0]+u-x,CAMPS.a[1]+v-y)<27)||slope(x,y)>.34||toLine(x,y,ROAD)<11||toLine(x,y,STREAM)<17||spots.some(([u,v])=>Math.hypot(u-x,v-y)<10.5))continue
    spots.push([x,y]);const T=turned(x,y,roadAngle(x,y)+(rand()<.5?0:1.57)+(rand()-.5)*.2)
    fixed(b,x,y,()=>tent(b,T,spots.length%13===0?9:6.2,spots.length%13===0?6.5:4.2,spots.length%13===0?4.6:3,spots.length%13===0?[122,60,48]:[[186,170,132],[170,152,116],[198,184,150]][spots.length%3]))
  }
  return b.done()
}
export {figure} from '../../web/kit/gear.mjs'
