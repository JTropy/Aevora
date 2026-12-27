// Streets, yards and the earth of the ramparts, painted into the ground tiles
// in plan metres. Moat and lake are outlines for the shared water material.
import {X,Y,STREETS,GATES} from '../../web/kit/plan.mjs'
import {LAKE} from '../../web/kit/mesh.mjs'
import {warp} from '../../web/kit/warp.mjs'
const split=(points,step=45)=>{
  const out=[points[0]]
  for(let i=1;i<points.length;i++){
    const [a,b]=[points[i-1],points[i]],n=Math.max(1,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/step))
    for(let k=1;k<=n;k++)out.push([a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n])
  }
  return out
}
const ring=grow=>split([[-X-grow,-Y-grow],[X+grow,-Y-grow],[X+grow,Y+grow],[-X-grow,Y+grow],[-X-grow,-Y-grow]])
// The outer bank wanders, as an earth-cut moat does.
export const moat=[
  ring(21).map(p=>warp(...p)),
  ring(44).map(([x,y])=>{const q=1+.012*Math.sin(x/90+y/70)+.008*Math.sin(x/37-y/51);return warp(x*q,y*q)}),
]
export const lake=Array.from({length:91},(_,i)=>{
  const a=i*Math.PI/45,q=1+.09*Math.sin(a*2+.6)+.07*Math.sin(a*3+1)+.035*Math.sin(a*7)
  return warp(LAKE.x+Math.cos(a)*LAKE.rx*q,LAKE.y+Math.sin(a)*LAKE.ry*q)
})
// `c` already maps metres to the tile, with y pointing north.
export function paintTown(c,plan){
  c.lineCap='round';c.lineJoin='round'
  const line=(points,width,color)=>{
    c.beginPath();split(points).forEach((p,i)=>{const [x,y]=warp(...p);i?c.lineTo(x,y):c.moveTo(x,y)})
    c.strokeStyle=color;c.lineWidth=width;c.stroke()
  }
  const area=(grow,color)=>{c.beginPath();ring(grow).forEach((p,i)=>{const [x,y]=warp(...p);i?c.lineTo(x,y):c.moveTo(x,y)});c.fillStyle=color;c.fill()}
  area(15,'#a08c5e');area(0,'#ad966a')
  for(const g of GATES){
    const [dx,dy]={e:[1,0],w:[-1,0],n:[0,1],s:[0,-1]}[g.key]
    line([[g.x-dx*12,g.y-dy*12],[g.x+dx*22,g.y+dy*22]],10,'#bfa574')
  }
  c.lineCap='butt'
  for(const [x0,y0,x1,y1,w] of STREETS){
    line([[x0,y0],[x1,y1]],w,'#9d865a');line([[x0,y0],[x1,y1]],w-2.4,w>20?'#c9b388':'#bda679')
    if(w>20)line([[x0,y0],[x1,y1]],5.5,'#d2bf97')
  }
  for(const [x0,y0,x1,y1,w] of plan.lanes)line([[x0,y0],[x1,y1]],w,'#b59d70')
}
