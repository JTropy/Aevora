// City simulation. No DOM, clock or rendering here: the same state and orders
// always give the same result. One tick is a shichen (two hours), 12 per day.
// Grain is in shi, cash in guan, price in wen per dou. The numbers are game
// balance, not reconstructed statistics.
import {createPlan,stream,BUILDS,GATES,VERSION} from '../../web/kit/plan.mjs'
export const TICKS=12,NORMAL=60
import {OK,FIRE,RUIN,WORK,CLEAR} from '../../web/kit/lots.mjs'
export {OK,FIRE,RUIN,WORK,CLEAR}
const EAT=.016,FARMERS=42000,KEEP=[5,16,40],AFFORD=[105,210,560],TAX={low:.055,mid:.095,high:.15}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))

function draw(s){
  const v=stream(s.rng)()
  s.rng=s.rng+0x6D2B79F5>>>0
  return v
}
function fresh(plan){
  const rand=stream(plan.seed^0x5eed)
  return plan.lots.map(l=>{
    const n=l.cap?Math.max(1,Math.round(l.cap*(.72+rand()*.25))):0
    return {k:l.kind,s:OK,n,f:n*EAT*KEEP[l.rich]*(.5+rand()*.5),h:0,g:l.kind==='granary'?Math.round(l.size*.62):0,p:0}
  })
}
export function createCity(seed=1100){
  const plan=createPlan(seed),lots=fresh(plan)
  const s={v:VERSION,seed,tick:59*TICKS,rng:seed*7919>>>0,lots,mood:plan.wards.map(w=>62+w.rich*4),
    price:NORMAL,market:0,rural:125000,cash:2600,guard:800,away:0,dead:0,burnt:0,
    roads:{e:true,s:true,w:true,n:true},tax:'mid',store:'hold',brigade:false,
    wind:{dir:.6,force:.5},rain:false,log:[],history:[],flags:{}}
  s.norm=people(s)*EAT;s.market=s.norm*20
  record(s)
  return s
}
export const people=s=>s.lots.reduce((n,l)=>n+l.n,0)
export const day=s=>Math.floor(s.tick/TICKS)
// When in a two-hour watch the city takes its step, see signUp in guanzhong/sim.
export const CITY=10
export const calendar=s=>{const d=day(s);return {year:1100+Math.floor(d/360),month:Math.floor(d%360/30)+1,day:d%30+1,hour:s.tick%TICKS}}
const size=(plan,l,i)=>l.k!=='granary'?0:plan.lots[i].kind==='granary'?plan.lots[i].size:BUILDS.granary.size
const usable=l=>l.s===OK||l.s===FIRE

export function totals(s){
  const plan=createPlan(s.seed)
  let pop=0,vacant=0,ruins=0,burning=0,grain=0,room=0,homes=0
  s.lots.forEach((l,i)=>{
    pop+=l.n
    if(l.k==='home'||l.k==='shop'){
      homes++
      if(l.s===OK&&!l.n)vacant++
    }
    if(l.s===RUIN)ruins++
    if(l.s===FIRE)burning++
    if(l.k==='granary'&&usable(l)){grain+=l.g;room+=size(plan,l,i)}
  })
  const mood=s.mood.reduce((a,b)=>a+b,0)/s.mood.length
  return {pop,vacant,ruins,burning,grain,room,homes,mood,cover:s.market/Math.max(1,pop*EAT)}
}
export function wardTotals(s,ward){
  const plan=createPlan(s.seed),t={pop:0,homes:0,vacant:0,ruins:0,burning:0,hunger:0,mood:s.mood[ward]}
  for(const p of plan.lots){
    if(p.ward!==ward)continue
    const l=s.lots[p.i]
    t.pop+=l.n;t.hunger+=l.h*l.n
    if(l.k==='home'||l.k==='shop'){t.homes++;if(l.s===OK&&!l.n)t.vacant++}
    if(l.s===RUIN)t.ruins++
    if(l.s===FIRE)t.burning++
  }
  t.hunger/=Math.max(1,t.pop)
  return t
}
export function note(s,text,lot=null,tone=''){
  s.log.push({t:s.tick,text,lot,tone})
  if(s.log.length>60)s.log.shift()
}
function record(s){
  s.history.push([Math.round(s.price),people(s)])
  if(s.history.length>240)s.history.shift()
}
function active(s,plan,kind){return plan.lots.filter(p=>s.lots[p.i].k===kind&&s.lots[p.i].s===OK)}
const reach=(p,places)=>places.reduce((m,o)=>Math.min(m,Math.hypot(o.x-p.x,o.y-p.y)),Infinity)
export function localPrice(s,p,markets=active(s,createPlan(s.seed),'market')){
  return s.price*(1+.3*clamp((reach(p,markets)-220)/600,0,1))
}
// Move grain in or out of standing granaries. Returns the amount that fit.
export function granary(s,plan,amount){
  let left=Math.abs(amount)
  s.lots.forEach((l,i)=>{
    if(l.k!=='granary'||l.s!==OK||left<=0)return
    const move=Math.min(left,amount>0?Math.max(0,size(plan,l,i)-l.g):l.g)
    l.g+=amount>0?move:-move;left-=move
  })
  return Math.abs(amount)-left
}
function shelter(s,plan,i,n){
  const ward=plan.lots[i].ward
  for(const [near,factor] of [[true,1],[false,1],[true,1.4]])for(const p of plan.lots){
    if(!n)return
    const l=s.lots[p.i]
    if(p.i===i||!p.cap||l.s!==OK||(l.k!=='home'&&l.k!=='shop')||near!==(p.ward===ward))continue
    const move=Math.min(n,Math.floor(p.cap*factor)-l.n)
    if(move>0){l.n+=move;n-=move}
  }
  s.away+=n
}

function burn(s,plan){
  const burning=[]
  s.lots.forEach((l,i)=>{if(l.s===FIRE)burning.push(i)})
  if(!burning.length)return
  const towers=active(s,plan,'tower'),lit=[]
  let crews=s.brigade?Math.floor(s.guard/50):0
  // Crews work the edge of a fire first, where there is most left to save.
  const fresh_=i=>plan.near[i].filter(o=>o.gap<8&&s.lots[o.i].s===OK).length
  const order=burning.map(i=>[i,fresh_(i)]).sort((a,b)=>b[1]-a[1]||a[0]-b[0])
  for(const [i] of order){
    const l=s.lots[i],p=plan.lots[i]
    let stop=.015+(s.rain?.3:0)+(reach(p,towers)<320?.13:0)
    if(crews-->0)stop+=.2
    if(draw(s)<stop){l.s=OK;l.p=0;continue}
    for(const o of plan.near[i]){
      const t=s.lots[o.i]
      if(t.s!==OK&&t.s!==WORK||t.k==='garden')continue
      const wind=1+Math.cos(o.dir-s.wind.dir)*s.wind.force
      const tough=t.k==='yamen'||t.k==='temple'?.35:1
      if(draw(s)<.1*Math.exp(-o.gap/5)*wind*tough*(s.rain?.3:1))lit.push(o.i)
    }
    l.p+=1/7
    if(l.p>=1){
      const n=l.n,lost=n?Math.min(n,Math.floor(n*.012+draw(s))):0
      s.dead+=lost;l.n=0;l.f=0;l.h=0;l.g=0;l.s=RUIN;l.p=0;s.burnt++
      if(n-lost)shelter(s,plan,i,n-lost)
      s.mood[p.ward]=Math.max(0,s.mood[p.ward]-.35)
      if(p.name)note(s,p.name+'焚毁',i,'bad')
    }
  }
  for(const i of lit)if(s.lots[i].s!==FIRE){s.lots[i].s=FIRE;s.lots[i].p=0}
  if(!s.lots.some(l=>l.s===FIRE)){
    note(s,'火已扑灭，共焚毁 '+(s.burnt-(s.flags.burnt||0))+' 处','','good')
    s.brigade=false
  }
}
function ignite(s,plan,i,text){
  if(!s.lots.some(l=>l.s===FIRE))s.flags.burnt=s.burnt
  s.lots[i].s=FIRE;s.lots[i].p=0
  note(s,plan.wards[plan.lots[i].ward].name+text,i,'bad')
}

function daily(s,plan){
  const d=day(s),date=d%360
  s.wind={dir:draw(s)*Math.PI*2,force:.15+draw(s)*.75}
  s.rain=draw(s)<(date>=150&&date<270?.24:.1)
  if(date===145){s.rural+=145000;note(s,'夏麦入仓，乡间有粮','','good')}
  if(date===250){s.rural+=215000;note(s,'秋粮收割完毕','','good')}
  s.rural=Math.max(0,s.rural-(FARMERS+s.away)*EAT)

  // Wagons only arrive on open roads. Other roads absorb part of a closure.
  const pop=people(s),need=pop*EAT
  const open=GATES.reduce((n,g)=>n+(s.roads[g.key]?g.share:0),0)
  const pull=clamp((s.price/NORMAL)**.7,.45,1.7)
  // Road capacity is fixed, so a shrunken city can still live off one road.
  const flow=Math.min(s.rural*.05,need*pull,s.norm*open*1.25*Math.min(1.3,pull))*Math.min(1,s.rural/25000)
  s.rural-=flow;s.market+=flow;s.flow=flow

  if(s.store==='buy'&&s.price<80){
    const cost=s.price*1.03/100,want=Math.min(160,s.market*.05,s.cash/cost)
    const got=granary(s,plan,want)
    s.market-=got;s.cash-=got*cost
  }
  if(s.store==='sell'&&s.price>70){
    const sold=granary(s,plan,-need*.55)
    s.market+=sold;s.cash+=sold*.68
  }

  const markets=active(s,plan,'market'),stores=active(s,plan,'granary').filter(p=>s.lots[p.i].g>0)
  const orders=[]
  let demand=0
  s.lots.forEach((l,i)=>{
    if(!l.n)return
    const p=plan.lots[i],eat=l.n*EAT,price=localPrice(s,p,markets)
    const share=Math.min(1,AFFORD[p.rich]/price)
    const refill=price<95?Math.max(0,eat*KEEP[p.rich]-l.f)*.12:0
    const want=eat*share+refill
    demand+=want
    orders.push([i,l,p,eat,want])
  })
  const ration=Math.min(1,s.market/Math.max(.001,demand))
  let aid=s.store==='aid'?totals(s).grain:0
  for(const [i,l,p,eat,want] of orders){
    const got=want*ration
    s.market=Math.max(0,s.market-got);l.f+=got
    let ate=Math.min(l.f,eat);l.f-=ate
    if(aid>0&&ate<eat*.98){
      const far=reach(p,stores),give=Math.min(aid,(eat-ate)*(far<420?.95:far<800?.55:.25))
      const from=granary(s,plan,-give)
      ate+=from;aid-=from
    }
    const gap=1-ate/eat
    l.h=clamp(l.h+(gap>.05?gap:-.6),0,30)
    if(l.h>5&&draw(s)<(l.h-5)*.022){
      const leave=Math.min(l.n,3+Math.floor(draw(s)*4))
      if(open){l.n-=leave;s.away+=leave}
      else if(l.h>14){const lost=Math.min(l.n,1+Math.floor(draw(s)*2));l.n-=lost;s.dead+=lost}
      if(!l.n){l.f=0;l.h=0}
    }
  }

  const now=people(s),cover=s.market/Math.max(1,now*EAT)
  s.price+=(clamp(NORMAL*(20/Math.max(.4,cover))**.72,32,900)-s.price)*.24
  if(s.away&&s.price<85&&open){
    let back=Math.min(s.away,Math.ceil(s.away*.02))
    const at=Math.floor(draw(s)*s.lots.length)
    for(let j=0;j<s.lots.length&&back;j++){
      const i=(at+j*7)%s.lots.length,l=s.lots[i],room=plan.lots[i].cap-l.n
      if(l.s!==OK||(l.k!=='home'&&l.k!=='shop')||room<2)continue
      const n=Math.min(back,room,5);l.n+=n;back-=n;s.away-=n
    }
  }

  // Soldiers draw rations and pay before anything else can be promised them.
  const ration_=s.guard*.02,fed=granary(s,plan,-ration_)
  if(ration_&&fed<ration_*.9)s.guard-=Math.min(s.guard,Math.ceil(s.guard*.012))
  if(d%30===0){
    let tax=0
    s.lots.forEach((l,i)=>{tax+=l.n*TAX[s.tax]*[.5,1,2][plan.lots[i].rich]*(1-Math.min(1,l.h/12))})
    const cost=520+s.guard*.95
    s.cash+=tax-cost
    note(s,'本月税入 '+Math.round(tax)+' 贯，支出 '+Math.round(cost)+' 贯')
    if(s.cash<0){s.cash=0;s.guard-=Math.ceil(s.guard*.08);note(s,'欠饷，厢军逃亡','','bad')}
  }

  const stat=plan.wards.map(()=>({n:0,h:0,homes:0,empty:0,ruin:0}))
  s.lots.forEach((l,i)=>{
    const p=plan.lots[i],w=stat[p.ward]
    w.n+=l.n;w.h+=l.n*l.h
    if(p.cap){w.homes++;if(l.s===OK&&!l.n)w.empty++;if(l.s===RUIN)w.ruin++}
    if(l.s===WORK){
      l.p+=1/(BUILDS[l.k]?.days||20)
      if(l.p>=1-1e-9){l.s=OK;l.p=0;if(l.k!=='home')note(s,plan.wards[p.ward].name+'的'+BUILDS[l.k].name+'建成',i,'good')}
    }
    if(l.s===RUIN&&p.cap&&s.price<100&&s.mood[p.ward]>45&&draw(s)<.005){l.s=WORK;l.k='home';l.p=0}
  })
  stat.forEach((w,i)=>{
    if(!w.homes)return
    const target=74-w.h/Math.max(1,w.n)*6-{low:-5,mid:3,high:22}[s.tax]-35*w.empty/w.homes-55*w.ruin/w.homes-clamp((s.price-90)*.08,0,18)
    s.mood[i]=clamp(s.mood[i]+(target-s.mood[i])*.07,0,100)
  })

  if(!s.lots.some(l=>l.s===FIRE)){
    const angry=s.mood.findIndex((m,i)=>stat[i].homes&&m<26)
    const dry=s.rain?0:date<120||date>300?.006:.003
    const arson=angry>=0&&draw(s)<.025
    if(arson||draw(s)<dry){
      const pool=plan.lots.filter(p=>s.lots[p.i].s===OK&&p.cap&&(!arson||p.ward===angry))
      if(pool.length)ignite(s,plan,pool[Math.floor(draw(s)*pool.length)].i,arson?'民变纵火':'失火')
    }
  }
  const alarm=(key,on,text)=>{if(on&&!s.flags[key])note(s,text,null,'bad');s.flags[key]=on}
  alarm('dear',s.price>(s.flags.dear?95:130),'粮价腾贵，贫户买不起整日口粮')
  alarm('bare',cover<(s.flags.bare?8:4),'市面存粮不足四日')
  alarm('store',totals(s).grain<(s.flags.store?900:500),'官仓将空，厢军口粮难继')
  alarm('flight',s.away>(s.flags.flight?150:400),'饥民出城逃荒')
  record(s)
}
export function step(s,n=1){
  const plan=createPlan(s.seed)
  while(n-->0){
    s.tick++
    burn(s,plan)
    if(s.tick%TICKS===0)daily(s,plan)
  }
  return s
}

export const RECRUIT=300
const CLEARING=6
export function quote(s,i,kind){
  const l=s.lots[i],p=createPlan(s.seed).lots[i]
  if(l.s===FIRE||l.s===WORK)return null
  if(p.name)return null
  if(kind==='clear')return l.s===CLEAR||l.k==='garden'?null:CLEARING
  if(l.s===OK&&l.k===kind)return null
  return BUILDS[kind]?BUILDS[kind].cash+(l.s===OK&&l.k!=='garden'?CLEARING:0):null
}
// Every player decision goes through here, so orders can later be replayed.
export function order(s,o){
  const plan=createPlan(s.seed),l=s.lots[o.lot],no=text=>({ok:false,text})
  // While the pass is lost nothing the city does opens the road to it.
  if(o.type==='road'&&o.gate==='s'&&o.open&&s.pass?.shut>s.tick)return no('大散关失守，南路不通')
  if(o.type==='road'){s.roads[o.gate]=o.open;note(s,GATES.find(g=>g.key===o.gate).name.replace('门','')+'路粮道'+(o.open?'恢复':'断绝'),null,o.open?'good':'bad');return {ok:true}}
  if(o.type==='tax'&&TAX[o.value]){s.tax=o.value;return {ok:true}}
  if(o.type==='store'&&['hold','sell','aid','buy'].includes(o.value)){s.store=o.value;return {ok:true}}
  if(o.type==='brigade'){
    if(!s.brigade&&s.cash<80)return no('府库不足 80 贯')
    if(!s.brigade)s.cash-=80
    s.brigade=!s.brigade;return {ok:true}
  }
  if(o.type==='recruit'){
    if(s.cash<RECRUIT)return no('府库不足 '+RECRUIT+' 贯')
    if(s.guard>=1200)return no('厢军已满额')
    // One man from each household that can spare him, spread over the city.
    let left=100
    for(let j=0;j<s.lots.length&&left;j++){const h=s.lots[(j*37+s.tick)%s.lots.length];if(h.k==='home'&&h.s===OK&&h.n>3){h.n--;left--}}
    if(left===100)return no('城中募不到人')
    s.cash-=RECRUIT;s.guard+=100-left;s.mood=s.mood.map(m=>Math.max(0,m-1))
    note(s,'募得厢军 '+(100-left)+' 人');return {ok:true}
  }
  if(!l)return no('未选中房屋')
  if(o.type==='fire'){
    if(l.s!==OK||l.k==='garden')return no('此处无屋可燃')
    ignite(s,plan,o.lot,'失火');return {ok:true}
  }
  const cost=quote(s,o.lot,o.type==='clear'?'clear':o.kind)
  if(cost===null)return no('此处现在不能动工')
  if(s.cash<cost)return no('府库不足 '+cost+' 贯')
  s.cash-=cost
  const n=l.n
  if(n)s.mood[plan.lots[o.lot].ward]=Math.max(0,s.mood[plan.lots[o.lot].ward]-1)
  if(l.k==='granary'&&l.g){const grain=l.g;l.g=0;const kept=l.k;l.k='';granary(s,plan,grain);l.k=kept}
  Object.assign(l,{n:0,f:0,h:0,g:0,p:0,s:o.type==='clear'?CLEAR:WORK})
  if(o.type==='build')l.k=o.kind
  if(n)shelter(s,plan,o.lot,n)
  return {ok:true}
}

// A save holds the seed and only those fields of a lot that differ from it.
export function save(s){
  const base=fresh(createPlan(s.seed)),plan=createPlan(s.seed),lots={}
  s.lots.forEach((l,i)=>{
    const diff={}
    for(const k in l)if(l[k]!==base[i][k])diff[k]=l[k]
    if(Object.keys(diff).length)lots[plan.lots[i].id]=diff
  })
  return JSON.stringify({...s,lots})
}
export function load(text){
  const data=JSON.parse(text)
  if(data?.v!==VERSION||!Number.isInteger(data.seed)||!data.lots)throw Error('存档版本不符')
  const plan=createPlan(data.seed),lots=fresh(plan)
  for(const [id,diff] of Object.entries(data.lots)){
    const i=plan.byId.get(id)
    if(i===undefined)throw Error('存档中有未知房屋 '+id)
    Object.assign(lots[i],diff)
  }
  return {...data,lots}
}
