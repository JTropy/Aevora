// Network exists only for user-enabled global detail. The offline model
// remains the fallback for all failed/cancelled reads.
export function downloads(){
  const lifetime=new AbortController()
  const waiting=[]
  let running=0
  async function read(key){
    const url='https://elevation-tiles-prod.s3.amazonaws.com/terrarium/'+key+'.png'
    const signal=AbortSignal.any([lifetime.signal,AbortSignal.timeout(8500)])
    const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',signal})
    if(!res.ok)throw Error('高程数据不可用')
    const image=await createImageBitmap(await res.blob(),{colorSpaceConversion:'none'})
    if(image.width!==256||image.height!==256){image.close();throw Error('高程数据尺寸异常')}
    const ctx=new OffscreenCanvas(256,256).getContext('2d',{willReadFrequently:true})
    ctx.drawImage(image,0,0);image.close()
    const {data}=ctx.getImageData(0,0,256,256)
    const heights=new Int16Array(65536)
    for(let i=0;i<data.length;i+=4)heights[i>>2]=Math.max(-10,data[i]*256+data[i+1]-32768+(data[i+2]>>7))
    return heights
  }
  function pump(){
    while(waiting.length&&running<4){
      const {key,resolve,reject}=waiting.shift()
      if(lifetime.signal.aborted){reject(lifetime.signal.reason);continue}
      running++
      read(key).then(resolve,reject).finally(()=>{running--;pump()})
    }
  }
  return {
    request:key=>new Promise((resolve,reject)=>{waiting.push({key,resolve,reject});pump()}),
    cancel:()=>lifetime.abort()
  }
}
