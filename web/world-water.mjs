// Interactive OpenFreeMap display only. No region enumeration, offline export,
// service worker or persistent tile store. Each request originates in MapLibre.
const host='https://tiles.openfreemap.org'
const source='landscape'
const baseWater=['tributaries','waters','rivers','bank','streams','stream-bank']
const shore=['shelf','littoral','shore']
const ramp=(...stops)=>['interpolate',['linear'],['zoom'],...stops]
const cls=['get','class']
const river=['==',cls,'river']
const width=(a,b,c)=>['match',cls,'river',a,'canal',b,c]
const line={'line-cap':'round','line-join':'round'}
const layer=(id,from,type,paint,props={})=>({id,type,source,'source-layer':from,
  minzoom:8,paint,...props,layout:{...type==='line'?line:{},visibility:'none'}})
const waterLayers=[
  layer('live-ocean','water','fill',{'fill-color':'#325d70'},{filter:['==',cls,'ocean']}),
  layer('live-sea-edge','water','line',{'line-color':'#abdcd4','line-width':4,'line-blur':3,'line-opacity':.55},{filter:['==',cls,'ocean']}),
  layer('live-land','landcover','fill',{
    'fill-color':['match',cls,'wood','#1b4933','grass','#b8bf66','ice','#f3feff','sand','#e8b677','wetland','#458673','rock','#78654a','transparent'],
    'fill-opacity':ramp(8,.1,11,.23,13,.32)}),
  layer('live-bank','waterway','line',{
    'line-color':'#ffedbc','line-opacity':.67,
    'line-width':ramp(8,2.3,10,3.9,12,6,13,7.5)},{filter:river}),
  layer('live-flow','waterway','line',{
    'line-color':['case',river,'#276786','#367687'],
    'line-opacity':['case',['==',['get','intermittent'],1],.65,.94],
    'line-width':ramp(8,.95,10,2.2,12,width(4,1.8,1.2),13,width(5.5,2.4,1.65))},
    {filter:['all',['!=',['get','brunnel'],'tunnel'],['in',cls,['literal',['river','canal','stream']]]]}),
  layer('live-lake','water','fill',{'fill-color':['match',cls,'river','#347a91','#397f93'],
    'fill-outline-color':'#e4d6ad','fill-opacity':1},{filter:['!=',cls,'ocean']}),
  // Anchor points for the local Canvas label pass. Use only features in view.
  layer('live-peaks','mountain_peak','circle',{'circle-radius':1,'circle-color':'#1e2e23','circle-opacity':.35},{minzoom:9}),
  layer('live-places','place','circle',{'circle-radius':1.6,'circle-color':'#f3e3bc','circle-stroke-width':.9,'circle-stroke-color':'#5b472e'},
    {minzoom:9,filter:['in',cls,['literal',['city','town','village','hamlet']]]}),
  layer('live-lakenames','water_name','circle',{'circle-radius':1,'circle-opacity':.01},{minzoom:9,filter:['==',['geometry-type'],'Point']})
]
export function parseTemplate(doc){
  const template=doc?.tiles?.[0]
  if(typeof template!=='string'||!/^https:\/\/tiles\.openfreemap\.org\/planet\/(?:[a-zA-Z0-9_-]+\/)?\{z\}\/\{x\}\/\{y\}\.pbf$/.test(template))
    throw Error('水系服务地址已变更')
  return template
}

// Only use the provider's current HTTPS template. Keep normal browser
// headers and caching, cancel obsolete tiles and wait for flyovers to end.
export function createDisplayQueue(transport=fetch){
  let template,active=0,controller=new AbortController(),queue=[],stalled=false
  function stop(){
    controller.abort()
    for(const job of queue)job.reject(controller.signal.reason)
    queue=[]
  }
  function reset(){
    stop()
    controller=new AbortController()
    stalled=false
  }
  function pump(){
    if(stalled||controller.signal.aborted)return
    while(active<2&&queue.length){
      const job=queue.shift()
      if(job.signal.aborted){job.reject(job.signal.reason);continue}
      active++
      job.run(controller.signal).then(job.resolve,e=>{
        if(!job.signal.aborted&&!job.session.aborted&&!stalled){
          stalled=true
          stop()
          job.fail(e)
        }
        job.reject(e)
      }).finally(()=>{
        // Let the browser finish tearing down cancelled transfers before
        // allocating another slot, including across interrupted zooms.
        if(job.signal.aborted||job.session.aborted)setTimeout(()=>{active--;pump()},200)
        else{active--;pump()}
      })
    }
  }
  function request(path,signal,fail){
    if(!/^\d{1,2}\/\d{1,5}\/\d{1,5}$/.test(path))return Promise.reject(Error('视图范围异常'))
    if(stalled||controller.signal.aborted)return Promise.reject(controller.signal.reason)
    return new Promise((resolve,reject)=>{
      const job={resolve,reject,signal,session:controller.signal,fail,async run(session){
        if(!template)template=transport(host+'/planet',{signal:AbortSignal.any([session,AbortSignal.timeout(8500)]),credentials:'omit',redirect:'error'})
          .then(r=>{if(!r.ok)throw Error('无法读取河网目录');return r.json()}).then(parseTemplate)
          .catch(e=>{template=null;throw e})
        const pattern=await template
        const url=pattern.replace('{z}/{x}/{y}',path)
        const combined=AbortSignal.any([signal,session,AbortSignal.timeout(12000)])
        combined.throwIfAborted()
        const response=await transport(url,{signal:combined,credentials:'omit',redirect:'error'})
        if(!response.ok||response.headers.get('content-type')?.includes('text/html'))throw Error('当前视野的河网暂不可用')
        return {data:await response.arrayBuffer()}
      }}
      queue.push(job);pump()
    })
  }
  return {request,stop,reset}
}

function readLabels(map,opts){
  const active=['live-flow','live-lakenames',...opts.sea?['live-peaks']:[],...opts.modern?['live-places']:[]]
  const view=map.queryRenderedFeatures(undefined,{layers:active})
  const labels=[],seen=new Set()
  for(const f of view){
    const p=f.properties
    const name=p['name:zh-Hans']||p['name:zh']||p.name||p['name:en']
    if(!name||name.length>23||seen.has(name))continue
    const kind=f.layer.id.slice(5)
    if(kind==='peaks'&&p.class&&p.class!=='peak')continue
    if(kind==='places'&&map.getZoom()<11&&['village','hamlet'].includes(p.class))continue
    if(kind==='flow'&&p.class!=='river'&&map.getZoom()<12)continue
    const {type,coordinates:pts}=f.geometry
    let at,before,after
    if(type==='Point')at=pts
    else{
      const path=type==='LineString'?pts:type==='MultiLineString'?pts[0]:null
      if(!path||path.length<2)continue
      const mid=path.length>>1
      at=path[mid];before=path[Math.max(0,mid-4)];after=path[Math.min(path.length-1,mid+4)]
      const u=map.project(path[0]),v=map.project(path.at(-1))
      if(Math.hypot(v.x-u.x,v.y-u.y)<40)continue
    }
    const {x,y}=map.project(at)
    if(x<5||y<65||x>innerWidth-5||y>innerHeight-95)continue
    seen.add(name);labels.push({name,kind,at,before,after,rank:kind==='peaks'?-Number(p.ele||0):0})
    if(labels.length>=450)break
  }
  return labels.sort((a,b)=>a.rank-b.rank)
}

export function installLandscape(gl,map,opts,refresh){
  const io=createDisplayQueue()
  let started=false,epoch=0,failed=false,loaded=false,updateTimer,previous='',nextRetry=0,settleUntil=0
  const state={phase:'off',labels:[]}
  map.addSource(source,{type:'vector',tiles:['live://{z}/{x}/{y}'],minzoom:8,maxzoom:14})
  for(const layer of waterLayers)map.addLayer(layer,'focus')
  function visible(id,on){
    const value=on?'visible':'none'
    if(map.getLayoutProperty(id,'visibility')!==value)map.setLayoutProperty(id,'visibility',value)
  }
  function show(){
    const ready=started&&!failed&&loaded&&map.getZoom()>=8
    state.phase=failed?'error':!started?'off':ready?'ready':'loading'
    for(const id of baseWater)visible(id,opts.water&&!ready)
    for(const id of shore)visible(id,!ready)
    for(const {id} of waterLayers){
      const enabled=id==='live-places'?opts.modern:id==='live-peaks'?opts.sea:true
      visible(id,started&&!failed&&enabled)
    }
    if(!ready)state.labels=[]
    refresh()
  }
  function fail(){
    if(!started||failed)return
    failed=true;loaded=false;nextRetry=Date.now()+20000
    show()
  }
  gl.addProtocol('live',async ({url},{signal})=>{
    const rev=epoch
    try{
      while((map.isMoving()||performance.now()<settleUntil)&&started&&!failed&&!signal.aborted&&rev===epoch)
        await new Promise(resolve=>setTimeout(resolve,100))
      if(!started||failed||signal.aborted||rev!==epoch)return {data:new ArrayBuffer(0)}
      return await io.request(url.slice('live://'.length),signal,fail)
    }catch{
      // An empty tile is temporary. On retry, setTiles starts a new generation.
      return {data:new ArrayBuffer(0)}
    }
  })
  function sync(force=false){
    const want=opts.dem&&opts.water&&map.getZoom()>=8
    if(!want){
      if(started){epoch++;io.stop()}
      started=failed=loaded=false
    }else if(navigator.onLine===false){
      if(started&&!failed){epoch++;io.stop()}
      started=failed=true;loaded=false
    }else if(!started||failed&&(Date.now()>nextRetry||force)){
      epoch++
      io.reset()
      started=true;loaded=failed=false
      map.getSource(source).setTiles(['live://{z}/{x}/{y}'])
    }
    previous=''
    show()
    check()
  }
  function ready(){
    if(!started||failed||map.isMoving()||!map.isSourceLoaded(source))return
    const signature=map.getCenter().toString()+'/'+map.getZoom()+'/'+map.getPitch()+'/'+opts.sea+'/'+opts.modern
    if(previous===signature&&loaded)return
    previous=signature;loaded=true
    state.labels=readLabels(map,opts)
    show()
  }
  function check(){
    clearTimeout(updateTimer)
    updateTimer=setTimeout(ready,110)
  }
  map.on('moveend',()=>{settleUntil=performance.now()+210;sync();check()})
  map.on('sourcedataloading',e=>{
    if(e.sourceId===source)previous=''
  })
  map.on('sourcedata',e=>{if(e.sourceId===source&&e.isSourceLoaded)check()})
  map.on('idle',ready)
  const retry=()=>sync(true)
  window.addEventListener('online',retry)
  window.addEventListener('offline',retry)
  map.on('remove',()=>{clearTimeout(updateTimer);io.stop();window.removeEventListener('online',retry);window.removeEventListener('offline',retry)})
  state.sync=sync
  return state
}
