// Only compressed Terrarium height samples go here. The vector source is
// displayed by the map and uses the browser's normal HTTP cache exclusively.
const dbName='EraAtlas-height-v1',stored=['tiles','index','stats']
const cap=128*1024*1024,maxCount=4096
let opening
function connect(){
  return opening??=new Promise(resolve=>{
    const req=indexedDB.open(dbName,1)
    req.onupgradeneeded=()=>{
      const db=req.result
      db.createObjectStore('tiles')
      db.createObjectStore('index').createIndex('age','time')
      db.createObjectStore('stats')
    }
    req.onsuccess=()=>{
      const db=req.result
      db.onversionchange=()=>{db.close();opening=null}
      resolve(db)
    }
    req.onerror=req.onblocked=()=>resolve(null)
  }).catch(()=>null)
}
async function transaction(stores,mode,fn){
  try{
    const db=await connect()
    if(!db)return null
    return await new Promise(resolve=>{
      const tx=db.transaction(stores,mode)
      let result=null
      tx.onabort=tx.onerror=()=>resolve(null)
      tx.oncomplete=()=>resolve(result)
      fn(name=>tx.objectStore(name),v=>{result=v})
    })
  }catch{return null}
}
export const cacheInfo=()=>transaction(['stats'],'readonly',(store,done)=>{
  const req=store('stats').get(0)
  req.onsuccess=()=>done({...req.result,cap})
})
export const clearHeights=()=>transaction(stored,'readwrite',(store,done)=>{
  for(const id of stored)store(id).clear()
  done(true)
})
export function tileCache(source){
  if(source!=='terrain')throw Error('仅缓存高程')
  return {
    read(key){
      return transaction(['tiles'],'readonly',(store,done)=>{
        const req=store('tiles').get(key)
        req.onsuccess=()=>done(req.result??null)
      })
    },
    write(key,data){
      if(!data?.byteLength||data.byteLength>512*1024)return Promise.resolve(null)
      return transaction(stored,'readwrite',(store,done)=>{
        const tiles=store('tiles'),index=store('index'),stats=store('stats')
        const total=stats.get(0),old=index.get(key)
        old.onsuccess=()=>{
          let {count=0,bytes=0}=total.result||{}
          if(old.result){bytes-=old.result.size;index.delete(key)}
          else count++
          bytes+=data.byteLength
          function save(){
            tiles.put(data,key)
            index.put({time:Date.now(),size:data.byteLength},key)
            stats.put({count,bytes},0)
            done(true)
          }
          if(bytes<=cap&&count<=maxCount)return save()
          const scan=index.index('age').openCursor()
          scan.onsuccess=()=>{
            const row=scan.result
            if(!row||bytes<=cap*.94&&count<=maxCount*.94)return save()
            count--;bytes-=row.value.size
            index.delete(row.primaryKey);tiles.delete(row.primaryKey)
            row.continue()
          }
        }
      })
    }
  }
}
