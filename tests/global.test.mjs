import {test} from 'node:test'
import assert from 'node:assert/strict'
import {coordinate,windows,cityStops} from '../web/destinations.mjs'
import {parseTemplate,createDisplayQueue} from '../web/world-water.mjs'
import {tileCache} from '../web/tile-cache.mjs'
import cities from '../web/data/places.json' with {type:'json'}

test('十进制度覆盖东西半球，拒绝超出墨卡托地图的坐标',()=>{
  assert.deepEqual(coordinate(' -72.545， -13.16 '),[-72.545,-13.16])
  assert.deepEqual(coordinate('120°  23.5°'),[120,23.5])
  assert.deepEqual(coordinate('+180 0'),[180,0])
  assert.deepEqual(coordinate('0,0'),[0,0])
  for(const s of ['0,90','0,-85.1','181,35','-181 -1','中原','1100','1e5,25','11,22,33'])assert.equal(coordinate(s),null)
})
test('全球近景涵盖七大洲，城市均有对应年代的记录',()=>{
  assert.equal(new Set(windows.map(w=>w.continent)).size,7)
  for(const item of windows){
    assert.deepEqual(coordinate(item.at.join(',')),item.at)
    assert.ok(item.zoom>=9&&item.zoom<=13)
  }
  for(const [name,year] of cityStops)assert.ok(cities.some(p=>p.name===name&&p.from<=year&&p.to>=year))
})

const template='https://tiles.openfreemap.org/planet/20261220_080001_pt/{z}/{x}/{y}.pbf'
test('只允许预期水系服务发布的 HTTPS 模板，拒绝替换域名或附加参数',()=>{
  assert.equal(parseTemplate({tiles:[template]}),template)
  for(const t of [undefined,'http://127.0.0.1/',template+'?secret',template.replace('.org','.org.test'),template.replace('https','http')])
    assert.throws(()=>parseTemplate({tiles:[t]}))
})
test('模拟视野请求同时不超过两条，仅请求交给地图的路径，可撤销排队项',async()=>{
  let n=0,max=0;const seen=[]
  const q=createDisplayQueue(async(url,opts)=>{
    assert.equal(opts.credentials,'omit')
    assert.equal(opts.cache,undefined)
    seen.push(url)
    if(url.endsWith('planet'))return Response.json({tiles:[template]})
    max=Math.max(max,++n)
    await new Promise(resolve=>setTimeout(resolve,8))
    n--
    return new Response('pbf')
  })
  const ctrls=Array.from({length:8},()=>new AbortController())
  const jobs=ctrls.map((c,i)=>q.request('9/10/'+i,c.signal,assert.fail))
  ctrls[6].abort()
  const answers=await Promise.allSettled(jobs)
  assert.equal(max,2)
  assert.equal(answers[6].status,'rejected')
  assert.equal(answers.filter(v=>v.status==='fulfilled').length,7)
  assert.equal(seen.length,8)
  assert.ok(!seen.some(url=>url.endsWith('6.pbf')))
})
test('水系服务不可用时停止队列，不发起自动重试',async()=>{
  let failures=0,count=0
  const q=createDisplayQueue(async url=>{
    count++
    return new Response(null,{status:503})
  })
  const jobs=Array.from({length:8},(_,i)=>q.request('10/20/'+i,new AbortController().signal,()=>failures++))
  const results=await Promise.allSettled(jobs)
  assert.equal(count,1)
  assert.equal(failures,1)
  assert.ok(results.every(x=>x.status==='rejected'))
})
test('磁盘缓存仅接受高程，禁用 IndexedDB 时仍可使用内存路径',async()=>{
  assert.throws(()=>tileCache('river'))
  const c=tileCache('terrain')
  assert.equal(await c.read('13/450/22'),null)
  assert.equal(await c.write('13/450/22',new ArrayBuffer(500)),null)
})
