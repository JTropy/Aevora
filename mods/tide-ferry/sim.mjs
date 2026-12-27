// The rules of the ferry, in turns of one double-hour. The game keeps its own
// calendar: the public clock would also move the city and the siege elsewhere.
import {stream} from '../../web/kit/random.mjs'

export const WATCHES='子丑寅卯辰巳午未申酉戌亥',LENGTH=10,GOAL=360,FULL=40,HALF=20,REPAIR=30
const FIRST=11,DAWN=3,DUSK=9
// The table for spring and autumn in 咸淳临安志, book 31: the name of each day's
// tide and the double-hours in which it comes. It repeats in the second half
// of a month. The sixth day is printed 渐大, which does not fit its neighbours;
// the winter table has 渐小. How strong each is, 1 to 3, is made up.
export const TIDES=[['大','午子',3],['大','未子',3],['大','未丑',3],['大','未丑',3],['下岸','申寅',2],['渐小','寅申',2],['渐小','卯酉',2],['渐小','卯酉',2],
  ['小','辰酉',1],['交泽','辰戌',1],['起水','巳戌',1],['渐大','巳亥',2],['渐大','巳亥',2],['渐大','午亥',2],['极大','午子',3]]

export const fresh=(seed=7)=>({seed,turn:0,day:0,watch:DAWN,waiting:30,carried:0,lost:0,left:0,cash:40,log:['码头上已有三十人等船。'],over:null})
export const moonDay=s=>(FIRST-1+s.day)%30+1
export function tideOf(day){
  const [name,when,force]=TIDES[(day-1)%15]
  return {name,force,watches:[...when].map(w=>WATCHES.indexOf(w)).sort((a,b)=>a-b)}
}
// 0 as the water comes in, 1 and 2 full, 3 falling, 4 low, 5 low with the next
// tide one double-hour off. Tides are five to seven double-hours apart.
export function phase(day,watch){
  const {watches}=tideOf(day),since=Math.min(...watches.map(w=>(watch-w+12)%12)),next=Math.min(...watches.map(w=>(w-watch+12)%12))
  return since&&next===1?5:Math.min(since,4)
}
export const water=p=>['潮头正到','潮平水满','潮平水满','水在退','沙洲露出','水枯，潮头将至'][p]
export function risk(day,watch,load){
  const p=phase(day,watch),{force}=tideOf(day),full=load>HALF
  return {sink:p===0?.15*force+(full?.2:0):0,ground:p<3?0:[.1,.3,.5][p-3]+(full?.25:0),swept:p===5&&force>1}
}

const chance=s=>stream(s.seed*1000+s.turn++)()
const say=(s,text)=>{s.log.push(`${dayName(moonDay(s))}${WATCHES[s.watch]}时　${text}`);s.log=s.log.slice(-5);return text}
export function dayName(d){
  const n='一二三四五六七八九十'
  return d<=10?'初'+n[d-1]:d<20?'十'+n[d-11]:d===20?'二十':d<30?'廿'+n[d-21]:'三十'
}
function pass(s,watches){
  for(let i=0;i<watches&&!s.over;i++){
    s.watch++
    if(s.watch>DUSK){
      // Whoever has not got away by dusk may look for another crossing.
      const gone=Math.floor(s.waiting/2);s.waiting-=gone;s.left+=gone
      s.watch=DAWN;s.day++
      if(s.day>=LENGTH){s.over=s.carried>=GOAL&&!s.lost?'good':s.carried>=GOAL?'dear':'short';return}
    }
    s.waiting+=6+Math.floor(chance(s)*9)
  }
}
export function wait(s){
  if(s.over)return {ok:false,text:'这一旬已经结束'}
  pass(s,1);return {ok:true,text:'等了一个时辰'}
}
// Out and back takes two double-hours. The return trip is taken to be safe.
export function sail(s,load){
  if(s.over)return {ok:false,text:'这一旬已经结束'}
  if(load!==HALF&&load!==FULL)return {ok:false,text:'只能半载或满载'}
  if(s.waiting<load)return {ok:false,text:`等船的不足 ${load} 人`}
  const r=risk(moonDay(s),s.watch,load),grounded=chance(s)<r.ground,sunk=chance(s)<r.sink||grounded&&r.swept
  s.waiting-=load
  let text,time=2
  if(sunk){
    const drowned=Math.ceil(load*(.2+.3*chance(s)))
    s.lost+=drowned;s.carried+=load-drowned;s.cash-=REPAIR;time=DUSK-DAWN+1
    text=`${grounded?'搁浅后被潮头打翻':'迎上潮头翻了船'}，溺亡 ${drowned} 人，修船 ${REPAIR} 贯，停渡一日`
  }else if(grounded){s.carried+=load;time=4;s.cash+=load/20;text=`在沙洲搁浅，费了四个时辰才把 ${load} 人送到，渡钱减半`}
  else{s.carried+=load;s.cash+=load/10;text=`${load} 人平安到西兴，得 ${load/10} 贯`}
  say(s,text);pass(s,time)
  return {ok:true,text,sunk,grounded}
}
export const VERDICT={good:'人都平安过了江，渡口有口碑。',dear:'人数够了，却有人葬身江中，监渡官被问责。',short:'滞留的人太多，渡口换了别人来管。'}
