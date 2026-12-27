import test from 'node:test'
import assert from 'node:assert/strict'
import {createCity,totals,people,save as saveCity,load as loadCity} from '../mods/fengxiang/sim.mjs'
import {createBattle,save as savePass,load as loadPass} from '../mods/sanguan/sim.mjs'
import {road} from '../mods/guanzhong/road.mjs'
import {join,send,advance,minute,open,eta,setDaily,DAY} from '../mods/guanzhong/sim.mjs'
import * as C from '../mods/guanzhong/country.mjs'
import valley from '../mods/guanzhong/data/valley.json' with {type:'json'}
import {village,fixVillages,forgetVillages} from '../web/land/pattern.mjs'

const world=(seed=5)=>{const w=join(createCity(),createBattle({seed,linked:true}));setDaily(w,0);return w}
const census=w=>people(w.city)+w.city.away+w.city.dead+w.city.guard+w.city.pass.depot.men+w.city.pass.land.fallen+Object.values(w.city.pass.land.v).reduce((n,v)=>n+v.n,0)+w.city.pass.trains.reduce((n,c)=>n+(c.kind==='men'?c.n:c.escort??0),0)+w.battle.units.reduce((n,u)=>n+(u.city&&!w.battle.settled?u.men+u.lost:0),0)
const last=C.NARROWS.at(-1),lying=(w,o={})=>{const b={id:90,n:C.BAND,at:last.s,mode:'lie',goal:last.id,s:last.s,state:'lie',until:1e9,...o};w.city.pass.land.bands.push(b);return b}
const cart=(w,o={})=>{const c={id:w.city.pass.next++,kind:'grain',n:100,cost:0,at:last.s-400,dir:1,...o};w.city.pass.trains.push(c);return c}
const noon=w=>{while(w.city.tick%12!==4||w.city.pass.min)minute(w,'city')}

test('勘测与道路一致：村落有名有户，渡口在路上，险段都有山坡遮蔽',()=>{
  assert.ok(Math.abs(valley.length-road().length)<1.5,'道路改过，要重跑 tools/valley.mjs')
  assert.ok(C.PLACES.filter(p=>!p.post).length>=35);assert.equal(new Set(C.PLACES.map(p=>p.name)).size,C.PLACES.length)
  for(const p of C.PLACES){assert.ok(p.s>0&&p.s<road().length);assert.equal(C.houses(p.id).length,p.homes)}
  assert.equal(C.RIVER.name,'渭河');assert.ok(C.NARROWS.length>=3&&C.NARROWS.every(n=>n.hide>=4&&n.s>C.RIVER.to))
})
test('地图上的村与规则里的村是同一个，房屋数目和顺序相同，定为空地的格子不长村',()=>{
  fixVillages(C.rows(),C.bare())
  for(const p of C.PLACES.filter(p=>!p.post)){const v=village(p.cell[0],p.cell[1],()=>null);assert.equal(C.CELLS.get(v.key),p.id);assert.deepEqual(v.houses,C.houses(p.id))}
  const [i,j]=valley.bare[0].split(',').map(Number);assert.equal(village(i,j,()=>true),null)
  forgetVillages()
})
test('里程与脚力可互换，上坡和过河更费时，浮桥省时',()=>{
  for(const b of [0,1])for(let s=0;s<road().length;s+=733)assert.ok(Math.abs(C.reach(C.effort(s,b),b)-s)<.01)
  assert.ok(C.effort(road().length,0)>road().length)
  const w=world();const a=send(w,'grain',100).train,slow=eta(w,a);w.city.pass.land.bridge=1;assert.ok(slow-eta(w,a)>35)
  w.city.pass.land.bridge=0;assert.ok(C.span(w).ok);assert.equal(C.bridged(w),false);assert.equal(C.span(w).ok,false);advance(w,2.2*DAY,'city');assert.equal(C.bridged(w),true)
})
test('征粮从村中扣除，就近上路，民心下降，征尽后村民不肯再交',()=>{
  const w=world(),p=C.PLACES.findLast(p=>!p.post&&p.homes>9),g=C.stateOf(w,p.id).g,cash=w.city.cash
  const r=C.levy(w,p.id,1);assert.ok(r.ok);assert.equal(r.train.n,Math.floor(g));assert.equal(r.train.at,p.s);assert.ok(w.city.cash<cash)
  assert.ok(eta(w,r.train)<DAY);assert.ok(C.stateOf(w,p.id).g<1&&C.stateOf(w,p.id).m<30);assert.equal(C.levy(w,p.id,1).ok,false)
  const food=w.battle.food.d;advance(w,DAY,'city');assert.equal(w.battle.food.d,food+r.train.n*50)
})
test('派兵驻村、撤回，人数守恒；存档只记改动，读回后结果一致',()=>{
  const w=world(),n=census(w),id='v36';assert.ok(C.station(w,id,100).ok);assert.equal(C.station(w,id,150).ok,false)
  advance(w,2*DAY,'city');assert.equal(C.stateOf(w,id).n,100);assert.ok(Math.abs(census(w)-n)<40)
  assert.ok(Object.keys(w.city.pass.land.v).length===1)
  const v=join(loadCity(saveCity(w.city)),loadPass(savePass(w.battle)));for(const q of [w,v])advance(q,600,'city');assert.equal(saveCity(v.city),saveCity(w.city))
  C.recall(w,id);advance(w,2*DAY,'city');assert.equal(C.stateOf(w,id).n,0);assert.equal(w.city.pass.trains.length,0)
})
test('没有护兵的粮队在险段被劫，护兵足够则杀退；已被望见的伏兵会让粮队停下',()=>{
  const w=world();noon(w);lying(w);cart(w);advance(w,30,'city');assert.equal(w.city.pass.trains.length,0);assert.ok(w.events.some(e=>e.type==='raid'))
  const v=world();noon(v);v.city.guard-=400;const n=census(v)+400;lying(v);cart(v,{escort:400});advance(v,30,'city')
  assert.equal(v.city.pass.land.bands.length,0);assert.equal(v.city.pass.trains.length,1);assert.ok(v.city.pass.trains[0].escort<400);assert.ok(Math.abs(census(v)-n)<1e-6)
  const u=world();noon(u);const b=lying(u,{seen:true}),c=cart(u),at=c.at;advance(u,20,'city');assert.equal(c.at,at);assert.ok(c.wait);u.city.pass.land.bands.splice(u.city.pass.land.bands.indexOf(b),1);advance(u,3,'city');assert.ok(c.at>at)
})
test('山坡越隐蔽，设伏越有利；人数悬殊时胜负分明',()=>{
  assert.ok(C.edge(9)>C.edge(4));const a={n:120},b={n:200};assert.equal(C.clash(a,b,C.edge(9)).win,true);assert.ok(b.n<120&&a.n>70)
  const c={n:120},d={n:200};assert.equal(C.clash(c,d).win,false)
})
test('驻军看得见的伏兵会被发现并出击，看不见的不会',()=>{
  const w=world();noon(w);const p=C.PLACES.find(p=>C.NARROWS.some(n=>Math.abs(n.s-p.s)<2100&&C.sees(p,n.s))),n=C.NARROWS.find(n=>Math.abs(n.s-p.s)<2100&&C.sees(p,n.s))
  C.join(w,p.id,200);w.city.guard-=200;const all=census(w);lying(w,{goal:n.id,s:n.s,at:n.s});advance(w,240,'city')
  assert.equal(w.city.pass.land.bands.length,0);assert.ok(C.stateOf(w,p.id).n>100);assert.ok(Math.abs(census(w)-all)<20)
  const v=world();noon(v);const blind=C.PLACES.find(p=>!C.sees(p,last.s)&&Math.abs(p.s-last.s)<8000);C.join(v,blind.id,200);const b=lying(v);advance(v,120,'city');assert.ok(!b.seen)
})
test('己方伏兵等在险段，游兵一到便遭重创',()=>{
  const w=world(),p=C.PLACES.find(p=>C.watchOf(p));C.join(w,p.id,100);assert.ok(C.lurk(w,p.id,true).ok);const n=C.watchOf(p)
  while(w.city.tick%12!==11)minute(w,'city');lying(w,{goal:n.id,s:n.s,at:n.s+100,state:'go'});advance(w,5,'city')
  assert.equal(w.city.pass.land.bands.length,0);assert.ok(C.stateOf(w,p.id).n>80);assert.ok(w.events.some(e=>e.type==='fight'))
})
test('游兵焚村：房屋逐户烧毁，粮被抢走，平静后慢慢重建；渭河无桥时过不去',()=>{
  const w=world(),p=C.PLACES.findLast(p=>!p.post&&p.homes>9&&p.homes<16);while(w.city.tick%12!==11)minute(w,'city')
  lying(w,{mode:'burn',goal:p.id,s:p.s,at:p.s+100,state:'go'});advance(w,30,'city');const some=C.stateOf(w,p.id).b.length;assert.ok(some>1&&some<p.homes);assert.equal(C.fires(w,p.id).length,some)
  advance(w,130,'city');assert.equal(C.standing(w,p.id),0);assert.equal(C.levy(w,p.id,1).ok,true);advance(w,30*DAY,'city');assert.ok(C.standing(w,p.id)>0)
  for(let k=0;k<200;k++){w.city.pass.land.bands=[];const b=C.sendBand(w,road().entry);assert.ok(b.s>C.RIVER.to&&b.s<road().entry,String(b.s))}
  w.city.pass.land.bridge=1;let north=0;for(let k=0;k<200;k++){w.city.pass.land.bands=[];const b=C.sendBand(w,road().entry);north+=b.s<C.RIVER.from||b.mode==='bridge'}assert.ok(north>20)
})
test('坚壁清野：粮运往关上，村子烧空，游兵不再以它为目标',()=>{
  const w=world(),p=C.PLACES.findLast(p=>!p.post);assert.ok(C.scorch(w,p.id).ok);assert.equal(C.standing(w,p.id),0);assert.equal(C.scorch(w,p.id).ok,false);assert.ok(w.city.pass.trains.some(c=>c.kind==='grain'&&c.at===p.s))
  for(let k=0;k<200;k++){w.city.pass.land.bands=[];assert.notEqual(C.sendBand(w,road().entry,true).goal,p.id)}
})
test('开战后每夜有游兵进山，失守后三路下山焚掠，守住则散去',()=>{
  const w=world(3);open(w);advance(w,16*60,'road');assert.ok(w.city.pass.land.bands.length>=1||w.battle.over)
  while(!w.battle.over)minute(w,'road')
  assert.equal(w.city.pass.land.bands.length>0,w.battle.over.winner==='a')
})
test('旧存档没有沿路记录也能接上',()=>{const w=world(),c=loadCity(saveCity(w.city));delete c.pass.land;const v=join(c,createBattle({linked:true}));advance(v,DAY,'city');assert.ok(v.city.pass.land)})
