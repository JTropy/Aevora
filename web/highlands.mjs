// Shared by visible tiles and point probes. Only decoded, dimension-checked
// Terrarium PNGs can enter either the short-lived DEM or the disk cache.
import {tileCache} from './tile-cache.mjs'

async function decode(buffer){
  const image=await createImageBitmap(new Blob([buffer],{type:'image/png'}),{colorSpaceConversion:'none'})
  try{
    if(image.width!==256||image.height!==256)throw Error('高程数据尺寸异常')
    const ctx=new OffscreenCanvas(256,256).getContext('2d',{willReadFrequently:true})
    ctx.drawImage(image,0,0)
    const {data}=ctx.getImageData(0,0,256,256)
    const heights=new Int16Array(65536)
    for(let i=0;i<data.length;i+=4)heights[i>>2]=Math.max(-10,data[i]*256+data[i+1]-32768+(data[i+2]>>7))
    return heights
  }finally{image.close()}
}

export function downloads({cache=tileCache('terrain'),fetcher=fetch,unpack=decode,retryMs=450,timeout=5500,connected=true,onEvict}={}){
  const tiles=new Map(),jobs=new Map(),cooldown=new Map(),waiting=[]
  let running=0,closed=false,quietUntil=0
  const unreachable=[]
  async function read(job){
    const {key,controller:{signal}}=job
    if(!job.retried){
      const hit=await cache.read(key)
      signal.throwIfAborted()
      if(hit){
        try{return await unpack(hit)}catch{/* Invalid cache entry, fetch it again. */}
      }
    }
    signal.throwIfAborted()
    if(!connected||globalThis.navigator?.onLine===false||Date.now()<quietUntil)return null
    const url='https://elevation-tiles-prod.s3.amazonaws.com/terrarium/'+key+'.png'
    let response
    try{
      response=await fetcher(url,{credentials:'omit',referrerPolicy:'no-referrer',
        signal:AbortSignal.any([signal,AbortSignal.timeout(timeout)])})
      unreachable.length=0
      quietUntil=0
    }catch(error){
      // A disconnected browser can still report onLine=true. Suppress a
      // burst of unreachable-host errors, never a single bad HTTP tile.
      if(!signal.aborted&&error instanceof TypeError){
        const now=Date.now()
        unreachable.push(now)
        if(unreachable.length>4)unreachable.shift()
        if(unreachable.length===4&&now-unreachable[0]<800)quietUntil=now+5000
      }
      throw error
    }
    if(!response.ok){
      job.permanent=response.status>=400&&response.status<500&&![408,429].includes(response.status)
      throw Error('高程数据不可用')
    }
    const bytes=await response.arrayBuffer()
    signal.throwIfAborted()
    const tile=await unpack(bytes)
    signal.throwIfAborted()
    void cache.write(key,bytes)
    return tile
  }
  function finish(job,tile){
    if(jobs.get(job.key)!==job)return
    jobs.delete(job.key)
    clearTimeout(job.timer)
    for(const user of job.users)user.done(tile)
  }
  function pump(){
    while(waiting.length&&running<4){
      const job=waiting.shift()
      if(job.controller.signal.aborted)continue
      running++
      read(job).then(tile=>{
        if(job.controller.signal.aborted)return
        if(!tile)return finish(job,null)
        tiles.set(job.key,tile)
        if(tiles.size>256){
          const oldest=tiles.keys().next().value
          tiles.delete(oldest)
          onEvict?.(oldest)
        }
        finish(job,tile)
      }).catch(()=>{
        if(job.controller.signal.aborted)return
        // Backoff must not occupy a connection while unrelated regions wait.
        if(!job.retried&&!job.permanent){
          job.retried=true
          job.timer=setTimeout(()=>{waiting.push(job);pump()},retryMs)
        }else{
          cooldown.set(job.key,Date.now()+30000)
          if(cooldown.size>256)cooldown.delete(cooldown.keys().next().value)
          finish(job,null)
        }
      }).finally(()=>{running--;pump()})
    }
  }
  function request(key,signal,urgent=false){
    if(closed||signal?.aborted)return Promise.resolve(null)
    if(tiles.has(key)){
      const tile=tiles.get(key)
      tiles.delete(key);tiles.set(key,tile)
      return Promise.resolve(tile)
    }
    if(cooldown.get(key)>Date.now())return Promise.resolve(null)
    cooldown.delete(key)
    let job=jobs.get(key)
    if(!job){
      job={key,users:new Set(),controller:new AbortController()}
      jobs.set(key,job)
      waiting.push(job)
    }
    if(urgent){
      const i=waiting.indexOf(job)
      if(i>0)waiting.unshift(...waiting.splice(i,1))
    }
    return new Promise(resolve=>{
      const user={
        done(tile){
          signal?.removeEventListener('abort',abort)
          job.users.delete(user)
          resolve(tile)
        }
      }
      function abort(){
        user.done(null)
        if(!job.users.size){
          job.controller.abort()
          finish(job,null)
        }
      }
      job.users.add(user)
      signal?.addEventListener('abort',abort,{once:true})
      pump()
    })
  }
  function cancel(){
    closed=true
    for(const job of jobs.values()){job.controller.abort();finish(job,null)}
    waiting.length=0
    tiles.clear()
  }
  return {request,tiles,cancel}
}
