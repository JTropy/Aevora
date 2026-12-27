import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,wait,sail,tideOf,moonDay,phase,risk,WATCHES,HALF,FULL} from './sim.mjs'

// A keeper who sails only within `ok` phases, as full as the quay allows.
function play(seed,ok){
  const s=fresh(seed);let n=0
  while(!s.over){assert.ok(n++<200);const load=s.waiting>=FULL?FULL:HALF
    if(s.waiting>=load&&ok.includes(phase(moonDay(s),s.watch)))sail(s,load);else wait(s)}
  return s
}
test('潮候照《咸淳临安志》春秋一表，后半月重复',()=>{
  const at=d=>tideOf(d).watches.map(w=>WATCHES[w]).join('')
  assert.equal([1,5,6,10,15].map(at).join(),'子午,寅申,寅申,辰戌,子午');assert.equal(tideOf(10).name,'交泽');assert.equal(tideOf(15).name,'极大')
  for(let d=1;d<=15;d++){
    assert.deepEqual(tideOf(d),tideOf(d+15))
    const p=[...WATCHES].map((w,i)=>phase(d,i));assert.equal(p.filter(v=>v===0).length,2);assert.equal(p.filter(v=>v===5).length,2);assert.ok(p.every(v=>v>=0&&v<=5))
  }
})
test('同一种子、同样的命令，结果相同',()=>assert.deepEqual(play(3,[0,1,2,3]),play(3,[0,1,2,3])))
test('候潮能成，抢潮头要出人命',()=>{
  let good=0,deaths=0
  for(let i=1;i<=40;i++){if(play(i,[1,2,3]).over==='good')good++;const s=play(i,[0,1,2,3,4,5]);if(s.lost)deaths++}
  assert.ok(good>=28,'候潮成功 '+good);assert.ok(deaths>=34,'乱开出事 '+deaths)
})
test('潮头最险，满载更险，潮平无事',()=>{
  const w=tideOf(15).watches[1];assert.ok(risk(15,w,FULL).sink>risk(15,w,HALF).sink);assert.equal(risk(15,w+1,FULL).sink,0)
})
test('人不够不能开船，结束后不再走',()=>{
  const s=fresh();assert.equal(sail(s,FULL).ok,false);assert.equal(s.waiting,30)
  const done=play(2,[1,2]);assert.equal(wait(done).ok,false);assert.equal(sail(done,HALF).ok,false)
})
test('人数对得上，状态可以存成 JSON',()=>{
  const s=play(5,[0,1,2,3,4,5]);assert.deepEqual(JSON.parse(JSON.stringify(s)),s);assert.ok(s.waiting>=0&&s.carried%1===0&&s.lost%1===0)
})
