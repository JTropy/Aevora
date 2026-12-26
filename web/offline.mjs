// The HTML contains only the directory. Read neighbour files lazily, including
// when opened directly on macOS. Bound decoded blocks separately in the worker.
import {bytes} from './core.mjs'
const atlas=globalThis.document?.getElementById('offline-index')
export const sheets=globalThis.AevoraSheets||{}
export function chunkName(kind,key){
  const [z,x,y]=key.split('/').map(Number)
  const n=2**(z-5)
  return kind+'-'+Math.floor(x/n)+'-'+Math.floor(y/n)
}
const loaded=new Map(),waiting=new Map()
if(atlas)window.AevoraData=(id,blocks)=>waiting.get(id)?.(blocks)
function read(id){
  if(loaded.has(id)){
    const result=loaded.get(id)
    loaded.delete(id);loaded.set(id,result)
    return result
  }
  const task=new Promise((resolve,reject)=>{
    const tag=document.createElement('script')
    tag.src='AtlasData/'+id+'.js'
    waiting.set(id,blocks=>{
      waiting.delete(id)
      resolve(blocks)
    })
    tag.onload=tag.onerror=()=>{
      tag.remove()
      if(waiting.delete(id)){
        loaded.delete(id)
        document.getElementById('resolution').textContent='离线包缺失 '+id
        reject(Error('离线包缺失 '+id))
      }else{
        for(const key of loaded.keys()){
          if(loaded.size<=18)break
          if(!waiting.has(key))loaded.delete(key)
        }
      }
    }
    document.head.append(tag)
  })
  loaded.set(id,task)
  return task
}
export async function block(kind,key){
  const id=chunkName(kind,key)
  if(!sheets[kind]?.manifest[id])return
  const raw=(await read(id))[key]
  if(raw)return bytes(raw)
}
export async function nativeBlock(name){
  if(!/^d(90|30)_-?\d+_-?\d+_[012]_[012]$/.test(name))throw Error('高程索引错误')
  return bytes(await read(name))
}
export async function flow({url}){
  const raw=await block('water',url.slice('rivers://'.length))
  if(!raw)return {data:new ArrayBuffer(0)}
  const stream=new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))
  return {data:await new Response(stream).arrayBuffer()}
}
