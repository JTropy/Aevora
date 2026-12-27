import test from 'node:test'
import assert from 'node:assert/strict'
import {createCity,step as cityStep,order as cityOrder,totals,people,save as saveCity,load as loadCity,TICKS} from '../mods/fengxiang/sim.mjs'
import {createBattle,save as savePass,load as loadPass,START,DAY} from '../mods/sanguan/sim.mjs'
import {YARD,inFort} from '../mods/sanguan/field.mjs'
import {road,along,onField,whereabouts} from '../mods/guanzhong/road.mjs'
import {join,send,open,advance,minute,eta,waiting,fighting,daysLeft,renew,refound,setDaily,minuteOfDay,RATION} from '../mods/guanzhong/sim.mjs'

const world=(seed=5,o={})=>join(createCity(),createBattle({seed,linked:true,...o}))
// Everyone the city ever had under arms or on its books, wherever they are.
const census=w=>people(w.city)+w.city.away+w.city.dead+w.city.guard+w.city.pass.depot.men+w.city.pass.trains.reduce((n,c)=>n+(c.kind==='men'?c.n:c.escort??0),0)+w.city.pass.land.fallen+Object.values(w.city.pass.land.v).reduce((n,v)=>n+v.n,0)+w.battle.units.reduce((n,u)=>n+(u.city&&!w.battle.settled?u.men+u.lost:0),0)
const store=w=>totals(w.city).grain

test('路从凤翔南门出发，经虢县、宝鸡县，由东门进大散关，中途没有断口',()=>{
  const r=road()
  assert.ok(r.length>50000&&r.length<62000,String(r.length))
  for(let i=1;i<r.runs.length;i++)assert.ok(r.runs[i]-r.runs[i-1]<1600&&r.runs[i]>r.runs[i-1],i+' '+(r.runs[i]-r.runs[i-1]))
  assert.ok(Math.hypot(...r.city.local(...along(0).at))<700)
  const end=onField(r.length);assert.ok(Math.hypot(end[0]-YARD[0],end[1]-YARD[1])<30);assert.ok(inFort(...end))
  assert.ok(onField(r.entry).every(v=>v>1000))
  assert.match(whereabouts(9000),/离凤翔 9/);assert.match(whereabouts(r.marks[0]+5000),/过虢县 5/);assert.match(whereabouts(r.length),/关下/)
})
test('送粮从官仓扣除，粮车走两天多到关，路上的预计时间与实际一致',()=>{
  const w=world();setDaily(w,0)
  const had=store(w),cash=w.city.cash,food=w.battle.food.d
  assert.ok(send(w,'grain',300).ok);assert.ok(Math.abs(had-store(w)-300)<1e-6);assert.ok(w.city.cash<cash)
  const t=eta(w,w.city.pass.trains[0]);advance(w,t-1,'city');assert.equal(w.city.pass.trains.length,1)
  advance(w,1,'city');assert.equal(w.city.pass.trains.length,0);assert.equal(w.battle.food.d,food+300*RATION)
  assert.ok(t>2*DAY&&t<2.6*DAY,String(t));assert.ok(waiting(w),'没有开战')
})
test('官仓、厢军、府库不够或南路不通时，一样也不扣',()=>{
  const w=world(),was=JSON.stringify([w.city.guard,w.city.cash,store(w)]),same=()=>assert.equal(JSON.stringify([w.city.guard,w.city.cash,store(w)]),was)
  assert.equal(send(w,'grain',99999).ok,false);assert.equal(send(w,'men',900).ok,false);assert.equal(send(w,'grain',-5).ok,false);assert.equal(send(w,'gold',1).ok,false);same()
  cityOrder(w.city,{type:'road',gate:'s',open:false});assert.equal(send(w,'men',200).ok,false);same()
  cityOrder(w.city,{type:'road',gate:'s',open:true});w.city.cash=10;assert.equal(send(w,'arms').ok,false)
})
test('两边共用一个时钟：关上一天，城里也过一天，整点对齐',()=>{
  const w=world();advance(w,777,'city');open(w)
  assert.ok(fighting(w));assert.equal(minuteOfDay(w),START);const t=w.city.tick,b=w.battle.tick
  for(let i=0;i<900&&!w.battle.over;i++){minute(w,'pass');assert.equal(minuteOfDay(w),w.battle.tick%DAY)}
  assert.equal(w.city.tick-t,Math.floor((w.battle.tick)/120)-Math.floor(b/120))
})
test('援兵次日编入守军，听候命令；打完后生还的人回到厢军，人数守恒',()=>{
  const w=world(79);cityOrder(w.city,{type:'recruit'});assert.ok(w.city.guard>800)
  open(w);const n=census(w);send(w,'men',400);assert.equal(census(w),n)
  while(!w.battle.over&&!w.battle.units.some(u=>u.city)){minute(w,'road');assert.ok(Math.abs(census(w)-n)<1e-6)}
  const u=w.battle.units.find(u=>u.city);assert.ok(u&&w.battle.tick>DAY&&w.battle.tick<1.5*DAY,String(w.battle.tick));assert.equal(u.men+w.city.pass.land.fallen,400);assert.ok(u.men>250)
  while(!w.battle.over)minute(w,'road')
  assert.ok(w.battle.settled);const left=w.city.pass.trains.filter(c=>c.kind==='men').reduce((n,c)=>n+c.n,0),guard=w.city.guard
  assert.equal(left,w.battle.back);assert.ok(w.city.pass.trains.every(c=>c.dir<0))
  advance(w,3*DAY,'road');assert.equal(w.city.pass.trains.length,0);assert.ok(w.city.guard>=guard+left-40)
})
test('存档读回后继续，两边结果都不变',()=>{
  const w=world(21);open(w);send(w,'men',200);send(w,'grain',100);advance(w,1300,'road')
  const v=join(loadCity(saveCity(w.city)),loadPass(savePass(w.battle)))
  for(const q of [w,v])advance(q,900,'road')
  assert.equal(saveCity(v.city),saveCity(w.city));assert.equal(savePass(v.battle),savePass(w.battle))
})
test('粮道被截时粮队停在关后；进了山谷遇敌会被劫，一半归攻军',()=>{
  const w=world();open(w);setDaily(w,0);w.city.pass.trains=[];send(w,'grain',100)
  const c=w.city.pass.trains[0],foe=w.battle.units.find(u=>u.name==='先锋营');c.at=road().entry+5
  // The enemy stands on the road further up, out of sight of the carts.
  w.battle.units.forEach(u=>{u.order={type:'hold'};u.path=[]});w.battle.player='none';[foe.x,foe.y]=[330,350]
  minute(w,'pass');minute(w,'pass')
  const at=c.at;assert.equal(w.battle.open.d,false);assert.ok(c.held);foe.path=[];foe.order={type:'hold'};minute(w,'pass');assert.equal(c.at,at)
  const [x,y]=onField(c.at),food=w.battle.food.a;foe.x=x+30;foe.y=y;foe.path=[];minute(w,'pass')
  assert.equal(w.city.pass.trains.length,0);assert.ok(w.battle.food.a>food+100*RATION/2-20);assert.ok(w.events.some(e=>e.type==='raid'))
})
test('不送粮几乎守不住，临战前按例送粮互有胜负，出兵送粮后胜算明显提高',()=>{
  const won=(k,help)=>{const w=world(k*37+5);if(!help)setDaily(w,0);w.city.pass.due=Math.ceil((w.city.tick+4*TICKS)/TICKS)*TICKS+3;while(daysLeft(w)>3)minute(w,'road');if(help==='all'){send(w,'men',400);send(w,'men',400);send(w,'arms');send(w,'grain',300)}while(waiting(w))minute(w,'road');while(!w.battle.over)minute(w,'road');return w.battle.over.winner==='d'?1:0}
  const sum=help=>Array.from({length:12},(_,k)=>won(k,help)).reduce((a,b)=>a+b)
  const none=sum(null),some=sum('daily'),all=sum('all')
  assert.ok(none<=3&&some>none&&some<12&&all>some,[none,some,all].join())
})
test('到期攻军自己来，无人在关上时由副将守；失守后南路断绝一月，随后自行恢复',()=>{
  const w=world();setDaily(w,0);w.city.pass.due=w.city.tick+3+TICKS
  advance(w,2*DAY,'city');assert.ok(fighting(w)&&w.battle.auto)
  while(!w.battle.over)minute(w,'city')
  assert.equal(w.battle.over.winner,'a');assert.equal(w.city.roads.s,false);assert.equal(cityOrder(w.city,{type:'road',gate:'s',open:true}).ok,false)
  advance(w,31*DAY,'city');assert.equal(w.city.roads.s,true);assert.equal(w.city.pass.shut,0)
  // The next one comes of itself as well.
  w.city.pass.due=w.city.tick+TICKS;advance(w,3*DAY,'city');assert.ok(w.battle.begun);assert.equal(w.battle.settled,undefined)
})
test('重开战局时未用的援助留存，演练攻关不牵动府城，新开的城不认旧兵',()=>{
  const w=world(),n=census(w);send(w,'men',200);send(w,'grain',100);advance(w,3*DAY,'city')
  assert.ok(w.battle.units.some(u=>u.city));const base=createBattle({linked:true}).food.d
  renew(w,'a',9);assert.equal(w.battle.linked,false);assert.equal(w.city.pass.depot.men,200);assert.equal(w.city.pass.depot.food,100)
  assert.equal(createBattle({player:'a'}).food.d,3400*2.6)
  renew(w,'d',9);assert.equal(w.battle.food.d,base+100*RATION);assert.equal(w.city.pass.depot.men,0);assert.equal(w.battle.units.at(-1).men,200)
  assert.ok(Math.abs(census(w)-n)<60)
  open(w);advance(w,400,'pass');const city=createCity();refound(w,city)
  assert.equal(w.city,city);assert.equal(minuteOfDay(w),w.battle.tick%DAY);assert.ok(!w.battle.units.some(u=>u.city));assert.ok(w.city.pass.trains.length===0)
})
test('行程符合脚力：粮车每日约 26 公里，步兵约 37 公里，夜里不走',()=>{
  const w=world();setDaily(w,0);open(w);send(w,'grain',100);send(w,'men',200);w.battle.over={winner:'d',text:''};w.battle.settled=true
  const [a,b]=w.city.pass.trains,day=()=>[a.at,b.at],s=day();advance(w,14*60,'city');const e=day()
  assert.ok(e[0]>23000&&e[0]<25800&&e[1]>32500&&e[1]<37200,e.join());advance(w,9*60,'city');assert.deepEqual(day(),e)
})
test('旧存档没有来往记录也能接上',()=>{
  const c=createCity(),b=createBattle({seed:3});cityStep(c,50);delete b.linked;const w=join(loadCity(saveCity(c)),loadPass(savePass(b)))
  assert.ok(w.battle.linked&&w.city.pass.due>w.city.tick);advance(w,DAY,'city')
})
test('第二仗与第一仗一样，三日前有探报，例粮提前起运',()=>{
  const w=world();open(w);while(!w.battle.over)minute(w,'road')
  advance(w,40*DAY,'road');w.city.pass.due=w.city.tick-w.city.tick%TICKS+5*TICKS+3;setDaily(w,100);w.events.length=0
  while(w.city.pass.wars===1&&!fighting(w))minute(w,'road')
  assert.ok(w.events.some(e=>e.type==='alarm'));assert.ok(w.events.filter(e=>e.type==='arrive').length>=1,'开战前至少一队例粮到关')
  assert.ok(w.battle.food.d>createBattle({linked:true}).food.d)
})
