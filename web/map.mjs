import * as gl from './lib/maplibre-gl.mjs'
import {bytes,fc,unzip,identity,regions,years,east} from './core.mjs'
import ocean from './data/ocean.json' with {type:'json'}
import index from './data/relief.json' with {type:'json'}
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
      return {data,districts,districtLabels:regions(districts,date),labels:regions(data,date),year:date,key:y,era}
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
  const riverColor='#487889'
  const ink='#352c21'
  const map=new gl.Map({
    container:'map',center,zoom,minZoom:0.5,maxZoom:11,
    renderWorldCopies:true,attributionControl:false,dragRotate:false,
    touchPitch:false,pitchWithRotate:false,fadeDuration:0,canvasContextAttributes:{antialias:true},
    style:{version:8,transition:{duration:140,delay:0},sources:{
      relief:tiles('relief'),
      now:geo(),past:geo(),hex:geo(),water:geo(),ocean:tiles('ocean'),district:geo()
    },layers:[
      {id:'sea',type:'background',paint:{'background-color':'#244451'}},
      {id:'relief',type:'raster',source:'relief',paint:{'raster-fade-duration':0,'raster-saturation':-.27,'raster-contrast':.12,'raster-brightness-max':.88}},
      {id:'region',type:'fill',source:'now',filter:['>', ['get','level'],0],paint:{
        'fill-color':['get','col'],'fill-opacity':opacity('country'),'fill-antialias':true}},
      {id:'ocean',type:'raster',source:'ocean',paint:{'raster-fade-duration':0}},
      {id:'district-hit',type:'fill',source:'district',paint:{'fill-opacity':0}},
      {id:'districts',type:'line',source:'district',minzoom:3.5,paint:{'line-color':'#503a2b','line-width':ramp(3.5,.42,6,1.1,9,1.85),'line-opacity':ramp(3.5,.12,4.6,.46,6.5,.78),'line-dasharray':[4,2]}},
      {id:'waters',type:'fill',source:'water',filter:['==',['geometry-type'],'Polygon'],
        paint:{'fill-color':'#4f8397','fill-opacity':.88}},
      {id:'rivers',type:'line',source:'water',filter:['==',['geometry-type'],'LineString'],
        paint:{'line-color':riverColor,'line-opacity':ramp(2,.22,4,.7,7,.9),'line-width':ramp(2,.25,5,['case',['<',['get','rank'],4],1.25,.55],8,['case',['<',['get','rank'],4],3.4,1.5])}},
      {id:'shadow',type:'line',source:'now',filter:['==',['get','level'],2],paint:{'line-color':ink,'line-width':ramp(1,2,5,5,8,9),'line-blur':3,'line-opacity':.52}},
      {id:'political',type:'line',source:'now',filter:['==',['get','level'],2],paint:{'line-color':'#302a27','line-width':ramp(1,.6,4,1.25,8,2.4),'line-opacity':.88}},
      {id:'cultural',type:'line',source:'now',filter:['==',['get','level'],1],paint:{'line-color':'#43392f','line-dasharray':[4,3],'line-width':1.2,'line-opacity':.8}},
      {id:'rim',type:'line',source:'now',filter:['>', ['get','level'],0],paint:{'line-color':'#fee5ac','line-opacity':.72,'line-width':ramp(2,.3,5,1.05,8,1.65),'line-offset':ramp(2,.65,5,1.6,8,2.7)}},
      {id:'old-back',type:'line',source:'past',filter:['>', ['get','level'],0],paint:{'line-color':'#23202a','line-width':3.3,'line-dasharray':[2,1.5]}},
      {id:'old',type:'line',source:'past',filter:['>', ['get','level'],0],paint:{'line-color':'#f1ffff','line-width':2.2,'line-dasharray':[3,2.25]}},
      {id:'focus',type:'line',source:'now',paint:{'line-width':ramp(2,1.7,6,3.2),'line-color':'#ffe195','line-opacity':['case',selected,1,hover,.75,0]}},
      {id:'cells',type:'fill',source:'hex',paint:{'fill-color':'#ffdc83','fill-opacity':['match',['get','state'],2,.53,1,.2,0]}},
      {id:'grid',type:'line',source:'hex',paint:{'line-color':['match',['get','state'],2,'#fff0b4',1,'#fbe6a9','#31281c'],'line-width':['match',['get','state'],2,2.4,1,1.5,.7],'line-opacity':['match',['get','state'],0,.52,1]}}
    ]}
  })
  map.touchZoomRotate.disableRotation()
  map.keyboard.disableRotation()
  map.on('error',e=>{
    if(e.sourceId==='heights'||e.error?.message?.includes('elevation-tiles-prod')){
      if(map.getSource('heights')){
        elevation(map,false)
        onError(new Error('在线地形暂不可用，仍可浏览离线地图。'),true)
      }
    }else onError(e.error||e)
  })
  await new Promise((resolve,reject)=>{
    map.once('load',resolve)
    map.once('error',reject)
  })
  unzip(pack('water')).then(data=>map.getSource('water').setData(data)).catch(onError)
  return map
}
function opacity(mode){
  const v=mode==='terrain'?0:mode==='tech'?.22:mode==='grid'?.38:.55
  return ['case',selected,v?Math.min(.8,v+.10):0,hover,v?Math.min(.8,v+.16):.06,['==',['get','level'],1],v*.54,v]
}
export function setMode(map,m,opts){
  map.setPaintProperty('region','fill-opacity',opacity(m))
  for(const id of ['political','shadow','cultural','rim','focus']) map.setLayoutProperty(id,'visibility',m==='terrain'?'none':'visible')
  map.setLayoutProperty('districts','visibility',opts.district&&m!=='terrain'?'visible':'none')
  for(const id of ['waters','rivers']) map.setLayoutProperty(id,'visibility',opts.water?'visible':'none')
  for(const id of ['grid','cells'])map.setLayoutProperty(id,'visibility',m==='grid'?'visible':'none')
  map.setPaintProperty('relief','raster-saturation',m==='terrain'?.12:-.1)
}
export function showCells(map,pt) {
  const b=map.getBounds()
  return map.getSource('hex').setData(viewport([b.getWest(),b.getSouth(),b.getEast(),b.getNorth()],tier(map.getZoom()),pt))
}


export function elevation(map,enabled){
  if(map.getLayer('hills'))map.removeLayer('hills')
  if(map.getSource('heights'))map.removeSource('heights')
  if(!enabled)return
  map.addSource('heights',{type:'raster-dem',encoding:'terrarium',tileSize:256,minzoom:5,maxzoom:13,
    tiles:['https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png']})
  map.addLayer({id:'hills',type:'hillshade',source:'heights',minzoom:5.5,paint:{
    'hillshade-exaggeration':ramp(5.5,.1,7,.68,10,.53),'hillshade-shadow-color':'#211909',
    'hillshade-highlight-color':'#fff7d047','hillshade-accent-color':'#453020'}},'ocean')
}
