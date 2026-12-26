import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gzipSync} from 'node:zlib'
import {nativeGrid,detailAt,unpack} from '../web/native-dem.mjs'
import {shapeLand} from '../web/landforms.mjs'
import {lonLatToWorld} from '../web/surface.mjs'

test('网格指向西北角，跨日期线和纬度零点仍查询正确',()=>{
  const tiles={ 'd30_-180_-1':[3600], 'd90_-180_-1':[1200], 'd90_0_0':[1200] }
  assert.equal(detailAt(tiles,180,0),30)
  assert.equal(detailAt(tiles,.1,.1),90)
  assert.equal(detailAt(tiles,-.1,.1),0)
})
test('逆差分还原带符号高程和多字节残差，拒绝尺寸错误',async()=>{
  const raw=new Uint8Array(1200*2+1)
  raw.set([200,1,3,1,6])
  const a=await unpack(gzipSync(raw),2,3)
  assert.deepEqual([...a.slice(0,4)],[300,294,297,300])
  await assert.rejects(unpack(gzipSync(raw),1,3))
})
test('30 米分区缺失时退回 90 米，着色和高程读取同一网格',async()=>{
  const enc=new Uint8Array(1200*1200)
  enc[0]=80
  const grid=nativeGrid({d30_6_45:[3600],d90_6_45:[1200]},async key=>{
    if(key.startsWith('d30'))throw Error('missing')
    return gzipSync(enc)
  })
  const at=[6.5,45.5],survey=await grid.measure(at)
  assert.equal(survey.altitude,120)
  assert.equal(survey.source,90)
  const field={dim:4,heights:new Float32Array(16),detail:new Float32Array(16)}
  const [x,y]=lonLatToWorld(at).map(v=>Math.floor(v*4096))
  await grid.refine(field,12,x,y,256,0)
  assert(field.heights.every(v=>v===120))
})
test('岩面和林冠几何可复现，不改变原测点或平原',()=>{
  const make=()=>({dim:64,heights:Float32Array.from({length:4096},(_,i)=>1000+(i%64)*12),detail:new Float32Array(4096).fill(12)})
  const a=make(),b=make()
  for(const field of [a,b])shapeLand(field,13,4300,3100,256,0)
  assert.deepEqual(a,b)
  assert.notDeepEqual(a.heights,make().heights)
  a.heights.fill(150)
  shapeLand(a,13,4300,3100,256,0)
  assert(a.heights.every(h=>h===150))
})

test('跨一度边界读取对岸采样点，不能把接缝两边的高程夹平',async()=>{
  const strip=new Uint8Array(1200*1200)
  strip.fill(2,1,1200)
  const high=new Uint8Array(strip.length+1)
  high.set([224,18]);high.set(strip.subarray(1),2)
  const grid=nativeGrid({d90_0_0:[1200],d90_1_0:[1200]},async name=>gzipSync(name.startsWith('d90_1_')?high:strip))
  for(const x of [1-1.5/1200,1-.5/1200,1,1+.5/1200]){
    const v=await grid.measure([x,.5])
    assert(Math.abs(v.altitude-x*3600)<=.501)
    assert.equal(v.slope,2)
  }
})
