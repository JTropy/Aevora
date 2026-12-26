import {heightStore} from './surface.mjs'
import {reliefRenderer} from './paint.mjs'

import {downloads} from './highlands.mjs'
let model,paint,mesh,base,remote
function online(enabled){
  remote?.io.cancel()
  remote=null
  if(enabled){
    const io=downloads()
    remote={io,terrain:heightStore(base.index,base.pack,io.request)}
  }
}
const queue=new Map()
let active=0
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
async function run(job){
  const {id,type,z,x,y,point}=job
  const shape=type==='mesh'
  const get=terrain=>type==='probe'?terrain.measure(point,z):terrain.patch(z,x,y,shape?256:512,shape?0:16)
  let patch
  const session=remote
  if(job.online&&session){
    try{patch=await get(session.terrain)}
    catch{
      if(remote===session){
        online(false)
        postMessage({failed:true})
      }
    }
  }
  if(!patch)patch=await get(model)
  if(type==='probe')return postMessage({id,reading:patch})
  if(!queue.has(id))return
  if(!shape&&!paint)paint=reliefRenderer(512)
  const bitmap=shape?geometry(patch):paint(patch,z,x,y)
  postMessage({id,bitmap},[bitmap])
}
function pump(){
  for(const [id,job] of queue){
    if(active>=3)return
    if(job.running)continue
    active++
    job.running=true
    run(job).catch(e=>postMessage({id,error:String(e)})).finally(()=>{
      queue.delete(id);active--;pump()
    })
  }
}
self.onmessage=({data:d})=>{
  if(d.type==='init'){base=d;model=heightStore(d.index,d.pack);return}
  if(d.type==='online'){online(d.enabled);return}
  if(d.type==='cancel'){queue.delete(d.id);return}
  queue.set(d.id,d)
  pump()
}
