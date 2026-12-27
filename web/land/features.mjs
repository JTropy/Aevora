// Lines and settled ground as the live ground sees them: water in red, roads in
// green, village soil in blue. Built per tile from vectors in world units.
import {UNITS,VILLAGE,village} from './pattern.mjs'
export const world=([lng,lat])=>[(lng/360+.5)*UNITS,(.5-Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))/(2*Math.PI))*UNITS]
export const degrees=(x,y)=>[(x/UNITS-.5)*360,Math.atan(Math.sinh(Math.PI*(1-2*y/UNITS)))*180/Math.PI]
const round=(line,times)=>{
  for(let k=0;k<times&&line.length>2;k++){
    const out=[line[0]]
    for(let i=0;i<line.length-1;i++){
      const [a,b]=[line[i],line[i+1]]
      if(i)out.push([a[0]*.75+b[0]*.25,a[1]*.75+b[1]*.25])
      if(i<line.length-2)out.push([a[0]*.25+b[0]*.75,a[1]*.25+b[1]*.75])
    }
    out.push(line.at(-1));line=out
  }
  return line
}
export function course(line,width,rank=0,smooth=1){
  const p=round(line,smooth),b=[Infinity,Infinity,-Infinity,-Infinity]
  for(const [x,y] of p){b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y)}
  return {p,b,width,rank}
}
const touch=(l,b,m)=>l.b[0]<b[2]+m&&l.b[2]>b[0]-m&&l.b[1]<b[3]+m&&l.b[3]>b[1]-m
export const within=(lines,box,margin=0)=>lines.filter(l=>touch(l,box,margin))
// Distance from a point to the nearest line, less half its width.
export function clearance(lines,x,y){
  let best=Infinity
  for(const l of lines){
    if(x<l.b[0]-best||x>l.b[2]+best||y<l.b[1]-best||y>l.b[3]+best)continue
    for(let i=1;i<l.p.length;i++){
      const [a,c]=l.p[i-1],[d,e]=l.p[i],u=d-a,v=e-c,t=Math.max(0,Math.min(1,((x-a)*u+(y-c)*v)/(u*u+v*v||1)))
      best=Math.min(best,Math.hypot(x-a-t*u,y-c-t*v)-l.width/2)
    }
  }
  return best
}
export function villagesIn([a,b,c,d],site){
  const size=2**VILLAGE,list=[]
  for(let i=Math.floor((a-600)/size);i<=(c+600)/size;i++)for(let j=Math.floor((b-600)/size);j<=(d+600)/size;j++){
    const v=village(i,j,site)
    if(v&&v.x+v.r>a&&v.x-v.r<c&&v.y+v.r>b&&v.y-v.r<d)list.push(v)
  }
  return list
}
const SIZE=512,PAD=16
let canvas
export function paintFeatures(z,x,y,{rivers,roads,areas,cuts=[],site,metre}){
  canvas??=Object.assign(document.createElement('canvas'),{width:SIZE,height:SIZE})
  const c=canvas.getContext('2d',{willReadFrequently:false}),span=2**(26-z),k=(SIZE-2*PAD)/span,X=x*span,Y=y*span,m=PAD/k
  const box=[X-m,Y-m,X+span+m,Y+span+m]
  c.setTransform(1,0,0,1,0,0);c.globalCompositeOperation='source-over';c.globalAlpha=1
  c.fillStyle='#000';c.fillRect(0,0,SIZE,SIZE)
  c.globalCompositeOperation='lighten';c.lineCap=c.lineJoin='round'
  const trace=p=>{c.beginPath();for(let i=0;i<p.length;i++)c[i?'lineTo':'moveTo'](PAD+(p[i][0]-X)*k,PAD+(p[i][1]-Y)*k)}
  for(const l of within(rivers,box,400)){
    // Never thinner than the eye can follow, except for brooks from afar.
    const least=[3,2.3,1.7][l.rank],w=Math.max(l.width*k,least)
    const faint=l.rank===2?Math.max(.8,Math.min(1,l.width*k/1.7)):1
    trace(l.p)
    c.strokeStyle='#480000';c.lineWidth=w*1.35+Math.min(14/metre*k,6);c.stroke()
    c.strokeStyle='#a00000';c.lineWidth=w;c.globalAlpha=faint;c.stroke()
    c.strokeStyle='#ff0000';c.lineWidth=w*.62;c.stroke();c.globalAlpha=1
  }
  for(const a of areas){
    if(a.b[0]>box[2]||a.b[2]<box[0]||a.b[1]>box[3]||a.b[3]<box[1])continue
    trace(a.p)
    c.strokeStyle='#480000';c.lineWidth=16/metre*k;c.stroke()
    c.strokeStyle='#a00000';c.lineWidth=4/metre*k;c.stroke()
    c.fillStyle='#ff0000';c.fill(a.hole?'evenodd':'nonzero')
  }
  for(const l of within(roads,box,60)){
    trace(l.p);c.strokeStyle='#00ff00';c.globalAlpha=z<11?.7:1;c.lineWidth=Math.max(l.width*k,1.15);c.stroke();c.globalAlpha=1
  }
  // Where people are ferried over, the road stops at the water.
  c.globalCompositeOperation='multiply';c.lineCap='butt'
  for(const p of cuts){trace(p);c.strokeStyle='#ff00ff';c.lineWidth=Math.max(60/metre*k,3);c.stroke()}
  c.globalCompositeOperation='lighten';c.lineCap='round'
  if(z>=12)for(const v of villagesIn(box,site)){
    c.fillStyle='#0000c0'
    for(const h of v.houses){c.beginPath();c.arc(PAD+(h.x-X)*k,PAD+(h.y-Y)*k,24*k,0,7);c.fill()}
    c.strokeStyle='#008040';c.lineWidth=Math.max(6*k,.7)
    for(const lane of v.lanes){trace(lane);c.stroke()}
  }
  return canvas
}
