// Source files, dimensions and credits in docs/全球离线包.md.
// Classic script chunks allow random access from file: without localhost.
import {mkdirSync,readFileSync,writeFileSync,renameSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
import assert from 'node:assert/strict'

const root='AtlasData'
mkdirSync(root,{recursive:true})
const kind=process.argv[2],keys=[],manifest={},groups=new Map()
let count=0,bytes=0
function save(name,data){
  writeFileSync(root+'/'+name+'.tmp',data)
  renameSync(root+'/'+name+'.tmp',root+'/'+name)
}
function add(z,x,y,b){
  const side=2**(z-5),id=kind+'-'+Math.floor(x/side)+'-'+Math.floor(y/side)
  if(!groups.has(id))groups.set(id,{})
  groups.get(id)[z+'/'+x+'/'+y]=gzipSync(b,{level:4}).toString('base64')
  if(kind==='land')keys.push([z,x,y].join('/'))
  count++
}
function flush(){
  for(const [id,data] of groups){
    const js='window.AevoraData("'+id+'",'+JSON.stringify(data)+')\n'
    save(id+'.js',js)
    manifest[id]=js.length
    bytes+=js.length
  }
  groups.clear()
}

if(kind==='water'){
  const flow=readFileSync('.work/atlas/flow.bin')
  for(let i=0;i<flow.length;){
    const key=flow.readUInt32LE(i),len=flow.readUInt32LE(i+4)
    i+=8
    assert(len>0&&i+len<=flow.length&&key<65536)
    add(8,key%256,key>>8,flow.subarray(i,i+len))
    i+=len
  }
  assert(count>10000)
  flush()
}else if(kind==='land'){
  const bin=readFileSync('.work/atlas/etopo1_ice_g_i2.bin')
  const grid=new Int16Array(bin.buffer,bin.byteOffset,bin.length/2)
  assert.equal(grid.length,21601*10801)
  const at=(x,y)=>Math.max(-10,grid[y*21601+x])
  assert(at(16200,3600)>3000&&at(5400,5400)<0)
  for(let gy=0;gy<32;gy++){
    for(const z of [6,7]){
      const n=2**z,d=21600/(256*n)
      const block=new Int16Array(65536),raw=Buffer.from(block.buffer)
      for(let y=gy*n/32;y<(gy+1)*n/32;y++){
        const ys=Array.from({length:256},(_,j)=>5400-10800/Math.PI*Math.atan(Math.sinh(Math.PI*(1-2*(y*256+j+.5)/(256*n)))))
        for(let x=0;x<n;x++){
          let land=false
          for(let j=0;j<256;j++){
            const v=ys[j],r=Math.floor(v),fy=v-r
            let prev=0
            for(let i=0;i<256;i++){
              const u=(x*256+i+.5)*d,c=Math.floor(u),fx=u-c
              const a=at(c,r)*(1-fx)+at(c+1,r)*fx,b=at(c,r+1)*(1-fx)+at(c+1,r+1)*fx
              const h=Math.round((a*(1-fy)+b*fy)/4)*4
              if(h>0)land=true
              block[j*256+i]=h-prev
              prev=h
            }
          }
          if(land)add(z,x,y,raw)
        }
      }
    }
    flush()
  }
}else throw Error('Expected land or water')
save(kind+'.json',JSON.stringify({count,bytes,manifest,keys}))
console.log(kind,count,Object.keys(manifest).length,bytes)
