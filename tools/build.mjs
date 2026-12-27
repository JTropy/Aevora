import {build} from 'esbuild'
import {readMods,bundleMods} from './mods.mjs'
import {existsSync,readFileSync as read, writeFileSync, renameSync, mkdirSync} from 'node:fs'
import years from '../web/data/history/index.json' with {type:'json'}
import {gunzipSync} from 'node:zlib'
import east from '../web/data/east/index.json' with {type:'json'}
import {locateRecords} from '../web/domain.mjs'
import tech from '../web/data/tech.json' with {type:'json'}
import {regions,mapKey} from '../web/core.mjs'

// The delivered HTML runs offline from file: with no localhost daemon or network cache.
const file = name=>read(name,'utf8')
// `--also <folder>` adds mods from elsewhere and `--out <file>` names the page;
// the check of the mods uses both.
const option=k=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:null},OUT=option('--out')??'Aevora.html'
const {list,status,faults}=readMods(['mods',option('--also')].filter(Boolean))
if(faults.length){console.error('模组有问题\n　'+faults.join('\n　'));process.exit(1)}
const compile = async name=>(await build({plugins:[bundleMods(list,status)],entryPoints:['web/'+name+'.mjs'],bundle:true,loader:{'.bin':'binary'},format:'esm',target:'chrome120',platform:'browser',write:false,minify:true,legalComments:'inline'})).outputFiles[0].contents
const chunks=[]
function embed(key,buf){
  chunks.push(`<script id="data-${key}" type="application/octet-stream">${Buffer.from(buf).toString('base64')}</script>`)
}
const catalog={world:{},east:{},origin:{world:{},east:{}}}
function prepare(data,frame,key,source){
  const geo=JSON.parse(gunzipSync(data))
  const records=tech.filter(t=>mapKey(t.year,source==='east')===key)
  Object.assign(catalog.origin[source],locateRecords(geo,frame,records))
  return regions(geo,frame)
}
for(const y of years){
  const data=read('web/data/history/'+y+'.json.gz')
  embed(y,data)
  const seen=new Set()
  for(const {label,center,raw} of prepare(data,y,y,'world')){
    if(seen.has(label))continue
    seen.add(label)
    const item=catalog.world[label]??={raw,dates:{}}
    item.dates[y]=center.map(n=>Number(n.toFixed(4)))
  }
}
const included=new Set()
for(const entry of east){
  if(included.has(entry.file))continue
  included.add(entry.file)
  const data=read('web/data/east/'+entry.file+'.json.gz')
  embed(entry.file,data)
  const seen=new Set()
  for(const {label,center,raw,kind} of prepare(data,entry.from,entry.file,'east')){
    if(kind==='一级政区')continue
    if(seen.has(label))continue
    seen.add(label)
    const item=catalog.east[label]??={raw,dates:{}}
    item.dates[entry.from]=center.map(n=>Number(n.toFixed(4)))
  }
}
embed('catalog',JSON.stringify(catalog))
embed('worker',read('web/lib/maplibre-gl-worker.mjs'))
embed('ocean',read('web/data/ocean.bin'))
embed('coast',read('web/data/coast.json.gz'))
embed('water',read('web/data/water.json.gz'))
embed('streams',read('web/data/streams.json.gz'))
embed('relief',read('web/data/relief.bin'))
embed('past',await compile('past'))
embed('heights',read('web/data/heights.bin'))
embed('relief-worker',await compile('relief-worker'))
embed('licenses',['web/lib/Copernicus.txt','web/lib/HydroSHEDS.txt','web/lib/LICENSE.txt','web/lib/Terrain-Tiles.md','node_modules/h3-js/NOTICE','node_modules/h3-js/LICENSE','web/data/history/LICENSE','web/data/east/LICENSE'].map(file).join('\n\n'))
const app=Buffer.from(await compile('app')).toString('utf8').replace(/<\/script/gi,'<\\/script')
const offline={}
for(const kind of ['land','water']){
  const path='AtlasData/'+kind+'.json'
  if(existsSync(path))offline[kind]=JSON.parse(file(path))
}
let directory=''
if(Object.keys(offline).length){
  writeFileSync('AtlasData/index.js','window.AevoraSheets='+JSON.stringify(offline)+'\n')
  directory='<script id="offline-index" src="AtlasData/index.js"></script>'
}
if(existsSync('AtlasData/coverage.js'))directory+='<script src="AtlasData/coverage.js"></script>'
const html=file('web/layout.html').replace('<!-- INDEX -->',()=>directory).replace('/* STYLE */',()=>file('web/lib/maplibre-gl.css')+'\n'+file('web/ui.css'))
  .replace('href="aevora.png"',()=>`href="data:image/png;base64,${read('web/aevora.png').toString('base64')}"`)
  .replace('href="aevora.svg"',()=>`href="data:image/svg+xml;base64,${read('web/aevora.svg').toString('base64')}"`)
  .replace('/* APP */',()=>app).replace('<!-- PACK -->',()=>chunks.join('\n'))
mkdirSync('.work',{recursive:true})
const PART='.work/atlas'+process.pid+'.part'
writeFileSync(PART,html)
renameSync(PART,OUT)
console.log(OUT,years.length,'期全球地图',east.length,'期中国地图',Math.round(Buffer.byteLength(html)/1048576),'MiB')
