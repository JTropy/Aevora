// Puts the playable city on the land: its buildings go to the land engine, its
// controls to the atlas panel, and the clock runs here. Rules live in sim.mjs.
import {createPlan,BUILDS,GATES,KINDS,X,Y} from '../../web/kit/plan.mjs'
import {createScene} from './scene.mjs'
import {createSite} from './site.mjs'
import {warp} from '../../web/kit/warp.mjs'
import {EXTENT,GRID,owned} from '../../web/land/objects.mjs'
import {smooth} from '../../web/land/engine.mjs'
import {createCity,step,CITY,order,quote,totals,wardTotals,calendar,localPrice,save,load,TICKS,OK,FIRE,RUIN,WORK,CLEAR} from './sim.mjs'
import {controls} from '../../web/kit/controls.mjs'
import {dateName,monthName} from './dates.mjs'

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
const num=n=>Math.round(n).toLocaleString('zh-CN')
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const eraName=y=>({1100:'元符三年',1101:'建中靖国元年',1102:'崇宁元年',1103:'崇宁二年'}[y]||'公元 '+y+' 年')
const TRADES={home:[['佣工','挑夫','菜农','织户','樵夫'],['木匠','裁缝','塾师','布贩','车户'],['乡绅','粮商','退职官人','盐商']],shop:[['饼铺','柴炭铺','草鞋铺'],['布铺','药铺','酒肆','铁器铺','纸铺'],['质库','绸缎铺','正店','金银铺']]}
const STATUS={[FIRE]:'起火',[RUIN]:'焚毁',[WORK]:'施工',[CLEAR]:'已拆平'}
// Seconds a day, in peace and while the pass is under attack.
const PACE=[0,3.6,1.1,.3],WAR=[0,30,12,5]
const ramp=(v,stops)=>{
  v=clamp(v,0,1)*(stops.length-1)
  const i=Math.min(stops.length-2,Math.floor(v)),f=v-i
  return stops[i].map((c,k)=>Math.round(c+(stops[i+1][k]-c)*f))
}
const GOOD=[92,150,112],WARN=[226,184,88],BAD=[190,60,44]
const LENSES={
  plain:{name:'常景',key:''},
  food:{name:'口粮',key:'绿色有余粮　黄色见底　红色挨饿'},
  mood:{name:'民心',key:'按坊着色　绿色安定　红色怨愤'},
  empty:{name:'住户',key:'绿色住满　红色空置'},
  fire:{name:'火险',key:'绿色在望火楼 320 米内　红色无人瞭望'},
}
const row=(name,key,list,value)=>`<h3>${name}</h3><div class="row">${list.map(([v,t,tip])=>`<button data-do="${key}" data-value="${v}" aria-pressed="${v===value}" title="${tip||t}">${t}</button>`).join('')}</div>`

// Zoom levels. The city shows from SHOW, is run from NEAR and is picked by the
// house from PICK. DEEP is the closest view.
export const SHOW=10.2,NEAR=13.7,PICK=14.5
const EARTH=40075016.686

// What another mod may tie to the city. Alone, the city keeps to itself.
export function createCityLayer(ctx,place){
  const {raw:map}=ctx.map,{land,ui:page,on,save:saves}=ctx,{note}=page,host=page.root,at=place.at
  page.style(controls('city'))
  const allowed=()=>!land.failed()&&ctx.map.shown()
  let min=0
  const alone={box:()=>null,panels(){},store:()=>write(),chip:()=>null,fighting:()=>false,leave(){},after(){},refound(){},
    cityTick(){ctx.clock.advance(120-min,'city');return false}}
  let supply=alone
  const tagBox=page.mount(Object.assign(document.createElement('div'),{id:'cityTags'}))
  const ui=page.mount(Object.assign(document.createElement('section'),{id:'city',hidden:true}))
  ui.setAttribute('aria-label','凤翔府城')
  ui.innerHTML=`<div class="strip cityUi"><b id="cityDate"></b>
      <div class="speed">${['停','慢','中','快'].map((t,i)=>`<button data-do="pace" data-value="${i}" title="${i?t+'速':'暂停'}（${i||'空格'}）">${t}</button>`).join('')}</div><div class="stats"></div></div>
    <div class="box lot cityUi" hidden></div>
    <div class="key"></div><div class="box lens cityUi">${Object.entries(LENSES).map(([k,v])=>`<button data-do="lens" data-value="${k}">${v.name}</button>`).join('')}</div>`
  // The atlas panel shows this element under its own tab.
  const panel=Object.assign(document.createElement('div'),{className:'manage cityUi'})
  panel.innerHTML='<div class="left"></div><div class="help"></div><h3>城中事</h3><ol class="log"></ol><h3>米价与人口</h3><div class="trend"><p><b></b><b></b></p><canvas></canvas></div><div class="keep"></div>'
  const $=q=>ui.querySelector(q)||panel.querySelector(q),plan=createPlan()
  const lat=at[1]*Math.PI/180,mx=at[0]/360+.5,my=.5-Math.log(Math.tan(Math.PI/4+lat/2))/(2*Math.PI),metre=1/(EARTH*Math.cos(lat))
  let s,near=false,open=false,running=false,pace=1,previous=1,lens='plain',lot=-1,hover=-1,last=0,owed=0,resetArmed=false,broken=false,stale=true
  const store=()=>supply.store()
  function write(){
    broken=!saves.put(1,save(s))
  }
  const got=saves.load({version:1,fresh:createCity,read:data=>load(JSON.stringify(data))})
  s=got.state
  let restored={save:'已读回凤翔府上次存档',unread:'旧存档无法读取，已另存并重新开局'}[got.from]??''
  // The city's calendar is the game's. Within a two-hour watch it has no time
  // of its own, so the minutes are counted here.
  ctx.clock.keep(()=>s.tick*120+min)
  ctx.clock.every(1,t=>{min=t%120},{order:0})
  ctx.clock.every(120,()=>step(s),{order:CITY})

  const overlay={
    plain:()=>null,
    food:(l,p)=>p.cap&&l.n&&l.s===OK?[...ramp(l.h>.5?.5+l.h/14:.5-l.f/(l.n*.016)/14,[GOOD,WARN,BAD]),205]:null,
    mood:(l,p)=>p.cap?[...ramp(1-(s.mood[p.ward]-15)/60,[GOOD,WARN,BAD]),190]:null,
    empty:(l,p)=>p.cap&&l.s===OK?[...ramp(1-l.n/p.cap,[GOOD,WARN,BAD]),205]:null,
    fire:(l,p)=>p.cap?[...(towers.some(t=>Math.hypot(t.x-p.x,t.y-p.y)<320)?GOOD:BAD),165]:null,
  }
  let towers=[]
  const sync=()=>{stale=true;map.triggerRepaint()}
  const html=(el,text)=>{if(el.dataset.was!==text){el.dataset.was=text;el.innerHTML=text}}
  function panels(){
    const t=totals(s),d=calendar(s)
    $('#cityDate').textContent=eraName(d.year)+' '+monthName(d.month)+dateName(d.day)
    const stat=(name,value,bad,minor)=>`<div class="${bad?'bad ':''}${minor?'minor':''}"><small>${name}</small><b>${value}</b></div>`,pass=supply.chip()
    html($('.stats'),stat('人口',num(t.pop))+stat('斗米',num(s.price)+' 文',s.price>105)+stat('市粮',t.cover<1?'不足 1 日':Math.floor(t.cover)+' 日',t.cover<7)+
      stat('官仓',num(t.grain)+' 石',t.grain<500)+stat('府库',num(s.cash)+' 贯',s.cash<100)+stat('民心',num(t.mood),t.mood<40)+(pass?stat('大散关',...pass):'')+stat('厢军',num(s.guard),s.guard<500,true)+stat('逃荒',num(s.away),s.away>400,true))
    html($('.left'),(t.burning?`<h3>火情　${t.burning} 处</h3><button class="wide" data-do="brigade" aria-pressed="${s.brigade}">${s.brigade?'厢军正在救火':'调厢军救火　80 贯'}</button>`:'')+
      row('税率','tax',[['low','轻'],['mid','常'],['high','重']],s.tax)+
      row('官仓','store',[['hold','封存','不动存粮'],['sell','平粜','粮价高于 70 文时低价卖粮'],['aid','赈济','供给买不起粮的住户，离粮仓越近越有效'],['buy','收籴','粮价低于 80 文时买粮入仓']],s.store)+
      `<h3>粮道</h3><div class="row">${GATES.map(g=>`<button data-do="road" data-value="${g.key}" aria-pressed="${s.roads[g.key]}" title="${g.name}　${s.roads[g.key]?'通，点按切断':'断，点按恢复'}">${g.name[0]}${s.roads[g.key]?'通':'断'}</button>`).join('')}</div>`)
    html($('.keep'),`<h3>存档</h3><div class="row"><button data-do="save">保存</button><button data-do="reset">${resetArmed?'确认重开':'重新开局'}</button></div>`)
    html($('.log'),[...s.log].reverse().slice(0,30).map(l=>{
      const day=Math.floor(l.t/TICKS),text=esc(l.text)
      return `<li class="${l.tone}"><span>${Math.floor(day%360/30)+1}月${day%30+1}日</span>${Number.isInteger(l.lot)?`<button data-do="jump" data-value="${l.lot}">${text}</button>`:'<em>'+text+'</em>'}</li>`}).join('')||'<li>尚无要事</li>')
    $('.key').textContent=LENSES[lens].key
    for(const b of ui.querySelectorAll('[data-do=lens]'))b.setAttribute('aria-pressed',b.dataset.value===lens)
    for(const b of ui.querySelectorAll('[data-do=pace]'))b.setAttribute('aria-pressed',+b.dataset.value===pace)
    inspect();trend();supply.panels()
  }
  function inspect(){
    const box=$('.lot')
    box.hidden=lot<0
    if(lot<0)return
    const p=plan.lots[lot],l=s.lots[lot],w=wardTotals(s,p.ward),ward=plan.wards[p.ward]
    const fact=(k,v)=>`<div class="fact2"><span>${k}</span><b>${v}</b></div>`
    const trade=TRADES[p.kind]?.[p.rich],living=(l.k==='home'||l.k==='shop')&&l.s===OK
    let text=`<button class="shut" data-do="close" aria-label="关闭">×</button><h2>${esc(p.name||KINDS[l.k])}</h2><p>${ward.name}　${esc(p.id)} 号</p>`
    if(l.s!==OK)text+=fact('现状',STATUS[l.s]+(l.s===WORK?'　'+Math.round(l.p*100)+'%':''))
    if(living){
      text+=fact('住户',l.n?Math.ceil(l.n/5)+' 户 '+l.n+' 人':'空置')
      if(l.n){
        const left=l.f/(l.n*.016)
        if(trade)text+=fact('营生',trade[p.seed%trade.length])
        text+=fact('家中存粮',left<1?'不足一日':Math.floor(left)+' 日')+fact('本处米价',num(localPrice(s,p))+' 文')+fact('饥饱',l.h<.5?'温饱':l.h<4?'缺粮':l.h<10?'饥饿':'濒于饿死')
      }
    }
    if(l.k==='granary'&&l.s===OK)text+=fact('存粮',num(l.g)+' / '+num(p.size||BUILDS.granary.size)+' 石')
    if(l.k==='tower'&&l.s===OK)text+='<p>320 米内的火更容易扑灭。</p>'
    if(l.k==='market'&&l.s===OK)text+='<p>离集市越远，米价加价越多。</p>'
    if(!p.name){
      const made=[['granary','粮仓'],['market','集市'],['tower','望火楼'],['home','民居']].map(([k,name])=>{
        const cost=quote(s,lot,k)
        return cost===null?'':`<button data-do="build" data-value="${k}" ${s.cash<cost?'disabled':''}>${name}<small>${cost} 贯　${BUILDS[k].days} 日</small></button>`}).join('')
      const clear=quote(s,lot,'clear')
      if(made)text+=`<h3>${l.n?'征用改建':'营造'}</h3><div class="orders">${made}${clear===null?'':`<button data-do="clear" ${s.cash<clear?'disabled':''}>拆平<small>${clear} 贯　隔火</small></button>`}</div>`
    }
    if(l.s===OK&&l.k!=='garden')text+='<h3>演练</h3><button class="wide" data-do="ignite">在此处放火</button>'
    if(w.homes)text+=`<h3>${ward.name}</h3>`+fact('人口',num(w.pop))+fact('空屋',w.vacant+' / '+w.homes)+fact('焚毁',w.ruins)+fact('民心',num(w.mood))
    html(box,text)
  }
  function trend(){
    const c=$('.trend canvas')
    if(!c.clientWidth)return
    const ratio=Math.min(2,devicePixelRatio||1),W=c.clientWidth,H=c.clientHeight,ctx=c.getContext('2d')
    if(c.width!==Math.round(W*ratio)){c.width=Math.round(W*ratio);c.height=Math.round(H*ratio)}
    ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,W,H)
    const list=s.history
    ;[['#e8c27c',list.map(v=>v[0]),120],['#8fc4bf',list.map(v=>v[1]),24000]].forEach(([color,values,least])=>{
      const top=Math.max(least,...values)*1.05
      ctx.beginPath();values.forEach((v,i)=>ctx.lineTo(2+i*(W-4)/239,H-3-v/top*(H-8)))
      ctx.strokeStyle=color;ctx.lineWidth=1.7;ctx.stroke()
    })
    const [a,b]=panel.querySelectorAll('.trend p b')
    a.textContent='米价 '+num(s.price)+' 文';b.textContent='人口 '+num(list.at(-1)?.[1]??0)
  }

  // Heights of the ground under the buildings, raw metres. The same field
  // shapes the ground, so walls and streets always touch it.
  const net=new Float32Array(GRID*GRID),site=createSite(at,plan)
  const lnglat=(x,y)=>[(mx+x*metre)*360-180,Math.atan(Math.sinh(Math.PI*(1-2*(my-y*metre))))*180/Math.PI]
  let wants=true,fresh=true,cam=null
  const town=Object.assign(site,{name:'凤翔府',instead:['凤翔府'],net:[2*EXTENT,GRID],bent:true,scene:null,revision:0,picked:-1,hovered:-1,
    shown:allowed,
    near:cam=>cam.zoom>SHOW&&Math.hypot(cam.x,cam.y)<9000+cam.h*2,
    raised(){wants=true},
    lost(){store();town.scene=null;cam=null},
    prepare(gl,view){
      cam=view
      if(!cam)return
      if(!town.scene){town.scene=owned(gl,()=>createScene(gl,plan,site.routes));stale=fresh=true}
      if(wants){
        wants=false;fresh=true
        for(let j=0;j<GRID;j++)for(let i=0;i<GRID;i++){
          const [u,v]=site.globe([(i/(GRID-1)-.5)*2*EXTENT,(j/(GRID-1)-.5)*2*EXTENT]),h=land.height(u,v)
          if(h===null)wants=true
          net[j*GRID+i]=h??785
        }
        town.revision++
      }
      if(stale){
        stale=false;town.revision++
        towers=plan.lots.filter(p=>s.lots[p.i].k==='tower'&&s.lots[p.i].s===OK)
        town.scene.sync(s,overlay[lens])
      }
      town.picked=lot;town.hovered=hover
      town.scene.prepare({cam,floor:net[(GRID*GRID)>>1]*cam.ground,time:performance.now()/1000,moving:running&&pace>0,land:fresh?net:null})
      fresh=false
      if(wants)map.triggerRepaint()
    }})
  const height=(x,y)=>{
    const q=v=>clamp((v/(2*EXTENT)+.5)*(GRID-1),0,GRID-1.001),u=q(x),v=q(y),i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,o=j*GRID+i
    return ((net[o]*(1-a)+net[o+1]*a)*(1-b)+(net[o+GRID]*(1-a)+net[o+GRID+1]*a)*b)*cam.ground
  }
  function project(px,py,z=0){
    const [x,y]=warp(px,py),m=cam.matrix,h=height(x,y)+z*cam.rise,w=m[3]*x+m[7]*y+m[11]*h+m[15],c=map.getCanvas()
    if(w<=0)return null
    return [((m[0]*x+m[4]*y+m[8]*h+m[12])/w*.5+.5)*c.clientWidth,(.5-(m[1]*x+m[5]*y+m[9]*h+m[13])/w*.5)*c.clientHeight]
  }
  function pick({x:px,y:py}){
    const c=map.getCanvas(),u=2*px/c.clientWidth-1,v=1-2*py/c.clientHeight,m=cam.inverse
    const point=z=>{const [x,y,h,w]=[0,1,2,3].map(r=>m[r]*u+m[4+r]*v+m[8+r]*z+m[12+r]);return [x/w,y/w,h/w]}
    const e=point(-1),f=point(1),d=f.map((v,i)=>v-e[i])
    let best=Infinity,found=-1
    for(const p of plan.lots){
      const l=s.lots[p.i],top=l.s===RUIN||l.s===CLEAR?.4:l.k==='tower'?16:p.name&&l.k!=='market'?10:5,[X0,Y0]=warp(p.x,p.y),g=height(X0,Y0)
      const box=[[X0-p.ex,X0+p.ex],[Y0-p.ey,Y0+p.ey],[g,g+top*cam.rise]]
      let from=0,to=Infinity
      for(let i=0;i<3;i++){
        const a=(box[i][0]-e[i])/d[i],b=(box[i][1]-e[i])/d[i]
        from=Math.max(from,Math.min(a,b));to=Math.min(to,Math.max(a,b))
      }
      if(from<=to&&from<best){best=from;found=p.i}
    }
    return found
  }

  const drawn=()=>map.getZoom()>SHOW&&allowed()
  const away=()=>{const c=map.getCenter();return Math.hypot(Math.max(0,Math.abs((c.lng/360+.5-mx)/metre)-X),Math.max(0,Math.abs((my-(.5-Math.log(Math.tan(Math.PI/4+c.lat*Math.PI/360))/(2*Math.PI)))/metre)-Y))}
  const burning=()=>s.lots.some(l=>l.s===FIRE)
  land.attach(town)
  map.on('moveend',()=>{if(drawn())map.triggerRepaint()})

  const tagCache=[]
  function tags(){
    const list=[]
    if(cam&&near&&cam.zoom>PICK-.4){
      for(const p of plan.lots)if(p.name)list.push({text:p.name,x:p.x,y:p.y,z:p.kind==='temple'||p.kind==='yamen'?22:13,cls:'site',rank:0})
      if(cam.h>200&&cam.h<1900)for(const w of plan.wards)if(!['府署','营仓'].includes(w.name))list.push({text:w.name,x:w.x,y:w.y,z:8,cls:'',rank:2})
      for(const g of GATES)list.push({text:g.name,x:g.x,y:g.y,z:29,cls:'site',rank:1})
      if(cam.h>300)list.push({text:'东湖',x:965,y:-280,z:0,cls:'',rank:1})
    }
    const placed=[],W=map.getCanvas().clientWidth,H=map.getCanvas().clientHeight
    let n=0
    for(const t of list.sort((a,b)=>a.rank-b.rank)){
      const q=project(t.x,t.y,t.z)
      if(!q||q[0]<10||q[1]<74||q[0]>W-10||q[1]>H-95)continue
      if(placed.some(o=>Math.abs(o[0]-q[0])<58&&Math.abs(o[1]-q[1])<20))continue
      placed.push(q)
      const el=tagCache[n]??=tagBox.appendChild(document.createElement('span'));n++
      if(el.textContent!==t.text)el.textContent=t.text
      if(el.className!==t.cls)el.className=t.cls
      el.hidden=false
      el.style.transform=`translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) translate(-50%,-50%)`
    }
    for(;n<tagCache.length;n++)tagCache[n].hidden=true
  }
  let lively=false
  // Ask for the next frame from within this one. The clock alone would ask too
  // late half the time and halve the frame rate.
  map.on('render',()=>{tags();if(lively&&near)map.triggerRepaint()})

  function update(){
    const is=drawn()&&map.getZoom()>=NEAR&&away()<1500
    if(is===near)return
    near=is
    if(near)supply.leave()
    ui.hidden=!near;host.classList.toggle('city-near',near)
    if(!near){lot=-1;hover=-1;tags()}
    run();panels();changed(near)
    if(near&&restored){note(restored);restored=''}
  }
  map.on('move',update)
  // The clock runs while the city is on screen or its tab is open.
  function run(){
    const want=near||open
    if(!want&&running)store()
    if(want&&!running){last=performance.now();frame=requestAnimationFrame(loop)}
    if(!want)cancelAnimationFrame(frame)
    running=want
  }
  let frame=0
  function loop(now){
    frame=requestAnimationFrame(loop)
    const dt=clamp((now-last)/1000,0,.12);last=now
    const fire=burning()
    if(pace){
      // A burning city runs on two-hour ticks slow enough to act on.
      owed+=dt/(fire?[0,1.5,.8,.3][pace]:(supply.fighting()?WAR:PACE)[pace]/TICKS)
      const n=Math.min(24,Math.floor(owed))
      if(n){
        owed-=n
        const day=Math.floor(s.tick/TICKS)
        let started=false
        for(let i=0;i<n&&!started;i++){const stop=supply.cityTick();started=!fire&&burning();if(stop)break}
        supply.after('city')
        if(started){owed=0;pace=Math.min(pace,1);note(s.log.at(-1).text+'，时间已放慢')}
        const days=Math.floor(s.tick/TICKS)
        if(days!==day||fire||started){sync();panels()}else if(supply.fighting())panels()
        if(Math.floor(day/5)!==Math.floor(days/5))store()
      }
    }
    lively=near&&(pace>0||fire)
    if(lively)map.triggerRepaint()
  }
  function act(o){
    const r=order(s,o)
    if(!r.ok)note(r.text)
    sync();panels();store()
    return r.ok
  }
  function select(i){lot=i;resetArmed=false;panels();map.triggerRepaint()}
  function setPace(v){if(v)previous=v;pace=v;panels();map.triggerRepaint()}
  function fly(options,time=900){
    map.easeTo({...options,duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:time})
  }
  on(document,'click',e=>{
    const b=e.target.closest('.cityUi button');if(!b)return
    if(e.detail)b.blur()
    const d=b.dataset,v=d.value
    if(d.do!=='reset')resetArmed=false
    if(d.do==='pace')setPace(+v)
    else if(d.do==='lens'){lens=v;sync();panels()}
    else if(d.do==='tax'||d.do==='store')act({type:d.do,value:v})
    else if(d.do==='road')act({type:'road',gate:v,open:!s.roads[v]})
    else if(d.do==='brigade')act({type:'brigade'})
    else if(d.do==='build')act({type:'build',kind:v,lot})
    else if(d.do==='clear')act({type:'clear',lot})
    else if(d.do==='ignite'){if(act({type:'fire',lot})&&pace===0)note('已起火，开始计时后蔓延')}
    else if(d.do==='close')select(-1)
    else if(d.do==='jump'){const p=plan.lots[+v];lot=+v;fly({center:lnglat(...warp(p.x,p.y)),zoom:Math.max(17.2,map.getZoom())},1300);panels()}
    else if(d.do==='save'){store();if(!broken)note('已保存')}
    else if(d.do==='reset'){
      if(!resetArmed)resetArmed=true
      else{resetArmed=false;s=createCity();supply.refound(s);lot=-1;pace=0;sync();store();note('已重新开局')}
      panels()
    }
  })
  // Near the city its keys take over from the timeline.
  page.keys(e=>{
    if(e.code==='Space'&&e.target.closest?.('button'))return false
    const pan=(x,y)=>map.panBy([x*110,y*110],{duration:160})
    if(e.code==='Space')setPace(pace?0:previous)
    else if(/^[0-3]$/.test(e.key))setPace(+e.key)
    else if(e.key==='Escape'&&lot>=0)select(-1)
    else if(e.key==='ArrowLeft'||e.key==='a')pan(-1,0)
    else if(e.key==='ArrowRight'||e.key==='d')pan(1,0)
    else if(e.key==='ArrowUp'||e.key==='w')pan(0,-1)
    else if(e.key==='ArrowDown'||e.key==='s')pan(0,1)
    else if(e.key==='q'||e.key==='e')map.easeTo({bearing:map.getBearing()+(e.key==='q'?-12:12),duration:160})
    else return false
    return true
  },()=>near)
  on(window,'pagehide',()=>{if(running)store()})
  ctx.cleanup(()=>{cancelAnimationFrame(frame);store();running=near=false;host.classList.remove('city-near')})

  const port={get:()=>s,store:write,changed(){sync();if(running)panels()},
    slow(){if(!running||pace!==3)return false;pace=2;return true}}
  const layer={panel,
    // Another mod ties itself in, and gets what it needs in return.
    link(next){
      supply=next??alone
      const box=supply.box('city');panel.querySelector('.help').replaceChildren(...box?[box]:[])
      if(!next)min=s.pass?.min??min
      sync();panels();return port
    },
    drawn,near:()=>near,
    // Leave the panel closed and the clock follows the camera alone.
    open(on){if(open===on)return;open=on;panels();run()},
    refresh(){update();land.update()},
    drawPanel:trend,
    // Screen box of the walls, for the atlas label and for clicks from afar.
    box(){
      if(!cam)return null
      const list=[[-X,-Y],[X,-Y],[X,Y],[-X,Y]].map(([x,y])=>project(x,y,22))
      if(list.some(p=>!p))return null
      const xs=list.map(p=>p[0]),ys=list.map(p=>p[1])
      return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]
    },
    // True when the city handled the click.
    click(point){
      if(!near)return false
      if(!cam)return true
      const i=cam.zoom>PICK?pick(point):-1
      if(i>=0||away()<900)select(i)
      return true
    },
    hover(point){
      const i=near&&cam&&cam.zoom>PICK&&!map.isMoving()?pick(point):-1
      if(i!==hover){hover=i;map.triggerRepaint()}
      return i>=0
    }}
  const {near:changed}=ctx.map.site(Object.assign(layer,{place,tab:'city',label:'经营',icon:'city',invite:'近看城中街坊',hash:'fengxiang',
    view:small=>({center:at,zoom:small?14:15.1})}))
  return layer
}
