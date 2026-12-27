// One clock for the city and the pass, and what goes between them. No DOM or
// drawing. The city keeps the list of parties on the road in its own save, so
// goods leave the granary and enter the list in one step. All rates are game
// balance; none is a record.
import {createClock} from '../../web/host/clock.mjs'
import {step as cityStep,CITY,order as cityOrder,granary,totals,note,TICKS} from '../fengxiang/api.mjs'
import {createPlan} from '../../web/kit/plan.mjs'
import {createBattle,beat,step as passStep,order as passOrder,say,START} from '../sanguan/api.mjs'
import {road,onField} from './road.mjs'
import {TIMBER} from './woods.mjs'
import {fresh,effort,reach,bridged,placeOf,bandOf,bandsMove,sendBand,meet,barred,countryDay,wayOf,minuteNow,recollect,homed,join as settleIn} from './country.mjs'

export const RATION=50 // man-days in a shi of grain
export const CARRY=3 // days of food in a soldier's own pack
export const HOUR=60,DAY=1440,WARNING=20,RAID=1200,PEACE=120,SHUT=30
// Metres a minute, and the hours of the day on the road: ox carts at a walk,
// 26 km in a day of ten hours, foot soldiers 37 km. Both are hard marches.
export const KINDS={
  grain:{name:'粮队',pace:43,from:6,to:16},
  arms:{name:'军械队',pace:43,from:6,to:16},
  men:{name:'厢军',pace:62,from:6,to:16},
  wood:{name:'木料队',pace:43,from:6,to:16},
}
export const OIL=3,STONES=300,ARMS=120
export const COST={grain:n=>Math.round(n*.15),men:n=>Math.round(n*.25),arms:()=>ARMS}
const empty=()=>({food:0,men:0,oil:0,stones:0})

// The first enemy is already known of when a city is first tied to the pass.
export function join(city,battle){
  city.pass??={due:sixAfter(city.tick+WARNING*TICKS),next:1,min:0,daily:100,trains:[],depot:empty(),shut:0,wars:0}
  city.pass.land??=fresh()
  // A fight that was over before the two were tied has no bearing on the city.
  if(battle.linked===undefined){battle.linked=battle.player==='d';if(battle.over)battle.settled=true}
  const w={city,battle,events:[]}
  if(fighting(w))align(w)
  recollect(w)
  return w
}
const sixAfter=t=>Math.floor(t/TICKS)*TICKS+3
export const minuteOfDay=w=>w.city.tick%TICKS*120+w.city.pass.min
export const waiting=w=>w.battle.linked&&!w.battle.over&&!w.battle.begun&&w.battle.tick===START
export const fighting=w=>w.battle.linked&&!w.battle.over&&!waiting(w)
// Between fights, the first one or any later one, with an enemy yet to come.
export const expecting=w=>!fighting(w)&&!drilling(w)&&w.city.pass.due>w.city.tick
export const drilling=w=>!w.battle.linked&&!w.battle.over
export const daysLeft=w=>Math.max(0,(w.city.pass.due-w.city.tick)/TICKS)
const tell=(w,type,text,tone='')=>w.events.push({type,text,tone})
// A city read back or begun anew takes the hour of the fight that is under way.
export function align(w){
  // Within a minute the battle already counts it, the city not yet.
  const at=w.battle.tick-(w.battle.part?1:0),hour=Math.floor(at/120)%TICKS
  w.city.pass.min=at%120
  while(w.city.tick%TICKS!==hour)cityStep(w.city)
}

// Sending. Nothing leaves unless all of it can.
export function send(w,kind,n=0){
  const {city}=w,p=city.pass,no=text=>({ok:false,text}),cost=COST[kind]?.(n)
  if(cost===undefined||kind!=='arms'&&!(n>0))return no('不明白要送什么')
  if(!city.roads.s)return no(p.shut>city.tick?'大散关失守，南路不通':'南路粮道已断，先恢复南门')
  if(city.cash<cost)return no('府库不足 '+cost+' 贯')
  if(kind==='grain'){
    if(totals(city).grain<n)return no('官仓不足 '+n+' 石')
    granary(city,createPlan(city.seed),-n)
  }
  if(kind==='men'){
    if(city.guard<n)return no('城中厢军不足 '+n+' 人')
    city.guard-=n
  }
  city.cash-=cost
  const c={id:p.next++,kind,n:kind==='arms'?1:n,cost,at:0,dir:1}
  // Those who go along to guard the carts come from the same companies.
  const guard=Math.min(p.land.escort,city.guard)
  if(kind!=='men'&&guard>=50){city.guard-=guard;c.escort=guard}
  p.trains.push(c)
  note(city,describe(c)+'出南门，往大散关')
  return {ok:true,train:c}
}
export const describe=c=>c.kind==='wood'?`滚木 ${TIMBER} 根`:c.kind==='arms'?`火油 ${OIL} 瓮、滚石 ${STONES} 方`:c.kind==='men'?`${c.back?'还乡兵':'厢军'} ${c.n} 人`:`粮 ${c.n} 石`
export const setDaily=(w,n)=>{w.city.pass.daily=[0,100,200].includes(n)?n:100}

// Where a party is bound, in metres of road from the city.
export const goal=(w,c)=>c.hunt&&bandOf(w,c.hunt)?bandOf(w,c.hunt).at:c.to?placeOf(c.to).s:c.dir>0?road().length:0
// Where it will be after so many more minutes of walking.
export function ahead(w,c,minutes=1){
  if(c.way){const {length,weight}=wayOf(c.way),step=KINDS[c.kind].pace*minutes/weight;return c.back?Math.min(length,c.at+step):Math.max(0,c.at-step)}
  const to=goal(w,c),b=bridged(w),d=to>=c.at?1:-1,s=reach(effort(c.at,b)+d*KINDS[c.kind].pace*minutes,b)
  return d>0?Math.min(to,s):Math.max(to,s)
}
// Minutes until a party is there, nights included.
export function eta(w,c){
  const k=KINDS[c.kind],b=bridged(w);let walk=(c.way?(c.back?wayOf(c.way).length-c.at:c.at)*wayOf(c.way).weight:Math.abs(effort(goal(w,c),b)-effort(c.at,b)))/k.pace,t=Math.max(0,(c.rise??0)-minuteNow(w)),m=(minuteOfDay(w)+t)%DAY
  while(walk>0){
    if(m<k.from*60){t+=k.from*60-m;m=k.from*60}
    if(m>=k.to*60){t+=DAY-m;m=0;continue}
    const q=Math.min(walk,k.to*60-m);walk-=q;t+=q;m+=q
  }
  return Math.ceil(t)
}
export const resting=(w,c)=>{const m=minuteOfDay(w),k=KINDS[c.kind];return !c.hunt&&(m<k.from*60||m>=k.to*60||c.rise>minuteNow(w))}

const NUMBER='一二三四五六七八九十'
function company(w,n,x,y,on=true,fed=true){
  const s=w.battle,k=s.units.filter(u=>u.city).length
  const u={id:s.units.length,side:'d',kind:'foot',name:'厢军'+(NUMBER[k]??k+1)+'营',men:n,full:n,x,y,on:-1,path:[],order:{type:'hold'},morale:74,tired:on?0:22,shots:0,state:'ok',busy:0,face:Math.PI,lost:0,city:true}
  s.units.push(u)
  if(fed)s.food.d+=n*CARRY
  return u
}
// Goods reach the yard. Without a fight to join they wait in the depot.
function deliver(w,c){
  if(c.escort)w.city.pass.trains.push({id:w.city.pass.next++,kind:'men',n:c.escort,cost:0,at:road().length,dir:-1})
  const s=w.battle,p=w.city.pass,to=s.linked&&!s.over
  if(c.kind==='grain'){if(to)s.food.d+=c.n*RATION;else p.depot.food+=c.n}
  else if(c.kind==='arms'){if(to){s.oil+=OIL;s.stones+=STONES}else{p.depot.oil+=OIL;p.depot.stones+=STONES}}
  else if(c.kind==='wood'){if(to)s.stones+=TIMBER;else p.depot.stones+=TIMBER}
  else if(to){const k=s.units.filter(u=>u.city).length;company(w,c.n,-205-k%3*34,-180-(k/3|0)*30,true,fighting(w))}
  else p.depot.men+=c.n
  const text=describe(c)+'运抵大散关'
  if(to)say(s,'凤翔'+describe(c)+(c.kind==='men'?'赶到':'运到'),'good')
  note(w.city,c.kind==='men'?describe(c)+'到达大散关':text,null,'good');tell(w,'arrive',c.kind==='men'?describe(c)+'到达大散关':text,'good')
}
function home(w,c){
  const {city}=w
  city.guard+=c.escort??0
  if(c.kind==='grain'){const put=granary(city,createPlan(city.seed),c.n);city.market+=c.n-put}
  else if(c.kind==='men')city.guard+=c.n
  else city.cash+=c.cost
  if(c.way)tell(w,'home',`${placeOf(c.way).name}${c.kind==='men'?'的兵':'的粮'}到了凤翔　${describe(c)}`,'good')
  note(city,c.way?`${placeOf(c.way).name}${describe(c)}到凤翔${c.kind==='grain'?'，入官仓':''}`:describe(c)+'回到凤翔',null,'good')
}
function march(w){
  const {city}=w,p=city.pass,{length,entry}=road(),war=fighting(w)
  for(const c of [...p.trains]){
    const gone=()=>p.trains.splice(p.trains.indexOf(c),1)
    // On the other roads there is no enemy, only distance.
    if(c.way){
      if(resting(w,c))continue
      c.at=ahead(w,c)
      if(c.back){if(c.at>=wayOf(c.way).length){gone();homed(w,c)}}
      else if(c.at<=0){gone();home(w,c)}
      continue
    }
    if(meet(w,c)){gone();continue}
    c.wait=barred(w,c)||undefined
    if(war&&c.dir>0&&!c.to&&c.at>=entry){
      // Inside the valley the enemy can reach a cart train, and will not wait.
      const [x,y]=onField(c.at),foe=w.battle.units.find(u=>u.side==='a'&&u.state==='ok'&&Math.hypot(u.x-x,u.y-y)<110)
      if(foe){
        gone()
        if(c.escort)p.trains.push({id:p.next++,kind:'men',n:c.escort,cost:0,at:entry-200,dir:-1})
        if(c.kind==='grain')w.battle.food.a+=c.n*RATION/2
        say(w.battle,'凤翔'+describe(c)+'被'+foe.name+'劫走','bad',[x,y]);note(w.city,describe(c)+'在大散关外被劫',null,'bad');tell(w,'raid',describe(c)+'在关后被劫','bad')
        continue
      }
      if(!w.battle.open.d){
        if(!c.held){c.held=true;tell(w,'held',describe(c)+'被阻在关后','bad');note(w.city,describe(c)+'被阻在大散关后',null,'bad')}
        continue
      }
    }
    c.held=false
    if(resting(w,c)||c.wait)continue
    const to=goal(w,c)
    if(c.to){if(Math.abs(to-c.at)>1)c.dir=to>c.at?1:-1}
    c.at=ahead(w,c)
    if(c.to){
      if(!c.hunt&&Math.abs(c.at-to)<1){
        const at=placeOf(c.to);gone()
        if(c.back){homed(w,c);continue}
        settleIn(w,c.to,c.n)
        note(city,`厢军 ${c.n} 人在${at.name}驻下`,null,'good');tell(w,'station',`厢军 ${c.n} 人在${at.name}驻下`,'good')
      }
      continue
    }
    if(c.dir<0){if(c.at<=0){gone();home(w,c)}}
    else if(c.kind==='men'&&war&&c.at>=entry){
      // Soldiers fight their way in as one more unit under the player's hand.
      gone()
      const [x,y]=onField(c.at),u=company(w,c.n,x,y,false)
      say(w.battle,`凤翔${describe(c)}赶到关后，编为${u.name}`,'good',[x,y]);note(w.city,describe(c)+'到达大散关',null,'good');tell(w,'arrive',describe(c)+'到达大散关','good')
      passOrder(w.battle,u.id,{type:'move',x:-190,y:-185},true)
    }else if(c.at>=length){gone();deliver(w,c)}
  }
}

export function begin(w){
  const {city,battle}=w,p=city.pass
  if(!waiting(w))return
  if(p.shut>city.tick)reopen(w)
  battle.begun=true;align(w)
  note(city,'攻军开始攻打大散关',null,'bad');tell(w,'war','攻军开始攻打大散关','bad')
  dispatch(w)
}
// The commander at the pass does not wait: let the hours run to six o'clock.
export function open(w){
  for(let i=0;i<DAY&&minuteOfDay(w)!==START;i++)minute(w,'pass')
  begin(w)
}
function dispatch(w){
  const p=w.city.pass
  if(!p.daily)return
  const r=send(w,'grain',p.daily)
  if(!r.ok){note(w.city,'每日粮队未能出发　'+r.text,null,'bad');tell(w,'short','每日粮队未能出发　'+r.text,'bad')}
}
function reopen(w){w.city.pass.shut=0;if(!w.city.roads.s)cityOrder(w.city,{type:'road',gate:'s',open:true})}

const NEWS=/撞破|登上|夺回|断粮|粮道|失守|得守|不复成军/
// What this mod does in a minute, signed up with a clock. The order is part of
// the rules: the fight, the hills, the road, then the city and its watchers.
// Whoever the player is not beside is led by a deputy. `city` is false when
// the city keeps its own time on the same clock.
export function signUp(w,clock,{city:own=true}={}){
  let told=null,heard=null
  const pass=()=>w.city.pass,off=[
    clock.keep(()=>minuteNow(w)),
    clock.every(1,(t,led)=>{
      const {battle}=w
      if(!fighting(w))return
      battle.auto=led!=='pass';told=battle.log.at(-1)
      passStep(battle)
      if(led!=='pass')for(const l of battle.log.slice(battle.log.lastIndexOf(told)+1))if(NEWS.test(l.text)&&!l.text.startsWith('攻军')){note(w.city,'大散关　'+l.text,null,l.tone);if(!battle.over)tell(w,'news','大散关　'+l.text,l.tone)}
    },{during:true,order:10}),
    clock.every(1,()=>{
      bandsMove(w,road().entry-60,fighting(w))
      march(w)
      if(fighting(w)&&minuteOfDay(w)===RAID&&pass().land.bands.length<2)sendBand(w,road().entry-60)
    },{during:true,order:20}),
    clock.every(1,t=>{pass().min=t%120},{order:0}),
    clock.every(120,()=>{heard=w.city.log.at(-1)},{order:5}),
    own&&clock.every(120,()=>cityStep(w.city),{order:CITY}),
    clock.every(DAY,()=>countryDay(w),{order:20}),
    clock.every(120,(t,led)=>{
      const {city}=w,p=pass()
      if(led!=='city')steward(w,heard)
      if(p.shut&&city.tick>=p.shut){reopen(w);note(city,'大散关收复，南路复通',null,'good')}
      if(expecting(w)&&p.due-city.tick===3*TICKS){note(city,'探报　攻军三日内就要攻关',null,'bad');tell(w,'alarm','探报　攻军三日内就要攻打大散关','bad')}
    },{order:30}),
    clock.every(1,()=>{
      const {city,battle}=w,p=pass()
      if(battle.over&&battle.linked&&!battle.settled)settle(w)
      if(p.min!==0||minuteOfDay(w)!==START)return
      // The daily carts set out as soon as the scouts give warning.
      if(fighting(w)&&battle.tick>START||expecting(w)&&p.due-city.tick<=3*TICKS)dispatch(w)
      else if(city.tick>=p.due&&!fighting(w)){
        if(drilling(w))p.due=sixAfter(city.tick+TICKS)
        else{if(battle.over)renew(w,'d',city.tick*31+city.seed>>>0);begin(w)}
      }
    },{order:40}),
  ].filter(Boolean)
  clocks.set(w,clock)
  return ()=>{clocks.delete(w);for(const f of off.reverse())f()}
}
// In the game all worlds share the public clock. One that was never signed up,
// as in the tests, gets a clock of its own.
const clocks=new WeakMap()
const clockOf=w=>{if(!clocks.has(w))signUp(w,createClock());return clocks.get(w)}
export const minute=(w,led)=>{clockOf(w).minute(led)}
// A tenth of a minute at the pass; the rest of the world moves on the minute.
export function tenth(w){
  if(fighting(w)&&w.battle.part!==9){w.battle.auto=false;beat(w.battle);return false}
  minute(w,'pass');return true
}
export const advance=(w,minutes,led)=>{clockOf(w).advance(minutes,led)}
function steward(w,last){
  const {city}=w,fire=city.lots.some(l=>l.s===1)
  if(fire&&!city.brigade)cityOrder(city,{type:'brigade'})
  for(const l of city.log.slice(city.log.lastIndexOf(last)+1))if(l.tone==='bad'&&/火|官仓|军/.test(l.text)&&!/大散关/.test(l.text))tell(w,'city','凤翔府　'+l.text,'bad')
}

// The end of a fight, once: the city's men go home, the road pays the price.
function settle(w){
  const {city,battle}=w,p=city.pass,won=battle.over.winner==='d',{length,entry}=road()
  battle.settled=true;p.wars++
  const men=battle.units.reduce((n,u)=>n+(u.city&&u.state!=='gone'?Math.floor(u.men):0),0),back=won?men:Math.floor(men*.6)
  for(const c of p.trains)if(c.dir>0&&!c.to&&!c.way){c.dir=-1;c.held=false}
  if(back)p.trains.push({id:p.next++,kind:'men',n:back,cost:0,at:won?length:entry,dir:-1})
  battle.back=back
  // The hills empty when the pass holds. When it falls, raiders burn the valley.
  if(won)p.land.bands=[]
  else for(let i=0;i<3;i++)sendBand(w,entry-60,true)
  p.due=sixAfter(city.tick+PEACE*TICKS)
  city.mood=city.mood.map(m=>Math.max(0,Math.min(100,m+(won?5:-10))))
  if(won){city.cash+=500;note(city,'大散关得守，朝廷赏钱 500 贯',null,'good')}
  else{
    p.shut=city.tick+SHUT*TICKS
    if(city.roads.s)cityOrder(city,{type:'road',gate:'s',open:false})
    note(city,'大散关失守，南路断绝，人心惶惶',null,'bad')
  }
  tell(w,'settled',won?'大散关得守':'大散关失守，南路断绝',won?'good':'bad')
}

// A new fight. What the city sent and was not used up waits in the depot.
export function renew(w,player,seed){
  const p=w.city.pass,old=w.battle,d=p.depot
  if(old.linked&&!old.settled){
    if(old.tick===START){
      const base=createBattle({linked:true})
      d.food+=Math.max(0,Math.round((old.food.d-base.food.d)/RATION));d.oil+=Math.max(0,old.oil-base.oil);d.stones+=Math.max(0,old.stones-base.stones)
    }
    d.men+=old.units.reduce((n,u)=>n+(u.city&&u.state!=='gone'?Math.floor(u.men):0),0)
    if(!waiting(w))p.due=sixAfter(w.city.tick+WARNING*TICKS)
  }else if(old.settled&&p.shut>w.city.tick)reopen(w)
  w.battle=createBattle({seed,player,linked:player==='d'})
  if(player==='d'){
    const s=w.battle
    s.food.d+=d.food*RATION;s.oil+=d.oil;s.stones+=d.stones
    for(let left=d.men,k=0;left>=20;k++){const n=Math.min(200,left);left-=n;company(w,n,-205-k%3*34,-180-(k/3|0)*30,true,false)}
    p.depot=empty()
  }
  return w.battle
}
// A city begun anew knows nothing of the men of the last one.
export function refound(w,city){
  for(const u of w.battle.units)u.city=false
  w.city=city;w.battle.settled??=!!w.battle.over
  city.pass=undefined
  Object.assign(w,{city:join(city,w.battle).city})
}
