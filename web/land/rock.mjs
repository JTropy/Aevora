// Relief finer than the elevation model: on slopes that are steep already, the
// even incline is broken into cliffs and benches along the contour and cut by
// gullies. Invented from position, the same at every level; gentle ground and
// the measured battlefield are left exactly as they are.
import {hash,UNITS} from './pattern.mjs'
import {HALO,FIELD,DIM} from './sheet.mjs'
import measured from '../data/measured.json' with {type:'json'}
const smooth=(a,b,v)=>{v=Math.max(0,Math.min(1,(v-a)/(b-a)));return v*v*(3-2*v)}
function noise(x,y,k){
  x/=k;y/=k;const i=Math.floor(x),j=Math.floor(y);let u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v)
  return (hash(i+k,j)*(1-u)+hash(i+k+1,j)*u)*(1-v)+(hash(i+k,j+1)*(1-u)+hash(i+k+1,j+1)*u)*v
}
export const COURSE=54
// Where in its course of rock a height lies: the cliff takes up the first part.
export const courseAt=(x,y,h)=>((h-6*Math.sin(x/170)-5*Math.sin(y/130))/COURSE%1+1)%1
export const bold=(x,y,s)=>smooth(.20,.50,noise(x,y,460))*smooth(.40,.60,s)
export const BAND=.13,JUMP=.44
export const step=f=>f<BAND?f/BAND*JUMP:JUMP+(f-BAND)/(1-BAND)*(1-JUMP)
export function finer(x,y,h,s){
  const m=smooth(.30,.52,s);if(!m)return 0
  const f=courseAt(x,y,h),at=Math.floor((h-6*Math.sin(x/170)-5*Math.sin(y/130))/COURSE)
  // Some beds stand out for a stretch and then sink back into the slope.
  const cliff=(step(f)-f)*COURSE*bold(x,y,s)*smooth(.24,.55,noise(x+at*977,y-at*613,300))
  const ridge=1-Math.abs(2*noise(x,y,118)-1),small=noise(x,y,31)-.5
  return cliff+m*(1.4-4.6*ridge**4+2.2*small)
}
// Ground that rules were surveyed on keeps its measured shape.
const KEPT=measured.map(({at,reach})=>{const lat=at[1]*Math.PI/180;return {x:(at[0]/360+.5)*UNITS,y:(.5-Math.log(Math.tan(Math.PI/4+lat/2))/(2*Math.PI))*UNITS,r:reach/(40075016.686*Math.cos(lat)/UNITS)}})
export function carve(heights,z,x,y){
  if(z<14)return
  const span=2**(26-z),metre=40075016.686/Math.cosh(Math.PI*(1-2*(y+.5)/2**z))/UNITS,texel=span/FIELD*metre,d=Math.max(1,Math.round(42/texel)),raw=heights.slice()
  const near=KEPT.filter(k=>(x-1)*span<k.x+k.r*1.3&&(x+2)*span>k.x-k.r*1.3&&(y-1)*span<k.y+k.r*1.3&&(y+2)*span>k.y-k.r*1.3)
  for(let j=0;j<DIM;j++)for(let i=0;i<DIM;i++){
    const o=j*DIM,a=Math.min(DIM-1,i+d),b=Math.max(0,i-d),c=Math.min(DIM-1,j+d),e=Math.max(0,j-d)
    const s=Math.hypot((raw[o+a]-raw[o+b])/((a-b)*texel),(raw[c*DIM+i]-raw[e*DIM+i])/((c-e)*texel))
    if(s<.3)continue
    const X=(x+(i-HALO+.5)/FIELD)*span,Y=(y+(j-HALO+.5)/FIELD)*span
    let free=1
    for(const k of near)free=Math.min(free,smooth(1.02,1.22,Math.max(Math.abs(X-k.x),Math.abs(Y-k.y))/k.r))
    if(free)heights[o+i]+=finer(X,Y,raw[o+i],s)*free
  }
}
