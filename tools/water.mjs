// Natural Earth v5.1.2. Avoid explicitly mapped modern reservoirs.
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const features=[]
for(const key of ['rivers_lake_centerlines','lakes']) {
  const raw = JSON.parse(readFileSync('.work/'+key+'.json'))
  for (const {geometry,properties:p} of raw.features) {
    if (!geometry || ['Reservoir','Lake Centerline'].includes(p.featurecla)) continue
    const round = a => typeof a === 'number' ? +a.toFixed(4) : a.map(round)
    features.push({type:'Feature',geometry:{type:geometry.type,coordinates:round(geometry.coordinates)},
      properties:{rank:p.scalerank, name:p.name_zh||p.name||''}})
  }
}
writeFileSync('web/data/water.json.gz', gzipSync(JSON.stringify({type:'FeatureCollection',features}),{level:9}))
const raw=JSON.parse(readFileSync('.work/ocean.json'))
// The ocean is one polygon with thousands of holes. Triangulation of
// simplified versions can bridge islands or overrun GPU index buffers.
// Scan convert once at the highest offline level, in Mercator space.
const width=16384, rows=Array.from({length:width},()=>[])
function project([lon,lat]){
  const y=Math.max(-85.051129,Math.min(85.051129,lat))*Math.PI/180
  return [(lon+180)*width/360,(1-Math.asinh(Math.tan(y))/Math.PI)*width/2]
}
for(const f of raw.features)for(const polygon of f.geometry.coordinates)for(const ring of polygon){
  let [a,b]=project(ring.at(-1))
  for(const pt of ring){
    const [x,y]=project(pt)
    const end=Math.min(width,Math.ceil(Math.max(y,b)-.5))
    for(let r=Math.max(0,Math.ceil(Math.min(y,b)-.5));r<end;r++)
      rows[r].push(Math.round(a+(r+.5-b)*(x-a)/(y-b)))
    a=x;b=y
  }
}
const bits=Buffer.alloc(width*width/8)
for(const [r,cuts] of rows.entries()){
  if(cuts.length%2)throw Error('odd crossing at row '+r)
  cuts.sort((a,b)=>a-b)
  for(let j=1;j<cuts.length;j+=2)for(let x=cuts[j-1];x<cuts[j];x++){
    bits[(r*width+x)>>3]|=1<<(x%8)
  }
}
writeFileSync('.work/sea.bits',bits)
