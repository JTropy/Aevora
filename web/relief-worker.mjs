import {heightStore,patchKeys,probeKeys} from './surface.mjs'
import {reliefRenderer} from './paint.mjs'
import {downloads} from './highlands.mjs'

import {shapeLand,settlePlains} from './landforms.mjs'
import {nativeGrid} from './native-dem.mjs'
import {carve} from './land/rock.mjs'
let model,paint,mesh,base,remote,native
const queue=new Map(),disk=new Map()
function fromDisk(key){
  return new Promise((resolve,reject)=>{
    if(!disk.has(key)){disk.set(key,[]);postMessage({disk:key})}
    disk.get(key).push({resolve,reject})
  })
}
let active=0

function online(enabled,connected){
  remote?.view?.abort()
  remote?.io.cancel()
  remote=null
  if(enabled){
    const io=downloads({connected,onEvict:evicted=>postMessage({evicted})})
    remote={io,terrain:heightStore(base.index,base.pack,io.tiles,fromDisk)}
  }
}

// Subscribe to the new viewport first so a short pan can retain in-flight
// requests shared with the previous viewport. Network never blocks drawing.
function watch({keys,view}){
  if(!remote)return
  const previous=remote.view
  const next=remote.view=new AbortController()
  for(const key of keys){
    remote.io.request(key,next.signal).then(tile=>{
      if(!next.signal.aborted)postMessage({view,key,available:!!tile})
    })
  }
  previous?.abort()
}

async function probe({id,online,point,z,controller}){
  const session=online&&remote
  if(session){
    const needed=probeKeys(point,z).filter(key=>!base.index[key])
    await Promise.all(needed.map(key=>session.io.request(key,controller.signal,true)))
  }
  if(controller.signal.aborted)return
  const terrain=session&&remote===session?session.terrain:model
  let reading=await terrain.measure(point,z)
  if(native&&(!session||!reading||reading.level<10)){
    const grid=await native.measure(point)
    if(grid&&(grid.source===30||!reading||reading.spacing>90))reading=grid
  }
  if(!controller.signal.aborted)postMessage({id,reading})
}

function geometry(field){
  const {dim,heights}=field
  if(!mesh)mesh=new OffscreenCanvas(dim,dim)
  const c=mesh.getContext('2d'),frame=c.createImageData(dim,dim)
  const a=frame.data
  for(let k=0;k<heights.length;k++){
    const v=Math.round((heights[k]+32768)*256)
    a[4*k]=v>>>16;a[4*k+1]=(v>>>8)&255;a[4*k+2]=v&255;a[4*k+3]=255
  }
  c.putImageData(frame,0,0)
  return mesh.transferToImageBitmap()
}

// Heights for the live ground. The halo feeds slopes and the plain filter.
const FIELD=256,HALO=20
async function field({id,z,x,y,online}){
  const terrain=online&&remote?remote.terrain:model
  const patch=await terrain.patch(z,x,y,FIELD,HALO,Math.min(z,13))
  if(native&&queue.has(id))await native.refine(patch,z,x,y,FIELD,HALO)
  if(!queue.has(id))return
  settlePlains(patch,z,y,FIELD,HALO)
  carve(patch.heights,z,x,y)
  postMessage({id,reading:patch.heights},[patch.heights.buffer])
}

async function draw({id,type,z,x,y,online,level,style=0}){
  if(type==='field')return field({id,z,x,y,online})
  const shape=type==='mesh'
  const session=online&&remote
  const missing=session?patchKeys(z,x,y,level).filter(key=>!base.index[key]&&!session.io.tiles.has(key)):[]
  const terrain=session?session.terrain:model
  const patch=await terrain.patch(z,x,y,shape?256:512,shape?0:16,level)
  if(native&&(!session||missing.length)&&queue.has(id))await native.refine(patch,z,x,y,shape?256:512,shape?0:16)
  if(!queue.has(id))return
  shapeLand(patch,z,x,y,shape?256:512,shape?0:16)
  if(!shape&&!paint)paint=reliefRenderer(512)
  const bitmap=shape?geometry(patch):paint(patch,z,x,y,style)
  postMessage({id,bitmap,missing},[bitmap])
}

function pump(){
  for(const [id,job] of queue){
    if(job.running)continue
    const point=job.type==='probe'
    if(!point&&active>=3)continue
    if(!point)active++
    job.running=true
    const task=point?probe(job):draw(job)
    task.catch(e=>postMessage({id,error:String(e)})).finally(()=>{
      queue.delete(id)
      if(!point)active--
      pump()
    })
  }
}

self.onmessage=({data:d})=>{
  if(d.disk){
    for(const p of disk.get(d.disk)||[])d.tile?p.resolve(d.tile):p.reject(Error('离线高程缺失 '+d.disk))
    disk.delete(d.disk)
    return
  }
  if(d.type==='init'){base=d;if(d.tiles)native=nativeGrid(d.tiles,fromDisk);model=heightStore(d.index,d.pack,null,fromDisk);return}
  if(d.type==='online'){online(d.enabled,d.connected);return}
  if(d.type==='view'){watch(d);return}
  if(d.type==='cancel'){
    queue.get(d.id)?.controller?.abort()
    queue.delete(d.id)
    return
  }
  if(d.type==='probe')d.controller=new AbortController()
  queue.set(d.id,d)
  pump()
}
