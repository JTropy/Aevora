import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
import {downloads} from '../web/highlands.mjs'

// No network or browser. The injected decoder uses the first byte as height.
const cache=()=>({
  db:new Map(),
  async read(key){return this.db.get(key)??null},
  async write(key,data){this.db.set(key,data)},
})
const unpack=data=>{
  const height=new Uint8Array(data)[0]
  if(!height)throw Error('bad tile')
  return new Int16Array([height])
}
const success=(n=123)=>({ok:true,arrayBuffer:async()=>Uint8Array.of(n).buffer})
const ioFor=(fetcher,options={})=>downloads({cache:cache(),fetcher,unpack,retryMs:1,...options})

test('仅缓存通过解码的原始响应体，跨会话命中，损坏的缓存自动替换',async()=>{
  const disk=cache()
  const key='13/7252/3234'
  disk.db.set(key,new ArrayBuffer(0))
  let fetches=0
  const fetcher=async(url,options)=>{
    assert.equal(url,'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/'+key+'.png')
    assert.equal(options.credentials,'omit')
    assert.equal(options.referrerPolicy,'no-referrer')
    fetches++
    return success(87)
  }
  const io=ioFor(fetcher,{cache:disk})
  assert.deepEqual(await io.request(key),new Int16Array([87]))
  assert.equal(fetches,1)
  assert.equal(new Uint8Array(disk.db.get(key))[0],87)
  io.cancel()
  const next=ioFor(fetcher,{cache:disk})
  assert.equal((await next.request(key))[0],87)
  assert.equal(fetches,1)
  const broken=ioFor(async()=>success(0),{cache:disk})
  assert.equal(await broken.request('13/7252/3235'),null)
  assert.equal(disk.db.size,1)
})

test('单片短暂故障只重试一次，404 及连续失败限时退避，不影响其他地区',async()=>{
  const calls=new Map()
  const io=ioFor(async url=>{
    const k=url.split('/').at(-1).split('.')[0]
    const count=(calls.get(k)??0)+1
    calls.set(k,count)
    if(k==='1')return {ok:false,status:404}
    if(k==='2'&&count<2)throw Error('断网')
    if(k==='3')return {ok:false,status:503}
    return success(Number(k))
  })
  const output=await Promise.all([1,2,3,4].map(i=>io.request('13/1/'+i)))
  assert.deepEqual(output.map(tile=>tile?.[0]??null),[null,2,null,4])
  assert.equal(await io.request('13/1/3'),null)
  assert.equal((await io.request('13/1/5'))[0],5)
  assert.deepEqual(Object.fromEntries(calls),{1:1,2:2,3:2,4:1,5:1})
})

test('同片只取一次，取消单个视野不影响测点，队列中测点先于其余地图瓦片',async()=>{
  let active=0,peak=0
  const order=[]
  const io=ioFor(async(url,{signal})=>{
    order.push(url.split('/').at(-1))
    peak=Math.max(peak,++active)
    await wait(4,null,{signal})
    active--
    return success()
  })
  const view=new AbortController()
  const tasks=Array.from({length:9},(_,i)=>io.request('12/1/'+i,view.signal))
  const shared=io.request('12/1/0')
  const important=io.request('12/1/8',undefined,true)
  await Promise.all(tasks)
  assert.equal(await shared,await tasks[0])
  assert.equal(await important,await tasks[8])
  assert.equal(order.length,9)
  assert.equal(order[4],'8.png')
  assert.equal(peak,4)
  const cancelled=io.request('12/2/1',view.signal)
  const retained=io.request('12/2/1')
  view.abort()
  assert.equal(await cancelled,null)
  assert.equal((await retained)[0],123)
})

test('离开视野中止在途并跳过排队瓦片，切离线可清空所有任务',async()=>{
  let started=0,aborted=0
  const io=ioFor(async(url,{signal})=>{
    started++
    signal.addEventListener('abort',()=>aborted++)
    await wait(1000,null,{signal})
    return success()
  })
  const view=new AbortController()
  const tasks=Array.from({length:7},(_,i)=>io.request('12/1/'+i,view.signal))
  await wait(2)
  assert.equal(started,4)
  view.abort()
  assert.deepEqual(await Promise.all(tasks),Array(7).fill(null))
  const probe=io.request('12/1/0')
  await wait(2)
  io.cancel()
  assert.equal(await probe,null)
  assert.equal(started,5)
  assert.equal(aborted,5)
  assert.equal(io.tiles.size,0)
})

test('超时两次后释放连接，重新开关联网可恢复访问',async()=>{
  let hits=0
  const io=ioFor(async(url,{signal})=>{
    hits++
    await wait(200,null,{signal})
    return success()
  },{timeout:5})
  assert.equal(await io.request('13/1/1'),null)
  assert.equal(hits,2)
  io.cancel()
  const next=ioFor(async()=>success())
  assert.equal((await next.request('13/1/1'))[0],123)
})

test('解码内存有界，重复读取会延长保留时间',async()=>{
  const evicted=[]
  const io=ioFor(async()=>success(),{onEvict:key=>evicted.push(key)})
  for(let i=0;i<256;i++)await io.request('13/1/'+i)
  await io.request('13/1/0')
  await io.request('13/1/256')
  assert.equal(io.tiles.size,256)
  assert.deepEqual(evicted,['13/1/1'])
  assert.ok(io.tiles.has('13/1/0'))
  assert.ok(!io.tiles.has('13/1/1'))
})

test('系统断网先查缓存，缺片不触网，未报告断网时连续网络异常也有上限',async()=>{
  let calls=0
  const disk=cache()
  const unreachable=async()=>{calls++;throw new TypeError('Failed to fetch')}
  disk.db.set('12/50/50',Uint8Array.of(83).buffer)
  const offline=ioFor(unreachable,{cache:disk,connected:false})
  assert.equal((await offline.request('12/50/50'))[0],83)
  assert.equal(await offline.request('12/100/99'),null)
  assert.equal(calls,0)
  const online=ioFor(unreachable,{cache:disk})
  const results=await Promise.all(Array.from({length:70},(_,i)=>online.request('12/1/'+i)))
  assert.ok(results.every(t=>t===null))
  assert.ok(calls>=4&&calls<=7)
  assert.equal((await online.request('12/50/50'))[0],83)
})
