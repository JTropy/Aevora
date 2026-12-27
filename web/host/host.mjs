// Runs the mods. It starts and stops them as the player chooses, hands each a
// `ctx` that remembers what it did, and keeps the faults of one from the rest.
// What a mod may call is described in docs/模组指南.md.
import {createScope} from './scope.mjs'
import {createSaves,openEntry} from './saves.mjs'
import {createClock,dateOf,ORDER} from './clock.mjs'
import {resolve,tierOf,inOrder} from './roster.mjs'
import {stream} from '../kit/random.mjs'

const CHOICE='aevora-mods'
// These calls on the land are kept under the name of the mod that made them.
const OWNED=['travellers','country','woods','ferries','veterans','villages']

export function createHost({mods,status,map,land,shell,storage=localStorage,root=document.getElementById('atlas')}){
  const manifests=inOrder(mods.map(m=>m.manifest),status),code=new Map(mods.map(m=>[m.manifest.id,m.start]))
  const saves=createSaves(storage,{onError:e=>shell.note('存档未能写入　'+e.message)}),clock=createClock()
  const running=new Map(),broken=new Map(),services=new Map(),listeners=new Map()
  // Lists that the atlas asks when it draws, or when the player clicks.
  const sites=[],clicks=[],refreshers=[],seasons=[],busy=[],keys=[],tours=[],markers=[],panels=new Map()
  let choice={on:{},experiments:false},settling=0,ready=false,drive=null,driver='',driven=-1e9
  clock.every(1,(t,led)=>{if(led!==driver)driven=performance.now()},{order:ORDER.before})
  try{const v=JSON.parse(storage.getItem(CHOICE));if(v&&typeof v==='object')choice={on:{...v.on},experiments:v.experiments===true}}catch{}
  const remember=()=>{try{storage.setItem(CHOICE,JSON.stringify(choice))}catch{}}
  const nameOf=id=>manifests.find(m=>m.id===id)?.name.zh??id

  // A mod that throws is stopped a moment later, once nobody is halfway
  // through a list it is on.
  function fault(id,e){
    if(broken.has(id))return
    broken.set(id,e?.message??String(e));console.error('模组 '+id,e)
    shell.note(`「${nameOf(id)}」出错，已停下　${broken.get(id)}`,6000)
    clearTimeout(settling);settling=setTimeout(settle,0)
  }
  const target=()=>resolve(manifests,status,{...choice,broken})
  function settle(){
    const {run}=target()
    let moved=false
    for(const id of [...running.keys()].reverse())if(!run.includes(id)){stop(id);moved=true}
    for(const id of run)if(!running.has(id)){moved=true;if(!start(id))return settle()}
    if(moved&&ready)shell.changed()
    return moved
  }
  function start(id){
    const scope=createScope(e=>fault(id,e)),manifest=manifests.find(m=>m.id===id)
    running.set(id,scope)
    try{code.get(id)(context(id,manifest,scope));return !broken.has(id)}
    catch(e){fault(id,e);clearTimeout(settling);stop(id);return false}
  }
  function stop(id){
    const scope=running.get(id);running.delete(id)
    for(const e of scope.close())console.error('模组 '+id+' 关闭时出错',e)
  }
  const join=(scope,list,item)=>{list.push(item);return scope.add(()=>{const i=list.indexOf(item);if(i>=0)list.splice(i,1)})}

  function context(id,manifest,scope){
    const {guard,add,on}=scope,wrap=o=>Object.fromEntries(Object.entries(Object.getOwnPropertyDescriptors(o)).map(([k,d])=>[k,typeof d.value==='function'?{...d,value:guard(d.value)}:d]))
    // The real map and land, except that listeners and additions are undone.
    const calls=new Map(),bound=(o,k)=>{const f=o[k];if(typeof f!=='function')return f;if(calls.get(k)?.f!==f)calls.set(k,{f,g:f.bind(o)});return calls.get(k).g}
    const atlas=new Proxy(map,{get:(m,k)=>k==='on'?(type,a,b)=>{const f=guard(b??a);b?m.on(type,a,f):m.on(type,f);return add(()=>b?m.off(type,a,f):m.off(type,f))}
      :k==='once'?(type,f)=>{const g=guard(f);m.once(type,g);return add(()=>m.off(type,g))}:bound(m,k)})
    const own=Object.fromEntries(OWNED.map(k=>[k,(...a)=>{
      if(k==='villages')land.villages(a[0],a[1],id)
      else land[k](typeof a[0]==='function'?guard(a[0],null):a[0],id)
      if(!held.has(k)){held.add(k);add(()=>{held.delete(k);k==='villages'?land.villages(null,[],id):land[k](null,id)})}
    }])),held=new Set(),calls2=new Map()
    own.attach=v=>{
      Object.defineProperties(v,wrap(v));v.fault=e=>fault(id,e)
      return add(land.attach(v))
    }
    const ground=new Proxy(land,{get:(l,k)=>{if(Object.hasOwn(own,k))return own[k];const f=l[k];if(typeof f!=='function')return f;if(!calls2.has(k))calls2.set(k,f.bind(l));return calls2.get(k)}})
    const mount=(el,parent=root)=>{parent.append(el);add(()=>el.remove());return el}
    let entry=null
    return {id,manifest,tier:tierOf(status,id),on,
      // Work that must be undone by hand, e.g. a loop of its own.
      cleanup:add,guard,
      map:{raw:atlas,
        year:()=>shell.year(),date:()=>dateOf(clock.now()),
        // Called when the year, the mode or the layers change.
        changed:f=>join(scope,refreshers,guard(f)),
        // Whether close-up places of these years belong on the map as it is now.
        shown:(years=manifest.years)=>shell.shown()&&(!years||shell.year()>=years[0]&&shell.year()<=years[1]),mode:()=>shell.mode(),
        // Towns, ferries and passes the atlas knows by name.
        place:name=>shell.place(name),
        jump:to=>shell.jump(to),travel:(view,done)=>shell.travel(view,done&&guard(done)),
        click:f=>join(scope,clicks,guard(f,false)),
        season:f=>join(scope,seasons,guard(f,null)),
        // While true the atlas leaves its own panel alone as the map moves.
        busy:f=>join(scope,busy,guard(f,false)),
        // A place one can enter, with a tab in the atlas panel.
        site(site){
          Object.defineProperties(site,wrap(site));join(scope,sites,site)
          return {enter:site.enter=jump=>shell.enter(site,jump),near:is=>shell.near(site,is)}
        },
        marker(m){return join(scope,markers,{...m,owner:id,open:typeof m.open==='function'?guard(m.open):()=>panels.get(id+'/'+m.open)?.show()})},
        tour(t){const off=join(scope,tours,{...t,owner:id,go:guard(t.go)});shell.tours?.();add(()=>shell.tours?.());return off}},
      land:ground,
      ui:{note:(text,ms)=>shell.note(text,ms),mount,root,
        style:css=>mount(Object.assign(document.createElement('style'),{textContent:css}),document.head),
        // Keys go to the newest mod that is active; true means it used the key.
        keys:(f,active=()=>true)=>join(scope,keys,{f:guard(f,false),active:guard(active,false)}),
        // A card at the side of the map. One is open at a time.
        panel({id:key='main',title,draw,opened}){
          const el=mount(Object.assign(document.createElement('section'),{className:'hamlet modCard',hidden:true}))
          el.setAttribute('aria-label',title);el.dataset.mod=id
          el.innerHTML='<div class="top"><h3></h3><button data-card="close" aria-label="关闭">×</button></div><div class="fill"></div>'
          el.querySelector('h3').textContent=title
          const fill=el.querySelector('.fill'),paint=guard(()=>{if(!el.hidden)draw(fill)})
          const card={title,redraw:paint,get shown(){return !el.hidden},
            show(){for(const p of panels.values())if(p!==card)p.hide();el.hidden=false;if(opened)guard(opened)();paint()},hide(){el.hidden=true}}
          on(el.querySelector('button'),'click',card.hide)
          panels.set(id+'/'+key,card);add(()=>panels.delete(id+'/'+key))
          return card
        }},
      clock:{now:clock.now,date:()=>dateOf(clock.now()),
        every:(n,f,o)=>add(clock.every(n,guard(f),o)),
        minute:f=>add(clock.every(1,guard(f))),watch:f=>add(clock.every(120,guard(f))),daily:f=>add(clock.every(1440,guard(f))),
        keep:f=>add(clock.keep(f)),advance:(n,led=id,stopped)=>clock.advance(n,led,stopped),raw:clock,
        // Lets time pass by itself: game minutes for each real second. It waits
        // while the player runs the clock somewhere else.
        play(rate){
          drive?.();drive=null
          if(!(rate>0))return
          driver='play '+id
          let frame=0,last=performance.now(),owed=0
          const step=guard(t=>{
            frame=requestAnimationFrame(step)
            const dt=Math.min(.12,(t-last)/1000);last=t
            if(t-driven<500){owed=0;return}
            owed+=dt*rate;const n=Math.min(2880,Math.floor(owed));owed-=n
            if(n)clock.advance(n,driver)
          })
          frame=requestAnimationFrame(step)
          const end=add(()=>cancelAnimationFrame(frame));drive=end;return end
        }},
      save:{
        // The usual way: a plain object that is kept without further ado.
        open(rules){
          if(entry)throw Error('一个模组只开一份存档')
          const version=rules.version??1,got=openEntry(saves,id,rules);entry=got
          const write=()=>saves.put(id,version,(rules.write??JSON.stringify)(got.state))
          if(got.from==='unread')shell.note(`「${manifest.name.zh}」的旧存档读不了，已另外保存，这次从头开始`,6000)
          let day=Math.floor(clock.now()/1440)
          add(clock.every(1440,()=>{const d=Math.floor(clock.now()/1440);if(d-day>=5||d<day){day=d;write()}},{order:1000}))
          on(window,'pagehide',write);add(()=>{if(!broken.has(id))write()})
          this.write=write
          return got.state
        },
        // For mods that decide themselves when to write.
        load:rules=>openEntry(saves,id,rules),
        put:(version,text)=>saves.put(id,version,text),
        together:run=>saves.together(run)},
      events:{
        on(name,f){const set=listeners.get(name)??new Set(),g=guard(f);listeners.set(name,set);set.add(g);return add(()=>set.delete(g))},
        emit(name,data){for(const f of [...listeners.get(id+'/'+name)??[]])f(data)}},
      services:{
        offer(value,name=id){if(name!==id&&!manifest.provides?.includes(name))throw Error('没有在 provides 里声明 '+name);if(services.has(name))throw Error(name+' 已由别的模组提供');services.set(name,value);add(()=>services.delete(name))},
        get(name){const from=name.split('/')[0];if(!manifest.requires?.includes(from)&&!manifests.some(m=>manifest.requires?.includes(m.id)&&m.provides?.includes(name)))throw Error('没有在 requires 里声明 '+name);return services.get(name)??null}},
      random:seed=>stream(seed),
      // Lets the checks in tools/ look inside.
      expose(name,value){globalThis.aevoraLand[name]=value;add(()=>{delete globalThis.aevoraLand[name]})},
    }
  }

  // One listener hands out the keys, ahead of the timeline's.
  window.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.target.matches?.('input,select,textarea')||document.querySelector('dialog[open],.popup:not([hidden])'))return
    for(const k of [...keys].reverse())if(k.active()&&k.f(e)){e.preventDefault();e.stopPropagation();return}
  },true)

  // Small signs on the map that open a panel.
  const signs=root.appendChild(Object.assign(document.createElement('div'),{id:'modSigns'})),tags=new Map()
  function drawSigns(){
    const year=shell.year(),z=map.getZoom(),c=map.getCanvas(),live=new Set()
    for(const m of markers){
      if(z<(m.minZoom??5)||year<(m.years?.[0]??-9999)||year>(m.years?.[1]??9999))continue
      const q=land.project(...land.world(m.at),m.up??0);if(!q||q[0]<10||q[0]>c.clientWidth-10||q[1]<60||q[1]>c.clientHeight-40)continue
      let el=tags.get(m)
      if(!el){el=signs.appendChild(Object.assign(document.createElement('button'),{textContent:m.text}));el.onclick=()=>m.open();tags.set(m,el)}
      live.add(m);el.style.transform=`translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) translate(-50%,-100%)`
    }
    for(const [m,el] of tags)if(!live.has(m)){el.remove();tags.delete(m)}
  }
  map.on('render',drawSigns)

  return {saves,clock,sites,tours,settle,
    begin(){settle();ready=true},
    // For the panel of switches.
    list(){const {run,why}=target();return manifests.map(m=>({...m,tier:tierOf(status,m.id),wanted:choice.on[m.id]??['核心','正式'].includes(tierOf(status,m.id)),running:running.has(m.id)&&run.includes(m.id),why:broken.has(m.id)?'出错，已停下　'+broken.get(m.id):why.get(m.id)??'',panels:[...panels].filter(([k])=>k.startsWith(m.id+'/')).map(([k,p])=>({key:k,title:p.title}))}))},
    open:key=>panels.get(key)?.show(),
    get experiments(){return choice.experiments},
    allow(on){choice.experiments=on;remember();settle()},
    turn(id,on){
      broken.delete(id);choice.on[id]=on
      // Of several that provide the same thing the one just chosen stays.
      const m=manifests.find(m=>m.id===id)
      if(on)for(const o of manifests)if(o!==m&&o.provides?.some(p=>m.provides?.includes(p)))choice.on[o.id]=false
      remember();settle()
    },
    // Asked by the atlas.
    claimed:p=>sites.some(v=>v.place===p),
    siteOf:p=>sites.find(v=>v.place===p),
    click:p=>sites.some(v=>v.click?.(p))||clicks.some(f=>f(p)),
    hover:p=>{const v=sites.find(v=>v.near?.());return v?{hit:!!v.hover?.(p)}:null},
    unhover(){for(const v of sites)v.hover?.({x:-9,y:-9})},
    refresh(){for(const v of [...sites])v.refresh?.();for(const f of [...refreshers])f();drawSigns()},
    month(){for(const f of seasons){const m=f();if(m!==null&&m!==undefined)return m}return null},
    busy:()=>busy.some(f=>f()),
    stats:()=>({running:[...running.keys()],undo:Object.fromEntries([...running].map(([k,s])=>[k,s.size])),clock:clock.size,sites:sites.length,keys:keys.length,refreshers:refreshers.length,markers:markers.length,listeners:[...listeners.values()].reduce((n,s)=>n+s.size,0)}),
  }
}
