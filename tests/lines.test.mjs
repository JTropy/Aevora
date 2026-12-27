import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { districtLines, territoryPolygons, waterLines } from '../web/lines.mjs'

const fixture = async name => JSON.parse(gunzipSync(await readFile(new URL('../web/data/'+name+'.json.gz',import.meta.url))))
const feature = (type,coordinates,properties={}) => ({type:'Feature',geometry:{type,coordinates},properties})
const fc = features => ({type:'FeatureCollection',features})
const paths = data => districtLines(data).features.map(f=>f.geometry.coordinates)
const polygon = ring => feature('Polygon',[ring])
const same = (a,b) => a[0]===b[0] && a[1]===b[1]

test('反向、分段和共线的共边只画一次，三岔口固定',()=>{
  const left=polygon([[0,0],[1,0],[1,2],[0,2],[0,0]])
  const upper=polygon([[1,1],[2,1],[2,2],[1,2],[1,1]])
  const lower=polygon([[1,0],[2,0],[2,1],[1,1],[1,.25],[1,0]])
  const lines=paths(fc([left,upper,lower]))
  const edges=lines.flatMap(line=>line.slice(1).map((p,i)=>[line[i],p]))
  const length=edges.reduce((n,[a,b])=>n+Math.hypot(a[0]-b[0],a[1]-b[1]),0)
  assert.equal(length,11)
  assert.equal(lines.flatMap(l=>[l[0],l.at(-1)]).filter(p=>same(p,[1,1])).length,3)
  assert.ok(!edges.some(([a,b])=>same(a,b)))
})

test('多面岛屿与内洞保留闭环，矩形、三角形及原始面不变',()=>{
  const box=[[0,0],[1,0],[1,1],[0,1],[0,0]]
  const hole=[[.2,.2],[.21,.22],[.22,.2],[.2,.2]]
  const island=[[2,2],[2.02,2],[2.02,2.02],[2,2.02],[2,2]]
  const data=fc([feature('MultiPolygon',[[box,hole],[island]])])
  const before=structuredClone(data)
  assert.deepEqual(paths(data),[box,hole,island])
  assert.deepEqual(data,before)
  assert.deepEqual(districtLines(fc([])),fc([]))
})

function nearest([x,y],line) {
  let best=Infinity
  for(let i=1;i<line.length;i++) {
    const [a,b]=line[i-1], dx=line[i][0]-a, dy=line[i][1]-b
    const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)))
    best=Math.min(best,(x-a-t*dx)**2+(y-b-t*dy)**2)
  }
  return Math.sqrt(best)
}

test('1100 年秦凤路与永兴军路的共边去阶梯，平滑偏差有界',async()=>{
  const input=await fixture('east/s_beisong_b1')
  const [a,b]=['秦凤路','永兴军路'].map(name=>input.features.find(f=>f.properties.NAME===name))
  const original=structuredClone([a,b])
  const lines=paths(fc([a,b]))
  assert.deepEqual([a,b],original)
  const south=[108.38,33.68], north=[107.66,36.82]
  const ring=a.geometry.coordinates[0][0]
  const raw=ring.slice(ring.findIndex(p=>same(p,south)),ring.findIndex(p=>same(p,north))+1)
  assert.ok(raw.length>70)
  // The other route between these junctions is the far side of the province.
  const borders=lines.filter(l=>[l[0],l.at(-1)].every(p=>same(p,south)||same(p,north))
    && l.every(p=>p[0]<109))
  assert.equal(borders.length,1)
  const [border]=borders
  assert.ok(border.length<=raw.length*5)
  const steps=l=>l.slice(1).filter(([x,y],i)=>x===l[i][0]||y===l[i][1]).length
  assert.ok(steps(border)<steps(raw)*.1)
  for(const p of raw)assert.ok(nearest(p,border)<.032)
  for(const p of border)assert.ok(nearest(p,raw)<.032)
})

test('河流转弯平滑，支流汇合点与起止点不动，水面及属性保留',()=>{
  const main=feature('LineString',[[0,0],[.1,0],[.1,.1],[.2,.1]],{name:'河流',rank:1})
  const fork=feature('MultiLineString',[[[.05,.1],[.1,.1]],[[2,2],[2,2.2],[2.3,2.2]]],{rank:3})
  const lake=polygon([[1,1],[2,1],[2,2],[1,1]])
  const data=fc([main,fork,lake]), before=structuredClone(data)
  const [a,b,c]=waterLines(data).features
  assert.deepEqual(data,before)
  assert.deepEqual(a.properties,main.properties)
  assert.deepEqual(b.properties,fork.properties)
  assert.equal(c,lake)
  assert.deepEqual(b.geometry.coordinates[0],fork.geometry.coordinates[0])
  assert.ok(b.geometry.coordinates[1].length>3)
  const line=a.geometry.coordinates
  assert.deepEqual(line[0],[0,0])
  assert.deepEqual(line.at(-1),[.2,.1])
  assert.ok(line.some(p=>same(p,[.1,.1])))
  assert.ok(!line.some(p=>same(p,[.1,0])))
  assert.ok(nearest([.1,0],line)<.006)
})

test('疆域显示平滑：相邻政权共边完全重合、三岔口固定、长直边与尖角自然过渡',()=>{
  const a=feature('Polygon',[[[0,0],[4,0],[4,4],[0,4],[0,0]]],{NAME:'A',BORDERPRECISION:1})
  const b=feature('Polygon',[[[4,0],[8,0],[8,4],[4,4],[4,0]]],{NAME:'B',BORDERPRECISION:1})
  const c=feature('Polygon',[[[0,4],[4,4],[8,4],[4,7],[0,4]]],{NAME:'C',BORDERPRECISION:1})
  const data=fc([a,b,c]), before=structuredClone(data)
  const out=territoryPolygons(data)
  assert.deepEqual(data,before)
  const [ra,rb,rc]=out.features.map(f=>f.geometry.coordinates[0])
  // 三岔口 [4,4] 在三个面中保持精确固定
  for(const ring of [ra,rb,rc]) assert.ok(ring.some(p=>same(p,[4,4])))
  // A 与 B 的共享边（[4,0] -> [4,4]）在两个多边形中逐点逆序完全一致
  const sliceBetween=(ring,from,to)=>{
    const pts=ring.slice(0,-1), i=pts.findIndex(p=>same(p,from)), j=pts.findIndex(p=>same(p,to))
    const seg=[]
    for(let k=i;;k=(k+1)%pts.length){seg.push(pts[k]);if(k===j)break}
    return seg
  }
  const abA=sliceBetween(ra,[4,0],[4,4])
  const abB=sliceBetween(rb,[4,4],[4,0]).reverse()
  assert.deepEqual(abA,abB)
  assert.ok(abA.length>2)
  // C 顶部的尖角 [4,7] 已被圆角柔化，不再保留原尖点
  assert.ok(!rc.some(p=>same(p,[4,7])))
})

test('疆域显示平滑：现代精确国界(BP=3)与精细短边保持原样，800 年全图快速完成',async()=>{
  const modern=feature('Polygon',[[[0,0],[5,0],[5,5],[0,5],[0,0]]],{NAME:'Modern',BORDERPRECISION:3})
  const fine=feature('Polygon',[[[0,0],[.1,0],[.1,.1],[0,.1],[0,0]]],{NAME:'Fine',BORDERPRECISION:1})
  const out=territoryPolygons(fc([modern,fine]))
  assert.deepEqual(out.features[0].geometry,modern.geometry)
  assert.deepEqual(out.features[1].geometry,fine.geometry)

  const y800=await fixture('history/800')
  const t0=performance.now()
  const smoothed=territoryPolygons(y800)
  const dt=performance.now()-t0
  assert.ok(dt<1000,`800 年平滑耗时过长: ${dt.toFixed(1)}ms`)
  const rawCh=y800.features.find(f=>f.properties.NAME==='Chauhans')
  const smCh=smoothed.features.find(f=>f.properties.NAME==='Chauhans')
  assert.ok(smCh.geometry.coordinates[0][0].length > rawCh.geometry.coordinates[0][0].length*3)
})
