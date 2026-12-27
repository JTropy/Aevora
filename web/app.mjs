import {east,eastYears,mapKey,phase,labelAt,years,fmt,short,period,yearValue,fc,bytes,identity,lang,hit,distance,clamp,containsYear,lonWrap} from './core.mjs'
import {coordinate,windows,cityStops} from './destinations.mjs'
import {cacheInfo,clearHeights} from './tile-cache.mjs'
import {createMap,landscapeLayer,snapshot,pack,scriptUrl,showCells,setMode,applyMapStyle,recolorData} from './map.mjs'
import {defaultStyle,getMapStyle,mapStyles} from './styles.mjs'
import {tech,places,labelRenderer} from './labels.mjs'
import {townSize,townStyle} from './town.mjs'
import {styleKey} from './town-style.mjs'
import {tilt,probe,terrainDensity,elevation,terrainStatus,raise} from './terrain.mjs'
import {cell,hex,tier} from './grid.mjs'
import {icon,compass,landscape} from './art.mjs'
import {domain} from './domain.mjs'
import {createHost} from './host/host.mjs'
import {createSwitches} from './host/switches.mjs'
import {mods,status} from 'aevora:mods'
import {DEEP,createLand,smooth} from './land/engine.mjs'
import {SUMMER} from './land/trees.mjs'
import points from './data/point-history.json' with {type:'json'}
import courts from './data/courts.json' with {type:'json'}

const $=id=>document.getElementById(id)
import {detailAt} from './native-dem.mjs'
import {sheets} from './offline.mjs'
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const decode=id=>new TextDecoder().decode(bytes(pack(id)))
const catalog=JSON.parse(decode('catalog'))
const start=[114.35,34.8]
const savedStyle=()=>{try{return getMapStyle(localStorage.getItem('aevora-map-style')).id}catch{return defaultStyle}}
const s={east:true,year:1100,point:start,city:places.find(p=>p.name==='东京开封府'),tech:null,mode:'country',style:savedStyle(),
  opts:{regions:true,cities:true,towns:true,water:true,sea:true,tech:false,district:true,modern:false,dem:false,wind:true},season:'auto',snap:null,tab:'main',base:null,category:'全部'}
let host,switches,map,draw,pick,selected=null,request=0,compareId=0,playing=false,speed=1,timer,worker,job=0,results=[]
let axis=eastYears(),targetMap=null
const worldView=()=>({center:[10,18],zoom:Math.max(.5,Math.log2(innerWidth/512)-.055)})
const qin={center:[107.65,34.37],zoom:7.95}
const taibai=places.find(p=>p.name==='太白山')
const nearby=places.find(p=>p.name==='凤翔府'&&p.kind)
function perspective(on,still=false){
  if(s.tilt===on)return
  $('perspective').setAttribute('aria-pressed',on)
  $('perspective').textContent=on?'2D':'3D'
  $('perspective').title=on?'俯视地图 (T)':'立体地形 (T)'
  $('perspective').setAttribute('aria-label',on?'俯视地图':'立体地形')
  s.tilt=on;s.leaning=still&&on
  if(still)raise(map,on);else tilt(map,on)
  map.dragRotate[on?'enable':'disable']()
}
// Close to the ground the land rises by itself and the view leans with the
// zoom. The 2D button keeps it flat until the player backs out again.
function stand(){
  const z=map.getZoom()
  if(!s.tilt&&!flat&&z>11.15&&s.mode!=='grid')perspective(true,true)
  else if(s.leaning&&z<10.95){perspective(false,true);if(!map.isMoving())map.easeTo({pitch:0,bearing:0,duration:400})}
  if(z<10.6)flat=false
}
function guanzhong(){
  stop();dismiss();setScope(true)
  if(s.tilt)perspective(false)
  s.point=nearby.at;s.city=nearby
  changeMode('country',false)
  map.easeTo({...qin,duration:650})
  panel(!small())
  changeYear(s.year>=1085&&s.year<=1103?s.year:1100)
}
function mountain(){
  stop();dismiss()
  s.point=taibai.at;s.city=taibai;$('loc').textContent=coords(s.point)
  changeMode('terrain',false)
  panel(!small())
  // This view is tilted on purpose, so it must not go flat on the way out.
  s.leaning=false
  if(!s.tilt)perspective(true)
  focus(taibai.at,10.35)
}

// Places one can enter come from the mods, see web/host/host.mjs. Close up the
// panel tab of the place opens and the view tilts, unless the player has asked
// for a flat one.
let land,flat=false
const here=()=>(host?.sites??[]).filter(v=>containsYear(v.place,s.year)&&distance(v.place.at,s.point)<1.6)
const shown=()=>s.opts.towns&&s.opts.cities&&s.mode!=='grid'&&s.mode!=='tech'
function nearSite(v,near){
  if(near){
    stop()
    s.point=v.place.at;s.city=v.place;s.tab=v.tab;$('loc').textContent=coords(s.point)
    unhover();renderPanel()
  }else if(s.tab===v.tab){s.tab='main';renderPanel()}
}
// Down to something out in the open, such as a party on the road.
function roadside(view,done){
  stop();dismiss()
  if(s.mode!=='country'&&s.mode!=='terrain')changeMode('country',false)
  s.tab='main';flat=false
  if(!s.tilt)perspective(true,true)
  if(small())panel(false);else renderPanel()
  s.flying=true;map.stop();map.easeTo({pitch:50,...view,duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:2200})
  map.once('moveend',()=>{s.flying=false;done?.()})
}
function enter(site,jump=false){
  const {place,tab}=site,to=site.view(small())
  stop();dismiss()
  for(const id of ['towns','cities']){
    s.opts[id]=true;document.querySelector('[data-layer="'+id+'"]').checked=true
  }
  if(s.mode!=='country'&&s.mode!=='terrain')changeMode('country',false)
  s.point=place.at;s.city=place;s.tab=tab;flat=false
  if(!s.tilt)perspective(true,true)
  host.refresh();panel(!small());draw()
  const view={...to,pitch:50,offset:[small()?0:145,0]}
  s.flying=true;map.stop();map.easeTo({...view,duration:jump||matchMedia('(prefers-reduced-motion: reduce)').matches?0:2600})
  map.once('moveend',()=>{s.flying=false})
}
const posOf=y=>axis.findLastIndex(v=>v<=y)
const small=()=>innerWidth<740
const shownYear=()=>s.snap.era?s.year:s.snap.year
function setScope(eastOn) {
  if(s.east===eastOn)return
  s.east=eastOn
  axis=s.east?eastYears():years
  worker?.terminate();worker=null;history=null
  comparison(null)
  setupTime()
}
async function scope(eastOn,reset=true){
  stop()
  setScope(eastOn)
  if(reset){
    if(s.tilt)perspective(false)
    if(eastOn){s.point=start;s.tech=null}
    map.easeTo({...(eastOn?initialView():worldView()),duration:640})
    panel(eastOn&&!small())
  }
  if(eastOn&&!phase(s.year)){
    note('中国分期覆盖前 403 年至 1948 年，已回到 1100 年')
    await changeYear(1100)
  }else await changeYear(s.year)
}

function initialView(){
  const w=innerWidth,h=innerHeight
  const z=clamp(Math.min(Math.log2(w/(small()?72:84)),Math.log2((h-154)/45)),2.65,5.3)
  return {center:[small()?113:111.5-137*360/(512*2**z),34.35],zoom:z}
}
function coords([x,y]){
  return Math.abs(lonWrap(x)).toFixed(2)+'° '+(lonWrap(x)>=0?'E':'W')+'　'+Math.abs(y).toFixed(2)+'° '+(y>=0?'N':'S')
}
let hintId
function note(t,delay=3200){clearTimeout(hintId);$('hint').textContent=t;$('hint').hidden=false;hintId=setTimeout(()=>$('hint').hidden=true,delay)}
function error(e,heights=false){
  if(heights){
    s.opts.dem=false
    elevation(map,false);lastReading='';survey();updateScale()
    document.querySelector('[data-layer="dem"]').checked=false
    note(e.message,5000);return
  }
  console.error(e)
  const msg=e?.message||String(e)
  if(!$('boot').hidden)$('boot').querySelector('em').textContent='载入异常，建议用 Chrome 打开。'+msg
  else note('地图载入异常　'+msg,8000)
}
function updateScale(){
  const {lng,lat}=map.getCenter()
  const b=map.getBounds()
  const water=s.live?.phase||'off',live=water==='ready'||water==='loading'
  const local=!(b.getWest()>110.2||b.getEast()<106.72||b.getNorth()<33.3||b.getSouth()>34.84)
  $('osm').hidden=!s.opts.water||!live&&!local
  $('omt').hidden=!live
  const {spacing,pending,failed}=terrainStatus(map)
  const step=Math.round(spacing||terrainDensity([lng,lat]))
  const value=step<1000?step+' 米':(step/1000).toFixed(1)+' 千米'
  const detail=(pending?'地形加载中':failed?'部分低精度':step>=3000?'粗略地形':'中心网格')+' '+value+(map.getZoom()>=12.5?'　近景建模':'')
  const river=water==='error'?'基础河网':water==='loading'?'河网加载中':water==='ready'?'精细河网':sheets.water&&s.opts.water&&map.getZoom()>=8?'离线河网':''
  $('resolution').textContent=map.getZoom()<5.7?'':[detail,river].filter(Boolean).join('　')
  $('resolution').dataset.water=water
  $('resolution').dataset.spacing=step
  $('resolution').dataset.pending=pending||0
  $('coverage').textContent=map.getZoom()<5.7?'放大后查看数据精度':[detail,river].filter(Boolean).join('　')
  $('explore').setAttribute('aria-pressed',map.getZoom()>=7.5)
  document.querySelector('[data-scope=east]').setAttribute('aria-pressed',s.east)
  document.querySelector('[data-scope=world]').setAttribute('aria-pressed',!s.east)
  const res=40075.017*Math.cos(map.getCenter().lat*Math.PI/180)/(512*2**map.getZoom())
  const km=[.005,.01,.02,.05,.1,.2,.5,1,2,5,10,20,50,100,200,500,1000,2000,5000,10000].filter(x=>x/res<=108).at(-1)??.005
  $('scale').textContent=km>=1?km+' 千米':km*1000+' 米'
  $('scale').style.width=km/res+'px'
}
function highlighted(id) {
  if(selected!==null)map.setFeatureState({source:'now',id:selected},{selected:false})
  selected=id??null
  if(selected!==null)map.setFeatureState({source:'now',id:selected},{selected:true})
}
const link=(url,name)=>`<a href="${esc(url)}" target="_blank" rel="noreferrer">${esc(name)}</a>`
const switcher=(inside=false)=>`<div class="tabs"><button role="tab" data-tab="main" aria-selected="${s.tab==='main'}">概览</button>${inside&&s.mode!=='grid'?here().map(v=>`<button role="tab" data-tab="${v.tab}" aria-selected="${s.tab===v.tab}">${esc(v.label)}</button>`).join(''):''}${inside?`<button role="tab" data-tab="domain" aria-selected="${s.tab==='domain'}">境内</button>`:''}<button role="tab" data-tab="past" aria-selected="${s.tab==='past'}">此地沿革</button></div>`
const techRow=(t,brief=false)=>`<button class="story" data-tech="${t.id}"><i>${icon(t.category)}</i><span><strong>${esc(t.name)}</strong>${brief?'':'<small>'+esc(t.place)+'</small>'}</span><em>${short(t.year)} 年</em></button>`
const close=`<button class="close" data-action="close" title="收起面板" aria-label="收起面板">${icon('x')}</button>`
function localTech(){
  return tech.filter(t=>t.year<=s.year&&distance(t.at,s.point)<1300)
    .sort((a,b)=>distance(a.at,s.point)-distance(b.at,s.point)||b.year-a.year).slice(0,3)
}
function domainPanel(area) {
  const {span,cities,districts,records}=area
  const part=(name,items,markup)=>items.length?`<h3>${name}　${items.length}</h3><div class="names">${items.map(markup).join('')}</div>`:''
  const dates=span?.count>1?`<p class="caption">${short(span.from)}–${short(span.to)} 年的连续 ${span.count} 期图中有同名区域。</p>`:''
  return `<div class="summary contents">${dates}
    ${records.length?`<h3>境内技术记录</h3>${records.map(t=>techRow(t,true)).join('')}`:''}
    ${part('已标城邑',cities,p=>`<button data-place="${places.indexOf(p)}">${esc(p.name)}</button>`)}
    ${part('一级政区',districts,d=>`<button data-district="${d.id}">${esc(d.label)}</button>`)}
    ${cities.length+districts.length+records.length?'':'<p class="caption">本期还没有标出境内的城邑、政区或技术。</p>'}
    <p class="caption">按图中位置筛选。政区取区内代表点。技术地点在记录当年和所选年都落在同名区域内。</p>
    </div>`
}
function oldPlace(){
  const old=s.reference
  if(!old||s.base===null)return ''
  const city=labelAt(s.point,s.base)?.label||places.find(p=>containsYear(p,s.base)&&distance(p.at,s.point)<1.2)?.name
  const f=hit(old.data,s.point).at(-1)
  const name=f?identity(f.properties,old.year).label:'暂无记录'
  const region=hit(old.districts,s.point).at(-1)?.properties.NAME
  return `<section class="oldPlace"><b>${fmt(s.base)}的同一地点</b><p>${esc([name,region,city].filter(Boolean).join('　'))}</p></section>`
}
function details(f,info,area) {
  const title=info.label
  const court=!s.city?.kind&&shownYear()===1100&&Object.hasOwn(courts,title)?courts[title]:null
  const point=labelAt(s.point,s.year), district=hit(s.snap.districts,s.point).at(-1)
  const p=f?.properties, owner=p?.SUBJECTO&&p.SUBJECTO!==p.NAME?lang(p.SUBJECTO):''
  const same=area?.records.length
  const nearby=same?area.records.slice(0,3):localTech()
  const facts=[[s.city?.kind||'城邑',point?.label||s.city?.name],['政区',district?.properties.NAME],['都城',court?.capital!==s.city?.name?court?.capital:''],
    ['上级政权',!info.warning&&owner!==title?owner:''],['分布类型',info.kind==='文化与族群'?info.kind:''],
    ['地图年代',!court&&!s.snap.era?fmt(s.snap.year):''],['边界精度',!court&&!s.snap.era&&p?['未说明','概略示意','大致范围','来源标注较高'][p?.BORDERPRECISION??0]:'']].filter(a=>a[1])
  const multiple=s.hits.length>1?`<p class="caption">同一地点另有记录　${s.hits.filter(a=>a!==f).map(a=>esc(identity(a.properties,s.snap.year).label)).join('、')}</p>`:''
  return `<div class="summary">
    ${facts.map(([k,v])=>`<div class="fact"><span>${k}</span><b>${esc(v)}</b></div>`).join('')}
    ${s.vista?.at===s.point?`<div class="fact"><span>地理参照</span><b>${esc(s.vista.name)}</b></div>`:''}
    ${oldPlace()}
    ${s.city?.kind?`<p class="intro">${esc(s.city.note)}</p><div class="source">${link(s.city.url,s.city.source)}</div>`:''}
    <div class="survey"></div>
    ${court&&s.city?.name===court.capital?`<p class="intro">${esc(court.note)}</p><div class="source">${link(court.url,court.source)}</div>`:''}
    ${point&&!court?`<p class="caption">此地记载　${esc(point.polity)}　${link(point.url,point.source)}</p>`:''}
    ${s.city?.note&&!s.city.kind&&!point&&(!court||s.city.name!==court.capital)?`<p class="caption">${esc(s.city.note)}</p>`:''}
    ${info.warning?`<p class="caution">${esc(info.warning)}</p>`:''}${multiple}
    ${!f?'<p class="caption">本期底图未在这里记录区域。可查看此地其他年代，或选择附近的城邑。</p>':''}
    ${townSize(s.city,s.year)&&!here().length?`<button class="summit" data-action="town">${icon('home')}城郭示意　${esc(townStyle(s.city,s.year))}</button>`:''}
    ${here().map(v=>`<button class="summit" data-enter="${esc(v.tab)}">${icon(v.icon)}${esc(v.invite)}</button>`).join('')}
    ${!here().length&&!s.city?.kind&&!townSize(s.city,s.year)?`<button class="summit" data-action="localView">${icon('hills')}近看此地</button>`:''}
    ${s.city?.kind&&s.city!==taibai?`<button class="summit" data-action="summit">${icon('hills')}太白山立体地形</button>`:''}
    ${nearby.length?`<h3>${same?'境内技术记录':'附近的技术记录'}</h3>${nearby.map(t=>techRow(t,true)).join('')}`:''}
    </div>`
}
function mast(title,line,paint=false) {
  return `<div class="mast ${paint?'paint':''}">${paint?landscape():''}${close}<div><h2 class="${title.length>6?'long':''}">${esc(title)}</h2><p>${esc(line)}</p></div></div>`
}
function foot(){
  return `<button class="locator" title="定位所选地点" data-action="locate">${icon('cross')}${coords(s.point)}</button>`
}
function techPanel(){
  const t=s.tech,eligible=tech.filter(v=>v.year<=s.year)
  const filtered=eligible.filter(v=>s.category==='全部'||s.category===v.category).reverse()
  const detail=t?`<section class="record"><strong>${icon('pin')}${esc(t.place)}</strong><p>${esc(t.text)}</p>
    <div class="source">出处　${link(t.url,t.source)}</div>
    <button class="plain" data-action="techYear">查看${fmt(t.year)}的地图</button></section>`:''
  return mast(t?t.name:'技术史',t?t.date:fmt(s.year)+'及以前　'+eligible.length+' 条记录')+`<div class="body">${detail}
    <div class="filter">${['全部','农耕','冶金','工程','交通','传播','科学'].map(c=>`<button data-category="${c}" aria-pressed="${c===s.category}">${c}</button>`).join('')}</div>
    <div class="stories">${filtered.map(t=>techRow(t)).join('')||'<p class="caption">本期以前尚无这类记录。</p>'}</div></div>`+(t?foot():'')
}
function gridPanel(info){
  const c=cell(hex(s.point,tier(map.getZoom())))
  return mast('地块 '+c.r+' 级',info.label)+switcher()+`<div class="body" id="body">
    <div class="summary">
    <div class="fact"><span>地块面积</span><b>${c.km.toLocaleString('zh-CN',{maximumFractionDigits:2})} km²</b></div>
    <div class="fact"><span>相邻地块</span><b>${c.neighbors.length} 块</b></div>
    <div class="fact"><span>网格编号</span><code>${c.id}</code></div>
    <p class="caption">金色为选中地块，浅色为相邻地块。放大地图查看更细的网格。</p>
    <h3>相邻地块</h3>
    <div class="neighbors">${c.neighbors.map(id=>{const near=cell(id);const a=Math.round(Math.atan2(lonWrap(near.at[0]-c.at[0])*Math.cos(c.at[1]*Math.PI/180),near.at[1]-c.at[1])*8/Math.PI);return `<button data-cell="${id}" title="${id}">${['北','北偏东','东北','东偏北','东','东偏南','东南','南偏东','南','南偏西','西南','西偏南','西','西偏北','西北','北偏西'][(a+16)%16]}<span>${Math.round(distance(near.at,c.at))} km</span></button>`}).join('')}</div></div></div>`+foot()
}
let lastReading='',reading
function survey(){
  const target=$('panel').querySelector('.survey')
  if(!target||map.getZoom()<5.65)return
  const k=s.point.join()+(s.opts.dem?(s.tilt?'tilt'+Math.floor(map.getZoom()):'flat'+Math.round(map.getZoom())):'local')
  if(lastReading!==k){reading=probe(map,s.point);lastReading=k}
  reading.then(rec=>{
    if(!rec||!target.isConnected||k!==lastReading||map.getZoom()<5.65)return
    const {spacing,altitude,slope}=rec
    if(altitude<0){target.replaceChildren();return}
    target.innerHTML=`<section><div><small>点位高程</small><b>约 ${altitude} 米</b></div><div><small>局部坡度</small><b>${slope}°</b></div></section><p>${rec.source?'离线高程　'+rec.source+' 米级':rec.level<=7&&sheets.land?'离线网格约 '+spacing+' 米　原图 1 角分':'现代测绘　采样间距约 '+spacing+' 米'}</p>`
    if(spacing>=1000&&!s.opts.dem)target.innerHTML+=`<button class="summit" data-action="detail">${icon('hills')}加载精细地形（联网）</button>`
  }).catch(error)
}
function renderPanel(){
  if(!s.snap)return
  s.hits=hit(s.snap.data,s.point)
  const f=s.hits.at(-1),info=f?identity(f.properties,s.snap.year):{label:s.city?.name||'未标注区域',kind:'无记录'}
  const point=labelAt(s.point,s.year)
  if(point&&!info.code)info.label=point.polity
  highlighted(info.code?f?.id:null)
  const el=$('panel')
  if(el.hidden){for(const v of host?.sites??[])v.open(false);return}
  if(s.mode==='tech')el.innerHTML=techPanel()
  else {
    const when=shownYear()===1100&&Object.hasOwn(courts,info.label)?courts[info.label].period:
      (s.snap.era?'地图分期　'+(s.snap.era.from===s.snap.era.to?'':short(s.snap.era.from)+'–')+fmt(s.snap.era.to):info.kind==='文化与族群'?info.kind:fmt(s.snap.year)+'疆域图')
    const painted=!!s.city?.kind||shownYear()===1100&&Object.hasOwn(courts,info.label)
    const source=s.snap.era?'east':'world'
    const area=info.code&&s.mode!=='grid'&&s.tab!=='past'?domain(s.snap,info.label,s.year,catalog[source][info.label]?.dates,catalog.origin[source],tech,places):null
    const site=here().find(v=>v.tab===s.tab)
    if(!area&&s.tab==='domain'||!['main','domain','past'].includes(s.tab)&&(!area||!site))s.tab='main'
    el.innerHTML=s.mode==='grid'?gridPanel(info):mast(s.city?.kind?s.city.name:info.label,s.city?.kind?info.label+'　'+fmt(s.year):when,painted)+switcher(!!info.code)+
      '<div class="body" id="body">'+(s.tab==='domain'?domainPanel(area):s.tab==='main'?details(f,info,area):'')+'</div>'+foot()
    if(s.tab==='past')historyView()
    else if(site&&s.tab===site.tab&&$('body')){$('body').append(site.panel);site.drawPanel?.()}
    else survey()
  }
  for(const v of host?.sites??[])v.open(s.tab===v.tab&&!!v.panel.isConnected)
}
let priorPoint,history
function historyView(){
  const k=JSON.stringify([s.east,...s.point])
  const body=$('body')
  function list(rows) {
    const i=rows.findLastIndex(r=>r.year<=s.year)
    body.innerHTML=`<p class="caption introText">同一坐标在各期地图中的记录。相同条目合并显示，年份为地图采样点。</p><div class="history">${rows.map((r,n)=>`<button data-year="${r.year}" class="${i===n?'now':''}"><em>${r.year===r.last?short(r.year):short(r.year)+'–'+short(r.last)}</em><span>${esc(r.name)}</span></button>`).join('')}</div>`
    const cur=body.querySelector('.now')
    if(cur)body.scrollTop=Math.max(0,cur.offsetTop-body.offsetTop-body.clientHeight*.43)
  }
  if(priorPoint===k&&history){list(history);return}
  const id=++job, first=!worker
  body.innerHTML='<p class="caption introText">正在查询各期地图…</p>'
  if(first)worker=new Worker(scriptUrl('past'))
  worker.onerror=(e)=>{console.error('worker',e.message,e.lineno);body.innerHTML='<p class="caption introText">沿革查询未能载入</p>'}
  worker.onmessage=({data:d})=>{
    if(!body.isConnected)return
    if(d.progress)body.querySelector('p').textContent='正在查询各期地图　'+d.progress+' / '+d.total
    if(d.error){body.textContent='查询失败';error(d.error)}
    if(d.id===id&&d.rows){history=d.rows;priorPoint=k;list(history)}
  }
  const keys=s.east?[...new Set(east.map(e=>e.file))]:years
  worker.postMessage({id,pt:s.point,china:s.east,packs:first?Object.fromEntries(keys.map(y=>[y,pack(y)])):null})
}
function panel(on){
  $('panel').hidden=!on
  $('restore').hidden=on
  if(on)renderPanel()
  draw()
}
function focus(pt,z=map.getZoom()){
  const dx=!small()&&!$('panel').hidden?145:0
  map.easeTo({center:pt,pitch:s.tilt?56:0,offset:[dx,small()&&!$('panel').hidden?-innerHeight*.22:0],zoom:z,duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:650})
}
function changeMode(mode,update=true) {
  s.mode=mode;s.tab='main'
  if(mode!=='tech'){s.tech=null;s.category='全部'}
  for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',b.dataset.mode===mode)
  setMode(map,mode,s.opts,s.style)
  host?.refresh()
  if(mode==='grid')syncGrid()
  if(update)panel(true)
}
function changeStyle(styleId,announce=false){
  const st=getMapStyle(styleId)
  s.style=st.id
  try{localStorage.setItem('aevora-map-style',st.id)}catch{}
  $('atlas').dataset.style=st.id
  $('styleName').textContent=st.name
  for(const b of document.querySelectorAll('[data-map-style]'))b.setAttribute('aria-pressed',b.dataset.mapStyle===st.id)
  if(map){
    applyMapStyle(map,st.id,s.mode);land?.restyle(st.shader)
    if(s.snap){
      recolorData(s.snap.data,st.id)
      map.getSource('now')?.setData(s.snap.display)
    }
  }
  draw?.()
  if(announce)note('地图样式　'+st.name+' · '+st.tagline,2200)
}
function cycleStyle(){
  const i=mapStyles.findIndex(st=>st.id===s.style)
  changeStyle(mapStyles[(i+1)%mapStyles.length].id,true)
}
function choose(pt,city=null,move=false){
  s.point=pt;s.city=city;s.tech=null;s.tab='main';$('loc').textContent=coords(pt)
  if(s.mode==='tech')changeMode('country',false)
  if(s.mode==='grid')syncGrid()
  panel(true)
  if(move)focus(pt)
}
const focusInAsia=([x,y])=>x>73&&x<145&&y>12&&y<57
function chooseTech(t){
  s.point=t.at;s.city=null;s.tech=t
  if(s.category!==t.category)s.category='全部'
  if(s.east&&!focusInAsia(t.at)){setScope(false);changeYear(s.year)}
  changeMode('tech')
  focus(t.at,clamp(map.getZoom(),4.25,7.5))
}
function syncGrid() {
  if(s.mode!=='grid')return
  showCells(map,s.point).catch(error)
}
function renderTime(){
  $('date').innerHTML=`<span>${s.year<0?'公元前':'公元'}</span><strong>${Math.abs(s.year)}</strong><span>年</span>`
  for(const b of document.querySelectorAll('[data-scope]'))b.setAttribute('aria-pressed',b.dataset.scope===(s.east?'east':'world'))
  updateScale()
  const idx=posOf(s.year)
  $('range').value=idx
  $('range').setAttribute('aria-valuetext',fmt(s.year))
  $('ticks').style.setProperty('--p',100*idx/(axis.length-1)+'%')
  $('prev').disabled=s.year===axis[0]
  $('next').disabled=s.year===axis.at(-1)
  const part=phase(s.year)
  const stamp=s.east?'分期 '+(part.from===part.to?'':short(part.from)+'–')+short(part.to)+' 年　江山时序':s.year!==period(s.year)?'疆域取自'+fmt(period(s.year)):'疆域示意'
  $('credit').textContent=stamp+(small()?'':'　Natural Earth / Ourednik')
  $('credit').classList.toggle('note',!s.east&&s.year!==period(s.year))
}
async function changeYear(y) {
  if(!yearValue(y))return
  if(s.east&&!phase(y)){setScope(false);note('该年份使用全球图')}
  const seq=++request,base=mapKey(y,s.east)
  s.year=y;renderTime();host?.refresh()
  $('atlas').classList.add('working')
  try {
    const snap=await snapshot(base)
    if(seq!==request)return
    if(s.snap?.key!==base||targetMap!==base){
      targetMap=base
      $('tooltip').hidden=true;hovered=null;selected=null;map.removeFeatureState({source:'now'})
      recolorData(snap.data,s.style)
      await Promise.all([map.getSource('now').setData(snap.display),map.getSource('district').setData(snap.districts),map.getSource('outlines').setData(snap.outlines)])
      if(seq!==request)return
      s.snap=snap
    }
    s.city=places.find(p=>containsYear(p,y)&&distance(p.at,s.point)<1.2)||null
    const known=labelAt(s.point,s.year)
    if(known) s.city={name:known.label,at:known.at,rank:1,from:y,to:y}
    if(s.tech&&s.tech.year>y)s.tech=null
    $('loc').textContent=coords(s.point)
    renderPanel();draw()
  }catch(e){stop();error(e)}
  finally{if(seq===request)$('atlas').classList.remove('working')}
}
async function comparison(y) {
  s.base=y
  $('compareBar').hidden=y===null
  $('compare').setAttribute('aria-pressed',y!==null)
  const id=++compareId
  if(y!==null)$('baseYear').value=y
  const old=y===null?null:await snapshot(mapKey(y,s.east))
  if(compareId!==id)return
  s.reference=old
  await map.getSource('past').setData(old?.display||fc())
  if(compareId===id&&s.tab==='main'&&s.mode==='country'){renderPanel();draw()}
}
function stop(){
  clearTimeout(timer);playing=false
  $('play').innerHTML=icon('play');$('play').setAttribute('aria-label','播放')
}
function next(d){
  const i=posOf(s.year)
  return changeYear(axis[clamp(d<0&&s.year!==axis[i]?i:i+d,0,axis.length-1)])
}
function play(){
  if(playing){stop();return}
  playing=true
  $('play').innerHTML=icon('pause');$('play').setAttribute('aria-label','暂停')
  const advance=async()=>{
    if(!playing)return
    if(s.year===axis.at(-1))await changeYear(axis[0]);else await next(1)
    if(s.year===axis.at(-1)){stop();return}
    if(playing)timer=setTimeout(advance,1750/speed)
  }
  advance()
}
function setupTime(){
  $('range').max=axis.length-1
  const count=Math.max(2,Math.floor($('ticks').clientWidth/(small()?62:68)))
  const ticks=Array.from({length:count+1},(_,i)=>axis[Math.round(i*(axis.length-1)/count)])
  $('ticks').innerHTML=axis.map((y,i)=>`<i class="${ticks.includes(y)?'major':''}" style="left:${i*100/(axis.length-1)}%">${ticks.includes(y)?'<b>'+short(y)+'</b>':''}</i>`).join('')
  $('baseYear').innerHTML=axis.map(y=>`<option value="${y}">${fmt(y)}</option>`).join('')
  $('range').oninput=e=>{stop();changeYear(axis[Number(e.target.value)])}
  $('range').onpointermove=e=>{
    const rect=e.target.getBoundingClientRect(),i=clamp(Math.round((e.clientX-rect.x-9)/(rect.width-18)*(axis.length-1)),0,axis.length-1)
    $('bubble').hidden=false;$('bubble').textContent=fmt(axis[i]);$('bubble').style.left=100*i/(axis.length-1)+'%'
  }
  $('range').onpointerleave=()=>$('bubble').hidden=true
  $('prev').onclick=()=>{stop();next(-1)}
  $('next').onclick=()=>{stop();next(1)}
  $('play').onclick=play
  $('speed').onclick=()=>{speed=speed===2?.5:speed*2;$('speed').textContent=speed+'×'}
  $('compare').onclick=()=>{
    const earlier=axis.findLast(y=>y<=s.year-100)??axis.findLast(y=>y<s.year&&mapKey(y,s.east)!==mapKey(s.year,s.east))
    comparison(s.base===null?earlier??axis.find(y=>mapKey(y,s.east)!==s.snap.key):null)
  }
  $('baseYear').onchange=e=>comparison(Number(e.target.value))
  $('yearForm').onsubmit=e=>{
    e.preventDefault();const y=yearValue($('yearValue').value)
    if(!y){note('请输入前 3000 年至 2012 年之间的年份，纪年无零年');return}
    dismiss();stop();changeYear(y)
  }
}

function dismiss(recenter=true){
  $('explore').setAttribute('aria-expanded','false')
  $('styleBtn').setAttribute('aria-expanded','false')
  if($('voyage').classList.contains('landing')){
    $('voyage').classList.remove('landing')
    $('restore').hidden=!$('panel').hidden
    if(recenter&&map&&!s.east&&map.getZoom()<2.6&&!map.isMoving())map.jumpTo(worldView())
  }
  for(const el of document.querySelectorAll('.popup'))el.hidden=true
  $('about').close()
}
function toggle(id) {
  const show=$(id).hidden
  dismiss()
  if(show){$(id).hidden=false;stop()}
  return show
}
async function viewAt(target){
  stop();dismiss()
  const {at,zoom,tilt:angled,year=s.year}=target
  setScope(target.east===true)
  changeMode(target.city?'country':'terrain',false)
  s.point=at;s.city=null;s.vista=target.category==='地理'?target:null
  panel(false)
  const task=changeYear(year)
  if(!!s.tilt!==!!angled)perspective(!!angled)
  s.leaning=false
  map.jumpTo({center:at,zoom,pitch:angled?56:0})
  await task
  if(s.point!==at||s.year!==year)return
  if(target.category==='地理')s.city=null
  panel(!small())
  if(!small())focus(at,zoom)
  draw()
}
async function showCache(){
  const info=await cacheInfo()
  $('clearTerrain').disabled=!info?.count
  $('clearTerrain').textContent=info?`清除高程缓存（${((info.bytes||0)/1048576).toFixed(1)} MiB）`:'高程缓存不可用'
}
function find(query) {
  const text=query.toLowerCase().trim(), has=t=>t.toLowerCase().includes(text)
  const items=[]
  if(text){
    const at=coordinate(text)
    if(at)items.push({at,year:s.year,name:coords(at),category:'坐标',zoom:12,tilt:false,exact:true})
    for(const item of windows)if(has(item.name))items.push({...item,year:s.year})
    for(const source of s.east?['east','world']:['world','east'])for(const [name,{raw,dates}] of Object.entries(catalog[source])){
      if(!has(name)&&!has(raw))continue
      const live=source==='east'?phase(s.year)?.from:period(s.year)
      const year=Object.hasOwn(dates,live)?s.year:Object.keys(dates).map(Number).sort((a,b)=>Math.abs(s.year-a)-Math.abs(s.year-b))[0]
      if(!items.some(v=>v.name===name))items.push({name,year,at:dates[year]||dates[live],category:source==='east'?'中国政区':'区域',source})
    }
    for(const p of points)if(p.name===text&&p.year===s.year)items.push({name:p.name+'（'+p.label+'）',year:p.year,category:'城邑',at:p.at,exact:true})
    for(const p of places)if(has(p.name))items.push({...p,year:clamp(s.year,p.from,p.to),category:'城邑',p})
    for(const t of tech)if(has(t.name)||has(t.place))items.push({...t,category:'科技',t})
  }else for(const [name,year,pt] of [['东京开封府',1100,start],['长安',800,[108.94,34.26]],['罗马',100,[12.49,41.89]],['君士坦丁堡',1100,[28.98,41.01]],['特诺奇蒂特兰',1500,[-99.13,19.43]],['乌鲁克',-3000,[45.64,31.32]]])items.push({name,year,at:pt,category:'城邑'})
  results=items.sort((a,b)=>text?Number(!!b.exact)-Number(!!a.exact)||Number(b.name===text)-Number(a.name===text)||Math.abs(s.year-a.year)-Math.abs(s.year-b.year):0).slice(0,40)
  $('list').innerHTML=(!text?'<h3>快速定位</h3>':'')+results.map((r,i)=>`<button data-result="${i}">${icon(r.t?'atom':r.category==='城邑'?'city':'flag')}<b>${esc(r.name)}</b><span>${fmt(r.year)}</span></button>`).join('')||'<p class="caption introText">未找到匹配项</p>'
}
async function openResult(i){
  const r=results[i]
  if(!r)return
  if(r.zoom)return viewAt(r)
  dismiss()
  setScope(r.source?r.source==='east':!!phase(r.year)&&focusInAsia(r.at))
  await changeYear(r.year)
  if(r.t)chooseTech(r.t)
  else{
    if(s.mode!=='country')changeMode('country',false)
    const pt=labelAt(r.at,r.year)
    const p=r.p||(pt?{name:pt.label,at:pt.at,rank:1,from:r.year,to:r.year}:places.find(p=>containsYear(p,r.year)&&distance(p.at,r.at)<5))
    choose(p?.at||r.at,p)
    focus(s.point,r.p?.minZoom?Math.max(8.3,r.p.minZoom+.8):r.category==='城邑'?5:4.3)
  }
}
const riverNames={'Huang':'黄河','Yangtze':'长江','Chang Jiang':'长江','Jinsha':'金沙江','Yalong':'雅砻江','Jialing':'嘉陵江','Huai':'淮河','Xiang':'湘江','Gan':'赣江','Han':'汉江','Dadu':'大渡河','Fen':'汾河','Fuchun':'富春江','Liao':'辽河','Xiliao':'西辽河','Lancang':'澜沧江','Yarlung':'雅鲁藏布江','Yalu':'鸭绿江','Yongding':'永定河','Mekong':'湄公河','Brahmaputra':'布拉马普特拉河','Ganges':'恒河','Danube':'多瑙河','Donau':'多瑙河','Nile':'尼罗河','Mississippi':'密西西比河','Amazonas':'亚马孙河','Congo':'刚果河','Euphrates':'幼发拉底河','Tigris':'底格里斯河','Volga':'伏尔加河','Rhine':'莱茵河'}
let hovered=null
function unhover(){
  if(hovered!==null)map.setFeatureState({source:'now',id:hovered},{hover:false})
  hovered=null;$('tooltip').hidden=true
}
let ready=false
// Lists of places that mods suggest for a visit.
function listTours(){
  ready=true
  $('tours').innerHTML=host.tours.map((t,i)=>`<h3>${esc(t.title)}</h3><div class="tour" data-of="${esc(t.owner)}">${t.items.map((v,k)=>`<button data-tour="${i}:${k}"><b>${esc(v.name)}</b><small>${esc(v.about??'')}</small></button>`).join('')}</div>`).join('')
}
function interfaces(){
  $('compass').innerHTML=compass()
  for(const el of document.querySelectorAll('[data-icon]'))el.innerHTML=icon(el.dataset.icon)
  $('info').innerHTML=`<p>${years.length} 期全球疆域图，${east.length} 个中国历史阶段，${places.length} 条地名时段，${tech.length} 处技术记录。离线地图从公元前 3000 年延伸至 2012 年。</p>`
  $('licenses').textContent=decode('licenses')
  $('find').onclick=()=>{if(toggle('results')){$('query').value='';$('query').placeholder='地点、技术或经度，纬度';find('');$('query').focus()}}
  $('query').oninput=e=>find(e.target.value)
  $('query').onkeydown=e=>{if(e.key==='Enter')openResult(0)}
  $('layers').onclick=()=>{if(toggle('options'))showCache()}
  $('styleList').innerHTML=mapStyles.map(st=>`<button class="styleCard" data-map-style="${st.id}" aria-pressed="${st.id===s.style}"><span class="swatches">${st.swatches.map(c=>`<i style="background:${c}"></i>`).join('')}</span><span class="styleMeta"><b>${esc(st.name)}</b><small>${esc(st.tagline)}</small></span></button>`).join('')
  $('styleBtn').onclick=()=>$('styleBtn').setAttribute('aria-expanded',toggle('stylePanel'))
  $('netSwitch').onclick=()=>document.querySelector('[data-layer=dem]').click()
  function netStatus(){
    $('netSwitch').setAttribute('aria-pressed',s.opts.dem)
    $('netSwitch').textContent=s.opts.dem?'已开启联网精细地图':'仅用离线地图'
  }
  netStatus()
  window.addEventListener('online',()=>{
    if(!s.opts.dem)return
    elevation(map,false);elevation(map,true);lastReading='';survey();updateScale()
  })
  $('clearTerrain').onclick=async()=>{await clearHeights();await showCache()}
  $('vistaList').innerHTML=windows.map((v,i)=>`<button data-vista="${i}"><b>${v.name}</b><small>${detailAt(globalThis.AevoraHeights?.tiles,...v.at)?detailAt(globalThis.AevoraHeights.tiles,...v.at)+' 米级':v.continent}</small></button>`).join('')
  $('stopList').innerHTML=cityStops.map(([name,year],i)=>`<button data-stop="${i}"><b>${name}</b><small>${fmt(year)}</small></button>`).join('')
  listTours()
  $('modsBtn').onclick=()=>{if(toggle('mods'))switches.draw()}
  $('season').onchange=e=>{s.season=e.target.value;land.season()}
  $('explore').onclick=()=>$('explore').setAttribute('aria-expanded',toggle('voyage'))
  document.querySelector('[data-layer=dem]').checked=s.opts.dem
  $('help').onclick=$('credit').onclick=()=>{stop();dismiss();$('about').showModal()}
  $('date').onclick=()=>{if(toggle('yearForm')){$('yearValue').value=String(s.year);$('yearValue').select()}}
  for(const input of document.querySelectorAll('[data-layer]')){
    input.onchange=e=>{
      s.opts[e.target.dataset.layer]=e.target.checked
      if(e.target.dataset.layer==='dem'){
        netStatus();elevation(map,s.opts.dem);land.resetHeights();lastReading='';survey();updateScale()
      }
      setMode(map,s.mode,s.opts,s.style);s.live.sync(true);host.refresh();updateScale();draw()
    }
  }
  $('guanzhong').onclick=guanzhong
  $('perspective').onclick=()=>{flat=s.tilt;perspective(!s.tilt)}
  $('world').onclick=()=>scope(false)
  $('home').onclick=()=>{s.tab='main';scope(true)}
  function zoomBy(delta){
    const {x,y}=map.project(s.point)
    const anchor=!$('panel').hidden&&x>innerWidth*.25&&x<innerWidth*.83&&y>innerHeight*.19&&y<innerHeight*.8
    map.zoomTo(map.getZoom()+delta,anchor?{around:s.point}:{})
  }
  $('plus').onclick=()=>zoomBy(1)
  $('minus').onclick=()=>zoomBy(-1)
  $('restore').onclick=()=>panel(true)
  $('about').addEventListener('click',e=>{if(e.target===$('about')&& !e.target.matches(':hover'))dismiss()})
  document.addEventListener('pointerdown',e=>{
    if(!e.target.closest('.popup,#explore,#find,#styleBtn,#layers,#date,dialog, #help, #credit')&&!$('about').open)dismiss(!e.target.closest('#map'))
  })
  document.addEventListener('click',e=>{
    const b=e.target.closest('button')
    if(!b)return
    const d=b.dataset
    if(d.mapStyle){changeStyle(d.mapStyle);return}
    if(d.scope){scope(d.scope==='east');return}
    if(d.mode){changeMode(d.mode);return}
    if(d.action==='town'){
      stop();dismiss()
      for(const id of ['towns','cities']){
        s.opts[id]=true;document.querySelector('[data-layer="'+id+'"]').checked=true
      }
      if(!s.tilt)perspective(true)
      if(small())panel(false)
      focus(s.point,small()?12.25:13)
      return
    }
    if('vista' in d){viewAt(windows[+d.vista]);return}
    if('tour' in d){const [t,i]=d.tour.split(':');host.tours[+t]?.go(host.tours[+t].items[+i]);return}
    if('enter' in d){const v=here().find(v=>v.tab===d.enter);if(v)enter(v);return}
    if('stop' in d){
      const [name,year]=cityStops[+d.stop]
      const p=places.find(p=>p.name===name&&containsYear(p,year))
      if(p){
        for(const key of ['towns','cities']){s.opts[key]=true;document.querySelector('[data-layer="'+key+'"]').checked=true}
        viewAt({at:p.at,year,zoom:small()?12.2:13,tilt:true,city:true})
      }
      return
    }
    if(d.action==='coordinates'){dismiss();$('find').click();$('query').placeholder='经度，纬度　例如 12.49, 41.89';return}
    if(d.action==='localView'){
      const vista=s.vista?.at===s.point?s.vista:{at:s.point}
      viewAt({...vista,zoom:Math.min(14.4,Math.max(12.1,map.getZoom()+1)),tilt:true,east:s.east})
      return
    }
    if(d.action==='summit'){mountain();return}
    if(d.action==='detail'&&!s.opts.dem){document.querySelector('[data-layer="dem"]').click();return}
    if(d.action==='close')panel(false)
    if(d.action==='dismiss')dismiss()
    if(d.action==='endCompare')comparison(null)
    if(d.action==='locate')focus(s.point,Math.max(4.6,map.getZoom()))
    if(d.action==='techYear'&&s.tech){stop();const year=s.tech.year;changeMode('country',false);changeYear(year)}
    if(d.tab){s.tab=d.tab;renderPanel()}
    if(d.category){s.category=d.category;if(s.tech&&d.category!=='全部'&&d.category!==s.tech.category)s.tech=null;renderPanel();draw()}
    if(d.tech){stop();chooseTech(tech.find(t=>t.id===d.tech))}
    if(d.place){
      const p=places[+d.place]
      choose(p.at,p);focus(p.at,Math.max(p.minZoom?p.minZoom+1:5.4,map.getZoom()))
    }
    if(d.district){
      const p=s.snap.districtLabels.find(p=>p.id===+d.district)
      if(p){choose(p.center);focus(p.center,Math.max(5.6,map.getZoom()))}
    }
    if(d.year){dismiss();stop();changeYear(+d.year)}
    if(d.cell){choose(cell(d.cell).at,null,true)}
    if('result' in d)openResult(+d.result)
  })
  document.addEventListener('keydown',e=>{
    if($('about').open||e.altKey||e.ctrlKey||e.metaKey)return
    if(e.key==='Escape'){if(document.querySelector('.popup:not([hidden])'))dismiss();else panel(false);return}
    if(e.target.matches('input:not([type=range]),select,textarea'))return
    if(e.key.toLowerCase()==='t'&&!e.repeat){flat=s.tilt;perspective(!s.tilt);return}
    if(e.key.toLowerCase()==='m'&&!e.repeat){cycleStyle();return}
    if(e.key==='/'){e.preventDefault();$('find').click()}
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();stop();next(e.key==='ArrowLeft'?-1:1)
    }
    if(e.code==='Space'&&!e.target.matches('button')){e.preventDefault();play()}
  })
  map.on('click',e=>{
    if(host.click(e.point))return
    const target=pick(e.point)
    if(target?.type==='tech')return chooseTech(target.data)
    if(target?.type==='city'&&s.mode!=='grid')return choose(target.data.at,target.data)
    choose([lonWrap(e.lngLat.lng),e.lngLat.lat])
  })
  map.on('zoom',stand)
  map.on('moveend',()=>{if(s.leaning&&map.getZoom()<10.95)stand()})
  map.on('move',()=>{$('compass').style.transform=`rotate(${-map.getBearing()}deg)`})
  const tip=$('tooltip')
  map.on('mousemove',e=>{
    $('loc').textContent=coords([e.lngLat.lng,e.lngLat.lat])
    const over=host.hover(e.point)
    if(over){unhover();map.getCanvas().style.cursor=over.hit?'pointer':'';return}
    const target=pick(e.point),f=map.queryRenderedFeatures(e.point,{layers:['region']})[0]
    const {x,y}=e.point
    const water=s.opts.water&&map.getZoom()>3&&!map.isMoving()?map.queryRenderedFeatures([[x-3,y-3],[x+3,y+3]],{layers:['streams','rivers','waters','live-flow','live-lakenames','live-places','live-peaks']}).find(w=>w.properties.name):null
    const cursor=target||f||water||s.mode==='grid'
    map.getCanvas().style.cursor=cursor?'pointer':''
    if(map.isMoving()||!cursor){unhover();return}
    if((f?.id??null)!==hovered){
      unhover()
      if(f){hovered=f.id;map.setFeatureState({source:'now',id:hovered},{hover:true})}
    }
    const district=s.opts.district&&s.mode!=='terrain'?map.queryRenderedFeatures(e.point,{layers:['district-hit']})[0]:null
    const region=f?identity(f.properties,s.snap.year).label+(district?'　'+district.properties.NAME:''):''
    const name=water?.properties['name:zh']||water?.properties.name
    const hydro=water?(riverNames[name]||name)+'（今）':''
    tip.textContent=target?.data.name||[region,hydro].filter(Boolean).join('　')||(s.mode==='grid'?'选取地块':'')
    tip.hidden=!tip.textContent
    tip.style.left=clamp(e.point.x+15,6,innerWidth-tip.offsetWidth-10)+'px'
    tip.style.top=Math.max(65,e.point.y-47)+'px'
  })
  map.getCanvas().addEventListener('mouseleave',()=>{unhover();host.unhover()})
  map.on('terrainstatus',updateScale)
  map.on('waterready',draw)
  map.on('movestart',()=>{unhover();if(!$('voyage').hidden&&map.isMoving())dismiss(false)})
  map.on('move',()=>{draw();updateScale()})
  map.on('moveend',()=>{
    if(s.mode==='grid'){syncGrid();renderPanel()}
    else if(host.busy()){}
    else if(map.getZoom()>=5.65)survey()
    else{const el=$('panel').querySelector('.survey');if(el)el.innerHTML=''}
    draw()
  })
  map.on('render',()=>{if(s.tilt)draw()})
  map.on('resize',()=>{if(!s.east&&map.getZoom()<2.6)map.jumpTo(worldView());updateScale();setupTime();renderTime();draw();if(s.base!==null)$('baseYear').value=s.base})
  // Back at atlas scale the map is flat again, with north up.
  map.on('moveend',()=>{if(!s.tilt&&!s.flying&&(map.getBearing()||map.getPitch()))setTimeout(()=>{if(!s.tilt&&!map.isMoving())map.easeTo({pitch:0,bearing:0,duration:400})})})
  setupTime()
}
async function init(){
  const profile=globalThis.AevoraHeights
  if(profile){
    const ids=Object.keys(profile.tiles),fine=ids.filter(id=>id.startsWith('d30_')).length
    $('installState').textContent=(profile.preview?'本机预览　':'')+'90 米级 '+(ids.length-fine)+' 区　30 米级 '+fine+' 区　'+(profile.used/1e9).toFixed(2)+' GB'
  }
  const globalStart=['','#world','#world-offline'].includes(location.hash)
  const match=location.hash==='#match'
  const near=!globalStart&&location.hash!=='#overview'
  if(globalStart){
    s.east=false;axis=years;s.point=[12.49,41.89];s.city=null
  }
  const {center,zoom}=match?{center:[107.65,34.61],zoom:7.95}:near?qin:initialView()
  if(near)s.point=match?[107.97,33.87]:nearby.at
  const tray=innerWidth>980?415:0
  const worldZoom=Math.max(.5,Math.log2((innerWidth-tray)/512))
  map=await createMap(globalStart?[10-180*tray/(512*2**worldZoom),18]:center,globalStart?worldZoom:zoom,error)
  ;({draw,pick}=labelRenderer(map,$('labels'),s))
  s.live=landscapeLayer(map,s.opts,()=>{updateScale();draw()})
  // Chinese walled towns stand on the ground themselves. Styles of other
  // regions are still emblems.
  const standing=()=>s.mode==='grid'||s.mode==='tech'?[]:places.filter(p=>!host?.claimed(p)&&containsYear(p,s.year)&&townSize(p,s.year)&&['walled','court'].includes(styleKey(p,s.year))).map(p=>[p,townSize(p,s.year)])
  // Unless the player has chosen a season, a mod with a calendar may tell it.
  const months={spring:3.6,summer:SUMMER,autumn:10.1,winter:.6}
  land=createLand(map,{options:()=>s.opts,year:()=>s.year,places:standing,month:()=>months[s.season]??host?.month()??SUMMER,onError:e=>{console.error(e);note(e.message,5000)}})
  land.setLeaning(()=>s.leaning&&!s.flying)
  // Other towns are still emblems drawn over the map, so stay further out there.
  land.setLimit(({lng,lat})=>{
    if(land.failed())return 14.4
    let gap=9
    for(const p of places)if(!host?.claimed(p)&&!land.stands(p)&&containsYear(p,s.year)&&Math.abs(p.at[1]-lat)<.2&&townSize(p,s.year))gap=Math.min(gap,Math.hypot((p.at[0]-lng)*Math.cos(lat*Math.PI/180),p.at[1]-lat)*111.2)
    return 14.4+(DEEP-14.4)*smooth(2.2,6,gap)
  })
  // For the checks in tools/: read the scene and place the camera.
  globalThis.aevoraLand=Object.assign(land,{map})
  host=createHost({mods,status,map,land,shell:{note,shown,
    year:()=>s.year,mode:()=>s.mode,place:name=>places.find(p=>p.name===name&&p.kind)??places.find(p=>p.name===name),
    travel:roadside,enter,near:nearSite,tours:()=>ready&&listTours(),
    async jump({at,year=s.year,zoom=14,tilt=true}){await viewAt({at,year,zoom,tilt})},
    // A mod was turned on or off: the panel, the towns and the labels follow.
    changed(){land.update();host.refresh();renderPanel();draw();switches.draw()},
  }})
  land.host=host
  switches=createSwitches($('mods'),host)
  host.begin();land.update()
  s.live.walls=p=>{const v=host.siteOf(p);return !v?land.box(p):v.drawn()?v.box()||[]:map.getZoom()>13.2&&!land.failed()?[]:land.box(p)}
  interfaces()
  changeStyle(s.style,false)
  s.live.sync()
  elevation(map,s.opts.dem)
  updateScale()
  await changeYear(1100)
  if(!s.snap)return
  panel(!small()&&!globalStart);updateScale();draw()
  if(globalStart&&tray){
    $('explore').click()
    $('voyage').classList.add('landing')
    $('restore').hidden=true
  }
  $('boot').hidden=true
  if(!sheets.land||!sheets.water)note('未找到完整 AtlasData，当前使用内置地图',6500)
  $('atlas').dataset.ready='true'
  if(location.hash==='#peak')mountain()
  const site=host.sites.find(v=>location.hash==='#'+v.hash)
  if(site)enter(site,true)
}
init().catch(error)
