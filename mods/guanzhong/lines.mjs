// The roads of Guanzhong beyond the one to the pass, as they are drawn: bent to
// the gates of the towns they join. Geometry only; shared by the survey tool
// and the rules.
import {createTown} from '../../web/land/towns.mjs'
import {world,course} from '../../web/land/features.mjs'
import {townSize} from '../../web/town.mjs'
import {road} from './road.mjs'
import near from '../../web/data/guanzhong.json' with {type:'json'}
import world_ from '../../web/data/places.json' with {type:'json'}
import courses from '../../web/data/roads.json' with {type:'json'}

const places=[...near,world_.find(p=>p.name==='京兆府')]
export const HOME='凤翔府'
const TRUNK=new Set(['凤翔府','虢县','宝鸡县','大散关']),inside=n=>{const [x,y]=places.find(p=>p.name===n).at;return x>106.8&&x<110.32&&y>34.05&&y<35.25}
export const ROADS=courses.filter(r=>inside(r.from)&&inside(r.to)&&!(TRUNK.has(r.from)&&TRUNK.has(r.to)))
const towns=new Map()
export function townOf(name){
  if(!towns.has(name)){const p=placeAt(name);towns.set(name,(!p.kind||p.kind==='城邑')&&name!==HOME?createTown(p,townSize(p,1100)):null)}
  return towns.get(name)
}
export const placeAt=name=>places.find(p=>p.name===name)
export const metreAt=y=>40075016.686/Math.cosh(Math.PI*(1-2*y/2**26))/2**26
export function measure(points){
  const runs=[0]
  for(let i=1;i<points.length;i++)runs.push(runs[i-1]+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1])*metreAt(points[i][1]))
  return runs
}
const made=[]
// Points of road k from its first town to its second, in world units.
export function lineOf(k){
  if(made[k])return made[k]
  const r=ROADS[k],away=r.from===HOME?r.to:r.to===HOME?r.from:null
  let l=r.line.map(world)
  if(away){
    const {city}=road(),gate=away==='岐山县'?'e':'w';l=city.paths[gate].map(city.globe)
    l=townOf(away).enter(l);if(r.to===HOME)l=[...l].reverse()
  }else for(const n of [r.from,r.to])l=townOf(n)?.enter(l)??l
  const points=course(l,0,0,1).p.filter((p,i,a)=>!i||Math.hypot(p[0]-a[i-1][0],p[1]-a[i-1][1])>1),runs=measure(points)
  return made[k]={points,runs,length:runs.at(-1)}
}
export function pointOn({points,runs,length},s){
  s=Math.max(0,Math.min(length,s))
  let a=0,b=runs.length-1
  while(b-a>1){const m=a+b>>1;if(runs[m]<=s)a=m;else b=m}
  const p=points[a],q=points[b],f=(s-runs[a])/((runs[b]-runs[a])||1)
  return {at:[p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f],turn:Math.atan2(p[1]-q[1],q[0]-p[0])}
}
