import {flow,sheets} from './offline.mjs'
import * as gl from './lib/maplibre-gl.mjs'
import {bytes,fc,unzip,identity,regions,years,east} from './core.mjs'
import ocean from './data/ocean.json' with {type:'json'}
import index from './data/relief.json' with {type:'json'}
import {installLandscape} from './world-water.mjs'
import {installRelief} from './terrain.mjs'
import {districtLines,waterLines} from './lines.mjs'
import {hydrology,clipOverview,waterways} from './hydro.mjs'
import {viewport,tier} from './grid.mjs'
export const pack=id=>document.getElementById('data-'+id).textContent
export function scriptUrl(id){
  return URL.createObjectURL(new Blob([bytes(pack(id))],{type:'text/javascript'}))
}
const palette=['#d18c50','#ccaf62','#9d714d','#65a389','#9870a6','#689ba6','#88a964','#b36d57','#c4655c','#a6915d','#649097','#869074','#8f99bd','#c49774']
const custom={'金朝':'#dfab50','大越（安南）':'#9db27a','北宋':'#dc7544','南宋':'#bd6246','辽':'#63a494','西夏':'#f1bd55','吐蕃诸部':'#ad88a7','高丽':'#9aa94e','日本':'#b694d0','大理':'#87b667','蒙古人':'#c0a559','高棉帝国':'#7196ab','大越':'#9db27a','东汉':'#d16b44','西汉':'#c35c41','唐朝':'#dc9950','明朝':'#d06449','元朝':'#69a18c','清朝':'#d2ad4b','西藏':'#aa8faf','库曼钦察联盟':'#859fb7','罗马帝国':'#be5a45'}
export function shade(s) {
  if(custom[s])return custom[s]
  let n=17
  for(const c of s)n=(Math.imul(n,31)+c.codePointAt(0))>>>0
  return palette[n%palette.length]
}

const geo = ()=>({type:'geojson',data:fc(),tolerance:.2})
const ramp=(...args)=>['interpolate',['linear'],['zoom'],...args]
const selected=['boolean',['feature-state','selected'],false],hover=['boolean',['feature-state','hover'],false]
const historyCache=new Map()
export async function snapshot(y){
  const era=east.find(p=>p.file===y)
  if(!era&&!years.includes(y))throw Error('找不到该期地图')
  if(!historyCache.has(y)){
    if(historyCache.size>=4)historyCache.delete(historyCache.keys().next().value)
    historyCache.set(y,unzip(pack(y)).then(data=>{
      const districts=fc()
      const date=era?era.from:y
      if(era){
        data.features.forEach((f,i)=>{f.id=i+1})
        districts.features=data.features.filter(f=>f.properties.layer==='region')
        data.features=data.features.filter(f=>f.properties.layer==='polity')
      }
      for(const f of data.features){
        const p=f.properties, info=identity(p,date)
        p.col=shade(info.label)
        p.level=info.kind==='文化与族群'?1:info.code?2:0
      }
      return {data,districts,outlines:districtLines(districts),districtLabels:regions(districts,date),labels:regions(data,date),year:date,key:y,era}
    }))
  }
  return historyCache.get(y)
}

export async function createMap(center,zoom,onError) {
  gl.setWorkerUrl(scriptUrl('worker'))
  gl.setWorkerCount(2)
  const sources={relief:[index,bytes(pack('relief'))],ocean:[ocean,bytes(pack('ocean'))]}
  const tiles=name=>({type:'raster',tiles:['atlas://'+name+'/{z}/{x}/{y}'],tileSize:512,minzoom:0,maxzoom:5})
  gl.addProtocol('atlas',async ({url})=>{
    const [name,...path]=url.slice('atlas://'.length).split('/')
    const [table,base]=sources[name]
    const [off,n]=table[path.join('/')]
    return {data:base.buffer.slice(off,off+n)}
  })
  gl.addProtocol('rivers',flow)
  const attach=installRelief(gl,pack,scriptUrl,onError)
  const riverColor='#397586'
  const ink='#352c21'
  const map=new gl.Map({
    container:'map',center,zoom,minZoom:0.5,maxZoom:14.4,maxPitch:63,
    renderWorldCopies:true,attributionControl:false,dragRotate:false,
    touchPitch:false,pitchWithRotate:false,fadeDuration:0,canvasContextAttributes:{antialias:true},
    style:{version:8,transition:{duration:140,delay:0},sources:{
      relief:tiles('relief'),coast:{...geo(),tolerance:.12},outlines:{...geo(),tolerance:.05},
      model:{type:'raster',tiles:['model://shade/{z}/{x}/{y}'],tileSize:256,minzoom:6,maxzoom:14},
      basin:{type:'vector',tiles:['rivers://{z}/{x}/{y}'],minzoom:8,maxzoom:8},
      now:geo(),past:geo(),hex:geo(),water:geo(),streams:{...geo(),tolerance:.075},ocean:tiles('ocean'),district:geo()
    },layers:[
      {id:'sea',type:'background',paint:{'background-color':'#244451'}},
      {id:'relief',type:'raster',source:'relief',paint:{'raster-fade-duration':0,'raster-saturation':-.27,'raster-contrast':.12,'raster-brightness-max':.88}},
      {id:'model',type:'raster',source:'model',minzoom:5.15,paint:{'raster-fade-duration':100,'raster-opacity':ramp(5.15,0,6.5,1)}},
      {id:'region',type:'fill',source:'now',filter:['>', ['get','level'],0],paint:{
        'fill-color':['get','col'],'fill-opacity':opacity('country'),'fill-antialias':true}},
      {id:'ocean',type:'raster',source:'ocean',maxzoom:6.4,paint:{'raster-fade-duration':0,'raster-opacity':ramp(5.5,1,6.4,0)}},
      {id:'district-hit',type:'fill',source:'district',paint:{'fill-opacity':0}},
      {id:'district-edge',type:'line',source:'outlines',minzoom:6,layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#ffe3aa','line-width':ramp(6,2.1,10,4.3),'line-opacity':ramp(6,0,8,.54)}},
      {id:'districts',type:'line',source:'outlines',minzoom:3.5,layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#493122','line-width':ramp(3.5,.42,6,1.12,9,1.65),'line-opacity':ramp(3.5,.12,4.6,.46,6.5,.92),'line-dasharray':[5,3]}},
      {id:'waters',type:'fill',source:'water',filter:['==',['geometry-type'],'Polygon'],
        paint:{'fill-color':'#4f8397','fill-opacity':.88}},
      {id:'tributaries',type:'line',source:'basin','source-layer':'flow',minzoom:8,
        layout:{'line-join':'round','line-cap':'round'},
        paint:{'line-color':'#30657a','line-opacity':ramp(8,['match',['get','size'],0,.02,1,.25,.94],9,['match',['get','size'],0,.18,1,.58,.96],12,.92),
          'line-width':ramp(8,['match',['get','size'],0,.45,1,.7,2],10,['match',['get','size'],0,.85,1,1.6,4.2],13,['match',['get','size'],0,1.3,1,3,8])}},
      {id:'bank',...sheets.water?{maxzoom:8}:{},type:'line',source:'water',minzoom:6,layout:{'line-join':'round','line-cap':'round'},filter:['==',['geometry-type'],'LineString'],
        paint:{'line-color':'#ede4b6','line-opacity':ramp(6,0,8,.72),'line-width':ramp(6,2.5,9,4.9,13,10)}},
      {id:'rivers',...sheets.water?{maxzoom:8}:{},type:'line',source:'water',layout:{'line-join':'round','line-cap':'round'},filter:['==',['geometry-type'],'LineString'],
        paint:{'line-color':riverColor,'line-opacity':ramp(2,.22,4,.7,7,.9),'line-width':ramp(2,.25,5,['case',['<',['get','rank'],4],1.25,.55],8,['case',['<',['get','rank'],4],3.4,2.4],13,['case',['<',['get','rank'],4],9,6])}},
      ...hydrology,
      {id:'shadow',type:'line',source:'now',filter:['==',['get','level'],2],paint:{'line-color':ink,'line-width':ramp(1,2,5,5,8,9),'line-blur':3,'line-opacity':.52}},
      {id:'political',type:'line',source:'now',filter:['==',['get','level'],2],paint:{'line-color':'#302a27','line-width':ramp(1,.6,4,1.25,8,2.4),'line-opacity':.88}},
      {id:'cultural',type:'line',source:'now',filter:['==',['get','level'],1],paint:{'line-color':'#43392f','line-dasharray':[4,3],'line-width':1.2,'line-opacity':.8}},
      {id:'rim',type:'line',source:'now',filter:['>', ['get','level'],0],paint:{'line-color':'#fee5ac','line-opacity':.72,'line-width':ramp(2,.3,5,1.05,8,1.65),'line-offset':ramp(2,.65,5,1.6,8,2.7)}},
      {id:'old-back',type:'line',source:'past',filter:['>', ['get','level'],0],paint:{'line-color':'#23202a','line-width':3.3,'line-dasharray':[2,1.5]}},
      {id:'old',type:'line',source:'past',filter:['>', ['get','level'],0],paint:{'line-color':'#f1ffff','line-width':2.2,'line-dasharray':[3,2.25]}},
      {id:'shelf',type:'fill',source:'coast',minzoom:5.35,paint:{'fill-color':'#325d70','fill-opacity':ramp(5.35,0,6.6,1)}},
      {id:'littoral',type:'line',source:'coast',minzoom:5.8,paint:{'line-width':ramp(6,3,11,16),'line-color':'#8bcdcd','line-blur':4,'line-opacity':.42}},
      {id:'shore',type:'line',source:'coast',minzoom:5.8,paint:{'line-width':ramp(6,.75,11,2),'line-color':'#fbe3a9','line-opacity':.85}},
      {id:'focus',type:'line',source:'now',paint:{'line-width':ramp(2,1.7,6,3.2),'line-color':'#ffe195','line-opacity':['case',selected,1,hover,.75,0]}},
      {id:'cells',type:'fill',source:'hex',paint:{'fill-color':'#ffdc83','fill-opacity':['match',['get','state'],2,.53,1,.2,0]}},
      {id:'grid',type:'line',source:'hex',paint:{'line-color':['match',['get','state'],2,'#fff0b4',1,'#fbe6a9','#31281c'],'line-width':['match',['get','state'],2,2.4,1,1.5,.7],'line-opacity':['match',['get','state'],0,.52,1]}}
    ]}
  })
  attach(map)
  map.touchZoomRotate.disableRotation()
  map.keyboard.disableRotation()
  map.on('error',e=>onError(e.error||e))
  await new Promise((resolve,reject)=>{
    map.once('load',resolve)
    map.once('error',reject)
  })
  let loading=false
  function loadShore(){
    if(map.getZoom()<5.1||loading)return
    loading=true
    unzip(pack('coast')).then(data=>map.getSource('coast').setData(data)).catch(onError)
    map.off('move',loadShore)
  }
  map.on('move',loadShore)
  loadShore()
  Promise.all([unzip(pack('water')),unzip(pack('streams'))]).then(async ([world,local])=>{
    waterways(local)
    await Promise.all([map.getSource('water').setData(waterLines(clipOverview(world,local))),map.getSource('streams').setData(local)])
    map.fire('waterready')
  }).catch(onError)
  return map
}
function opacity(mode){
  const v=mode==='terrain'?0:mode==='tech'?.22:mode==='grid'?.38:.55
  const opacityAt=strength=>['case',selected,v?(v+.10)*strength:0,hover,v?(v+.16)*strength:0,['==',['get','level'],1],v*.54*strength,v*strength]
  return ramp(4.85,opacityAt(1),6.4,opacityAt(.53),7.6,opacityAt(.22),10,opacityAt(.12))
}
export const landscapeLayer=(map,opts,refresh)=>installLandscape(gl,map,opts,refresh)
export function setMode(map,m,opts){
  map.setPaintProperty('region','fill-opacity',opacity(m))
  for(const id of ['political','shadow','cultural','rim','focus']) map.setLayoutProperty(id,'visibility',m==='terrain'?'none':'visible')
  for(const id of ['districts','district-edge'])map.setLayoutProperty(id,'visibility',opts.district&&m!=='terrain'?'visible':'none')
  for(const id of ['grid','cells'])map.setLayoutProperty(id,'visibility',m==='grid'?'visible':'none')
  map.setPaintProperty('relief','raster-saturation',m==='terrain'?.12:-.1)
}
export function showCells(map,pt) {
  const b=map.getBounds()
  return map.getSource('hex').setData(viewport([b.getWest(),b.getSouth(),b.getEast(),b.getNorth()],tier(map.getZoom()),pt))
}
