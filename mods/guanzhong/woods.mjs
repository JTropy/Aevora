// The woods at the narrows: felled for timber, burnt to drive out an ambush,
// and slow to come back. Whole woods are kept as shares, single trees only
// when somebody took one down. No DOM or drawing. All numbers are game balance.
import {hash} from '../../web/land/pattern.mjs'
import {note,calendar} from '../fengxiang/api.mjs'
import {NARROWS,PLACES,placeOf,stateOf,watchOf,minuteNow,houses,standing,stationed} from './country.mjs'

export const AXES=50 // least men for the work
export const TIMBER=75 // rolling logs in one load
export const LOADS=4,FELL=2*600 // loads in a wood, and minutes of daylight to fell it
export const BLAZE=240,REGROW=1080,AREA=330 // minutes, days, metres
export const woodOf=(w,id)=>w.city.pass.land.wood?.[id]??{cut:0,ash:0}
const touch=(w,id)=>((w.city.pass.land.wood??={})[id]??={cut:0,ash:0})
export const cover=(w,id)=>{const v=woodOf(w,id);return Math.max(0,1-v.cut-v.ash)}
// Part of a hiding place is the slope itself; the rest is trees.
export const hideOf=(w,n)=>n.hide*(.35+.65*cover(w,n.id))
export const HIDDEN=3.6 // below this nobody would try an ambush
const no=text=>({ok:false,text})
// Which garrison near a wood could do the work.
export const crew=(w,id)=>PLACES.filter(p=>watchOf(p)?.id===id&&stateOf(w,p.id).n>=AXES).sort((a,b)=>stateOf(w,b.id).n-stateOf(w,a.id).n)[0]??null
const cutOff=w=>w.city.pass.shut>w.city.tick
// Solar month, 0 at the first of January. The city counts in lunar months.
export const month=city=>{const d=calendar(city);return ((d.month-1)+(d.day-1)/30+1.1)%12}
// How much of a wood a fire takes: little in the green of the summer rains.
export const dryness=city=>{const m=month(city);return m>=5.5&&m<8.8?.35:m>=3.6&&m<5.5?.7:.92}

export function fell(w,id){
  const v=woodOf(w,id),p=crew(w,id)
  if(!p)return no(`附近村里要驻有 ${AXES} 名以上厢军才能伐木`)
  if(cutOff(w))return no('南路断绝')
  if(v.by)return no('正在伐木')
  if(burning(w,id))return no('林子正烧着')
  if(cover(w,id)<.25)return no('这片林子已没有成材的树')
  touch(w,id).by=p.id;touch(w,id).left=FELL/LOADS
  note(w.city,p.name+'驻军进山伐木')
  return {ok:true}
}
export function halt(w,id){const v=woodOf(w,id);if(!v.by)return no('没有人在伐木');delete v.by;delete v.left;return {ok:true}}
export const burning=(w,id)=>{const v=woodOf(w,id);return v.fire!==undefined&&minuteNow(w)-v.fire<BLAZE}
export function burn(w,id){
  const n=NARROWS.find(n=>n.id===id),p=crew(w,id),l=w.city.pass.land
  if(!p)return no(`附近村里要驻有 ${AXES} 名以上厢军才能放火`)
  if(cutOff(w))return no('南路断绝')
  if(burning(w,id))return no('林子正烧着')
  if(cover(w,id)<.15)return no('没有什么可烧的了')
  const near=PLACES.filter(p=>Math.abs(p.s-n.s)<3500&&!p.post),v=touch(w,id)
  halt(w,id)
  v.from=v.ash;v.take=cover(w,id)*dryness(w.city);v.fire=minuteNow(w)
  // Our own men leave the hill first.
  for(const q of PLACES)if(l.v[q.id]?.lie===id)l.v[q.id].lie=undefined
  for(const q of near){const s=stationed(w,q.id);s.m=Math.max(0,s.m-10)}
  note(w.city,`${p.name}驻军放火烧林，附近村民怨声不小`,null,'bad')
  return {ok:true,share:v.take}
}
// One minute of axes and fire. `send` puts a load on the road.
export function woodsMove(w,send,tell,strike){
  const l=w.city.pass.land;if(!l.wood)return
  const now=minuteNow(w),m=w.city.tick%12*120+w.city.pass.min,day=m>=360&&m<960
  for(const [id,v] of Object.entries(l.wood)){
    const n=NARROWS.find(n=>n.id===id)
    if(v.fire!==undefined&&v.take){
      const t=Math.min(1,(now-v.fire)/BLAZE);v.ash=v.from+v.take*t
      // Whoever lies in wait there has to run, and not all get away.
      for(const b of [...l.bands])if(b.state==='lie'&&b.goal===id){const lost=Math.round(b.n*.35);b.n-=lost;b.seen=true;strike(b);tell(w,'fight',`山火逼出伏兵，游兵折 ${lost} 人后退走`,'good',b.at)}
      if(t>=.5&&!v.leapt){
        v.leapt=true
        const p=PLACES.filter(p=>!p.post&&standing(w,p.id)>0&&Math.abs(p.s-n.s)<1200).sort((a,b)=>Math.abs(a.s-n.s)-Math.abs(b.s-n.s))[0]
        if(p&&hash(w.city.seed+Math.floor(v.fire/7),p.x)<dryness(w.city)*.35){
          const s=stationed(w,p.id),left=houses(p.id).map((_,k)=>k).filter(k=>!s.b.includes(k)).slice(0,3)
          s.at=now-s.b.length*6;s.pace=6;s.b.push(...left);s.m=Math.max(0,s.m-15)
          tell(w,'raid',`山火蔓延到${p.name}，烧了 ${left.length} 户`,'bad',p.s)
        }
      }
      if(t>=1){delete v.take;delete v.from;delete v.leapt;delete v.fire;tell(w,'woods',v.ash>.6?'山林烧成一片焦木，藏不住人了':'林子太湿，只烧去一部分','',n.s)}
    }
    if(v.by){
      const s=l.v[v.by]
      if(!(s?.n>=AXES)||s.lie){delete v.by;delete v.left;continue}
      const lurking=l.bands.find(b=>b.state==='lie'&&b.goal===id&&!b.seen)
      if(lurking){lurking.seen=true;delete v.by;delete v.left;tell(w,'spy',`伐木的兵撞见游兵 ${lurking.n} 人，退回村里`,'bad',n.s);continue}
      if(day&&(v.left-=Math.min(2,s.n/100))<=0){
        const share=1/LOADS;v.cut=Math.min(1-v.ash,v.cut+share);v.left=FELL/LOADS
        send({kind:'wood',n:25,at:n.s,dir:1})
        if(cover(w,id)<.25){note(w.city,placeOf(v.by).name+'附近的林子已经伐尽');delete v.by;delete v.left}
      }
    }
  }
}
// A day of growth.
export function woodsDay(w){
  const l=w.city.pass.land
  for(const [id,v] of Object.entries(l.wood??{})){
    if(v.by||v.take)continue
    v.cut=Math.max(0,v.cut-1/REGROW);v.ash=Math.max(0,v.ash-1/REGROW)
    if(!v.cut&&!v.ash)delete l.wood[id]
  }
}

// Single trees, by where they stand.
export const treeKey=(x,y)=>Math.round(x)+','+Math.round(y)
export const MOST=400
export function axe(w,x,y){
  const l=w.city.pass.land,list=l.felled??=[],k=treeKey(x,y)
  if(list.includes(k))return no('这棵树已经砍了')
  list.push(k);if(list.length>MOST)list.shift()
  return {ok:true}
}
// What is left of a tree at this spot, if it is no longer standing. `chance` is
// the tree's own number: the share of a wood that is gone picks the same trees
// every time.
export function fateAt(w,metre,known){
  const l=w.city.pass.land,single=new Set(l.felled),woods=NARROWS.filter(n=>l.wood?.[n.id]).map(n=>({n,v:l.wood[n.id]})),r=AREA/metre
  const bare=known.filter(p=>l.v[p.id]?.cut),burnt=known.filter(p=>!l.v[p.id]?.cut&&l.v[p.id]?.b?.length)
  return (x,y)=>{
    if(single.size&&single.has(treeKey(x,y)))return 'stump'
    for(const {n,v} of woods)if(Math.hypot(x-n.at[0],y-n.at[1])<r){const c=hash(Math.round(x)+17,Math.round(y)-29);return c<v.cut?'stump':c<v.cut+v.ash?'snag':null}
    for(const p of bare)if(Math.hypot(x-p.x,y-p.y)*metre<260)return 'stump'
    for(const p of burnt)if(Math.hypot(x-p.x,y-p.y)*metre<260){const all=houses(p.id);if(l.v[p.id].b.some(k=>all[k]&&Math.hypot(all[k].x-x,all[k].y-y)*metre<14))return 'snag'}
    return null
  }
}
