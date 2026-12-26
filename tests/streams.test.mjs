import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { test } from 'node:test'

const file=readFileSync(new URL('../web/data/streams.json.gz',import.meta.url))
const data=JSON.parse(gunzipSync(file))

test('关中河网只含范围内有效折线，保留署名与许可',()=>{
  assert.equal(data.type,'FeatureCollection')
  assert.deepEqual(data.bbox,[106.72,33.3,110.2,34.84])
  assert.match(data.attribution,/OpenStreetMap contributors/)
  assert.match(data.license,/odbl/)
  assert.match(data.source,/geofabrik.de/)
  assert.equal(data.features.length,2077)
  const [west,south,east,north]=data.bbox
  let count=0
  for(const {geometry:g,properties:{name,rank}} of data.features){
    assert.equal(typeof name,'string')
    assert.ok(Number.isInteger(rank)&&rank>=1&&rank<=9)
    assert.equal(g.type,'LineString')
    assert.ok(g.coordinates.length>=2)
    let prev
    for(const [x,y] of g.coordinates){
      assert.ok(west<=x && x<=east && south<=y && y<=north)
      assert.ok(!prev||prev[0]!==x||prev[1]!==y)
      prev=[x,y]
      count++
    }
  }
  assert.equal(count,88664)
})

test('渭河干流连通西东两端，主要支流有名称和等级',()=>{
  const links=new Map(), names=new Map()
  for(const {properties:{rank,name},geometry:{coordinates:path}} of data.features){
    names.set(name,rank)
    if(name!=='渭河')continue
    const a=path[0].join(),b=path.at(-1).join()
    if(!links.has(a))links.set(a,[])
    links.get(a).push(b)
  }
  const connected=new Set([...links.keys()].filter(k=>k.startsWith(data.bbox[0]+',')))
  for(const key of connected)for(const next of links.get(key)??[])connected.add(next)
  assert.ok([...connected].some(k=>k.startsWith(data.bbox[2]+',')))
  for(const [name,rank] of Object.entries({渭河:2,泾河:3,北洛河:3,灞河:4,沣河:4,千河:4,石头河:4,浐河:5,潏河:5}))
    assert.equal(names.get(name),rank,name)
})

import {clipOverview,waterways,riverLabels} from '../web/hydro.mjs'

test('局部图幅接入后，四条跨边界的主河与全球图衔接，湖泊保持不变',()=>{
  const world=JSON.parse(gunzipSync(readFileSync(new URL('../web/data/water.json.gz',import.meta.url))))
  const clipped=clipOverview(world,data)
  const [w,s,e,n]=data.bbox
  const edge=([x,y])=>x===w||x===e||y===s||y===n
  for(const [overview,local,count] of [['Wei','渭河',2],['Jing','泾河',1],['Dan','丹江',1],['Jialing','嘉陵江',1]]){
    const localEnds=data.features.filter(f=>f.properties.name===local).flatMap(f=>[f.geometry.coordinates[0],f.geometry.coordinates.at(-1)]).filter(edge)
    const paths=clipped.features.filter(f=>f.properties.name===overview).map(f=>f.geometry.coordinates)
    assert.equal(paths.length,count,overview)
    for(const path of paths){
      assert.ok(!path.some(([x,y])=>x>w&&x<e&&y>s&&y<n))
      assert.ok(localEnds.some(p=>p.join()===path[0].join()||p.join()===path.at(-1).join()))
    }
  }
  const lakes=d=>d.features.filter(f=>f.geometry.type.endsWith('Polygon'))
  assert.deepEqual(lakes(world),lakes(clipped))
  waterways(data)
  assert.ok(riverLabels.some(f=>f.name==='渭河'))
  assert.ok(riverLabels.every(f=>!!f.name&&f.rank<=6))
})
