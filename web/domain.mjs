import {east,years,polygons,inside,bounds,covers,identity,containsYear,hit} from './core.mjs'

// One feature id is valid for one map only. Identify a run of consecutive
// frames with the same label, breaking at gaps even if the name reappears.
export function runOf(dates,frame,china) {
  const axis=china?east.map(p=>p.from):years
  const at=axis.indexOf(frame)
  if(at<0||!dates||!Object.hasOwn(dates,frame))return null
  let first=at,last=at
  while(first>0&&Object.hasOwn(dates,axis[first-1]))first--
  while(last+1<axis.length&&Object.hasOwn(dates,axis[last+1]))last++
  return {from:axis[first],to:china?east[last].to:axis[last],count:last-first+1}
}

// Store the map's label at the site of each historical record, as of its
// representative year. This join does not assign ownership of an invention.
export function locateRecords(data,frame,technologies){
  const result={}
  for(const t of technologies){
    const f=hit(data,t.at).filter(a=>a.properties.layer!=='region').at(-1)
    if(f)result[t.id]=identity(f.properties,frame).code
  }
  return result
}

export function domain(snap,label,year,dates,origin,tech,places){
  const span=runOf(dates,snap.year,!!snap.era)
  const pieces=snap.data.features.filter(f=>identity(f.properties,snap.year).code===label)
    .flatMap(f=>polygons(f.geometry)).map(shape=>({shape,box:bounds(shape[0])}))
  const has=pt=>pieces.some(p=>covers(p.box,pt)&&inside(pt,p.shape))
  const cities=places.filter(p=>containsYear(p,year)&&has(p.at)).sort((a,b)=>a.rank-b.rank)
  const districts=snap.districtLabels.filter(p=>has(p.center))
  const records=tech.filter(t=>span&&t.year>=span.from&&t.year<=year&&origin[t.id]===label&&has(t.at)).reverse()
  return {span,cities,districts,records}
}
