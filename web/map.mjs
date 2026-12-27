import {flow,sheets} from './offline.mjs'
import * as gl from './lib/maplibre-gl.mjs'
import {bytes,fc,unzip,identity,regions,years,east} from './core.mjs'
import ocean from './data/ocean.json' with {type:'json'}
import index from './data/relief.json' with {type:'json'}
import {installLandscape} from './world-water.mjs'
import {installRelief,setTerrainStyle} from './terrain.mjs'
import {districtLines,territoryPolygons,waterLines} from './lines.mjs'
import {hydrology,clipOverview,waterways} from './hydro.mjs'
import {viewport,tier} from './grid.mjs'
import {defaultStyle,getMapStyle,shadeForStyle} from './styles.mjs'
export const pack=id=>document.getElementById('data-'+id).textContent
export function scriptUrl(id){
  return URL.createObjectURL(new Blob([bytes(pack(id))],{type:'text/javascript'}))
}
export function shade(s,styleId=defaultStyle) {
  return shadeForStyle(s,styleId)
}
export function recolorData(data,styleId=defaultStyle){
  if(!data?.features)return data
  for(const f of data.features){
    const p=f.properties
    if(p._label)p.col=shadeForStyle(p._label,styleId)
  }
  return data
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
        p._label=info.label
        p.col=shade(info.label)
        p.level=info.kind==='文化与族群'?1:info.code?2:0
      }
      return {data,display:territoryPolygons(data),districts,outlines:districtLines(districts),districtLabels:regions(districts,date),labels:regions(data,date),year:date,key:y,era}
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
    container:'map',center,zoom,minZoom:0.5,maxZoom:21.8,maxPitch:63,
    renderWorldCopies:true,attributionControl:false,dragRotate:false,
    touchPitch:false,pitchWithRotate:true,fadeDuration:0,canvasContextAttributes:{antialias:true},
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
        paint:{'line-color':'#30657a','line-opacity':ramp(8,['match',['get','size'],0,.02,1,.25,.94],9,['match',['get','size'],0,.18,1,.58,.96],10.1,['match',['get','size'],0,.4,1,.7,.95],10.9,0),
          'line-width':ramp(8,['match',['get','size'],0,.45,1,.7,2],10,['match',['get','size'],0,.85,1,1.6,4.2],13,['match',['get','size'],0,1.3,1,3,8])}},
      {id:'bank',...sheets.water?{maxzoom:8}:{},type:'line',source:'water',minzoom:6,layout:{'line-join':'round','line-cap':'round'},filter:['==',['geometry-type'],'LineString'],
        paint:{'line-color':'#ede4b6','line-opacity':ramp(6,0,8,.72,10.1,.72,10.9,0),'line-width':ramp(6,2.5,9,4.9,13,10)}},
      {id:'rivers',...sheets.water?{maxzoom:8}:{},type:'line',source:'water',layout:{'line-join':'round','line-cap':'round'},filter:['==',['geometry-type'],'LineString'],
        paint:{'line-color':riverColor,'line-opacity':ramp(2,.22,4,.7,7,.9,10.1,.9,10.9,0),'line-width':ramp(2,.25,5,['case',['<',['get','rank'],4],1.25,.55],8,['case',['<',['get','rank'],4],3.4,2.4],13,['case',['<',['get','rank'],4],9,6])}},
      ...hydrology,
      {id:'shadow',type:'line',source:'now',filter:['==',['get','level'],2],layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':ink,'line-width':ramp(1,2,5,5,8,9),'line-blur':3,'line-opacity':.52}},
      {id:'political',type:'line',source:'now',filter:['==',['get','level'],2],layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#302a27','line-width':ramp(1,.6,4,1.25,8,2.4),'line-opacity':.88}},
      {id:'cultural',type:'line',source:'now',filter:['==',['get','level'],1],layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#43392f','line-dasharray':[4,3],'line-width':1.2,'line-opacity':.8}},
      {id:'rim',type:'line',source:'now',filter:['>', ['get','level'],0],layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#fee5ac','line-opacity':.72,'line-width':ramp(2,.3,5,1.05,8,1.65),'line-offset':ramp(2,.65,5,1.6,8,2.7)}},
      {id:'old-back',type:'line',source:'past',filter:['>', ['get','level'],0],layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#23202a','line-width':3.3,'line-dasharray':[2,1.5]}},
      {id:'old',type:'line',source:'past',filter:['>', ['get','level'],0],layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#f1ffff','line-width':2.2,'line-dasharray':[3,2.25]}},
      {id:'shelf',type:'fill',source:'coast',minzoom:5.35,paint:{'fill-color':'#325d70','fill-opacity':ramp(5.35,0,6.6,1)}},
      {id:'littoral',type:'line',source:'coast',minzoom:5.8,paint:{'line-width':ramp(6,3,11,16),'line-color':'#8bcdcd','line-blur':4,'line-opacity':.42}},
      {id:'shore',type:'line',source:'coast',minzoom:5.8,paint:{'line-width':ramp(6,.75,11,2),'line-color':'#fbe3a9','line-opacity':.85}},
      {id:'focus',type:'line',source:'now',layout:{'line-join':'round','line-cap':'round'},paint:{'line-width':ramp(2,1.7,6,3.2),'line-color':'#ffe195','line-opacity':['case',selected,1,hover,.75,0]}},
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
function opacity(mode,styleId=defaultStyle){
  const scale=getMapStyle(styleId).regionScale
  const base=mode==='terrain'?0:mode==='tech'?.22:mode==='grid'?.38:.55
  const v=base*scale
  const opacityAt=strength=>['case',selected,v?Math.min(.92,(v+.10)*strength):0,hover,v?Math.min(.95,(v+.16)*strength):0,['==',['get','level'],1],v*.54*strength,v*strength]
  return ramp(4.85,opacityAt(1),6.4,opacityAt(.53),7.6,opacityAt(.22),10,opacityAt(.12),12.2,opacityAt(.05),13.4,0)
}
export const landscapeLayer=(map,opts,refresh)=>installLandscape(gl,map,opts,refresh)
export function applyMapStyle(map,styleId,mode='country'){
  const st=getMapStyle(styleId), m=st.map, r=st.relief, o=st.ocean
  const paint=(id,prop,val)=>{if(map.getLayer(id))map.setPaintProperty(id,prop,val)}
  paint('sea','background-color',st.sea)
  paint('relief','raster-saturation',mode==='terrain'?r.terrainSaturation:r.saturation)
  paint('relief','raster-contrast',r.contrast)
  paint('relief','raster-brightness-min',r.brightnessMin)
  paint('relief','raster-brightness-max',r.brightnessMax)
  paint('relief','raster-hue-rotate',r.hueRotate)
  paint('ocean','raster-saturation',o.saturation)
  paint('ocean','raster-contrast',o.contrast)
  paint('ocean','raster-brightness-min',o.brightnessMin)
  paint('ocean','raster-brightness-max',o.brightnessMax)
  paint('ocean','raster-hue-rotate',o.hueRotate)
  paint('region','fill-opacity',opacity(mode,st.id))
  paint('district-edge','line-color',m.districtEdge)
  paint('districts','line-color',m.districts)
  paint('waters','fill-color',m.waters)
  paint('tributaries','line-color',m.tributaries)
  paint('bank','line-color',m.bank)
  paint('rivers','line-color',m.rivers)
  paint('stream-bank','line-color',m.streamBank)
  paint('streams','line-color',['step',['get','rank'],m.streams[0],4,m.streams[1],6,m.streams[2],8,m.streams[3]])
  paint('shadow','line-color',m.shadow)
  paint('shadow','line-opacity',m.shadowOpacity)
  paint('political','line-color',m.political)
  paint('political','line-opacity',m.politicalOpacity)
  paint('cultural','line-color',m.cultural)
  paint('rim','line-color',m.rim)
  paint('rim','line-opacity',m.rimOpacity)
  paint('old-back','line-color',m.oldBack)
  paint('old','line-color',m.old)
  paint('shelf','fill-color',m.shelf)
  paint('littoral','line-color',m.littoral)
  paint('littoral','line-opacity',m.littoralOpacity)
  paint('shore','line-color',m.shore)
  paint('shore','line-opacity',m.shoreOpacity)
  paint('focus','line-color',m.focus)
  paint('cells','fill-color',m.cells)
  paint('grid','line-color',['match',['get','state'],2,m.gridSelected,1,m.gridNear,m.gridBase])
  setTerrainStyle(map,st.shader)
}
export function setMode(map,m,opts,styleId=defaultStyle){
  const r=getMapStyle(styleId).relief
  map.setPaintProperty('region','fill-opacity',opacity(m,styleId))
  for(const id of ['political','shadow','cultural','rim','focus']) map.setLayoutProperty(id,'visibility',m==='terrain'?'none':'visible')
  for(const id of ['districts','district-edge'])map.setLayoutProperty(id,'visibility',opts.district&&m!=='terrain'?'visible':'none')
  for(const id of ['grid','cells'])map.setLayoutProperty(id,'visibility',m==='grid'?'visible':'none')
  map.setPaintProperty('relief','raster-saturation',m==='terrain'?r.terrainSaturation:r.saturation)
}
export function showCells(map,pt) {
  const b=map.getBounds()
  return map.getSource('hex').setData(viewport([b.getWest(),b.getSouth(),b.getEast(),b.getNorth()],tier(map.getZoom()),pt))
}
