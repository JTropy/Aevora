import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFile} from 'node:fs/promises'
import {gunzipSync} from 'node:zlib'
import {east,phase,regions,fc} from '../web/core.mjs'
import {domain,runOf,locateRecords} from '../web/domain.mjs'
import tech from '../web/data/tech.json' with {type:'json'}
import places from '../web/data/places.json' with {type:'json'}

async function china(y){
  const era=phase(y)
  const file=new URL('../web/data/east/'+era.file+'.json.gz',import.meta.url)
  const all=JSON.parse(gunzipSync(await readFile(file)))
  const data=fc(all.features.filter(f=>f.properties.layer==='polity'))
  const districts=fc(all.features.filter(f=>f.properties.layer==='region'))
  return {era,year:era.from,data,districtLabels:regions(districts,era.from)}
}

test('同名区域跨空白期不合并',()=>{
  const dates={960:true,963:true,971:true,975:true}
  assert.deepEqual(runOf(dates,963,true),{from:960,to:964,count:2})
  assert.deepEqual(runOf(dates,975,true),{from:971,to:977,count:2})
  assert.equal(runOf(dates,965,true),null)
})

test('境内技术同时受记录时间、当时疆域和当前疆域约束',async()=>{
  const frames=east.filter(e=>e.from>=960&&e.to<=1126)
  const dates=Object.fromEntries(frames.map(e=>[e.from,true]))
  const records=tech.filter(t=>t.year>=960&&t.year<=1126)
  const origin={}
  for(const t of records){
    const {year,data}=await china(t.year)
    Object.assign(origin,locateRecords(data,year,[t]))
  }
  assert.equal(origin['song-clock'],'北宋')
  const song=await china(1100)
  const area=domain(song,'北宋',1100,dates,origin,tech,places)
  assert.deepEqual(area.records.map(t=>t.id),['song-clock','luoyang-bridge','anxi-iron'])
  assert.ok(area.cities.some(p=>p.name==='东京开封府'))
  assert.ok(area.districts.some(p=>p.label==='京畿路'))
  assert.ok(!area.districts.some(p=>p.label==='南京道'))
  assert.ok(!domain(song,'北宋',1091,dates,origin,tech,places).records.some(t=>t.id==='song-clock'))
  const jin=await china(1200)
  assert.equal(domain(jin,'金朝',1200,{1141:true},origin,tech,places).records.length,0)
  const all=Object.fromEntries(east.map(e=>[e.from,true]))
  assert.ok(!domain(jin,'南宋',1200,all,{...origin,'song-clock':'南宋'},tech,places).records.some(t=>t.id==='song-clock'))
})

test('每个离线瓦片索引均指向独立完整的 WebP 记录',async()=>{
  for(const key of ['relief','ocean']){
    const file=s=>readFile(new URL('../web/data/'+key+'.'+s,import.meta.url))
    const table=JSON.parse(await file('json')),bin=await file('bin')
    let offset=0
    for(let z=0;z<=5;z++)for(let y=0;y<2**z;y++)for(let x=0;x<2**z;x++){
      const [pos,len]=table[[z,x,y].join('/')]
      assert.equal(pos,offset)
      assert.equal(bin.toString('ascii',pos,pos+4),'RIFF')
      assert.equal(bin.toString('ascii',pos+8,pos+12),'WEBP')
      assert.equal(bin.readUInt32LE(pos+4)+8,len)
      offset+=len
    }
    assert.equal(offset,bin.length)
  }
})
