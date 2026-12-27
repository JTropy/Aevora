// How hard is it to hold Dasanguan? Both sides are led by the computer, and each
// way of preparing is played many times over the same list of seeds.
//   node tools/balance.mjs [games] [plan,plan]     one fight, first enemy
//   node tools/balance.mjs years [games] [plan,plan]  three fights in a row
import {Worker,isMainThread,parentPort} from 'node:worker_threads'
import {availableParallelism} from 'node:os'
import {createCity,totals} from '../mods/fengxiang/sim.mjs'
import {createBattle} from '../mods/sanguan/sim.mjs'
import {join,send,open,advance,minute,setDaily,fighting,waiting,daysLeft,DAY} from '../mods/guanzhong/sim.mjs'
import * as C from '../mods/guanzhong/country.mjs'

const town=n=>C.TOWNS.find(t=>t.name===n).id,ON=['虢县','宝鸡县'].map(town),NEAR=['岐山县','汧阳县','郿县'].map(town)
const FAR=C.TOWNS.filter(t=>t.far).sort((a,b)=>C.journey(a)-C.journey(b)).map(t=>t.id)
const local=w=>{for(const id of ON){C.haul(w,id,1);C.muster(w,id)}}
const city=w=>{for(let i=0;i<2;i++){send(w,'men',400);send(w,'arms')}send(w,'grain',300)}
const all=w=>{while(w.city.guard>=100&&send(w,'men',Math.min(400,w.city.guard)).ok);}
// Each plan is a list of [days before the fight, what is done]. 0 is after it began.
const PLANS={
  none:['什么都不做',w=>setDaily(w,0)],
  late:['开战才按例送粮',null],
  daily:['提前三日按例送粮',null,3],
  lateLocal:['开战才调虢县、宝鸡县',null,0,[0,local]],
  local:['提前三日调虢县、宝鸡县',null,3,[3,local]],
  lateCity:['按例送粮，开战后凤翔全力支援',null,3,[0,city]],
  city:['提前三日凤翔全力支援',null,3,[3,city]],
  both:['提前三日凤翔加两县',null,3,[3,city],[3,local]],
  near:['十日前调近处三县，再加上一行',null,3,[10,w=>{for(const id of NEAR){C.haul(w,id,1);C.muster(w,id)}}],[3,city],[3,local],[3,all]],
  // Everyone, as below, but sent home again once the fight is over.
  home:['调遍关中，仗后遣兵还乡',null,3],
  max:['二十日前起调遍关中，兵全送关',null,3,[19,w=>{for(const id of FAR)C.muster(w,id);for(const id of FAR)if(w.city.cash>1300)C.haul(w,id,1)}],[4,w=>send(w,'men',400)],[3,city],[3,local],[3,all]],
}
PLANS.home.push(...PLANS.max.slice(3))
function play(key,k,wars){
  const [,setup,lead=0,...acts]=PLANS[key],c=createCity(),out=[]
  // Later enemies are drawn from the date, so in a run of fights each game begins on its own day.
  if(wars>1)c.tick+=k*12
  const w=join(c,createBattle({seed:k*37+5,linked:true}))
  w.city.pass.land.next=1+k*7;setup?.(w)
  for(let n=0;n<wars;n++){
    const done=new Set,men=()=>w.battle.settled&&w.city.pass.wars===n?0:w.battle.units.reduce((n,u)=>n+(u.city?u.full:0),0)
    // The scouts' warning sets the daily carts going, so a plan with no lead must skip the wait.
    if(!lead&&n===0)open(w)
    let peak=0
    for(let guard=0;guard<400*DAY;guard++){
      const left=waiting(w)||!fighting(w)?daysLeft(w):0
      acts.forEach(([d,f],i)=>{if(!done.has(i)&&(d?left<=d&&!fighting(w):fighting(w))){done.add(i);f(w)}})
      peak=Math.max(peak,men());minute(w,'road');w.events.length=0
      if(w.battle.over&&w.city.pass.wars===n+1)break
    }
    const o=w.battle
    out.push({won:o.over.winner==='d',days:(o.tick-360)/DAY,men:Math.max(peak,men()),hungry:o.food.d<=0,left:o.units.reduce((n,u)=>n+(u.side==='d'&&u.state!=='gone'?u.men:0),0),cost:w.city.cash,grain:totals(w.city).grain,mood:totals(w.city).mood,price:w.city.price})
    if(n<wars-1)while(w.city.pass.due-w.city.tick>20*12){if(key==='home'&&w.city.tick%12===4&&!w.city.pass.min)C.dismiss(w);minute(w,'road')}
  }
  return out
}
if(!isMainThread)parentPort.on('message',({key,k,wars})=>parentPort.postMessage({key,k,out:play(key,k,wars)}))
else{
  const a=process.argv.slice(2),wars=a[0]==='years'?(a.shift(),3):1,N=+a[0]||100,keys=a[1]?a[1].split(','):Object.keys(PLANS)
  const jobs=keys.flatMap(key=>Array.from({length:N},(_,k)=>({key,k,wars}))),got=Object.fromEntries(keys.map(k=>[k,[]])),began=Date.now()
  await Promise.all(Array.from({length:Math.max(1,Math.min(8,availableParallelism()-2))},()=>new Promise((done,fail)=>{
    const t=new Worker(new URL(import.meta.url)),next=()=>{const j=jobs.shift();if(j)t.postMessage(j);else{t.terminate();done()}}
    t.on('message',m=>{got[m.key].push(m.out);next()});t.on('error',fail);next()
  })))
  for(const key of keys)for(let n=0;n<wars;n++){
    const r=got[key].map(o=>o[n]),mean=f=>r.reduce((s,o)=>s+f(o),0)/r.length,p=mean(o=>o.won)
    console.log(`${PLANS[key][0]}${wars>1?`　第 ${n+1} 仗`:''}`.padEnd(24,'　'),`守住 ${Math.round(p*100)}% ±${Math.round(196*Math.sqrt(p*(1-p)/r.length))}`,`${mean(o=>o.days).toFixed(2)} 日`,`援兵 ${Math.round(mean(o=>o.men))}`,`断粮 ${Math.round(mean(o=>o.hungry)*100)}%`,`余兵 ${Math.round(mean(o=>o.left))}`,`余钱 ${Math.round(mean(o=>o.cost))} 贯`,`官仓 ${Math.round(mean(o=>o.grain))}`,`民心 ${Math.round(mean(o=>o.mood))}`,`粮价 ${Math.round(mean(o=>o.price))}`)
  }
  console.log(`每种 ${N} 局，用时 ${Math.round((Date.now()-began)/1000)} 秒`)
}
