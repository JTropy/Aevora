// Puts the battle for the pass on the land: walls and men go to the land
// engine, orders and reports to the atlas. The rules live in sim.mjs.
import {createBattle,beat,BEATS,seconds,order,save,load,clock,night,strength,KINDS,VOLLEYS,NAMES,START,DAY} from './sim.mjs'
import {WALLS,CORNERS,CAMPS,YARD,ROAD,REACH,WEST,toWall} from './field.mjs'
import {createScene,NET} from './scene.mjs'
import {createSite} from './site.mjs'
import {TOP} from './mesh.mjs'
import css from './style.mjs'
import {RATE,PACES} from './paces.mjs'
import {owned} from '../../web/land/objects.mjs'

const SHOW=11,NEAR=13.4,EARTH=40075016.686
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),num=n=>Math.round(n).toLocaleString('zh-CN')
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
const MARK={foot:'刀',bow:'弓',ram:'冲'}
const when=t=>`第${'一二三四五'[Math.floor(t/DAY)]}日 ${String(Math.floor(t%DAY/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`
const SPOTS={fort:['关城',[-240,-200],15.9],west:['西门',[-420,-285],16.6],camp:['攻军营',[-1290,-150],16.2],rear:['关后',[60,-90],16],all:['全谷',[-620,-190],14.35]}

// What another mod may tie to the pass. Alone, the fight has only its own days.
export function createPassLayer(ctx,home){
  const {raw:map}=ctx.map,{land,ui:page,on,save:saves}=ctx,{note}=page,host=page.root,allowed=ctx.map.shown
  page.style(css)
  const alone={box:()=>null,panels(){},store:()=>write(),leave(){},after(){},within(){},state:()=>null,
    tenth(){beat(s);return !s.part},waiting:()=>!s.begun&&s.tick===START,begin(){s.begun=true},
    renew:(player,seed)=>createBattle({seed,player,linked:player==='d'})}
  let supply=alone
  const dark=page.mount(Object.assign(document.createElement('div'),{id:'passNight'}))
  const tagBox=page.mount(Object.assign(document.createElement('div'),{id:'passTags'}))
  tagBox.innerHTML='<svg aria-hidden="true"></svg>'
  const ui=page.mount(Object.assign(document.createElement('section'),{id:'pass',hidden:true}))
  ui.setAttribute('aria-label','大散关攻防')
  ui.innerHTML=`<div class="strip passUi"><b id="passDate"></b>
      <div class="speed">${PACES.map(([t,about],i)=>`<button data-do="pace" data-value="${i}" title="${about}（${i||'空格'}）">${t}</button>`).join('')}</div><div class="stats"></div></div>
    <div class="box lot passUi" hidden></div><div class="box end passUi" hidden></div>
    <div class="key"></div><div class="box lens passUi">${Object.entries(SPOTS).map(([k,v])=>`<button data-do="spot" data-value="${k}">${v[0]}</button>`).join('')}</div>`
  const panel=Object.assign(document.createElement('div'),{className:'manage passUi'})
  panel.innerHTML='<div class="left"></div><div class="army"></div><h3>战报</h3><ol class="log"></ol><p class="caption">战事为假想。关址、城形、兵数与胜负规则均为示意，地形取自 30 米高程。</p>'
  panel.querySelector('.left').insertAdjacentHTML('afterend','<div class="help"></div>')
  const $=q=>ui.querySelector(q)||panel.querySelector(q),svg=tagBox.querySelector('svg')
  let s,near=false,open=false,running=false,pace=0,previous=1,last=0,owed=0,armed='',broken=false,shut=false,aim='',seen=null
  const picked=new Set();let looked=-1,before=new Map()
  const store=()=>supply.store()
  function write(){
    broken=!saves.put(1,save(s))
  }
  const got=saves.load({version:1,fresh:()=>createBattle({seed:Math.floor(Math.random()*1e6),linked:true}),read:data=>load(JSON.stringify(data))})
  s=got.state
  let greeting={save:'已读回大散关上次战局，按空格继续',unread:'旧战局无法读取，已另存并重新开局',fresh:'战局已暂停。先派兵布防，再按空格开战'}[got.from]
  seen=s.log.at(-1)
  const mark=()=>{before=new Map(s.units.map(u=>[u.id,[u.x,u.y]]))}
  mark()
  const at=u=>{const p=before.get(u.id),f=clamp(owed,0,1);return p?[p[0]+(u.x-p[0])*f,p[1]+(u.y-p[1])*f]:[u.x,u.y]}
  const mine=u=>u.side===s.player

  // Ground under the fort and the men: the same field that shapes the surface.
  const net=new Float32Array(NET*NET),site=createSite(),size=2*REACH
  let wants=true,fresh=true,cam=null,wait=0
  const ground=(x,y)=>{
    const u=clamp((x/size+.5)*(NET-1),0,NET-1.001),v=clamp((y/size+.5)*(NET-1),0,NET-1.001),i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,o=j*NET+i
    return (net[o]*(1-a)+net[o+1]*a)*(1-b)+(net[o+NET]*(1-a)+net[o+NET+1]*a)*b
  }
  const may=()=>!land.failed()&&allowed()
  const place=Object.assign(site,{name:'大散关',net:[size,NET],bent:false,scene:null,revision:0,
    shown:may,near:v=>v.zoom>SHOW&&Math.hypot(v.x+500,v.y+150)<5000+v.h*2,
    raised(z,x,y){
      if(z!==undefined){
        const k=2**(26-z),r=REACH/site.metre
        if(x*k>site.at[0]+r||(x+1)*k<site.at[0]-r||y*k>site.at[1]+r||(y+1)*k<site.at[1]-r)return
      }
      wants=true
    },
    lost(){store();place.scene=null;cam=null},
    prepare(gl,view){
      cam=view
      if(!cam)return
      const now=performance.now(),dt=clamp((now-wait)/1000,0,.1);wait=now
      if(!place.scene){place.scene=owned(gl,()=>createScene(gl));fresh=true}
      if(wants){
        wants=false;fresh=true
        for(let j=0;j<NET;j++)for(let i=0;i<NET;i++){
          const [u,v]=site.globe([(i/(NET-1)-.5)*size,(j/(NET-1)-.5)*size]),h=land.height(u,v)
          if(h===null)wants=true
          net[j*NET+i]=h??800
        }
        place.revision++
      }
      place.scene.prepare({battle:s,at,dt,rate:running?RATE[pace]:0,cam,h:cam.h,ground,relief:cam.ground,net:fresh?net:null})
      fresh=false
      if(wants)map.triggerRepaint()
    }})
  land.attach(place)

  function project(x,y,z=0){
    const m=cam.matrix,h=ground(x,y)*cam.ground+z,w=m[3]*x+m[7]*y+m[11]*h+m[15],c=map.getCanvas()
    return w<=0?null:[((m[0]*x+m[4]*y+m[8]*h+m[12])/w*.5+.5)*c.clientWidth,(.5-(m[1]*x+m[5]*y+m[9]*h+m[13])/w*.5)*c.clientHeight]
  }
  // First point of the ground along the line of sight.
  function spot({x:px,y:py}){
    const c=map.getCanvas(),u=2*px/c.clientWidth-1,v=1-2*py/c.clientHeight,m=cam.inverse
    const point=z=>{const [x,y,h,w]=[0,1,2,3].map(r=>m[r]*u+m[4+r]*v+m[8+r]*z+m[12+r]);return [x/w,y/w,h/w]}
    const e=point(-1),f=point(1),d=f.map((q,i)=>q-e[i]),l=Math.hypot(...d),n=d.map(q=>q/l)
    const over=t=>{const x=e[0]+n[0]*t,y=e[1]+n[1]*t;return e[2]+n[2]*t-ground(x,y)*cam.ground}
    let a=0,b=0
    while(b<30000&&over(b)>0){a=b;b+=clamp(over(b)*.5,8,400)}
    if(b>=30000)return null
    for(let i=0;i<14;i++){const t=(a+b)/2;if(over(t)>0)a=t;else b=t}
    return [e[0]+n[0]*b,e[1]+n[1]*b]
  }
  function wallAt({x,y}){
    let best=13,found=-1
    WALLS.forEach((w,i)=>{
      if(!i)return
      for(let k=0;k<=10;k++){
        const px=w.a[0]+(w.b[0]-w.a[0])*k/10,py=w.a[1]+(w.b[1]-w.a[1])*k/10,p=project(px,py,TOP),q=project(px,py,0)
        if(!p||!q)continue
        const t=clamp(((x-p[0])*(q[0]-p[0])+(y-p[1])*(q[1]-p[1]))/((q[0]-p[0])**2+(q[1]-p[1])**2||1),0,1),d=Math.hypot(x-p[0]-t*(q[0]-p[0]),y-p[1]-t*(q[1]-p[1]))
        if(d<best){best=d;found=i}
      }
    })
    return found
  }

  const html=(el,text)=>{if(el.dataset.was!==text){el.dataset.was=text;el.innerHTML=text}}
  const doing=u=>{
    const o=u.order,left=u.path.length?`　约 ${Math.max(1,Math.round(remaining(u)/KINDS[u.kind].speed))} 分钟`:''
    if(u.state==='gone')return '已溃散'
    if(u.state==='rout')return '溃退中'
    if(o.type==='attack')return '进攻'+s.units[o.target].name+left
    if(o.type==='storm')return (WALLS[o.wall].gate&&u.kind==='ram'?'撞击':'强攻')+WALLS[o.wall].name+left
    if(u.on>=0&&o.wall!==undefined&&u.on===o.wall||u.on>=0&&o.type==='hold')return '守'+WALLS[u.on].name+(u.busy?'　交战':'')
    if(o.type==='man')return '前往'+WALLS[o.wall].name+left
    if(o.type==='move')return '行军'+left
    return u.busy?'交战':'待命'
  }
  const remaining=u=>{let d=0,p=[u.x,u.y];for(const q of u.path){d+=Math.hypot(q[0]-p[0],q[1]-p[1]);p=q}return d}
  function panels(){
    const d=strength(s,'d'),a=strength(s,'a'),side=s.player,days=k=>s.food[k]/Math.max(1,strength(s,k))
    dial()
    const stat=(name,value,bad,minor)=>`<div class="${bad?'bad ':''}${minor?'minor':''}"><small>${name}</small><b>${value}</b></div>`
    html($('.stats'),stat(side==='d'?'我军':'守军',num(d))+stat(side==='a'?'我军':'敌军',num(a))+stat('军粮',days(side)<.1?'断粮':days(side).toFixed(1)+' 日',days(side)<1||!s.open[side])+
      stat('西门',s.gate[0]>0?Math.ceil(s.gate[0])+'%':'已破',side==='d'&&s.gate[0]<50)+stat('云梯',s.ladders<100?Math.floor(s.ladders)+'%':'已成',side==='d'&&s.ladders>=100)+
      (side==='d'?stat('火油',s.oil,!s.oil)+stat('滚石',num(s.stones),s.stones<100,true):'')+(s.hold?stat('关署被占',s.hold+'/30 分',side==='d'):''))
    const face=k=>`<button data-do="side" data-value="${k}" aria-pressed="${side===k}">${armed===k?'确认重开':k==='d'?'守关':'攻关'}</button>`
    html($('.left'),`<div class="row">${face('d')}${face('a')}</div><p class="aim">${side==='d'?'守到第四日 06:00，攻军就会退走。关上存粮只够一日多，要靠凤翔沿路送来。关署被占满 30 分钟或全军溃散即失守。':'在第四日 06:00 前攻入关城，占住关署 30 分钟。云梯要先在营中造好。'}</p>`)
    html($('.army'),`<h3>部队</h3><div class="troops">${s.units.filter(mine).map(u=>`<button data-do="unit" data-value="${u.id}" class="${u.state}" aria-pressed="${picked.has(u.id)}"><span>${u.name}</span><span>${num(u.men)}</span><small>${esc(doing(u))}</small><small>士气 ${Math.round(u.morale)}</small></button>`).join('')}</div>
      <h3>存档</h3><div class="row"><button data-do="save">保存</button><button data-do="reset">${armed==='reset'?'确认重开':'重新开局'}</button></div>`)
    html($('.log'),[...s.log].reverse().slice(0,40).map(l=>`<li class="${l.tone}"><span>${when(l.t).slice(1)}</span>${l.at?`<button data-do="jump" data-value="${l.at.map(Math.round)}">${esc(l.text)}</button>`:`<em>${esc(l.text)}</em>`}</li>`).join(''))
    for(const b of ui.querySelectorAll('[data-do=pace]'))b.setAttribute('aria-pressed',+b.dataset.value===pace)
    const hour=s.tick%DAY/60,dusk=clamp(Math.max((hour-18)/1.5,(6.3-hour)/1.3),0,1)
    dark.style.opacity=near?(.52*dusk).toFixed(2):0
    card();ending();hint();supply.panels()
  }
  // The dial shows seconds while a second still means something.
  function dial(){const t=Math.floor(seconds(s)+owed*60/BEATS),text=when(Math.floor(t/60))+(pace===1||pace===2?':'+String(t%60).padStart(2,'0'):'');const el=$('#passDate');if(el.textContent!==text)el.textContent=text}
  function hint(){
    const n=picked.size
    $('.key').textContent=s.over?'':aim||(n?`已选 ${n===1?s.units[[...picked][0]].name:n+' 队'}　点地面行军，点敌旗进攻，点城墙${s.player==='d'?'登墙':'强攻'}`:pace?'':'已暂停　点我军旗号选取部队，空格开战')
  }
  function card(){
    const box=$('.lot'),u=s.units[picked.size===1?[...picked][0]:picked.size?-1:looked]
    box.hidden=!u&&picked.size<2
    if(box.hidden)return
    const fact=(k,v)=>`<div class="fact2"><span>${k}</span><b>${v}</b></div>`,meter=(k,v,bad)=>fact(k,Math.round(v))+`<div class="bar ${bad?'low':''}"><b style="width:${clamp(v,0,100)}%"></b></div>`
    let text='<button class="shut" data-do="close" aria-label="关闭">×</button>'
    if(u){
      text+=`<h2>${u.name}</h2><p>${NAMES[u.side]}　${KINDS[u.kind].name}　${esc(doing(u))}</p>`+fact('兵员',num(u.men)+' / '+u.full)+meter('士气',u.morale,u.morale<35)+meter('疲劳',u.tired,u.tired>70)
      if(u.kind==='bow')text+=fact('箭矢',Math.round(u.shots/VOLLEYS*100)+'%')
    }else text+=`<h2>已选 ${picked.size} 队</h2>`+fact('兵员',num([...picked].reduce((n,i)=>n+s.units[i].men,0)))
    if(u&&u.state!=='gone')text+='<div class="row"><button data-do="near">到阵前近看</button></div>'
    if(picked.size&&!s.over)text+=`<h3>命令</h3><div class="orders"><button data-do="hold">原地坚守<small>H</small></button>${s.player==='d'?`<button data-do="oil" ${s.oil&&[...picked].some(i=>s.units[i].on>=0)?'':'disabled'}>倾倒火油<small>O　余 ${s.oil}</small></button>`:''}</div>`
    html(box,text)
  }
  function ending(){
    const box=$('.end');box.hidden=!s.over||shut
    if(box.hidden)return
    const won=s.over.winner===s.player,lost=k=>s.units.reduce((n,u)=>n+(u.side===k?u.full-(u.state==='gone'?0:u.men):0),0)
    html(box,`<h2>${won?'胜':'败'}　${esc(s.over.text)}</h2><p>${when(s.tick)}<br>守军损失 ${num(lost('d'))} 人，攻军损失 ${num(lost('a'))} 人。${s.back?`<br>凤翔厢军生还 ${num(s.back)} 人，正在回城。`:''}${s.settled&&!won?'<br>凤翔南路断绝，一月后或再战时恢复。':''}</p><div class="row"><button data-do="again">再战一局</button><button data-do="hide">留在战场</button></div>`)
  }

  // Flags are real buttons, so the keyboard reaches them too.
  const flags=new Map(),names=[]
  function tags(){
    const show=!!cam&&near,W=map.getCanvas().clientWidth,H=map.getCanvas().clientHeight,spots=[]
    tagBox.classList.toggle('names',!!cam&&cam.h<620)
    for(const u of s.units){
      let el=flags.get(u.id)
      if(!el){el=tagBox.appendChild(document.createElement('button'));el.className='flag';el.dataset.unit=u.id;el.innerHTML=`${MARK[u.kind]}<em>${u.name}</em><i></i>`;flags.set(u.id,el)}
      const p=show&&u.state!=='gone'?at(u):null,q=p&&project(...p,u.on>=0?TOP+11:10)
      el.hidden=!q||q[0]<8||q[1]<70||q[0]>W-8||q[1]>H-60
      if(el.hidden)continue
      spots.push({u,el,x:q[0],y:q[1]})
    }
    const placed=[]
    for(const t of spots.sort((a,b)=>b.y-a.y)){
      const wide=tagBox.classList.contains('names')||picked.has(t.u.id)?82:30
      for(let k=0;k<9&&placed.some(o=>Math.abs(o.x-t.x)<(o.wide+wide)/2&&Math.abs(o.y-t.y)<27);k++)t.y-=9
      placed.push({x:t.x,y:t.y,wide})
      const cls=`flag ${t.u.side}${t.u.state==='rout'?' rout':''}${picked.has(t.u.id)||looked===t.u.id?' on':''}`
      if(t.el.className!==cls)t.el.className=cls
      const n=Math.round(t.u.men/t.u.full*100)+'%';if(t.el.dataset.n!==n){t.el.dataset.n=n;t.el.style.setProperty('--n',n);t.el.setAttribute('aria-label',`${NAMES[t.u.side]}${t.u.name}　${num(t.u.men)} 人`)}
      t.el.style.transform=`translate(${t.x.toFixed(1)}px,${t.y.toFixed(1)}px) translate(-50%,-100%)`
    }
    const list=show?[['关署',-224,-166,20],['西门',...WALLS[WEST].at,31],['东门',...WALLS[6].at,31],['水栅',...WALLS[0].at,8],...cam.h>500?[['攻军大营',CAMPS.a[0],CAMPS.a[1]+70,8]]:[]]:[]
    for(let i=0;i<Math.max(5,names.length);i++){
      const t=list[i],el=names[i]??=tagBox.appendChild(Object.assign(document.createElement('span'),{className:'site'})),q=t&&project(t[1],t[2],t[3])
      el.hidden=!q||q[0]<20||q[1]<74||q[0]>W-20||q[1]>H-95||placed.some(o=>Math.abs(o.x-q[0])<(o.wide+34)/2&&Math.abs(o.y-12-q[1])<20)
      if(!el.hidden){if(el.textContent!==t[0])el.textContent=t[0];el.style.transform=`translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) translate(-50%,-50%)`}
    }
    // Orders of the chosen units: the way ahead, the target, the reach of bows.
    let draw=''
    if(show)for(const i of [...picked,...picked.size||looked<0?[]:[looked]]){
      const u=s.units[i],p=at(u),line=pts=>pts.map(q=>project(...q,1.5)).filter(Boolean).map(q=>q.map(v=>v.toFixed(1)).join()).join(' ')
      if(u.state==='gone')continue
      if(u.path.length)draw+=`<polyline points="${line([p,...u.path])}" fill="none" stroke="#ffe3a0" stroke-width="2.5" stroke-dasharray="7 5" stroke-linejoin="round"/>`
      if(u.path.length){const e=project(...u.path.at(-1),1.5);if(e)draw+=`<circle cx="${e[0].toFixed(1)}" cy="${e[1].toFixed(1)}" r="5" fill="#ffe3a0"/>`}
      if(u.kind==='bow'&&u.shots>0){const r=KINDS.bow.range*(night(s)?.5:1);draw+=`<polygon points="${line(Array.from({length:49},(_,k)=>[p[0]+Math.cos(k*Math.PI/24)*r,p[1]+Math.sin(k*Math.PI/24)*r]))}" fill="#ffe3a012" stroke="#ffe3a0a0" stroke-width="1.2"/>`}
      const o=u.order,w=o.wall>=0?WALLS[o.wall]:null
      if(w){const e=[project(...w.a,TOP+1),project(...w.b,TOP+1)];if(e[0]&&e[1])draw+=`<line x1="${e[0][0]}" y1="${e[0][1]}" x2="${e[1][0]}" y2="${e[1][1]}" stroke="#ffe3a0" stroke-width="4" stroke-linecap="round" opacity=".7"/>`}
    }
    if(svg.dataset.was!==draw){svg.dataset.was=draw;svg.innerHTML=draw}
  }
  let lively=false,rest=0
  map.on('render',()=>{if(near||cam)tags();if(lively&&near)map.triggerRepaint()})

  const drawn=()=>map.getZoom()>SHOW&&may()
  function middle(){const c=map.getCenter();return site.local(...land.world([c.lng,c.lat]))}
  const lnglat=(x,y)=>land.degrees(...site.globe([x,y]))
  const REACHED=()=>{const [x,y]=middle();return x>-1900&&x<900&&Math.abs(y+150)<1100}
  function update(){
    const is=drawn()&&map.getZoom()>=NEAR&&REACHED()
    if(is===near)return
    near=is
    if(near)supply.leave()
    ui.hidden=!near;host.classList.toggle('city-near',near)
    if(!near){pickOnly();looked=-1;aim='';tags()}
    run();panels();changed(near)
    if(near&&greeting){note(greeting,5000);greeting=''}
  }
  map.on('move',update)
  let frame=0
  function run(){
    const want=near||open
    if(!want&&running)store()
    if(want&&!running){last=performance.now();frame=requestAnimationFrame(loop)}
    if(!want)cancelAnimationFrame(frame)
    running=want
  }
  function loop(now){
    frame=requestAnimationFrame(loop)
    const dt=clamp((now-last)/1000,0,.12);last=now
    if(pace&&!s.over){
      owed+=dt*RATE[pace]*BEATS/60
      const n=Math.floor(owed)
      if(n){
        const was=s.tick;let full=false
        owed-=n
        for(let i=0;i<n&&!s.over;i++){if(i===n-1)mark();if(s.linked)full=supply.tenth()||full;else{beat(s);full||=!s.part}}
        if(full){report();panels();if(s.linked)supply.after('pass')}
        if(Math.floor(s.tick/60)!==Math.floor(was/60)||s.over)store()
      }
      dial()
      if(s.linked)supply.within(((s.part??0)+owed)/BEATS)
      if(s.over){pace=0;owed=1;shut=false;for(const id of [...picked])picked.delete(id);panels()}
    }
    // One more look after the clock stops, so that the last step is seen.
    if(pace)rest=now+300
    lively=near&&now<rest
    if(lively)map.triggerRepaint()
  }
  // Something went wrong at full speed: slow down so that it can be answered.
  function report(){
    const news=s.log.slice(s.log.lastIndexOf(seen)+1);seen=s.log.at(-1)
    for(const i of [...picked])if(s.units[i].state!=='ok')picked.delete(i)
    const bad=news.find(l=>l.tone==='bad')
    if(bad&&pace>=3&&!s.over){setPace(2);note(bad.text+'，时间已放慢')}
  }
  const pickOnly=(...ids)=>{picked.clear();for(const i of ids)picked.add(i)}
  function command(o){
    let fail='',done=0
    for(const id of picked){const r=order(s,id,typeof o==='function'?o(id):o);if(r.ok)done++;else fail=r.text}
    if(!done&&fail)note(fail)
    report();panels();store();map.triggerRepaint()
    return done
  }
  function choose(id,add){
    const u=s.units[id]
    if(mine(u)){
      if(u.state!=='ok'){pickOnly();looked=id}
      else if(add&&picked.has(id))picked.delete(id);else if(add)picked.add(id);else if(picked.size===1&&picked.has(id))pickOnly();else pickOnly(id)
      if(picked.size)looked=-1
    }else if(picked.size&&u.state!=='gone')command({type:'attack',target:id})
    else{pickOnly();looked=looked===id?-1:id}
    panels();map.triggerRepaint()
  }
  // Hills close in on every side. Turn as little as possible, then look down
  // more steeply, until nothing stands between the camera and the place.
  function clear(x,y,zoom,now){
    const tilt=map.getPitch()
    if(!cam||tilt<8)return {}
    const back=map.getCanvas().clientHeight*1.5*EARTH*Math.cos(34.27*Math.PI/180)/512/2**zoom,wide=Math.min(170,back*.22)
    let best=null
    for(const pitch of [Math.max(46,Math.min(tilt,56)),36,26])for(let k=0;k<24;k++){
      const turn=(k%2?1:-1)*Math.ceil(k/2)*15,a=(now+turn)*Math.PI/180,p=pitch*Math.PI/180,sx=Math.sin(a),sy=Math.cos(a),base=ground(x,y)*cam.ground
      let room=Infinity
      for(const side of [-1,0,1])for(let i=1;i<=30;i++){
        const d=back*i/30,q=wide*side*(1-i/30),gx=x-sx*Math.sin(p)*d+sy*q,gy=y-sy*Math.sin(p)*d-sx*q
        if(Math.abs(gx)<REACH&&Math.abs(gy)<REACH)room=Math.min(room,base+Math.cos(p)*d-ground(gx,gy)*cam.ground+(side?12:4))
      }
      const score=Math.min(room,14)-Math.abs(turn)*.05-(56-pitch)*.1
      if(!best||score>best.score)best={score,bearing:now+turn,pitch}
    }
    return {bearing:best.bearing,pitch:best.pitch}
  }
  function fly(x,y,zoom,time=900,from=map.getBearing()){map.easeTo({center:lnglat(x,y),zoom,...clear(x,y,zoom,from),duration:matchMedia('(prefers-reduced-motion: reduce)').matches?0:time})}
  function setPace(v){
    if(s.over&&v){note('战事已了，可重新开局');v=0}
    if(v&&supply.waiting())supply.begin()
    if(v)previous=v;pace=v;panels();map.triggerRepaint()}
  function restart(player=s.player){
    s=supply.renew(player,Math.floor(Math.random()*1e6));mark();owed=0;pace=0;armed='';shut=false;pickOnly();looked=-1;seen=s.log.at(-1);place.scene?.reset()
    store();note(player==='d'?'已重新开局，先派兵布防':'已重新开局，你来指挥攻关');panels();map.triggerRepaint()
  }
  tagBox.addEventListener('click',e=>{const b=e.target.closest('.flag');if(!b)return;if(e.detail)b.blur();choose(+b.dataset.unit,e.shiftKey)})
  tagBox.addEventListener('mouseover',e=>{const b=e.target.closest('.flag');if(!b)return;const u=s.units[+b.dataset.unit];aim=picked.size&&!mine(u)?'进攻'+u.name:'';hint()})
  // Dragging or zooming from a flag still moves the map beneath it.
  tagBox.addEventListener('wheel',e=>{e.preventDefault();map.getCanvas().dispatchEvent(new WheelEvent('wheel',e))},{passive:false})
  on(document,'click',e=>{
    const b=e.target.closest('.passUi button');if(!b)return
    // After a mouse click the space bar belongs to the clock again.
    if(e.detail)b.blur()
    const d=b.dataset,v=d.value,was=armed
    armed=''
    if(d.do==='pace')setPace(+v)
    else if(d.do==='unit'){choose(+v,e.shiftKey);const u=s.units[+v];if(picked.has(+v)&&u.state!=='gone'&&cam){const q=project(u.x,u.y),c=map.getCanvas();if(!q||q[0]<60||q[1]<90||q[0]>c.clientWidth-60||q[1]>c.clientHeight-110)fly(u.x,u.y,map.getZoom())}else if(!near)fly(u.x,u.y,15.9)}
    else if(d.do==='spot'){const [,p,z]=SPOTS[v];fly(...p,z,1200,62)}
    else if(d.do==='jump'){const [x,y]=v.split(',').map(Number);fly(x,y,Math.max(16,map.getZoom()))}
    else if(d.do==='near'){const u=s.units[picked.size?[...picked][0]:looked];if(u){const [x,y]=at(u);fly(x,y,20.4,1400)}}
    else if(d.do==='hold')command({type:'hold'})
    else if(d.do==='oil')pour()
    else if(d.do==='close'){pickOnly();looked=-1}
    else if(d.do==='save'){store();if(!broken)note('已保存')}
    else if(d.do==='again')restart()
    else if(d.do==='hide')shut=true
    else if(d.do==='side'&&v!==s.player){if(was===v||s.tick===START&&!s.units.some(u=>u.led))restart(v);else armed=v}
    else if(d.do==='reset'){if(was==='reset')restart();else armed='reset'}
    panels();map.triggerRepaint()
  })
  // One vat at a time, from the first chosen unit that stands on a wall.
  function pour(){
    let why='要在城墙上才能倾倒火油'
    for(const id of picked){if(s.units[id].on<0)continue;const r=order(s,id,{type:'oil'});if(r.ok){report();panels();store();return}why=r.text}
    note(why)
  }
  page.keys(e=>{
    if((e.code==='Space'||e.key==='Enter')&&e.target.closest?.('button'))return false
    const pan=(x,y)=>map.panBy([x*110,y*110],{duration:160})
    if(e.code==='Space')setPace(pace?0:previous)
    else if(/^[0-4]$/.test(e.key))setPace(+e.key)
    else if(e.key==='Escape'&&(picked.size||looked>=0)){pickOnly();looked=-1;panels();map.triggerRepaint()}
    else if(e.key==='h'&&picked.size)command({type:'hold'})
    else if(e.key==='o'&&picked.size)pour()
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

  // What a click on this point would order.
  function target(point){
    const w=wallAt(point)
    if(w>=0){
      if(s.player==='a'&&s.walls[w].own==='d')return {text:'强攻'+WALLS[w].name,order:{type:'storm',wall:w}}
      if(s.walls[w].own===s.player)return {text:'登上'+WALLS[w].name,order:{type:'man',wall:w}}
      return {text:'夺回'+WALLS[w].name,order:{type:'move',x:WALLS[w].inside[0],y:WALLS[w].inside[1]}}
    }
    const p=spot(point)
    if(!p||Math.abs(p[0])>REACH-20||Math.abs(p[1])>REACH-20)return null
    return {text:'行军至此',ground:p}
  }
  const port={get:()=>s,store:write,
    // The fight may have gone on, or a new one begun, while the player was away.
    changed(){const b=supply.state()?.battle;if(b&&b!==s){s=b;pickOnly();looked=-1;shut=false;pace=0;place.scene?.reset()}mark();seen=s.log.at(-1);if(running)panels()},
    slow(){if(!running||pace<3)return false;pace=2;return true}}
  const layer={panel,
    // Another mod ties itself in, and gets what it needs in return.
    link(next){
      supply=next??alone
      const box=supply.box('war');panel.querySelector('.help').replaceChildren(...box?[box]:[])
      panels();return port
    },
    drawn,near:()=>near,center:[-430,-215],lnglat,
    // For checks: the live state and where things are on the screen.
    battle:()=>s,project:(x,y,z)=>cam&&project(x,y,z),scene:()=>place.scene,
    open(on){if(open===on)return;open=on;panels();run()},
    refresh(){update();land.update()},drawPanel(){},
    box(){
      if(!cam)return null
      const list=CORNERS.map(c=>project(...c,22))
      if(list.some(p=>!p))return null
      const xs=list.map(p=>p[0]),ys=list.map(p=>p[1])
      return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]
    },
    click(point){
      if(!near)return false
      if(!cam||s.over)return true
      if(!picked.size){if(looked>=0){looked=-1;panels()}return true}
      const t=target(point)
      if(!t){note('走不到那里');return true}
      if(t.order)command(t.order)
      else{
        // Several units ordered to one spot line up beside each other.
        const ids=[...picked],a=Math.atan2(t.ground[1]-s.units[ids[0]].y,t.ground[0]-s.units[ids[0]].x)+Math.PI/2
        command(id=>{const k=(ids.indexOf(id)-(ids.length-1)/2)*42;return {type:'move',x:t.ground[0]+Math.cos(a)*k,y:t.ground[1]+Math.sin(a)*k}})
      }
      return true
    },
    hover(point){
      const t=near&&cam&&picked.size&&!s.over&&!map.isMoving()&&point.x>=0?target(point):null,text=t?.text??''
      if(text!==aim){aim=text;hint()}
      return !!t
    }}
  const {near:changed}=ctx.map.site(Object.assign(layer,{place:home,tab:'war',label:'攻防',icon:'flag',invite:'指挥大散关攻防',hash:'sanguan',
    view:small=>({center:lnglat(...layer.center),zoom:small?14.6:15.7,bearing:62})}))
  return layer
}
