import {latLngToCell, cellToBoundary, cellToLatLng, gridDisk, cellArea, polygonToCells, getResolution, cellToParent} from 'h3-js'
import {clamp,lonWrap,fc} from './core.mjs'

// H3 resolution is a gameplay address, not a screen coordinate. Zoom can
// expose a child tier, but never changes the ID of an existing cell.
export const tier = z=>clamp(Math.floor((z+.65)/1.38),0,7)
export const hex = ([x,y],r)=>latLngToCell(y,lonWrap(x),r)
export function cell(id) {
  const r=getResolution(id), [lat,lng]=cellToLatLng(id)
  return {id,r,at:[lng,lat],km:cellArea(id,'km2'),parent:r?cellToParent(id,r-1):null,
    neighbors:gridDisk(id,1).filter(i=>i!==id)}
}
function boundary(id) {
  const [,lon]=cellToLatLng(id)
  const points=cellToBoundary(id,true).map(([x,y])=>[lon+lonWrap(x-lon),y])
  return {type:'Feature',geometry:{type:'Polygon',coordinates:[points]},properties:{id}}
}
export function viewport([west,south,east,north],r,point) {
  if(east<west)east+=360
  const cells=new Set(), selected=hex(point,r), detail=cell(selected)
  const dy=Math.min(12,15/(2.55**r)), minY=Math.max(-85,south-dy),maxY=Math.min(85,north+dy)
  // Split the date line and very wide viewports into short non-wrapping rings.
  const end=Math.min(east+dy*2,west-dy*2+360)
  for(let x=west-dy*2;x<end-.000001;) {
    const l=lonWrap(x),w=Math.min(90,180-l,end-x)
    if(w<1e-7){x+=1e-6;continue}
    const hi=Math.min(l+w,179.9999999)
    for(const id of polygonToCells([[minY,l],[minY,hi],[maxY,hi],[maxY,l]],r))cells.add(id)
    x+=w
  }
  cells.add(selected)
  for (const n of detail.neighbors)cells.add(n)
  const features=Array.from(cells,id=>{
    const f=boundary(id)
    f.properties.state=selected===id?2:detail.neighbors.includes(id)?1:0
    return f
  })
  return fc(features)
}
