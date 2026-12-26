import index from './data/heights.json' with {type:'json'}
import {bytes} from './core.mjs'
import {atLevel,groundSpacing,lonLatToWorld} from './surface.mjs'

const state=new WeakMap()
export function terrainDensity(point){
  const [x,y]=lonLatToWorld(point)
  return Math.round(groundSpacing(atLevel(index,x,y),y))
}
export function installRelief(gl,pack,scriptUrl,onError){
  let worker,seq=0
  const pending=new Map()
  function start(){
    worker=new Worker(scriptUrl('relief-worker'))
    worker.onmessage=({data:d})=>{
      if(d.failed){
        onError(Error('在线高程暂不可用，已回到离线地形。'),true);return
      }
      const entry=pending.get(d.id)
      if(!entry){d.bitmap?.close();return}
      pending.delete(d.id)
      if(d.error)entry.reject(Error(d.error))
      else entry.resolve(d.reading??d.bitmap)
    }
    worker.onerror=e=>{
      for(const entry of pending.values())entry.reject(Error(e.message))
      pending.clear()
    }
    const data=bytes(pack('heights'))
    worker.postMessage({type:'init',pack:data,index},[data.buffer])
  }
  function send(message,signal){
    if(!worker)start()
    const id=++seq
    return new Promise((resolve,reject)=>{
      if(signal?.aborted)return reject(signal.reason)
      pending.set(id,{resolve,reject})
      signal?.addEventListener('abort',()=>{
        if(!pending.delete(id))return
        worker.postMessage({type:'cancel',id})
        reject(signal.reason)
      },{once:true})
      worker.postMessage({...message,id})
    })
  }
  gl.addProtocol('model',async ({url},controller)=>{
    const [kind,z,x,y]=url.slice('model://'.length).split('/')
    return {data:await send({type:kind.replace('world-',''),online:kind.startsWith('world-'),z:+z,x:+x,y:+y},controller?.signal)}
  })
  return map=>{
    const entry={online:false,
      query:point=>send({type:'probe',point,online:entry.online,z:Math.min(12,Math.max(6,Math.round(map.getZoom())+1))}),
      toggle:enabled=>{if(enabled&&!worker)start();worker?.postMessage({type:'online',enabled});entry.online=enabled}
    }
    state.set(map,entry)
    map.on('remove',()=>worker?.terminate())
  }
}
export const probe=(map,pt)=>state.get(map).query(pt)
const urls=(online,type)=>['model://'+(online?'world-':'')+type+'/{z}/{x}/{y}']
export function elevation(map,enabled){
  const entry=state.get(map)
  if(entry.online===enabled)return
  entry.toggle(enabled)
  map.getSource('model').setTiles(urls(enabled,'shade'))
  map.getSource('mesh')?.setTiles(urls(enabled,'mesh'))
}
export function tilt(map,enable){
  if(enable){
    if(!map.getSource('mesh'))map.addSource('mesh',{type:'raster-dem',tiles:urls(state.get(map).online,'mesh'),tileSize:256,minzoom:4,maxzoom:12,encoding:'terrarium'})
    map.setTerrain({source:'mesh',exaggeration:1.65})
    map.easeTo({pitch:56,zoom:Math.max(7.8,map.getZoom()),duration:700})
  }else{
    map.jumpTo({pitch:0})
    map.setTerrain(null)
  }
}
