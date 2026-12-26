// Stream official Copernicus DSM distribution files into the installed game.
// Rerun to resume. No server, credentials or network required at play time.
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {readFileSync,writeFileSync,existsSync,mkdirSync,statfsSync,renameSync,unlinkSync,statSync} from 'node:fs'
import {gzipSync,gunzipSync} from 'node:zlib'
import {windows} from '../web/destinations.mjs'
import {hostname} from 'node:os'
if(hostname().split('.')[0].toLowerCase()!=='p16'||process.platform!=='win32')throw Error('全球高程下载仅在 P16 运行')
const run=promisify(execFile),dir='.work/detail',out='AtlasData',index=out+'/coverage.js'
mkdirSync(dir,{recursive:true});mkdirSync(out,{recursive:true})
const base=n=>'https://copernicus-dem-'+n+'m.s3.amazonaws.com/'
const fetchFile=(url,path)=>run('curl',['-fsSL','--connect-timeout','15','--max-time','240','--retry','2','--retry-delay','4',url,'-o',path])
const key=(n,x,y)=>'d'+n+'_'+x+'_'+y
const all=new Map()
for(const n of [90,30]){
  const file=dir+'/'+n+'.txt'
  if(!existsSync(file))await fetchFile(base(n)+'tileList.txt',file)
  for(const name of readFileSync(file,'utf8').trim().split(/\r?\n/)){
    const [,ns,a,ew,b]=name.match(/^Copernicus_DSM_COG_\d+_([NS])(\d+)_00_([EW])(\d+)_00_DEM$/)
    const x=ew==='W'?-b:+b,y=ns==='S'?-a:+a
    if(y<-86||y>85)continue
    all.set(key(n,x,y),{n,x,y,name})
  }
}
const goals=new Set()
const add=(n,x,y)=>{const k=key(n,Math.floor(x),Math.floor(y));if(all.has(k))goals.add(k)}
const sites=[...windows.map(w=>w.at),[107.76,33.95],[108.94,34.26],[12.49,41.89],[114.35,34.8],[18.41,-33.96],[138.73,35.36],[135.77,35.01],[31.24,30.04],[-99.13,19.43],[-71.97,-13.52],[151.21,-33.86]]
for(const p of sites)add(90,...p)
for(const i of [0,4,1,3,8,12,5,2,13,14,15,6,7,9,10,11,16,17,18,19,20,21,22])add(30,...sites[i])
for(const [x,y] of sites)for(const dx of [-.22,0,.22])for(const dy of [-.19,0,.19])add(90,x+dx,y+dy)
for(const [x,y] of sites)for(const dx of [-.09,0,.09])for(const dy of [-.09,0,.09])add(30,x+dx,y+dy)
const focused=goals.size
for(const [id,{n}] of all)if(n===90)goals.add(id)
const prefix='window.AevoraHeights='
const old=existsSync(index)?JSON.parse(readFileSync(index,'utf8').slice(prefix.length)):{tiles:{}}
const tiles=old.tiles,plan=[...goals],total=plan.length
function path(id,i,j){return out+'/'+id+'_'+i+'_'+j+'.js'}
let used=0
for(const [id,[w,size]] of Object.entries(tiles)){
  const m=id.startsWith('d30_')?3:1
  let actual=0
  for(let i=0;i<m;i++)for(let j=0;j<m;j++)actual+=statSync(path(id,i,j),{throwIfNoEntry:false})?.size||0
  if(actual!==size||!w)delete tiles[id]
  else used+=size
}
function save(){
  const data={total,focused,focus:plan.slice(0,focused),used,tiles}
  writeFileSync(index+'.part',prefix+JSON.stringify(data)+'\n')
  renameSync(index+'.part',index)
}
function pack(raw,n,id){
  const m=n===30?3:1,h=1200*m,w=raw.length/(2*h),cols=w/m,q=m===1?3:1
  if(!Number.isInteger(cols)||cols<100||cols>1200)throw Error('shape '+w)
  const dem=new Int16Array(raw.buffer,raw.byteOffset,w*h)
  let bytes=0
  for(let i=0;i<m;i++)for(let j=0;j<m;j++){
    const enc=Buffer.alloc(cols*1200*3)
    let p=0
    const up=new Int16Array(cols)
    for(let r=0;r<1200;r++){
      let left=0,nw=0
      for(let c=0;c<cols;c++){
        const z=Math.round(dem[(j*1200+r)*w+i*cols+c]/q)
        const d=z-left-up[c]+nw
        nw=up[c];up[c]=left=z
        let v=(d<<1)^(d>>31)
        while(v>=128){enc[p++]=v|128;v>>>=7}
        enc[p++]=v
      }
    }
    const stream=gzipSync(enc.subarray(0,p),{level:5})
    if(!gunzipSync(stream).equals(enc.subarray(0,p)))throw Error('gzip')
    const code='window.AevoraData("'+id+'_'+i+'_'+j+'","'+stream.toString('base64')+'")\n'
    const file=path(id,i,j)
    writeFileSync(file+'.part',code);renameSync(file+'.part',file)
    bytes+=code.length
  }
  return [w,bytes]
}
let consecutive=0,stop=false,complete=Object.keys(tiles).length,fail=0
const pending=plan.filter(id=>!tiles[id])
const started=Date.now(),retries=new Set()
async function worker(){
  while(!stop&&pending.length){
    if(existsSync(dir+'/pause')){stop=true;break}
    const fs=statfsSync(out)
    if(used>39e9||fs.bavail*fs.bsize<12e9){stop=true;console.error('space limit');break}
    const id=pending.shift(),{n,x,y,name}=all.get(id)
    const file=dir+'/'+id+'.tif'
    try{
      await fetchFile(base(n)+name+'/'+name+'.tif',file)
      const {stdout}=await run(dir+'/read-dem.exe',[file,String(n===30?3600:1200)],{encoding:'buffer',maxBuffer:32*1024*1024})
      const info=pack(stdout,n,id)
      tiles[id]=info;used+=info[1];complete++;consecutive=0
      if(complete<150||complete%20===0){
        save();console.log(complete,total,id,used,Math.round((Date.now()-started)/1000))
      }
    }catch(e){
      console.error(id,e.message.slice(-160))
      if(!retries.has(id)){pending.push(id);retries.add(id)}
      fail++;if(++consecutive>=16)stop=true
    }finally{if(existsSync(file))unlinkSync(file)}
  }
}
process.on('SIGTERM',()=>{stop=true})
process.on('SIGINT',()=>{stop=true})
save()
console.log('start',process.pid,focused,total,complete)
await Promise.all(Array.from({length:6},worker))
save()
console.log('done',complete,total,fail,used)
if(complete<total)process.exitCode=1
else await import('./verify-dem.mjs')
