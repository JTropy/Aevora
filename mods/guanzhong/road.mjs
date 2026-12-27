// The one road from the south gate of Fengxiang to the yard of the pass, as it
// is drawn on the land: out by the gate, through Guo and Baoji counties, up the
// valley. Pure geometry: metres along it in, places out.
import {createPlan} from '../../web/kit/plan.mjs'
import {createSite as citySite} from '../fengxiang/api.mjs'
import {createSite as passSite,ROAD,YARD,REACH} from '../sanguan/api.mjs'
import {createTown} from '../../web/land/towns.mjs'
import {world,degrees,course} from '../../web/land/features.mjs'
import {townSize} from '../../web/town.mjs'
import places from '../../web/data/guanzhong.json' with {type:'json'}
import courses from '../../web/data/roads.json' with {type:'json'}

const named=n=>places.find(p=>p.name===n)
function build(){
  const city=citySite(named('凤翔府').at,createPlan()),pass=passSite(),towns=['虢县','宝鸡县'].map(n=>createTown(named(n),townSize(named(n),1100)))
  const smooth=l=>course(l,0,0,1).p,line=(a,b)=>{
    const r=courses.find(r=>r.from===a&&r.to===b||r.from===b&&r.to===a),l=r.line.map(world)
    return r.from===a?l:l.reverse()
  }
  const enter=(l,...ends)=>smooth(ends.reduce((q,t)=>t.enter(q),l))
  const [guo,bao]=towns,yard=ROAD.indexOf(YARD)
  const parts=[enter(city.paths.s.map(city.globe),guo),[guo.at],enter(line('虢县','宝鸡县'),guo,bao),[bao.at],enter(line('宝鸡县','大散关'),bao,pass),smooth(ROAD.slice(yard).map(pass.globe)).reverse()]
  const points=[],runs=[0],marks=[]
  let last=null
  for(const [k,part] of parts.entries())for(const p of part){
    if(last){
      const lat=Math.atan(Math.sinh(Math.PI*(1-2*p[1]/2**26))),d=Math.hypot(p[0]-last[0],p[1]-last[1])*40075016.686*Math.cos(lat)/2**26
      if(d<.5)continue
      runs.push(runs.at(-1)+d)
    }
    points.push(p);last=p
    if(k===1||k===3)marks.push(runs.at(-1))
  }
  const inside=p=>Math.max(...pass.local(...p).map(Math.abs))<REACH-15
  const entry=runs[points.findIndex(inside)]
  return {points,runs,length:runs.at(-1),entry,marks,pass,city}
}
let made
export const road=()=>made??=build()
// World position and heading (x east, y north) at so many metres from the city.
export function along(s){
  const {points,runs,length}=road()
  s=Math.max(0,Math.min(length,s))
  let a=0,b=runs.length-1
  while(b-a>1){const m=a+b>>1;if(runs[m]<=s)a=m;else b=m}
  const p=points[a],q=points[b],f=(s-runs[a])/(runs[b]-runs[a])
  return {at:[p[0]+(q[0]-p[0])*f,p[1]+(q[1]-p[1])*f],turn:Math.atan2(p[1]-q[1],q[0]-p[0])}
}
export const lnglat=s=>degrees(...along(s).at)
// The same place in metres of the battlefield.
export const onField=s=>road().pass.local(...along(s).at)
export function whereabouts(s){
  const {marks:[guo,bao],entry,length}=road(),km=v=>Math.max(1,Math.round(v/1000))+' 公里'
  if(s>=length-300)return '已到关下'
  if(s>=entry)return '已到关后山谷'
  if(Math.abs(s-guo)<700)return '正过虢县'
  if(Math.abs(s-bao)<700)return '正过宝鸡县'
  return s<guo?s<1500?'在凤翔府南门外':'离凤翔 '+km(s):s<bao?'过虢县 '+km(s-guo):'过宝鸡县 '+km(s-bao)
}
