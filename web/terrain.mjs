import index from './data/heights.json' with {type:'json'}
import {bytes} from './core.mjs'
import {atLevel,groundSpacing,lonLatToWorld,maxDemLevel,patchKeys,probeKeys} from './surface.mjs'

import {detailAt} from './native-dem.mjs'
import {block,sheets,nativeBlock} from './offline.mjs'
for(const key of sheets.land?.keys||[])index[key]??='disk'
const state=new WeakMap()
// Dedicated workers may report online even when the tab is disconnected.
const network=enabled=>({type:'online',enabled,connected:globalThis.navigator?.onLine!==false})
const targetLevel=map=>Math.min(maxDemLevel,Math.max(6,state.get(map)?.tilted?Math.floor(map.getZoom()):Math.round(map.getZoom())+1))
const tileId=({type,z,x,y})=>[type,z,x,y].join('/')
export function terrainDensity(point){
  const [x,y]=lonLatToWorld(point)
  return Math.round(groundSpacing(atLevel(index,x,y),y))
}
export function terrainStatus(map){
  const entry=state.get(map)
  const {lng,lat}=map.getCenter()
  const point=[lng,lat]
  const online=!!entry?.online
  const {pending,failed,ready}=entry??{}
  const z=targetLevel(map)
  const [,y]=lonLatToWorld(point)
  const density=terrainDensity(point)
  const source=map.getZoom()>=9&&!online?detailAt(globalThis.AevoraHeights?.tiles,lng,lat):0
  const local=source===30?30:source?Math.min(source,density):density
  const spacing=online&&ready.has(probeKeys(point,z)[0])?Math.min(local,Math.round(groundSpacing(z,y))):local
  return {online,pending:pending?.size??0,failed:failed?.size??0,spacing}
}

// A pitched map renders multiple shade and mesh zooms simultaneously.
// Cover its footprint once with one shared grid, then invalidate the
// actual protocol tile IDs, including variable-zoom horizon tiles.
function viewport(map,tilted,level){
  const keys=new Set()
  if(map.getZoom()<5.15)return keys
  const options={tileSize:tilted?512:256,minzoom:6,maxzoom:level,roundZoom:!tilted}
  for(const {canonical:{x,y,z}} of map.coveringTiles(options)){
    for(const key of patchKeys(z,x,y,level))if(!index[key])keys.add(key)
  }
  return keys
}

export function installRelief(gl,pack,scriptUrl,onError){
  let worker,seq=0,entry
  const jobs=new Map()
  function start(){
    worker=new Worker(scriptUrl('relief-worker'))
    worker.onmessage=({data:d})=>{
      if(d.disk){
        (d.disk.startsWith('d')?nativeBlock(d.disk):block('land',d.disk)).then(tile=>worker.postMessage({disk:d.disk,tile},tile?[tile.buffer]:[]))
          .catch(()=>worker.postMessage({disk:d.disk}))
        return
      }
      if(d.view!=null){entry?.progress(d);return}
      // A wide viewport may outlive a decoded tile. Do not refresh it in a loop.
      if(d.evicted){entry?.ready.delete(d.evicted);return}
      const job=jobs.get(d.id)
      if(!job){d.bitmap?.close();return}
      jobs.delete(d.id)
      job.detach()
      if(d.error)job.reject(Error(d.error))
      else{
        if(job.message.online&&d.bitmap)entry?.rendered(job.message,d.missing)
        job.resolve(d.bitmap??d.reading)
      }
    }
    worker.onerror=e=>{
      for(const job of jobs.values()){job.detach();job.reject(Error(e.message))}
      jobs.clear()
      onError(Error(e.message))
    }
    const data=bytes(pack('heights'))
    worker.postMessage({type:'init',pack:data,index,tiles:globalThis.AevoraHeights?.tiles},[data.buffer])
    if(entry?.online)worker.postMessage(network(true))
  }
  function send(message,signal){
    if(!worker)start()
    const id=++seq
    return new Promise((resolve,reject)=>{
      function abort(){
        if(!jobs.delete(id))return
        worker.postMessage({type:'cancel',id})
        if(message.type==='probe')resolve(null)
        else reject(signal.reason)
      }
      if(signal?.aborted)return reject(signal.reason)
      jobs.set(id,{resolve,reject,message,detach:()=>signal?.removeEventListener('abort',abort)})
      signal?.addEventListener('abort',abort,{once:true})
      worker.postMessage({...message,id})
    })
  }
  gl.addProtocol('model',async ({url},controller)=>{
    const [kind,z,x,y]=url.slice('model://'.length).split('/')
    const match=kind.match(/^(world-)?(shade|mesh)(?:-s(\d+))?$/)
    const online=match?!!match[1]:kind.startsWith('world-')
    const type=match?match[2]:kind.replace('world-','')
    const style=match&&match[3]?+match[3]:entry?.style??0
    return {data:await send({type,online,style,level:entry?.level,z:+z,x:+x,y:+y},controller?.signal)}
  })
  return map=>{
    let view=0,timer,pointRequest
    const stale=new Map()
    const ready=new Set(),failed=new Set()
    // Refresh only tiles that were actually drawn without a newly available
    // sample. A local preview can complete after the first disk hits arrive.
    function flush(){
      clearTimeout(timer);timer=null
      if(!entry.online||map.isMoving())return
      const batches={model:[],mesh:[]}
      const loaded={model:map.isSourceLoaded('model'),mesh:entry.tilted&&map.getSource('mesh')&&map.isSourceLoaded('mesh')}
      for(const rec of stale.values()){
        const {tile,missing}=rec
        if(rec.refreshed===view)continue
        if(tile.level===entry.level&&!missing.some(key=>ready.has(key)))continue
        const source=tile.type==='mesh'?'mesh':'model'
        if(!loaded[source])continue
        rec.refreshed=view
        batches[source].push(tile)
      }
      for(const [id,tiles] of Object.entries(batches))if(tiles.length)map.refreshTiles(id,tiles)
    }
    function schedule(){
      if(!timer)timer=setTimeout(flush,220)
    }
    function watch(){
      if(!entry.online)return
      entry.level=targetLevel(map)
      const keys=viewport(map,entry.tilted,entry.level)
      entry.pending=keys
      ready.clear();failed.clear()
      view++
      if(keys.size&&!worker)start()
      worker?.postMessage({type:'view',view,keys:[...keys]})
      map.fire('terrainstatus')
    }
    entry={online:false,tilted:false,style:0,ready,failed,pending:new Set(),
      query(point){
        pointRequest?.abort()
        pointRequest=new AbortController()
        return send({type:'probe',point,online:entry.online,z:targetLevel(map)},pointRequest.signal)
      },
      field:(z,x,y)=>send({type:'field',online:entry.online,z,x,y}),
      rendered(tile,missing){
        const id=tileId(tile)
        stale.delete(id)
        if(entry.online){
          stale.set(id,{tile,missing})
          if(stale.size>768)stale.delete(stale.keys().next().value)
          if(tile.level!==entry.level||missing.some(key=>ready.has(key)))schedule()
        }
      },
      progress(d){
        if(d.view!==view||!entry.pending.delete(d.key))return
        if(d.available){ready.add(d.key);schedule()}
        else failed.add(d.key)
        map.fire('terrainstatus')
      },
      toggle(enabled){
        pointRequest?.abort()
        view++
        entry.online=enabled
        entry.pending.clear();stale.clear();ready.clear();failed.clear()
        worker?.postMessage(network(enabled))
        if(enabled)watch()
        else map.fire('terrainstatus')
      }
    }
    state.set(map,entry)
    map.on('moveend',watch)
    map.on('idle',()=>{if(!timer)flush()})
    map.on('remove',()=>{
      clearTimeout(timer)
      pointRequest?.abort()
      worker?.terminate()
      state.delete(map)
    })
  }
}
export const heightField=(map,z,x,y)=>state.get(map).field(z,x,y)
export const probe=(map,pt)=>state.get(map).query(pt)
const urls=(online,type,style=0)=>['model://'+(online?'world-':'')+type+(type==='shade'&&style?'-s'+style:'')+'/{z}/{x}/{y}']
export function elevation(map,enabled){
  const entry=state.get(map)
  if(entry.online===enabled)return
  entry.toggle(enabled)
  map.getSource('model').setTiles(urls(enabled,'shade',entry.style))
  map.getSource('mesh')?.setTiles(urls(enabled,'mesh'))
}
export function setTerrainStyle(map,style=0){
  const entry=state.get(map)
  if(!entry||entry.style===style)return
  entry.style=style
  map.getSource('model')?.setTiles(urls(entry.online,'shade',style))
}
// Raise or flatten the ground itself, leaving the camera where it is.
export function raise(map,enable){
  state.get(map).tilted=enable
  if(!enable){map.setTerrain(null);return}
  if(!map.getSource('mesh'))map.addSource('mesh',{type:'raster-dem',tiles:urls(state.get(map).online,'mesh'),tileSize:256,minzoom:4,maxzoom:maxDemLevel,encoding:'terrarium'})
  map.setTerrain({source:'mesh',exaggeration:1.65})
}
export function tilt(map,enable){
  if(!enable)map.jumpTo({pitch:0,bearing:0})
  raise(map,enable)
  if(enable)map.easeTo({pitch:56,zoom:Math.max(7.8,map.getZoom()),duration:700})
}
