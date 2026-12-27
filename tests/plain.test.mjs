import test from 'node:test'
import assert from 'node:assert/strict'
import {createCity,totals,save as saveCity,load as loadCity} from '../mods/fengxiang/sim.mjs'
import {createBattle,save as savePass,load as loadPass} from '../mods/sanguan/sim.mjs'
import {join,advance,eta,ahead,minuteOfDay,setDaily,DAY} from '../mods/guanzhong/sim.mjs'
import * as C from '../mods/guanzhong/country.mjs'
import {FAR,CROSSINGS} from '../mods/guanzhong/plain.mjs'
import {ROADS,lineOf} from '../mods/guanzhong/lines.mjs'
import {familyOf} from '../mods/guanzhong/family.mjs'
import {HOMES,home,mainOf} from '../web/land/homes.mjs'
import {fixVillages,village,forgetVillages} from '../web/land/pattern.mjs'
import {finer,carve,step,BAND} from '../web/land/rock.mjs'
import {DIM} from '../web/land/sheet.mjs'
import {AT} from '../mods/sanguan/origin.mjs'
import plain from '../mods/guanzhong/data/plain.json' with {type:'json'}

const world=()=>{const w=join(createCity(),createBattle({seed:5,linked:true}));setDaily(w,0);return w}
test('勘测与道路一致，关中的村子都有名有户，同名的一个也没有',()=>{
  assert.equal(plain.roads.length,ROADS.length);plain.roads.forEach((r,k)=>{assert.equal(r.a,ROADS[k].from);assert.ok(Math.abs(r.length-lineOf(k).length)<2,'道路改过，要重跑 tools/plain.mjs')})
  assert.ok(C.VILLAGES.length>900&&C.TOWNS.length>=28);const names=[...C.PLACES.map(p=>p.name),...FAR.map(p=>p.name)]
  assert.equal(new Set(names).size,names.length,names.filter((n,i)=>names.indexOf(n)!==i).join())
  for(const v of C.VILLAGES)assert.equal(C.houses(v.id).length,v.homes)
  fixVillages(C.rows(),C.bare());for(const v of C.VILLAGES.slice(0,80))assert.equal(C.CELLS.get(village(v.cell[0],v.cell[1],()=>null).key),v.id);forgetVillages()
})
test('每个县镇和村子都有一条连续的路通到凤翔城门，过武功的必过扶风和岐山',()=>{
  for(const p of FAR.filter(p=>p.far)){const w=C.wayOf(p.id);assert.ok(Math.abs(w.length-p.s)<9000);assert.ok(['e','w'].includes(w.gate));assert.ok(w.weight>=1&&w.weight<2);for(let i=1;i<w.runs.length;i++)assert.ok(w.runs[i]-w.runs[i-1]<3500,p.name+' '+(w.runs[i]-w.runs[i-1]))}
  assert.deepEqual(C.wayOf('c武功县').towns.map(t=>t[0]).reverse(),['岐山县','扶风县','武功县']);assert.equal(C.wayOf('c陇州').gate,'w');assert.ok(CROSSINGS.some(c=>c.name==='渭河'))
})
test('县仓的粮走到凤翔入官仓，路上人畜要吃，预计时间与实际一致',()=>{
  const w=world(),p=C.placeOf('c扶风县'),had=totals(w.city).grain,cash=w.city.cash,r=C.levy(w,p.id,1);assert.ok(r.ok);assert.equal(r.train.n+r.lost,900);assert.ok(r.lost>20&&r.lost<120);assert.ok(w.city.cash<cash);assert.equal(C.levy(w,p.id,1).ok,false)
  const t=eta(w,r.train);assert.ok(t>2*DAY&&t<4.5*DAY,String(t));advance(w,t-1,'city');assert.equal(w.city.pass.trains.length,1);advance(w,1,'city');assert.equal(w.city.pass.trains.length,0)
  assert.ok(w.city.log.some(l=>/扶风县.*入官仓/.test(l.text)));assert.ok(C.eaten(C.placeOf('c同州'),100)>C.eaten(p,100)*3);assert.ok(had>0)
})
test('虢县、宝鸡县就在去关的路上，粮和兵直接到大散关',()=>{
  const w=world(),food=w.battle.food.d,men=w.battle.units.length;assert.ok(C.levy(w,'c宝鸡县',.5).ok);assert.ok(C.muster(w,'c宝鸡县').ok);assert.equal(w.city.pass.trains[0].way,undefined)
  advance(w,2*DAY,'city');assert.ok(w.battle.food.d>=food+450*50);assert.equal(w.battle.units.length,men+1);assert.equal(C.muster(w,'c宝鸡县').ok,false)
})
test('全县摊派从每村取四分之一，两日后才起运，只记动过的村子',()=>{
  const w=world(),t=C.placeOf('c郿县'),{n}=C.assessment(w,t.id);assert.ok(n>200);const r=C.assess(w,t.id);assert.ok(r.ok);assert.ok(C.under(t).every(v=>C.stateOf(w,v.id).m===60))
  const at=r.train.at;advance(w,1.5*DAY,'city');assert.equal(r.train.at,at);advance(w,2*DAY,'city');assert.ok(r.train.at<at);assert.equal(Object.keys(w.city.pass.land.v).length,C.under(t).length)
  const v=join(loadCity(saveCity(w.city)),loadPass(savePass(w.battle)));for(const q of [w,v])advance(q,900,'city');assert.equal(saveCity(v.city),saveCity(w.city));advance(w,80*DAY,'city');assert.ok(!w.city.pass.land.v[C.under(t)[0].id],'村子恢复后应从存档移去')
})
test('和籴花钱不伤民心，征尽伤民心，募兵有上限，城门粮道断了不能调',()=>{
  const w=world(),v=C.VILLAGES.find(v=>v.homes>25);w.city.cash=5000;assert.ok(C.haul(w,v.id,.5,true).ok);assert.equal(C.stateOf(w,v.id).m,70);assert.ok(C.levy(w,v.id,1).ok);assert.equal(C.stateOf(w,v.id).m,25)
  assert.equal(C.muster(w,v.id).ok,false);const u=C.VILLAGES.find(u=>u.homes>25&&u!==v),k=C.levyMen(w,u.id);assert.equal(C.muster(w,u.id).train.n,k);assert.ok(C.levyMen(w,u.id)===0);w.city.guard=1990;assert.equal(C.muster(w,'c岐山县').ok,false)
  w.city.roads.e=false;assert.match(C.levy(w,'c岐山县',1).text,/东路/);assert.ok(C.levy(w,'c汧阳县',1).ok)
})
test('同一户人家前后不变，全村各户存粮合起来就是村里的存粮',()=>{
  const w=world(),v=C.VILLAGES[300],all=C.houses(v.id).map((_,k)=>familyOf(w,v.id,k));assert.deepEqual(all[2],familyOf(world(),v.id,2));assert.ok(Math.abs(all.reduce((n,f)=>n+f.grain,0)-v.homes*4)<1e-6)
  for(const f of all)assert.equal(f.people,f.old+f.young+f.grown);C.levy(w,v.id,1);assert.ok(familyOf(w,v.id,2).grain<.2)
})
test('六种民房都有盖顶和揭顶两种模型，揭顶的能看到屋内，尺寸一致',()=>{
  const styles=new Set(C.VILLAGES.flatMap(v=>C.houses(v.id).map(h=>h.style)));assert.deepEqual([...styles].sort(),[...HOMES].sort())
  for(const k of HOMES){const a=home(k),b=home(k,true);assert.ok(b.count>a.count+500,k);for(const m of [a,b]){const f=new Float32Array(m.vertices.buffer);for(let i=0;i<f.length;i+=8)assert.ok(Math.abs(f[i])<9&&Math.abs(f[i+1])<10&&f[i+2]>=0&&f[i+2]<9)}assert.equal(mainOf(k).length,4)}
})
test('崖壁只长在陡坡上，缓坡与大散关战场分毫不动，相邻高程片接得上',()=>{
  assert.equal(finer(5e7,2.7e7,900,.29),0);assert.ok(Math.abs(step(BAND)-step(BAND+1e-9))<1e-6);assert.equal(step(0),0);assert.ok(Math.abs(step(1)-1)<1e-9)
  const z=15,at=(lng,lat)=>[Math.floor((lng/360+.5)*2**z),Math.floor((.5-Math.log(Math.tan(Math.PI/4+lat*Math.PI/360))/(2*Math.PI))*2**z)],make=(k,x=0)=>Float32Array.from({length:DIM*DIM},(_,i)=>900+(i%DIM+x*256)*k)
  const flat=make(.5),was=flat.slice();carve(flat,z,...at(107.6,34));assert.deepEqual(flat,was)
  const fort=make(3),old=fort.slice();carve(fort,z,...at(...AT));assert.deepEqual(fort,old)
  const [x,y]=at(107.6,34),l=make(3),r=make(3,1);carve(l,z,x,y);carve(r,z,x+1,y);let most=0,moved=0
  for(let j=20;j<276;j++){for(let i=0;i<16;i++)most=Math.max(most,Math.abs(l[j*DIM+266+i]-r[j*DIM+10+i]));moved=Math.max(moved,Math.abs(l[j*DIM+150]-900-450))}
  assert.ok(most<.01,'接缝 '+most);assert.ok(moved>3)
})
test('各县的兵仗后可遣回：走原路回家，驻兵和民户补齐，府城少养人',()=>{
  const w=world(),town='c岐山县',v=C.VILLAGES.find(v=>v.of==='岐山县'&&v.homes>20),k=C.levyMen(w,v.id)
  assert.equal(C.dismiss(w).ok,false);C.muster(w,town);C.muster(w,v.id);assert.equal(C.lent(w),120+k)
  assert.equal(C.dismiss(w,'c扶风县').ok,false);advance(w,3*DAY,'city')
  const guard=w.city.guard;assert.equal(C.leaving(w,town),120)
  const r=C.dismiss(w,town);assert.ok(r.ok&&r.n===120&&r.train.dir===1&&r.train.way===town);assert.equal(w.city.guard,guard-120);assert.ok(eta(w,r.train)>300)
  assert.equal(C.lent(w),k);assert.ok(C.levyMen(w,town)<20);advance(w,2*DAY,'city')
  assert.equal(w.city.pass.trains.length,0);assert.equal(C.levyMen(w,town),120);assert.equal(C.lent(w),k)
  const mood=C.stateOf(w,v.id).m;assert.ok(C.dismiss(w).ok);advance(w,2*DAY,'city');assert.equal(C.lent(w),0);assert.ok(C.stateOf(w,v.id).m>mood+10||C.stateOf(w,v.id).m===70);assert.equal(C.levyMen(w,v.id),k);assert.ok(w.city.guard<=800)
})
test('关路上的县兵经南路回家，南路断了走不成；还乡的队伍不因战事结束折返',()=>{
  const w=world(),id='c宝鸡县';C.muster(w,id);C.muster(w,'c岐山县');advance(w,2*DAY,'city');assert.equal(C.lent(w,id),120)
  w.city.roads.s=false;assert.equal(C.dismiss(w,id).ok,false);w.city.roads.s=true
  const r=C.dismiss(w,id);assert.ok(r.ok&&r.train.to===id&&r.train.back);advance(w,3*DAY,'city')
  assert.equal(C.levyMen(w,id),120);assert.equal(C.stateOf(w,id).n,0);assert.equal(w.battle.units.filter(u=>u.city).length,1)
})
test('折损由各处分摊，旧存档按各处缺的人数补记',()=>{
  const w=world();C.muster(w,'c岐山县');C.muster(w,'c扶风县');advance(w,4*DAY,'city');assert.equal(C.lent(w),240)
  w.city.guard-=520;advance(w,DAY,'city');assert.ok(Math.abs(C.lent(w)-120)<=2,C.lent(w))
  const old=world();C.muster(old,'c岐山县');advance(old,2*DAY,'city');delete old.city.pass.land.guests;delete old.city.pass.land.pool
  const again=join(JSON.parse(JSON.stringify(old.city)),old.battle);assert.ok(C.lent(again)>=115&&C.lent(again)<=120,C.lent(again))
})
