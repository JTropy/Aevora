// Geofabrik Shaanxi extract. © OpenStreetMap contributors, ODbL 1.0.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { writeFileSync, mkdirSync, readFileSync, existsSync, unlinkSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const bbox=[106.72,33.3,110.2,34.84]
const url='https://download.geofabrik.de/asia/china/shaanxi/shaanxi-260101-free.shp.zip'
const digest='4bc0862bfa5102d4e9884ac37e32b36ccb39c00f5c26d53858da602606b7caf2'
const archive='.work/streams/shaanxi.zip'
const temporary=!existsSync(archive)
function layers(){
  try {
    if(temporary){
      mkdirSync('.work/streams',{recursive:true})
      execFileSync('curl',['-fsSL','--max-filesize','120000000','-o',archive,url])
    }
    if(createHash('sha256').update(readFileSync(archive)).digest('hex')!==digest) throw Error('Unexpected source archive')
    const read=ext=>execFileSync('unzip',['-p',archive,'gis_osm_waterways_free_1.'+ext],{maxBuffer:10000000})
    return [read('dbf'),read('shp')]
  } finally {
    if(temporary && existsSync(archive)) unlinkSync(archive)
  }
}

// dBase rows and SHP polyline records are paired by position. The archive
// digest pins the layout, including the fclass and name byte ranges.
function* rivers(){
  const [dbf,shp]=layers()
  const length=dbf.readUInt16LE(10), count=dbf.readUInt32LE(4)
  if(length!==150 || shp.readUInt32LE(32)!==3) throw Error('Unknown schema')
  let cursor=100,row=dbf.readUInt16LE(8)
  for(let i=0;i<count;i++,row+=length){
    const at=cursor+8
    cursor=at+shp.readUInt32BE(cursor+4)*2
    const kind=dbf.toString('utf8',row+17,row+45).trim()
    const rawName=dbf.toString('utf8',row+50,row+length).trim()
    const name=/^(支流|季节性溪流)\d+$|^[a-z0-9 ]+$/i.test(rawName)?'':rawName.replace(/river$|-季节性$/,'')
    if(!['river','stream'].includes(kind)||/渠|运河|引水|排水/.test(name)) continue
    if(shp.readUInt32LE(at)!==3) throw Error('Invalid line')
    const parts=shp.readUInt32LE(at+36), points=shp.readUInt32LE(at+40)
    const coords=at+44+4*parts
    const index=n=>n===parts?points:shp.readUInt32LE(at+44+4*n)
    for(let j=0;j<parts;j++){
      const path=[]
      for(let pos=coords+index(j)*16,end=coords+index(j+1)*16;pos<end;pos+=16)
        path.push([shp.readDoubleLE(pos),shp.readDoubleLE(pos+8)])
      yield {path,name,kind}
    }
  }
  if(cursor!==shp.length) throw Error('Unexpected records')
}

const same=(a,b)=>a?.[0]===b[0] && a?.[1]===b[1]
function* clip(points,[xmin,ymin,xmax,ymax]){
  let path=[]
  for(let i=1;i<points.length;i++){
    const [x,y]=points[i-1], dx=points[i][0]-x, dy=points[i][1]-y
    let lo=0,hi=1
    for(const [p,q] of [[-dx,x-xmin],[dx,xmax-x],[-dy,y-ymin],[dy,ymax-y]]){
      if(p<0) lo=Math.max(lo,q/p)
      else if(p>0) hi=Math.min(hi,q/p)
      else if(q<0) hi=-1
    }
    if(lo>=hi) continue
    const point=t=>[+(x+t*dx).toFixed(6),+(y+t*dy).toFixed(6)]
    const a=point(lo),b=point(hi)
    if(same(a,b)) continue
    if(!same(path.at(-1),a)){
      if(path.length) yield path
      path=[a]
    }
    path.push(b)
  }
  if(path.length) yield path
}

function priority(name,kind){
  if(/^(黄河)$/.test(name)) return 1
  if(/^(渭河|渭水|汉江|汉水)$/.test(name)) return 2
  if(/^(嘉陵江|泾河|洛河|北洛河|丹江)$/.test(name)) return 3
  if(/^(沣河|灞河|褒河|千河|湑水河|涝河|石头河|漆水河|黑河|汧河|旬河|洮河|洵河)$/.test(name)) return 4
  if(/^(潏河|浐河|胥水河|子午河|金钱河|乾佑河|清河|太白河|金水河|石川河|沋河|酉水河|红岩河|金陵河|漠峪河|泔河)$/.test(name)) return 5
  if(kind==='stream') return name?8:9
  return name?6:7
}


const features=[]
for(const {path,name,kind} of rivers()){
  for(const coordinates of clip(path,bbox)){
    features.push({type:'Feature',properties:{rank:priority(name,kind),name},geometry:{type:'LineString',coordinates}})
  }
}
const output={type:'FeatureCollection',bbox,attribution:'© OpenStreetMap contributors',source:url,
  copyright:'https://www.openstreetmap.org/copyright',license:'https://opendatacommons.org/licenses/odbl/1-0/',features}
if(!features.some(f=>f.properties.name==='渭河')) throw Error('Missing Wei River')
const compressed=gzipSync(JSON.stringify(output),{level:9})
writeFileSync('web/data/streams.json.gz',compressed)
console.log(features.length,'features',compressed.length,'bytes')
