import test from 'node:test'
import assert from 'node:assert/strict'
import {createPlan,GATES} from '../web/kit/plan.mjs'
import {createCity,step,order,save,load,people,totals,wardTotals,quote,OK,FIRE,RUIN,WORK,CLEAR,TICKS} from '../mods/fengxiang/sim.mjs'

const census=s=>people(s)+s.away+s.dead
const run=(s,days)=>step(s,days*TICKS)
const cut=s=>GATES.forEach(g=>order(s,{type:'road',gate:g.key,open:false}))
const home=(plan,x=-300,y=-100)=>plan.lots.filter(l=>l.kind==='home').sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0].i

test('城内房屋编号唯一、互不重叠，并可由种子重建',()=>{
  const {lots,byId,near,wards}=createPlan()
  assert.ok(lots.length>2000&&lots.length<6000,String(lots.length))
  assert.equal(byId.size,lots.length)
  for(const l of lots){
    assert.ok(Math.abs(l.x)+l.ex<690&&Math.abs(l.y)+l.ey<590,l.id)
    for(const o of near[l.i]){
      const m=lots[o.i]
      assert.ok(Math.abs(l.x-m.x)>=l.ex+m.ex-.001||Math.abs(l.y-m.y)>=l.ey+m.ey-.001,l.id+' '+m.id)
    }
  }
  assert.equal(wards.length,22)
})
test('平年一年内粮价和人口大致平稳',()=>{
  const s=createCity(),start=people(s)
  let high=0
  for(let i=0;i<360;i++){
    run(s,1);high=Math.max(high,s.price)
    if(totals(s).burning&&!s.brigade)order(s,{type:'brigade'})
  }
  assert.ok(high<120,'最高粮价 '+high)
  assert.ok(people(s)>start*.93,people(s)+' / '+start)
  assert.ok(s.cash>0)
})
test('断粮依次推高粮价、造成空屋；开仓赈济能减轻，恢复粮道后有人返回',()=>{
  const a=createCity(),b=createCity(),before=people(a)
  for(const s of [a,b])for(const g of ['e','s','w'])order(s,{type:'road',gate:g,open:false})
  order(b,{type:'store',value:'aid'})
  run(a,20);const early=a.price
  assert.ok(early>90,String(early))
  run(a,50);run(b,70)
  assert.ok(a.price>early)
  assert.ok(people(a)<before*.95&&totals(a).vacant>20,people(a)+' / '+before)
  assert.ok(people(b)>people(a),people(b)+' / '+people(a))
  for(const g of GATES)order(a,{type:'road',gate:g.key,open:true})
  const low=people(a)
  run(a,150)
  assert.ok(people(a)>low,people(a)+' / '+low)
})
test('人数守恒，坊的合计等于全城',()=>{
  const s=createCity(),start=census(s)
  cut(s);order(s,{type:'fire',lot:home(createPlan())})
  for(let i=0;i<60;i++){
    run(s,1)
    assert.equal(census(s),start)
  }
  assert.ok(s.dead>0)
  assert.equal(createPlan().wards.reduce((n,w)=>n+wardTotals(s,w.i).pop,0),people(s))
  assert.ok(s.lots.every(l=>l.n>=0&&Number.isInteger(l.n)&&l.f>=0&&l.g>=0))
})
test('救火和拆屋都能减少焚毁',()=>{
  const plan=createPlan(),i=home(plan)
  const burnt=(prepare=()=>{})=>{
    let sum=0
    for(let k=0;k<8;k++){
      const s=createCity();s.rng=k*9973+5
      order(s,{type:'fire',lot:i});prepare(s)
      for(let t=0;t<240&&s.lots.some(l=>l.s===FIRE);t++)step(s)
      sum+=s.lots.filter(l=>l.s===RUIN).length
    }
    return sum/8
  }
  const free=burnt(),crews=burnt(s=>{step(s,8);order(s,{type:'brigade'})})
  const gap=burnt(s=>{s.cash=1e4;for(const o of plan.near[i])if(o.gap<14)order(s,{type:'clear',lot:o.i})})
  console.log('平均焚毁　放任',free,'救火',crews,'拆屋',gap)
  assert.ok(free>40)
  assert.ok(crews<free*.5)
  assert.ok(gap<free*.5)
})
test('粮仓建成后增加仓容，烧毁会损失仓内存粮',()=>{
  const plan=createPlan(),s=createCity(),i=home(plan),before=people(s),room=totals(s).room
  assert.equal(quote(s,i,'granary'),306)
  assert.ok(order(s,{type:'build',kind:'granary',lot:i}).ok)
  assert.equal(s.lots[i].s,WORK)
  assert.equal(people(s)+s.away,before)
  run(s,31)
  assert.equal(s.lots[i].s,OK)
  assert.equal(totals(s).room,room+1500)
  const store=plan.lots.find(l=>l.name==='常平仓').i,grain=totals(s).grain,held=s.lots[store].g
  s.guard=0
  s.lots[store].s=FIRE;s.lots[store].p=.99;s.rng=3
  while(s.lots[store].s===FIRE)step(s)
  if(s.lots[store].s===RUIN)assert.ok(totals(s).grain<=grain-held+1)
})
test('存档读回后逐屋一致，继续推演结果相同',()=>{
  const plan=createPlan(),s=createCity()
  order(s,{type:'build',kind:'market',lot:home(plan,-500,-400)})
  order(s,{type:'clear',lot:home(plan,300,-400)})
  order(s,{type:'fire',lot:home(plan)})
  cut(s);step(s,31)
  const text=save(s),back=load(text)
  assert.deepEqual(back,s)
  assert.equal(back.lots[home(plan,300,-400)].s,CLEAR)
  run(s,40);run(back,40)
  assert.deepEqual(back,s)
  assert.throws(()=>load('{"v":99}'))
  assert.ok(text.length<1e6,'存档 '+text.length)
  assert.ok(save(createCity()).length<4000)
})
