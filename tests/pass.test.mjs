import test from 'node:test'
import assert from 'node:assert/strict'
import {createBattle,step,beat,order,save,load,strength,passable,DAY} from '../mods/sanguan/sim.mjs'
import {WALLS,YARD,CAMPS,ROAD,EDGE,route,height,inFort,crossing} from '../mods/sanguan/field.mjs'
import {think} from '../mods/sanguan/ai.mjs'
const run=(s,n)=>{for(let i=0;i<n&&!s.over;i++)step(s);return s}
const still=player=>{const s=createBattle({player});s.player='none';s.units.forEach(u=>u.order={type:'hold'});return s}

test('关城在谷底，围墙闭合，山上有两条绕到关后的路，且比正面难走',()=>{
  const shut=WALLS.map(()=>false),gate=shut.map((_,i)=>i===2)
  assert.ok(inFort(...YARD)&&!inFort(...CAMPS.a))
  assert.ok(height(...YARD)>780&&height(...YARD)<820)
  assert.equal(route(...CAMPS.a,...YARD,shut),null)
  const front=route(...CAMPS.a,...YARD,gate),back=route(...CAMPS.a,40,-112,shut)
  assert.ok(front&&back&&back.cost>front.cost*1.8)
  assert.ok(route(-600,-560,40,-112,shut).path.some(([,y])=>y<-300),'南岭小路不通')
  for(const w of WALLS.slice(1)){assert.ok(inFort(...w.inside),w.name);assert.ok(!inFort(...w.foot),w.name)}
  assert.ok(crossing(...WALLS[2].inside,...WALLS[2].foot)===2)
  assert.ok(route(...YARD,...EDGE.d,shut.map((_,i)=>i===6)))
  assert.ok(ROAD.length>20)
})
test('同一局面和命令得到同一结果，存档读回后继续也一致',()=>{
  const a=run(createBattle({seed:7}),700),b=run(createBattle({seed:7}),500),c=run(load(save(b)),200)
  assert.equal(save(a),save(c))
  assert.throws(()=>load('{"v":0}'));assert.throws(()=>load('{'))
})
test('人数只减不增，坐标与士气始终有效',()=>{
  const s=createBattle({seed:21});s.auto=true
  let d=strength(s,'d'),a=strength(s,'a')
  while(!s.over){
    step(s);const p=strength(s,'d'),q=strength(s,'a')
    assert.ok(p<=d&&q<=a);d=p;a=q
    if(s.tick%50===0)for(const u of s.units)assert.ok(Number.isFinite(u.x+u.y+u.men)&&u.morale>=-120&&u.morale<=100&&u.tired>=0&&u.tired<=100)
  }
  assert.ok(s.over.winner&&s.tick<=360+3*DAY)
})
test('不下命令守不住，两边都由电脑指挥时互有胜负',()=>{
  for(const seed of [5,79,153])assert.equal(run(createBattle({seed}),9999).over.winner,'a')
  const won=new Set()
  for(let k=0;k<16&&won.size<2;k++){const s=createBattle({seed:k*37+5});s.auto=true;won.add(run(s,9999).over.winner)}
  assert.equal(won.size,2)
})
test('守军能出入自家城门，敌军要先撞门或登墙',()=>{
  const s=still()
  assert.ok(passable(s,'d')[2]&&!passable(s,'a')[2])
  assert.equal(order(s,12,{type:'move',x:YARD[0],y:YARD[1]}).ok,false)
  s.gate[0]=0;assert.ok(order(s,12,{type:'move',x:YARD[0],y:YARD[1]}).ok)
  s.gate[0]=100;assert.equal(order(s,8,{type:'storm',wall:3}).ok,false)
  s.ladders=100;assert.ok(order(s,8,{type:'storm',wall:3}).ok)
})
test('无人防守的城墙会被登上，占住后敌军可以通过，守军能夺回',()=>{
  const s=still();s.ladders=100
  s.units=s.units.filter(u=>['先锋营','刀枪三营'].includes(u.name));s.units.forEach((u,i)=>u.id=i)
  const [d,a]=s.units;[a.x,a.y]=WALLS[3].foot;[d.x,d.y]=[1300,1010]
  assert.ok(order(s,1,{type:'storm',wall:3}).ok)
  for(let i=0;i<40&&s.walls[3].own==='d';i++){s.over=null;step(s)}
  assert.equal(s.walls[3].own,'a');assert.ok(passable(s,'a')[3]);assert.equal(a.on,3)
  a.state='gone';[d.x,d.y]=WALLS[3].inside;d.path=[]
  for(let i=0;i<10;i++){s.over=null;step(s)}
  assert.equal(s.walls[3].own,'d')
})
test('截住粮道后不再有粮运到，断粮使士气下降',()=>{
  const s=still(),u=s.units.find(v=>v.name==='先锋营');[u.x,u.y]=[600,300]
  step(s);assert.equal(s.open.d,false)
  s.food.d=0;const t=s.units[6],was=t.morale;run(s,60);assert.ok(t.morale<was-2)
})
test('火油有数，城下没有敌人时不能倒',()=>{
  const s=still();assert.equal(order(s,4,{type:'oil'}).ok,false)
  const v=s.units.find(u=>u.kind==='ram');[v.x,v.y]=WALLS[2].foot
  const men=v.men;assert.ok(order(s,4,{type:'oil'}).ok);assert.ok(v.men<men);assert.equal(s.oil,5)
  assert.equal(order(s,4,{type:'oil'}).ok,false)
})
test('行军是人走路的速度，溃逃是跑；命令六秒内生效，走满十步与一整分钟结果相同',()=>{
  const go=()=>{const s=createBattle({seed:5});s.units.forEach(u=>{u.order={type:'hold'}});assert.ok(order(s,12,{type:'move',x:-690,y:-300}).ok);return s},s=go(),u=s.units[12]
  let far=0,x=u.x,y=u.y
  beat(s);assert.ok(Math.hypot(u.x-x,u.y-y)>1,'第一步没有动')
  for(let i=0;i<100;i++){x=u.x;y=u.y;beat(s);const d=Math.hypot(u.x-x,u.y-y)/6;far=Math.max(far,d)}
  assert.ok(far>.7&&far<1.1,far+' 米/秒')
  const a=go(),b=go();for(let i=0;i<30;i++)step(a);for(let i=0;i<300;i++)beat(b);assert.equal(save(a),save(b))
  const r=go(),v=r.units[12];for(let i=0;i<12;i++)step(r);v.morale=5;step(r);assert.equal(v.state,'rout');x=v.x;y=v.y;beat(r);const run=Math.hypot(v.x-x,v.y-y)/6;assert.ok(run>1.1&&run<2.2,run+' 米/秒')
})
test('粮道时断时续只报一次被截，畅通满一个时辰的一半才报恢复',()=>{
  const s=createBattle({seed:3}),foe=s.units.find(u=>u.side==='a'),near=[...ROAD.slice(11)[2]],far=[foe.x,foe.y],count=t=>s.log.filter(l=>l.text==='守军'+t).length
  s.units=s.units.filter(u=>u.side==='d'||u===foe)
  const hold=(at,n)=>{for(let i=0;i<n;i++){Object.assign(foe,{x:at[0],y:at[1],path:[],order:{type:'hold'},state:'ok',men:foe.full,morale:90,on:-1});step(s)}}
  for(let k=0;k<5;k++){hold(near,3);assert.equal(s.open.d,false);hold(far,10);assert.equal(s.open.d,true)}
  assert.equal(count('粮道被截'),1);assert.equal(count('粮道恢复'),0);hold(far,70);assert.equal(count('粮道恢复'),1)
})
test('敌军闯进关内而院中无人时，代管的副将从不吃紧的城段调人下来',()=>{
  const s=createBattle({seed:5});s.auto=true;s.ladders=100
  for(const u of s.units.filter(u=>u.side==='a')){u.x=-1330;u.y=-150}
  const foot=s.units.filter(u=>u.side==='d'&&u.kind==='foot');foot.forEach((u,i)=>{const w=[2,2,3,4][i];u.on=w;[u.x,u.y]=WALLS[w].at;u.order={type:'man',wall:w}})
  const foe=s.units.find(u=>u.side==='a');foe.x=YARD[0];foe.y=YARD[1]
  think(s,order);assert.ok(foot.some(u=>u.order.type==='attack'&&u.order.target===foe.id))
})
