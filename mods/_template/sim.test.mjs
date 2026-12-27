import test from 'node:test'
import assert from 'node:assert/strict'
import {fresh,day,sell,PRICE} from './sim.mjs'

test('茶场每天有收成，同一种子结果相同',()=>{
  const a=fresh(),b=fresh()
  for(let i=0;i<30;i++){day(a);day(b)}
  assert.deepEqual(a,b);assert.ok(a.tea>=30&&a.tea<=90,String(a.tea))
})
test('茶不够不能卖，卖出后钱货相抵',()=>{
  const s=fresh();assert.equal(sell(s).ok,false);assert.equal(s.cash,100)
  s.tea=12;assert.equal(sell(s).ok,true);assert.equal(s.tea,2);assert.equal(s.cash,100+PRICE)
})
