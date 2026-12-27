import test from 'node:test'
import assert from 'node:assert/strict'
import {createCity,save as saveCity,load as loadCity} from '../mods/fengxiang/sim.mjs'
import {createBattle,step} from '../mods/sanguan/sim.mjs'
import {join,send,advance,minute,setDaily,DAY} from '../mods/guanzhong/sim.mjs'
import * as C from '../mods/guanzhong/country.mjs'
import * as W from '../mods/guanzhong/woods.mjs'
import * as T from '../web/land/trees.mjs'
import {ANCIENTS,stands,bestYear,look} from '../mods/ancient-trees/view.mjs'

const world=(seed=5)=>{const w=join(createCity(),createBattle({seed,linked:true}));setDaily(w,0);return w}
const kinds=list=>new Set(list.filter(k=>k[1]>0).map(k=>k[0]))
// A narrows with a village near enough to work it, and men in that village.
function posted(w=world()){
  const n=C.NARROWS.find(n=>C.PLACES.some(p=>C.watchOf(p)?.id===n.id)),p=C.PLACES.find(p=>C.watchOf(p)?.id===n.id)
  ;(w.city.pass.land.v[p.id]??={...C.stateOf(w,p.id)}).n=100
  w.battle.over=w.battle.over??null
  return {w,n,p}
}

test('树种随气候和地域变化，数目有限',()=>{
  assert.ok(T.KINDS.length>=12&&T.KINDS.length<=24)
  const qin=kinds(T.growth(107,34,1500,.9,0));assert.ok(qin.has('oak')&&qin.has('pine'))
  assert.ok(kinds(T.growth(119,29,200,.9,0)).has('bamboo'));assert.ok(kinds(T.growth(-60,-3,60,1,0)).has('jungle'))
  assert.ok(kinds(T.growth(100,62,200,.8,0)).has('fir'));assert.ok(kinds(T.growth(150,-33,600,.8,0)).has('eucalypt'))
  assert.ok(kinds(T.growth(11,43.3,250,.5,0)).has('olive'))
  for(const h of [900,1500])for(const list of [T.growth(34.9,-2.4,h,.4,0),T.planted(34.9,-2.4,h,0,'home')])assert.ok(kinds(list).has('acacia')&&!kinds(list).has('oak'))
  assert.ok(kinds(T.planted(107.5,34.4,550,0,'home')).has('locust'));assert.ok(kinds(T.planted(107.5,34.4,550,0,'water')).has('willow'))
  for(let lat=-60;lat<=70;lat+=10)for(let lng=-180;lng<180;lng+=30)for(const h of [0,1500,4000])for(const f of [.2,.9])for(const l of [T.growth(lng,lat,h,f,0),T.planted(lng,lat,h,.6,'field')])for(const r of [0,.5,.999])assert.ok(T.KINDS.includes(T.choose(l,r)))
})
test('四季：关中落叶树冬天光秃，松柏常青，南半球季节相反，赤道不落叶',()=>{
  assert.equal(T.dress('oak',34.4,600,.5,.5).bare,true);assert.equal(T.dress('oak',34.4,600,T.SUMMER,.5).bare,false);assert.equal(T.dress('pine',34.4,600,.5,.5).bare,false)
  assert.notDeepEqual(T.dress('oak',34.4,600,10.2,.5).tint,T.dress('oak',34.4,600,T.SUMMER,.5).tint)
  assert.ok(T.air(-40,0,.5).t>T.air(-40,0,6.6).t&&T.air(40,0,.5).t<T.air(40,0,6.6).t)
  for(let m=0;m<12;m++)assert.equal(T.dress('oak',0,0,m,.5).bare,false)
})
test('每种模型都有面，坐标有限，简模比近模省',()=>{
  const size=m=>{const a=Object.values(m).filter(v=>ArrayBuffer.isView(v)||Array.isArray(v));assert.ok(a.length);for(const v of a)for(const x of v)assert.ok(Number.isFinite(+x));return Math.max(...a.map(v=>v.length))}
  for(const k of T.MODELS)assert.ok(size(T.model(k))>0,k)
  for(const k of T.KINDS){const s=size(T.model(k+'~'));assert.ok(s<size(T.model(k)),k);assert.ok(size(T.model(T.speck(k)))<s,k)}
})
test('名木：编号不重，位置有效，只在自己的年代里出现',()=>{
  assert.equal(new Set(ANCIENTS.map(t=>t.id)).size,ANCIENTS.length)
  for(const t of ANCIENTS){
    assert.ok(Math.abs(t.at[0])<=180&&Math.abs(t.at[1])<85&&t.note&&t.place&&t.from!==0&&t.to!==0,t.id)
    for(const y of [-3000,1100,2012])assert.ok(stands(t,bestYear(t,y)),t.id);assert.equal(stands(t,t.from-1),false)
    assert.ok(look(t,.5,100).tint.every(Number.isFinite));T.veteran(t)
  }
})
test('伐木：要有驻军，只在白天干，一片林四车，伐尽自停，滚木送到关上',()=>{
  const bare=world();assert.equal(W.fell(bare,C.NARROWS[0].id).ok,false)
  const {w,n}=posted();assert.ok(W.fell(w,n.id).ok);assert.equal(W.fell(w,n.id).ok,false)
  const sent=[],go=()=>W.woodsMove(w,c=>sent.push(c),()=>{},()=>{})
  w.city.tick=Math.floor(w.city.tick/12)*12;for(let i=0;i<60;i++)go();assert.equal(W.woodOf(w,n.id).left,W.FELL/W.LOADS)
  w.city.tick+=4;for(let i=0;i<W.FELL+5;i++)go()
  assert.equal(sent.length,W.LOADS);assert.ok(sent.every(c=>c.kind==='wood'));assert.equal(W.cover(w,n.id),0);assert.equal(W.woodOf(w,n.id).by,undefined)
  assert.ok(W.hideOf(w,n)<W.HIDDEN);assert.equal(W.fell(w,n.id).ok,false);assert.equal(W.burn(w,n.id).ok,false)
  const v=world(),before=v.battle.stones;v.city.pass.trains.push({id:v.city.pass.next++,kind:'wood',n:25,at:C.NARROWS.at(-1).s,dir:1})
  let top=before;for(let i=0;i<DAY&&v.city.pass.trains.some(c=>c.kind==='wood');i++){minute(v,'city');top=Math.max(top,v.battle.stones)}
  assert.ok(top>=before+W.TIMBER-1,`${before} → ${top}`)
})
test('放火：雨季烧得少，逼出伏兵，自己人先撤，伤民心，烧完藏不住人',()=>{
  const {w,n,p}=posted();w.city.pass.land.v[p.id].lie=n.id
  const m=C.stateOf(w,p.id).m,share=W.burn(w,n.id);assert.ok(share.ok&&share.share>0&&share.share<=.92)
  assert.equal(w.city.pass.land.v[p.id].lie,undefined);assert.ok(C.stateOf(w,p.id).m<m||m===0);assert.ok(W.burning(w,n.id));assert.equal(W.fell(w,n.id).ok,false)
  w.city.pass.land.bands.push({id:90,n:C.BAND,at:n.s,mode:'lie',goal:n.id,s:n.s,state:'lie',until:1e9})
  let struck=0;W.woodsMove(w,()=>{},()=>{},b=>{struck++;b.state='back'});assert.equal(struck,1);assert.ok(w.city.pass.land.bands.at(-1).n<C.BAND)
  w.city.tick+=Math.ceil(W.BLAZE/120)+1;W.woodsMove(w,()=>{},()=>{},()=>{});assert.equal(W.burning(w,n.id),false);assert.ok(Math.abs(W.woodOf(w,n.id).ash-share.share)<1e-9)
  assert.ok(W.dryness({...w.city,tick:0})>0)
})
test('林木慢慢长回来，存档带得走，单棵树只记砍掉的',()=>{
  const {w,n}=posted();(w.city.pass.land.wood??={})[n.id]={cut:.5,ash:.25}
  assert.ok(W.axe(w,1000.2,2000.4).ok);assert.equal(W.axe(w,1000.2,2000.4).ok,false)
  const back=loadCity(saveCity(w.city));assert.deepEqual(back.pass.land.wood,w.city.pass.land.wood);assert.deepEqual(back.pass.land.felled,['1000,2000'])
  assert.equal(W.fateAt(w,.49,[])(1000.2,2000.4),'stump')
  const fate=W.fateAt(w,.49,[]),seen={stump:0,snag:0,null:0};for(let i=0;i<4000;i++)seen[fate(n.at[0]+i%63*7-220,n.at[1]+Math.floor(i/63)*7-220)]++
  assert.ok(Math.abs(seen.stump/4000-.5)<.05&&Math.abs(seen.snag/4000-.25)<.05)
  for(let i=0;i<W.REGROW;i++)W.woodsDay(w);assert.equal(w.city.pass.land.wood[n.id],undefined)
  for(let i=0;i<W.MOST+20;i++)W.axe(w,i*10,5);assert.equal(w.city.pass.land.felled.length,W.MOST)
})
