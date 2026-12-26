import {test} from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
import {installRelief,terrainStatus,elevation,tilt,probe} from '../web/terrain.mjs'
import {probeKeys} from '../web/surface.mjs'

test('仅在进入近景后发起读取，倾斜多级共用一个网格并按实际瓦片号刷新',async t=>{
  const requests=[],refreshes=[],events=new Map()
  const original=globalThis.Worker
  let worker,load
  globalThis.Worker=class {
    constructor(){worker=this}
    postMessage(message){requests.push(message)}
    terminate(){}
    reply(data){this.onmessage({data})}
  }
  t.after(()=>{if(original)globalThis.Worker=original;else delete globalThis.Worker})
  const source={setTiles(){}}
  const point=[6.865,45.833]
  const map={
    z:3,
    getCenter:()=>({lng:point[0],lat:point[1]}),
    getZoom(){return this.z},
    getSource:()=>source, setTerrain(){}, easeTo(){},
    isMoving:()=>false,isSourceLoaded:()=>true,
    coveringTiles({maxzoom}){
      const [z,x,y]=probeKeys(point,maxzoom)[0].split('/').map(Number)
      return [{canonical:{x,y,z}}]
    },
    on:(name,cb)=>events.set(name,cb),
    fire:name=>events.get(name)?.(),
    refreshTiles:(id,tiles)=>refreshes.push([id,tiles])
  }
  t.after(()=>map.fire('remove'))
  const gl={addProtocol:(_,handler)=>load=handler}
  installRelief(gl,()=>'',()=>'',assert.fail)(map)
  elevation(map,true)
  assert.equal(requests.length,0)
  map.z=11.6
  tilt(map,true)
  map.fire('moveend')
  const {view,keys}=requests.at(-1)
  assert.equal(keys.length,9)
  assert.ok(keys.every(k=>k.startsWith('11/')))
  assert.equal(terrainStatus(map).pending,9)
  const [center,adjacent]=keys
  const [,x,y]=center.split('/').map(Number)
  // Simulate preview responses before a single download has completed.
  for(const [kind,z,i,j] of [['shade',13,4*x,4*y],['mesh',9,x>>2,y>>2]]){
    const task=load({url:'model://world-'+kind+'/'+[z,i,j].join('/')})
    const {id,level}=requests.at(-1)
    assert.equal(level,11)
    worker.reply({id,bitmap:kind,missing:[center]})
    assert.deepEqual(await task,{data:kind})
  }
  worker.reply({view,key:center,available:true})
  worker.reply({view,key:adjacent,available:false})
  assert.deepEqual(terrainStatus(map),{online:true,pending:7,failed:1,spacing:53})
  await wait(260)
  assert.deepEqual(refreshes.map(([source,tiles])=>[source,tiles.map(p=>p.z)]),[['model',[13]],['mesh',[9]]])
  const reading=probe(map,point)
  assert.equal(requests.at(-1).z,11)
  elevation(map,false)
  assert.equal(await reading,null)
  assert.ok(requests.some(r=>r.type==='cancel'))
  worker.reply({view,key:keys[2],available:true})
  const local=terrainStatus(map)
  assert.equal(local.online,false)
  assert.equal(local.failed+local.pending,0)
  assert.ok(local.spacing>6000)
  map.z=13
  elevation(map,true)
  assert.ok(requests.at(-1).keys.every(k=>k.startsWith('13/')))
})
