import {identity,unzip,years,east,eastYears,phase,labelAt,inside,bounds,covers,polygons,compact} from './core.mjs'

// Dedicated worker. Build bounding boxes once, discard the original documents.
// Retain packed coordinates, not millions of JS point objects.
const all=[]
let run=0
function unpack(data,y) {
  const parts=[]
  for(const f of data.features) {
    if(!f.properties.NAME)continue
    const {label}=identity(f.properties,y)
    for(const rings of polygons(f.geometry)){
      parts.push({name:label,district:f.properties.layer==='region',box:bounds(rings[0]),shape:rings.map(r=>new Float64Array(r.flat()))})
    }
  }
  return parts
}
function query(parts,pt,year) {
  const names=[],districts=[]
  for(const p of parts){
    if(!covers(p.box,pt))continue
    const geometry=p.shape.map(a=>Array.from({length:a.length/2},(_,i)=>[a[2*i],a[2*i+1]]))
    const list=p.district?districts:names
    if(inside(pt,geometry)&&!list.includes(p.name))list.push(p.name)
  }
  const region=labelAt(pt,year)?.polity||names.join(' / ')||'暂无记录'
  return [region,...districts].join('　')
}

let loaded,dates
self.onmessage=async ({data:{packs,pt,id,china}})=>{
  run=id
  if(packs) loaded=(async()=>{
    dates=china?eastYears():years
    for(const y of dates){
      const key=china?phase(y).file:y
      if(packs[key]){
        all.push(unpack(await unzip(packs[key]),y))
        delete packs[key]
      }else all.push(all.at(-1))
      if(all.length%6===0)postMessage({progress:all.length,total:dates.length})
    }
  })()
  try {
    await loaded
    if(run===id)postMessage({rows:compact(dates.map((year,i)=>({year,name:query(all[i],pt,year)}))),id})
  }catch(e){postMessage({error:String(e)})}
}
