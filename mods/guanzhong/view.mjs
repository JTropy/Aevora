// What passes between Fengxiang and the pass: one clock for both, the panel
// to send help from, and the parties themselves on the road. Rules in sim.mjs.
import {join,signUp,send,setDaily,open as openFight,advance,minute,tenth,KINDS,renew,refound,eta,resting,waiting,fighting,drilling,daysLeft,minuteOfDay,describe,goal,ahead,COST,ARMS,HOUR,DAY} from './sim.mjs'
import {road,along,lnglat,onField,whereabouts} from './road.mjs'
import {totals,calendar,order as cityOrder,RECRUIT,monthName,dateName} from '../fengxiang/api.mjs'
import {strength,RATE,PACES,createSite,CAMPS} from '../sanguan/api.mjs'
import {ACT,BRISK,STRIDE} from '../../web/land/men.mjs'
import * as C from './country.mjs'
import * as woods from './woods.mjs'
import {TREES} from '../../web/land/trees.mjs'
import {familyOf} from './family.mjs'
import {mainOf} from '../../web/land/homes.mjs'
import {pointOn as at_} from './lines.mjs'
import {CROSSINGS as OTHERS,crossingAt,whereOn} from './plain.mjs'
import {layVillage,hash} from '../../web/land/pattern.mjs'
import css from './style.mjs'
const fort=createSite()

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),num=n=>Math.round(n).toLocaleString('zh-CN')
// The clock beside a party runs as at the pass. Nights in camp go faster.
const SHORT={grain:'粮',arms:'械',men:'兵',wood:'木'}
const pad=n=>String(n).padStart(2,'0')
export const span=m=>m<90?Math.max(1,Math.round(m))+' 分钟':m<48*60?Math.round(m/60)+' 小时':(m/DAY).toFixed(1)+' 日'
const GOODS=[['grain:100','送粮 100 石'],['grain:300','送粮 300 石'],['arms:1','火油滚石'],['men:200','出兵 200 人'],['men:400','出兵 400 人'],['recruit:100','募兵 100 人']]
const price=(k,n)=>k==='recruit'?RECRUIT:k==='arms'?ARMS:COST[k](n)

export function createSupply(ctx,{city:cityLayer,war:warLayer}){
  const {raw:map}=ctx.map,{land,ui:page,on}=ctx,{note}=page,{travel}=ctx.map,host=page.root,ports={}
  const allowed=()=>ctx.map.shown()&&!land.failed(),go=to=>(to==='war'?warLayer:cityLayer).enter()
  page.style(css);land.villages(C.rows(),C.bare())
  const tagBox=page.mount(Object.assign(document.createElement('div'),{id:'trains'}))
  const ui=page.mount(Object.assign(document.createElement('section'),{id:'road',hidden:true}))
  ui.setAttribute('aria-label','随队行进')
  ui.innerHTML=`<div class="strip roadUi"><b id="roadDate"></b><div class="speed">${PACES.map(([t,about],i)=>`<button data-ride="${i}" title="${about}（${i||'空格'}）">${t}</button>`).join('')}</div><div class="way"></div><button data-ride="follow">跟随</button><button data-ride="leave">离开</button></div>`
  const boxes={}
  for(const side of ['city','war']){
    const el=boxes[side]=Object.assign(document.createElement('div'),{className:'supply'})
    el.innerHTML=`<h3>${side==='city'?'大散关':'凤翔来援'}</h3><p></p><div class="goods">${GOODS.map(([k,t])=>{const [kind,n]=k.split(':');return `<button data-supply="${k}">${t}<small>${price(kind,+n)} 贯</small></button>`}).join('')}</div>
      <div class="every"><span>每日送粮</span><div class="row">${[0,100,200].map(n=>`<button data-supply="daily:${n}">${n?n+' 石':'不送'}</button>`).join('')}</div></div>
      <div class="every guard"><span>每队护兵</span><div class="row">${[0,50,100].map(n=>`<button data-supply="escort:${n}">${n?n+' 人':'不派'}</button>`).join('')}</div></div>
      <details class="shires"><summary>各州县的粮和兵</summary><button class="sendoff" data-spot="dismiss" hidden></button><div></div></details><div class="way"></div><div class="row" style="margin-top:7px"><button data-supply="go:${side==='city'?'war':'city'}">${side==='city'?'去大散关':'回凤翔府'}</button></div>`
  }
  // A card for the village, post or river that the player has picked.
  const card=page.mount(Object.assign(document.createElement('section'),{id:'hamlet',className:'hamlet',hidden:true}))
  card.innerHTML='<div class="top"><h3></h3><button data-spot="close" aria-label="关闭">×</button></div><p></p><div class="acts"></div>'
  let picked=null,sure=0,house=null,opened=null // one farmhouse, and the one with its roof off
  let w=null,ride=null,pace=0,previous=1,frame=0,last=0,owed=0,held=0,follow=true
  const trains=()=>w?.city.pass.trains??[]
  // The rules move a party once a minute. It is drawn part of the way on.
  let within=0,tree=null // and a single tree picked by the player
  const still=c=>c.held||c.wait||!w||resting(w,c)
  const spot=c=>clamp(still(c)?c.at:ahead(w,c,within),0,reachOf(c))
  const steps=new Map() // how far each party has walked, for the swing of the legs
  // A party is on the road to the pass, or on its way in from a far county.
  const seat=(c,s)=>c.way?C.wayOf(c.way).at(s):along(s),reachOf=c=>c.way?C.wayOf(c.way).length:road().length
  const spotAt=(c,s)=>land.degrees(...seat(c,s).at),told=c=>c.rise>C.minuteNow(w)?'各村正往县里送粮':c.way?whereOn(C.wayOf(c.way),c.at):whereabouts(c.at)
  const text=(el,t)=>{if(el.textContent!==t)el.textContent=t}
  const day=c=>'第'+'一二三四五'[Math.floor(c/DAY)]+'日 '+pad(Math.floor(c%DAY/60))+':'+pad(c%60)

  function status(side){
    const {city,battle}=w,p=city.pass,men=strength(battle,'d'),food=battle.food.d/Math.max(1,men)
    if(side==='war')return drilling(w)?['演练攻关时与凤翔府不相连。换到守关一方，府城的粮和兵才会送到。']:[`官仓 ${num(totals(city).grain)} 石，厢军 ${num(city.guard)} 人，府库 ${num(city.cash)} 贯。${city.roads.s?'':'南路已断。'}`,!city.roads.s]
    if(drilling(w))return ['关上正在演练攻关，与府城不相连。送去的援助先存在关后。']
    const stock=`守军 ${num(men)} 人，存粮 ${food<.1?'已尽':food.toFixed(1)+' 日'}。`
    if(fighting(w))return [`${day(battle.tick)}，副将正在守关。${stock}${battle.open.d?'':'粮道被截。'}`,food<.5||!battle.open.d]
    if(waiting(w))return [`攻军约 ${Math.ceil(daysLeft(w))} 日后攻关。${stock}`,daysLeft(w)<=3]
    return [battle.over.text+`。攻军再来约在 ${Math.ceil(daysLeft(w))} 日后。`,battle.over.winner==='a']
  }
  function panels(){
    if(!w)return
    const {city}=w,grain=totals(city).grain
    for(const [side,el] of Object.entries(boxes)){
      if(!el.isConnected)continue
      const [t,bad]=status(side),p=el.querySelector('p');text(p,t);p.classList.toggle('bad',!!bad)
      const drill=side==='war'&&drilling(w)
      shires(el)
      for(const q of ['.goods','.every','.shires','.way'])el.querySelector(q).hidden=drill
      for(const b of el.querySelectorAll('.goods button')){
        const [k,n]=b.dataset.supply.split(':'),off=city.cash<price(k,+n)||k==='grain'&&grain<+n||k==='men'&&city.guard<+n||k==='recruit'&&city.guard>=1200||k!=='recruit'&&!city.roads.s
        if(b.disabled!==off)b.disabled=off
      }
      for(const b of el.querySelectorAll('.every button')){const [k,n]=b.dataset.supply.split(':');b.setAttribute('aria-pressed',+n===(k==='daily'?city.pass.daily:city.pass.land.escort))}
      // Rows are kept and only their words change, so that a click never falls
      // between two versions of the same button.
      const way=el.querySelector('.way'),list=trains()
      while(way.children.length>list.length)way.lastChild.remove()
      while(way.children.length<list.length)way.insertAdjacentHTML('beforeend','<button><span></span><span></span><small></small><small></small></button>')
      list.forEach((c,i)=>{
        const b=way.children[i],[a,q,d,e]=b.children;b.dataset.supply='see:'+c.id;b.className=c.held||c.wait?'late':''
        text(a,describe(c)+(c.escort?`　护兵 ${c.escort}`:''));text(q,bound(c));text(d,plight(c)??told(c)+(resting(w,c)&&!(c.rise>C.minuteNow(w))?'　夜宿':''));text(e,c.held||c.wait?'':span(eta(w,c))+'后到')
      })
    }
    hud()
  }
  // Every county at a glance, nearest first; a click opens its card.
  function shires(el){
    const box=el.querySelector('.shires'),lent=C.lent(w),here=C.leaving(w),b=box.querySelector('.sendoff')
    text(box.firstElementChild,'各州县的粮和兵'+(lent?`　在凤翔听用 ${num(lent)} 人`:''))
    b.hidden=!lent;b.disabled=!here;text(b,here?`遣各州县兵还乡　${num(here)} 人`:'各州县兵都在城外，回城后可遣')
    if(!box.open)return
    const list=[...C.TOWNS].sort((a,b)=>(a.e??0)-(b.e??0)),div=box.lastElementChild
    if(!div.children.length)div.innerHTML=list.map(p=>`<button data-spot="pick:${p.id}"><span></span><small></small></button>`).join('')
    list.forEach((p,i)=>{const [a,b]=div.children[i].children;text(a,p.name);text(b,`${num(C.stateOf(w,p.id).g)} 石　${C.levyMen(w,p.id)} 兵　${p.far?Math.max(1,Math.round(C.journey(p)))+' 日':'在关路'}`)})
  }
  on(host,'toggle',e=>{if(e.target.matches?.('.shires')&&w)shires(e.target.parentElement)},true)
  const plight=c=>c.held?'粮道被截，停在关后':c.wait?'前有伏兵，停下等候':null
  const bound=c=>c.back?'还'+C.placeOf(c.way??c.to).name:c.way?'自'+C.placeOf(c.way).name:c.hunt?'出击':c.to?'往'+C.placeOf(c.to).name:c.dir>0?'':'返回'
  const fee=n=>Math.round(n*.15)
  const least=()=>tree?16.5:picked&&C.placeOf(picked)?.town?7.6:11.2
  function placeCard(){
    card.hidden=!picked||!w||!allowed()||map.getZoom()<least()
    if(card.hidden)return
    let title,about,acts
    const {city}=w,l=city.pass.land
    if(tree){
      const t=TREES[tree.kind],gone=land.trees(tree.x,tree.y,2).length===0
      title=t.name
      about=gone?'已经砍倒，留下树桩。':`高约 ${Math.round(tree.tall)} 米。树种按气候和地势推定，不是史料记录。${t.fall?'秋天落叶。':'四季常青。'}`
      acts=gone?[]:[['axe','砍倒这棵','只此一棵']]
    }else if(/^n\d/.test(picked)){
      const n=C.NARROWS.find(n=>n.id===picked),v=woods.woodOf(w,picked),p=woods.crew(w,picked),left=woods.cover(w,picked),fire=woods.burning(w,picked),share=Math.round(left*woods.dryness(city)*100),odds=C.edge(woods.hideOf(w,n))
      title='险段山林'
      about=[fire?'林子正在燃烧。':`林木尚存 ${Math.round(left*100)}%${v.cut>.01?`，已伐 ${Math.round(v.cut*100)}%`:''}${v.ash>.01?`，烧去 ${Math.round(v.ash*100)}%`:''}。`,woods.hideOf(w,n)<woods.HIDDEN?'藏不住人，谁也不能在此设伏。':`设伏的一方以一当 ${odds.toFixed(1)}。`,v.by?`${C.placeOf(v.by).name}驻军正在伐木，白天干活。`:p?`${p.name}驻军可以动手。`:`附近村里驻 ${woods.AXES} 人以上才能动手。`].join('')
      acts=[v.by?['halt','停止伐木','']:['fell','伐木造滚木',`${woods.LOADS} 车，每车 ${woods.TIMBER} 根`,!p||fire||left<.25],['burn',sure>performance.now()?'确定放火？':'放火烧林',`约烧去 ${share}%，伤民心`,!p||fire||left<.15]]
    }else if(house){
      const f=familyOf(w,house.id,house.k),p=C.placeOf(house.id),on=opened?.id===house.id&&opened.k===house.k
      title=f.name+'家'
      about=f.burnt?`${p.name}的${f.style}，已经烧毁，人逃散了。`:`${p.name}的${f.style}，${f.people} 口人：壮年 ${f.grown}${f.old?`，老人 ${f.old}`:''}${f.young?`，孩子 ${f.young}`:''}。${f.work}。存粮约 ${f.grain<1?'不足 1':Math.round(f.grain)} 石${f.beast.length?'，'+f.beast.join('、'):''}。`
      acts=[...f.burnt?[]:[['roof',on?'盖上屋顶':'揭开屋顶看',on?'':'屋内陈设']],['pick:'+house.id,'看全村','']]
    }else if(picked==='river'){
      title='渭河渡口'
      about=l.bridge===1?'浮桥已成，车马直接过河。攻军游兵也能由此北上，还可能来烧桥。':l.bridge?`浮桥正在搭，约 ${span((l.bridge-city.tick)*120)}后可成。`:`河面约 ${C.RIVER.w} 米，靠渡船往返，粮车过河约 ${span((C.effort(C.RIVER.to,0)-C.effort(C.RIVER.from,0))/KINDS.grain.pace)}。渭河也挡住攻军游兵。`
      acts=l.bridge?[['unspan','拆去浮桥','']]:[['span','搭浮桥',C.BRIDGE+' 贯　两日',city.cash<C.BRIDGE]]
    }else if(C.placeOf(picked).far||C.placeOf(picked).town){
      const p=C.placeOf(picked),v=C.stateOf(w,picked),full=Math.floor(v.g),half=Math.floor(v.g/2),men=C.levyMen(w,picked),to=p.far?'凤翔':'大散关',rate=n=>`${n-C.eaten(p,n)} 石到　${C.freight(p,n)} 贯`
      title=p.name
      const trip=p.far?`到凤翔 ${Math.round(C.wayOf(p.id).length/1000)} 公里，粮车约走 ${C.journey(p)<1?'一':C.journey(p).toFixed(0)} 日${C.eaten(p,100)?`，每百石路上吃掉 ${C.eaten(p,100)} 石`:''}。`:`在往大散关的路上，粮和兵直接去关。`
      if(p.town){
        const {n,homes}=C.assessment(w,picked),count=C.under(p).length
        about=`${p.rank}仓存粮 ${num(full)} 石，驻兵 ${men} 人。${count?`路边归它的村子 ${count} 处。`:''}${trip}`
        acts=[['levy:.5','调一半仓粮',rate(half),half<5],['levy:1','全部调走',rate(full),full<5],['muster','调走驻兵',`${men} 人去${to}`,men<5],
          ...count?[['assess','各村摊派',`${num(n)} 石　${C.GATHER} 日后走`,n<20]]:[],['stay','到城边看','']]
      }else{
        about=`归${p.of}，${p.homes} 户。存粮 ${full} 石，民心 ${Math.round(v.m)}。${trip}`
        acts=[['levy:.5','征粮一半',rate(half),half<5||v.m<25],['levy:1','全部征走',rate(full),full<5||v.m<25],['buy','和籴一半',`${half*C.BUY+C.freight(p,half)} 贯，不伤民心`,half<5],['muster','募乡兵',`${men} 人　${men*2} 贯`,men<5||v.m<40],['stay','到村边看','']]
      }
    }else{
      const p=C.placeOf(picked),v=C.stateOf(w,picked),left=C.standing(w,picked),near=C.watchOf(p),full=Math.floor(v.g),half=Math.floor(v.g/2),guard=city.guard<50
      title=p.name
      about=[p.post?left?`官设驿站，存粮 ${full} 石。`:'驿站已烧毁。':`${p.homes} 户${left<p.homes?`，烧毁 ${p.homes-left} 户`:''}。存粮 ${full} 石，民心 ${Math.round(v.m)}。`,
        v.n?`驻厢军 ${v.n} 人${v.lie?'，正在险段设伏':''}。`:'没有驻军。',`离关 ${((road().length-p.s)/1000).toFixed(0)} 公里，望得见大路 ${(p.sees.reduce((n,[a,b])=>n+b-a+1,0)/10).toFixed(1)} 公里。`].join('')
      acts=[['levy:.5','征粮一半',`${half} 石　${fee(half)} 贯`,half<5||!p.post&&v.m<25],['levy:1','全部征走',`${full} 石　${fee(full)} 贯`,full<5||!p.post&&v.m<25],
        ['station:50','驻兵 50 人','',guard],['station:100','驻兵 100 人','',city.guard<100],
        ...v.n?[['recall','撤回驻军',''],...near?[['lurk:'+(v.lie?0:1),v.lie?'撤伏守村':'去险段设伏','']]:[]]:[],
        ...left>0?[['scorch',sure>performance.now()?'确定烧毁？':'坚壁清野','运走存粮，烧屋']]:[],['stay','到村边看','']]
      if(p.post)acts.find(a=>a[0]==='stay')[1]='到驿站看'
    }
    // Those who came from here can be let go from here as well.
    const lent=!house&&!tree&&picked!=='river'&&!/^n\d/.test(picked)?C.lent(w,picked):0
    if(lent){about+=`有 ${lent} 人在凤翔听用。`;acts.splice(-1,0,['dismiss:'+picked,'遣兵还乡',C.leaving(w,picked)?C.leaving(w,picked)+' 人':'还不在城里',!C.leaving(w,picked)])}
    text(card.querySelector('h3'),title);text(card.querySelector('p'),about)
    const html=acts.map(([k,t,d,off])=>`<button data-spot="${k}"${off?' disabled':''}>${t}${d?`<small>${d}</small>`:''}</button>`).join(''),box=card.querySelector('.acts')
    if(box.dataset.now!==html){box.dataset.now=html;box.innerHTML=html}
  }
  function choose(id){picked=id;house=null;tree=null;lift(null);sure=0;placeCard();map.triggerRepaint()}
  // Take the roof off one house, or put it back.
  function lift(to){
    for(const o of [opened,to])if(o){const h=C.houses(o.id)[o.k];land.stir(h.x,h.y,40)}
    opened=to
  }
  // The farmhouse under the pointer, if the view is close enough to tell.
  function click(q){
    if(!w||!allowed()||map.getZoom()<15.8||!land.cam)return false
    const frame=land.frame(),cam=land.cam,reach=1200/frame.metre;let best=null
    for(const p of [...C.PLACES,...C.VILLAGES]){
      if(p.post||Math.abs(p.x-cam.ux)>reach||Math.abs(p.y-cam.uy)>reach)continue
      C.houses(p.id).forEach((h,k)=>{
        const a=screenAt(h.x,h.y,1.5),b=screenAt(h.x+7/frame.metre*Math.cos(cam.bearing),h.y+7/frame.metre*Math.sin(cam.bearing),1.5);if(!a||!b)return
        const d=Math.hypot(a[0]-q.x,a[1]-q.y),r=Math.max(9,Math.hypot(b[0]-a[0],b[1]-a[1]));if(d<r&&(!best||d/r<best.d))best={d:d/r,id:p.id,k}
      })
    }
    if(!best)return clickTree(q)
    tree=null
    if(opened&&(opened.id!==best.id||opened.k!==best.k))lift(null)
    picked=best.id;house={id:best.id,k:best.k};sure=0;placeCard();map.triggerRepaint();return true
  }
  // A tree, by its bole, once the view is close enough to tell them apart.
  function clickTree(q){
    if(map.getZoom()<17.4)return false
    const cam=land.cam,m=land.frame().metre;let best=null
    for(const t of land.trees(cam.ux,cam.uy,260/m)){
      const a=land.project(t.x,t.y,0),b=land.project(t.x,t.y,t.tall);if(!a||!b)continue
      const tall=a[1]-b[1],f=clamp((a[1]-q.y)/Math.max(1,tall),0,1),d=Math.hypot(a[0]+(b[0]-a[0])*f-q.x,a[1]+(b[1]-a[1])*f-q.y),r=Math.max(8,Math.hypot(a[0]-b[0],tall)*.24)
      if(d<r&&(!best||a[1]>best.y))best={y:a[1],t}
    }
    if(!best)return false
    lift(null);house=null;tree=best.t;picked='tree';sure=0;placeCard();return true
  }
  function roof(){
    const same=opened?.id===house.id&&opened.k===house.k
    lift(same?null:{...house});placeCard()
    if(!same){const h=C.houses(house.id)[house.k],m=land.frame().metre,[v]=mainOf(h.style);travel({center:land.degrees(h.x-Math.sin(h.turn)*v/m,h.y-Math.cos(h.turn)*v/m),zoom:Math.max(21,map.getZoom()),bearing:-h.turn*180/Math.PI,pitch:['hut','cave'].includes(h.style)?42:24})}
  }
  function act(k,v){
    if(k==='roof')return roof()
    if(k==='close')return choose(null)
    if(k==='stay')return stay(picked)
    if(k==='axe'){woods.axe(w,tree.x,tree.y);land.stir(tree.x,tree.y,2);waste(true);store();placeCard();return}
    if((k==='scorch'||k==='burn')&&sure<performance.now()){sure=performance.now()+4000;placeCard();setTimeout(ctx.guard(placeCard),4100);return}
    if(k==='dismiss'){const r=C.dismiss(w,v);note(r.ok?`${num(r.n)} 人离城还乡${r.bad?'，其余因'+r.bad+'走不了':''}`:r.text);store();after('order');return}
    const name=picked,r=k==='fell'?woods.fell(w,name):k==='halt'?woods.halt(w,name):k==='burn'?woods.burn(w,name):k==='span'?C.span(w):k==='unspan'?C.unspan(w):k==='levy'?C.levy(w,name,+v):k==='buy'?C.haul(w,name,.5,true):k==='assess'?C.assess(w,name):k==='muster'?C.muster(w,name):k==='station'?C.station(w,name,+v):k==='recall'?C.recall(w,name):k==='lurk'?C.lurk(w,name,v==='1'):C.scorch(w,name)
    sure=0
    note(r.ok?r.train?`${describe(r.train)}已出发，约 ${span(eta(w,r.train))}后到`:{span:'渭河开始搭浮桥',unspan:'浮桥已拆',lurk:v==='1'?'驻军进山设伏':'驻军回村',scorch:'存粮运走，房屋点火，树木伐尽',fell:'驻军进山伐木，木料陆续运往大散关',halt:'伐木停下',burn:'山林点火'}[k]:r.text)
    store();after('order')
  }
  function hud(){
    ui.hidden=!ride;host.classList.toggle('riding',!!ride)
    placeCard()
    if(!ride)return
    const c=trains().find(c=>c.id===ride),d=calendar(w.city),m=minuteOfDay(w)
    text(ui.querySelector('#roadDate'),`${monthName(d.month)}${dateName(d.day)} ${pad(Math.floor(m/60))}:${pad(m%60)}`)
    if(c)text(ui.querySelector('.way'),`${describe(c)}　${plight(c)??told(c)}${resting(w,c)?'　夜宿':''}　${c.held||c.wait?'':span(eta(w,c))+'后到'+(c.back?'家':c.to?C.placeOf(c.to).name:c.dir>0?'关':'城')}`)
    else if(typeof ride==='string')text(ui.querySelector('.way'),C.placeOf(ride).name)
    ui.querySelector('[data-ride=follow]').hidden=!c
    for(const b of ui.querySelectorAll('[data-ride]'))b.setAttribute('aria-pressed',b.dataset.ride==='follow'?follow:b.dataset.ride===String(pace))
  }
  // News for the player, wherever the player is. Bad news slows the clock.
  function flush(){
    const news=w.events.splice(0)
    if(!news.length)return
    for(const e of news)ctx.events.emit(e.type,{text:e.text,tone:e.tone})
    const bad=news.findLast(e=>e.tone==='bad'),pick=bad??news.at(-1)
    let slow=false
    if(bad){for(const p of Object.values(ports))slow=p.slow()||slow;if(ride&&pace>=3){pace=2;slow=true}}
    note(pick.text+(slow?'，时间已放慢':''),5000)
    if(news.some(e=>['war','settled'].includes(e.type)))store()
  }
  // The city and the pass are always written together.
  function store(){if(!w)return;ctx.save.together(()=>{for(const p of Object.values(ports))p.store()})}
  function after(led){
    if(led!=='pass')ports.war.changed();if(led!=='city')ports.city.changed()
    flush();burnt();waste();panels();map.triggerRepaint()
  }

  // Burnt houses and the bridge are part of the land: tell it when they change.
  const known=new Map();let crossed=null
  function burnt(){
    const l=w.city.pass.land
    for(const id of new Set([...known.keys(),...Object.keys(l.v)])){
      const n=l.v[id]?.b.length??0
      if((known.get(id)??0)!==n){known.set(id,n);const p=C.placeOf(id);land.stir(p.x,p.y,900)}
    }
    if(crossed!==C.bridged(w)){crossed=C.bridged(w);land.ferries((crossed?[]:[[C.RIVER.from+4,(C.RIVER.from+C.RIVER.to)/2,C.RIVER.to-4].map(s=>along(s).at)]).concat(wide()))}
  }
  land.country((key,k)=>{const id=C.CELLS.get(key);if(!w||!id||!allowed())return null;return w.city.pass.land.v[id]?.b.includes(k)?'ruin':opened?.id===id&&opened.k===k?'open':null})
  // Trees that were felled or burnt, by axe, by fire or for the ladders of the
  // enemy camp. The land asks tree by tree; it is told where to look again.
  let fate=null,wasted=''
  const spent=new Map(),camp=fort.globe(CAMPS.a)
  function waste(all){
    const l=w.city.pass.land,b=w.battle,tens=v=>Math.round(v*20),marks=[...C.NARROWS.map(n=>{const v=l.wood?.[n.id];return [n.id,v?tens(v.cut)+'/'+tens(v.ash):'',n.at,woods.AREA]}),['camp',b.linked&&!b.over&&!waiting(w)?String(Math.floor(b.ladders/10)):'',camp,430]]
    const now=marks.map(m=>m[1]).join()+Object.keys(l.v).filter(id=>l.v[id].b.length||l.v[id].cut).map(id=>id+l.v[id].b.length)+(l.felled?.length??0)+allowed()
    if(now===wasted&&!all)return
    wasted=now
    const metre=fort.metre,f=woods.fateAt(w,metre,C.PLACES.filter(p=>!p.post)),need=+(marks.at(-1)[1]||0)/10
    fate=allowed()?(x,y)=>{
      // Ladders are made of what grows round the camp.
      if(need){const d=Math.hypot(x-camp[0],y-camp[1])*metre;if(d<420&&hash(Math.round(x)-5,Math.round(y)+61)<need*(1.15-d/420*.75))return 'stump'}
      return f(x,y)
    }:null
    for(const [id,s,at,r] of marks)if((spent.get(id)??'')!==s){spent.set(id,s);land.stir(...at,r/metre)}
    land.woods(fate)
  }
  // Water on the other roads: log bridges on the small, ferries on the large.
  let waters=null
  const others=()=>waters??=OTHERS.map(c=>({...c,...crossingAt(c)})),point=(c,s)=>{const {l}=c;return at_(l,s)}
  const wide=()=>others().filter(c=>c.w>=70).map(c=>[c.from+8,c.s,c.to-8].map(s=>point(c,s).at))
  const people=new Map()
  // Lanes of a village and those who walk them, invented once.
  function folkOf(p){
    if(!people.has(p.id)){
      const v=layVillage(...p.cell.slice(0,5)),runs=v.lanes.map(l=>{const r=[0];for(let i=1;i<l.length;i++)r.push(r[i-1]+Math.hypot(l[i][0]-l[i-1][0],l[i][1]-l[i-1][1]));return r})
      people.set(p.id,{v,runs,who:Array.from({length:Math.min(40,Math.ceil(p.homes*.8))},(_,i)=>({lane:i%runs.length,t:hash(i*31,p.x)*2,pace:.85+hash(i,p.y)*.4,side:(hash(i,7)-.5)*3.4,p:i*1.7}))})
    }
    return people.get(p.id)
  }
  let walked=0,going=0,onfoot=0
  const ROBE=[[.38,.43,.47],[.62,.55,.42],[.46,.36,.28],[.72,.67,.55],[.35,.42,.36]]

  // Parties on the ground, in metres of the frame.
  land.travellers((cam,frame,man)=>{
    if(!w||!allowed())return null
    const rows={cart:[],banner:[],post:[],deck:[],boat:[],fire:[]},size=clamp(cam.h/600,1,1.4),now=performance.now()/1000%3600,reach=2500+cam.h*2,{length}=road(),{at:[ox,oy]}={at:[frame.x,frame.y]},m=frame.metre
    const local=(u,v)=>[(u-ox)*m,(oy-v)*m],away=(u,v)=>Math.hypot((u-ox)*m-cam.x,(oy-v)*m-cam.y)
    const l=w.city.pass.land,R=C.RIVER,bridge=C.bridged(w),{ends}=crossing()
    const near=others().filter(c=>away(...c.at)<Math.min(reach,6000)),broad=near.filter(c=>c.w>=70)
    // The road the next party is on.
    let on=null
    const at=s=>on?on.at(s):along(s),wet=s=>on?broad.some(c=>{const [u,v]=on.at(s).at;return Math.hypot(u-c.at[0],v-c.at[1])*m<c.w/2-4}):s>R.from+6&&s<R.to-6
    const put=(kind,s,side,turn,color,scale,pose)=>{
      if(s<0||s>(on?.length??length))return
      const {at:[u,v],turn:a}=at(s);let h=land.height(u+Math.sin(a)*side/m,v+Math.cos(a)*side/m)
      if(h===null)return
      if(!on&&wet(s))h=ends[0]+(ends[1]-ends[0])*(s-R.from)/(R.to-R.from)+(bridge?1.2:.45)/Math.max(1,cam.ground)
      const [x,y]=local(u,v),px=x+Math.sin(a)*side,py=y-Math.cos(a)*side,to=turn?a+Math.PI:a
      if(pose)man(kind,px,py,h,to,color,scale,...pose,h*cam.ground);else rows[kind].push(px,py,h,to,...color,scale)
    }
    // Men standing in files round a spot in the world.
    const stand=(n,u,v,turn,coat,act=ACT.wait,wide=10,gap=1.5)=>{
      const cx=Math.cos(turn),sx=Math.sin(turn),[X,Y]=local(u,v)
      for(let i=0;i<n;i++){
        const j=i*.618%1,k=i*.382%1,a=(i%wide-(wide-1)/2)*gap+(j-.5)*gap*.5,b=-(i/wide|0)*gap+(k-.5)*gap*.5,x=X+a*sx+b*cx,y=Y-a*cx+b*sx,h=land.height(ox+x/m,oy-y/m)
        if(h===null)return
        man(i%3?'spear':'sword',x,y,h,turn+(j-.5)*.5,coat.map(c=>c*(.85+k*.3)),size*(.95+j*.1),0,0,act,now+j*9,h*cam.ground)
      }
    }
    const OURS=[.7,.24,.16],THEIRS=[.24,.33,.42],dark=night()
    for(const c of trains()){
      on=c.way?C.wayOf(c.way):null
      const s=spot(c),{at:[u,v]}=at(s),leg=steps.get(c.id)??{p:0,go:0}
      if(away(u,v)>reach)continue
      const back=c.dir<0,lane=back?-2.6:2.6,ferried=on||!bridge,afloat=ferried&&wet(s)
      const file=(n,from)=>{for(let i=0;i<n;i++){const j=i*.618%1,k=i*.382%1,v=.82+k*.34;put(j<.35?'sword':'spear',s-c.dir*(from+(i>>2)*1.45*size+j*.25),lane+(i%4-1.5)*1.05*size+(k-.5)*.2,back,[.7*v,.24*v,.16*v],size*(.95+j*.1),[leg.p+k*.9,leg.go,ACT.walk,now+j*9])}}
      let tail=4+(c.n>>2)*1.45*size
      if(c.kind==='men')file(c.n,4) // Four abreast, every man of them.
      else{
        const n=c.kind==='arms'?6:Math.ceil(c.n/10);tail=n*9.5*size+6
        for(let i=0;i<n;i++){
          put('cart',s-c.dir*(6+i*9.5*size),lane,back,[1,1,1],size)
          for(const k of [-1,1])put('folk',s-c.dir*(5+i*9.5*size-k*1.4),lane+k*1.6*size,back,i%2?[.55,.5,.4]:[.45,.5,.55],size,[leg.p+i*1.7+k,leg.go,ACT.walk,now+i])
        }
        file(c.escort??0,tail);tail+=((c.escort??0)>>2)*1.45*size
      }
      if(afloat||ferried&&wet(s-c.dir*tail))for(let d=0;d<tail;d+=13.5*size)if(wet(s-c.dir*(d+6)))put('boat',s-c.dir*(d+6),lane,back,[1,1,1],size)
      put('banner',s-c.dir*.3,lane,back,[.86,.24,.16],size);put(c.kind==='men'?'spear':'folk',s,lane,back,[.6,.22,.16],size,[leg.p,leg.go,ACT.walk,now])
    }
    on=null
    for(const c of near){
      const step=c.w<70?5.9:0,ends=[c.from-3,c.to+3].map(s=>land.height(...point(c,s).at));if(ends.includes(null))continue
      if(step)for(let s=c.from-2;s<c.to+5;s+=step){const {at:p,turn}=point(c,s),[x,y]=local(...p);if(rows.deck.length<900)rows.deck.push(x,y,ends[0]+(ends[1]-ends[0])*clamp((s-c.from)/(c.to-c.from),0,1),turn,1,1,1,1.03)}
      else for(const [s,side,t] of [[c.from+9,-11,1.3],[c.to-10,13,-1.4]]){const {at:p,turn:a}=point(c,s),[x,y]=local(...p);rows.boat.push(x+Math.sin(a)*side,y-Math.cos(a)*side,ends[s>c.s?1:0],a+t,1,1,1,1)}
    }
    // Bridges. Small streams have a log bridge, the Wei one of boats, if any.
    for(const c of C.CROSSINGS){
      const mid=along(c.s).at;if(away(...mid)>Math.min(reach,6000))continue
      const river=c===R
      if(river&&!bridge){
        for(const [s,side,t] of [[R.from+9,-11,1.3],[R.from+12,15,1.8],[R.to-10,-13,-1.4]]){const {at:[u,v],turn:a}=along(s),[x,y]=local(u,v),h=ends[s>R.s?1:0];rows.boat.push(x+Math.sin(a)*side,y-Math.cos(a)*side,h,a+t,1,1,1,1)}
        for(const s of [R.from-1,R.from+5,R.to-5,R.to+1])plank(s)
        continue
      }
      for(let s=c.from-2;s<c.to+5;s+=5.9){plank(s,c);if(river&&wet(s)&&Math.round((s-c.from)/5.9)%2){const {at:[u,v],turn:a}=along(s),[x,y]=local(u,v);rows.boat.push(x,y,ends[0]+(ends[1]-ends[0])*(s-c.from)/(c.to-c.from),a+Math.PI/2,.9,.9,.9,.8)}}
    }
    function plank(s,c=R){
      const {at:[u,v],turn:a}=along(s),[x,y]=local(u,v),e=c===R?ends:[c.from-3,c.to+3].map(q=>land.height(...along(q).at))
      if(e.includes(null))return
      rows.deck.push(x,y,e[0]+(e[1]-e[0])*clamp((s-c.from)/(c.to-c.from),0,1),a,1,1,1,1.03)
    }
    // Villages and posts: people about their day, garrisons, fires.
    for(const p of [...C.PLACES,...C.VILLAGES]){
      const far=away(p.x,p.y);if(far>reach)continue
      const v=l.v[p.id],[X,Y]=local(p.x,p.y),h=land.height(p.x,p.y);if(h===null)continue
      if(p.post&&!v?.b.length)rows.post.push(X,Y,h,p.turn,1,1,1,1)
      const list=C.houses(p.id)
      for(const f of C.fires(w,p.id))if(rows.fire.length<1500){
        const q=list[f.k],[x,y]=local(q.x,q.y),z=land.height(q.x,q.y)
        if(z!==null)for(let i=0;i<(f.age<50?7:2);i++)rows.fire.push(x,y,z,hash(f.k*13+i,p.x))
      }
      if(opened?.id===p.id&&!v?.b.includes(opened.k)){
        // The family at home, about the room.
        const f=familyOf(w,p.id,opened.k),h=f.at,[mid,,deep]=mainOf(h.style),z=land.height(h.x,h.y),[X,Y]=local(h.x,h.y),c=Math.cos(h.turn),s=Math.sin(h.turn)
        if(z!==null)[[-.2,deep/2-1.5,-1.2],[1.75,-.7,2.6],[-1.7,.8,.4],[2.9,.2,1.8]].slice(0,Math.min(4,f.people)).forEach(([u,q,a],i)=>{const t=mid+q-.35;man('folk',X+u*c-t*s,Y+u*s+t*c,z,h.turn+a,ROBE[(i*2+opened.k)%5],i===3&&f.young?.68:.96,0,0,ACT.wait,now+i*3,z*cam.ground)})
      }
      const alarm=l.bands.some(b=>b.goal===p.id&&b.state==='burn'),left=C.standing(w,p.id)
      if(!p.post&&!dark&&!alarm&&left>0&&far<900){
        const {v:plan,runs,who}=folkOf(p)
        who.slice(0,Math.ceil(who.length*left/p.homes)).forEach((q,i)=>{
          const line=plan.lanes[q.lane],r=runs[q.lane],total=r.at(-1)*m,t=(q.t*total+walked*q.pace)%(2*total),back=t>total,s=(back?2*total-t:t)/m
          let k=1;while(k<r.length-1&&r[k]<s)k++
          const a=line[k-1],b=line[k],f=(s-r[k-1])/(r[k]-r[k-1]),turn=Math.atan2(a[1]-b[1],b[0]-a[0])+(back?Math.PI:0),x=(a[0]+(b[0]-a[0])*f-ox)*m+Math.sin(turn)*q.side,y=(oy-a[1]-(b[1]-a[1])*f)*m-Math.cos(turn)*q.side,z=land.height(ox+x/m,oy-y/m)
          if(z!==null)man('folk',x,y,z,turn,ROBE[i%5],size*(.92+i%4*.03),q.p+walked*q.pace/STRIDE*6.2832,onfoot*q.pace/1.3,ACT.walk,now+i,z*cam.ground)
        })
      }
      if(v?.n&&!v.lie&&far<2500){
        // Drawn up at the edge of the village that looks to the road.
        const {at:[u,q]}=along(p.s),d=Math.hypot(p.x-u,p.y-q),k=Math.max(0,Math.min(p.post?33/m:85/m,d-20/m))/Math.max(d,1),x=p.x+(u-p.x)*k,y=p.y+(q-p.y)*k,face=Math.atan2(y-q,u-x)
        stand(v.n,x,y,face,OURS);const [a,b]=local(x,y),z=land.height(x,y);if(z!==null)rows.banner.push(a+Math.cos(face)*3,b+Math.sin(face)*3,z,face,.86,.24,.16,size)
      }
      if(v?.lie){const n=C.NARROWS.find(n=>n.id===v.lie),{at:[u,q]}=along(n.s);if(away(...n.at)<2500)stand(v.n,...n.at,Math.atan2(n.at[1]-q,u-n.at[0]),OURS,ACT.wait,20,2.4)}
    }
    for(const n of C.NARROWS){
      const v=l.wood?.[n.id];if(!v||away(...n.at)>4500)continue
      if(woods.burning(w,n.id)){const t=(C.minuteNow(w)-v.fire)/woods.BLAZE;for(let i=0;i<150&&rows.fire.length<1500;i++){const a=i*2.4,q=woods.AREA*Math.sqrt((i+.5)/150),x=n.at[0]+Math.cos(a)*q/m,y=n.at[1]+Math.sin(a)*q/m;if(Math.abs(q/woods.AREA-t)>.3)continue;const z=land.height(x,y),[X,Y]=local(x,y);if(z!==null)rows.fire.push(X,Y,z,hash(i*13,n.at[0]))}}
      // Men with axes, scattered over the slope.
      if(v.by&&!dark&&away(...n.at)<2500)for(let i=0;i<Math.min(60,l.v[v.by]?.n??0);i++){const a=i*2.4,q=14+13*Math.sqrt(i),x=n.at[0]+Math.cos(a)*q/m,y=n.at[1]+Math.sin(a)*q/m,z=land.height(x,y),[X,Y]=local(x,y);if(z!==null)man('folk',X,Y,z,a*3,ROBE[i%5],size,now*2+i,0,i%3?ACT.strike:ACT.wait,now+i,z*cam.ground)}
    }
    // Raiders are drawn only where someone has seen them, or where they burn.
    for(const b of l.bands){
      if(!b.seen&&b.state!=='burn')continue
      const {at,turn}=along(b.at),n=C.NARROWS.find(n=>n.id===b.goal),p=b.state==='burn'?C.placeOf(b.goal):null,to=b.state==='lie'?n.at:p?[p.x,p.y]:at
      if(away(...to)>2500)continue
      if(b.state==='lie')stand(b.n,...to,Math.atan2(to[1]-at[1],at[0]-to[0]),THEIRS,ACT.wait,20,2.4)
      else if(p){const all=C.houses(p.id),done=l.v[p.id]?.b.length??0;for(let i=0;i<6;i++){const q=all[Math.min(all.length-1,done+i)];stand(b.n/6|0,q.x-18,q.y+20,i*1.1,THEIRS,ACT.wait,5,2.2)}}
      else stand(b.n,...to,turn+(b.state==='back'?0:Math.PI),THEIRS,ACT.wait,4,1.5)
    }
    return rows
  })
  let ends=null
  function crossing(){
    // The banks give the water its level. Coarse sheets come before fine ones.
    const e=[C.RIVER.from,C.RIVER.to].map(s=>land.height(...along(s).at)??0);ends=e;return {ends}
  }
  const night=()=>{const m=minuteOfDay(w);return m<330||m>=1170}
  // Flags over the parties, and the road itself while anyone is on it.
  const tags=new Map()
  let line=false,lined='',drawn=null
  function screen(party,s){
    const {at:[u,v]}=seat(party,s),cam=land.cam,frame=land.frame(),c=map.getCanvas(),h=cam&&frame?land.height(u,v):null
    if(h!==null){
      const x=(u-frame.x)*frame.metre,y=(frame.y-v)*frame.metre,z=h*cam.ground+8,m=cam.matrix,q=m[3]*x+m[7]*y+m[11]*z+m[15]
      return q<=0?null:[((m[0]*x+m[4]*y+m[8]*z+m[12])/q*.5+.5)*c.clientWidth,(.5-(m[1]*x+m[5]*y+m[9]*z+m[13])/q*.5)*c.clientHeight]
    }
    const p=map.project(land.degrees(u,v));return [p.x,p.y]
  }
  // The same for any place on the land, a little above it.
  function screenAt(u,v,up){
    const cam=land.cam,frame=land.frame(),c=map.getCanvas(),h=cam&&frame?land.height(u,v):null
    if(h===null){const p=map.project(land.degrees(u,v));return [p.x,p.y]}
    const x=(u-frame.x)*frame.metre,y=(frame.y-v)*frame.metre,z=h*cam.ground+up,m=cam.matrix,q=m[3]*x+m[7]*y+m[11]*z+m[15]
    return q<=0?null:[((m[0]*x+m[4]*y+m[8]*z+m[12])/q*.5+.5)*c.clientWidth,(.5-(m[1]*x+m[5]*y+m[9]*z+m[13])/q*.5)*c.clientHeight]
  }
  const spots=new Map()
  function drawPlaces(on,zoom,W,H,placed){
    const l=w?.city.pass.land,want=[]
    if(on&&zoom>10.2){
      const list=zoom<=11.6?[]:C.PLACES.map(p=>{const v=l.v[p.id],burnt=v?.b.length;return {id:p.id,x:p.x,y:p.y,up:p.post?16:12,weight:(v?.n?50:0)+(burnt?30:0)+(p.post?20:0)+p.homes/10+(picked===p.id?99:0),text:p.name+(v?.n?`　驻 ${v.n}`:'')+(burnt?burnt>=p.homes?'　已毁':`　毁 ${burnt}`:''),tone:burnt?'burnt':v?.n?'held':p.post?'post':''}})
      const cam=land.cam,frame=land.frame(),wide=cam&&frame?(cam.h*1.6+800)/frame.metre*(1+cam.pitch*2):0,here=p=>Math.abs(p.x-cam.ux)<wide&&Math.abs(p.y-cam.uy)<wide
      if(wide){
        for(const p of C.TOWNS)if(here(p)){const v=l.v[p.id];list.push({id:p.id,x:p.x,y:p.y,up:30,weight:45+(picked===p.id?99:0),text:`${p.rank}仓 ${num(v?.g??p.store)} 石`,tone:'post'})}
        if(zoom>12.2)for(const p of C.VILLAGES)if(here(p)){const v=l.v[p.id];list.push({id:p.id,x:p.x,y:p.y,up:12,weight:p.homes/10+(picked===p.id?99:0),text:p.name,tone:v&&v.m<25?'burnt':''})}
      }
      const {at}=along(C.RIVER.s);if(zoom>11.6)list.push({id:'river',x:at[0],y:at[1],up:5,weight:60,text:l.bridge===1?'渭河浮桥':'渭河渡',tone:'water'})
      if(zoom>11.6)for(const n of C.NARROWS)list.push({id:n.id,x:n.at[0],y:n.at[1],up:20,weight:40+(picked===n.id?99:0),text:woods.burning(w,n.id)?'山林起火':l.wood?.[n.id]?.by?'伐木':woods.hideOf(w,n)<woods.HIDDEN?'险段　无林':'险段',tone:woods.burning(w,n.id)?'burnt':'narrow'})
      for(const b of l.bands)if(b.seen||b.state==='burn'){const v=b.state==='burn'&&C.placeOf(b.goal),{at}=v?{at:[v.x-40,v.y+60]}:along(b.at);list.push({id:'b'+b.id,x:at[0],y:at[1],up:14,weight:90,text:`游兵 ${b.n}`,tone:'foe'})}
      for(const p of list.sort((a,b)=>b.weight-a.weight)){
        if(p.id!==picked&&zoom<12.6&&p.weight<4&&want.length>10)continue
        const q=screenAt(p.x,p.y,p.up)
        // What matters makes room for itself; plain names give way.
        if(q&&p.weight>=50)for(let i=0;i<4&&placed.some(o=>Math.abs(o[0]-q[0])<100&&Math.abs(o[1]-q[1])<25);i++)q[1]-=27
        if(!q||q[0]<30||q[1]<75||q[0]>W-30||q[1]>H-60||placed.some(o=>Math.abs(o[0]-q[0])<(p.weight<20?92:84)&&Math.abs(o[1]-q[1])<25))continue
        placed.push(q);want.push({...p,q})
      }
    }
    for(const [id,el] of spots)if(!want.some(p=>p.id===id)){el.remove();spots.delete(id)}
    for(const p of want){
      let el=spots.get(p.id)
      if(!el){const plain=/^b\d/.test(p.id);el=tagBox.appendChild(document.createElement(plain?'span':'button'));if(!plain)el.dataset.spot='pick:'+p.id;spots.set(p.id,el)}
      text(el,p.text);el.className='place '+p.tone+(picked===p.id?' on':'')
      el.style.transform=`translate(${p.q[0].toFixed(1)}px,${p.q[1].toFixed(1)}px) translate(-50%,-100%)`
    }
  }
  function draw(){
    const zoom=map.getZoom(),on=!!w&&allowed()&&zoom>7.6,W=map.getCanvas().clientWidth,H=map.getCanvas().clientHeight,list=on?trains():[],placed=[]
    for(const [id,el] of tags)if(!list.some(c=>c.id===id)){el.remove();tags.delete(id)}
    for(const c of list){
      let el=tags.get(c.id)
      if(!el){el=tagBox.appendChild(document.createElement('button'));el.dataset.supply='see:'+c.id;tags.set(c.id,el)}
      const q=screen(c,spot(c))
      el.hidden=!q||q[0]<10||q[1]<70||q[0]>W-10||q[1]>H-40
      if(el.hidden)continue
      while(placed.some(o=>Math.abs(o[0]-q[0])<118&&Math.abs(o[1]-q[1])<27))q[1]-=28
      placed.push(q)
      text(el,SHORT[c.kind]+'　'+(c.kind==='arms'?'火油滚石':describe(c).replace(/^\S+ /,'')));el.className=(c.dir<0?'back':'')+(ride===c.id?' on':'')
      el.setAttribute('aria-label',describe(c)+'　'+told(c))
      el.style.transform=`translate(${q[0].toFixed(1)}px,${(q[1]-9).toFixed(1)}px) translate(-50%,-100%)`
    }
    drawPlaces(on,zoom,W,H,placed)
    if(picked){const gone=!on||zoom<least();if(card.hidden!==gone)placeCard()}
    const ways=[...new Set(list.map(c=>c.way??''))].sort().join()
    const want=list.length&&zoom<13.4?'visible':'none'
    if(want!==lined||line&&want==='visible'&&ways!==drawn){
      if(!line){
        if(want==='none')return
        line=true
        map.addSource('supply',{type:'geojson',data:{type:'FeatureCollection',features:[]}})
        map.addLayer({id:'supply',type:'line',source:'supply',minzoom:7.6,layout:{'line-join':'round','line-cap':'round'},paint:{'line-color':'#ffd98c','line-opacity':.8,'line-width':['interpolate',['linear'],['zoom'],8,1.6,13,3.2],'line-dasharray':[1.6,1.7]}},'standing')
      }
      if(ways!==drawn){
        drawn=ways
        map.getSource('supply').setData({type:'FeatureCollection',features:ways.split(',').map(id=>({type:'Feature',properties:{},geometry:{type:'LineString',coordinates:id?C.wayOf(id).points.map(p=>land.degrees(...p)):Array.from({length:501},(_,i)=>lnglat(road().length*i/500))}}))})
      }
      lined=want;map.setLayoutProperty('supply','visibility',want)
    }
  }
  map.on('render',()=>{
    const now=performance.now(),dt=clamp((now-(draw.last??now))/1000,0,.1);draw.last=now
    let moving=false
    if(going){walked+=dt*Math.min(BRISK,going);onfoot=Math.min(1,onfoot+dt*5)}else onfoot=Math.max(0,onfoot-dt*5)
    moving=going||onfoot>0
    for(const c of trains()){
      const s=spot(c),l=steps.get(c.id)??{s,p:0,go:0},d=Math.min(400,Math.abs(s-l.s));l.s=s
      if(d>0){l.p=(l.p+Math.min(d,dt*BRISK*1.1)/STRIDE*6.2832)%6.2832;l.at=now}
      l.go=clamp(l.go+(now-(l.at??0)<200?dt*5:-dt*5),0,.92);moving||=l.go>0;steps.set(c.id,l)
    }
    for(const id of steps.keys())if(!trains().some(c=>c.id===id))steps.delete(id)
    draw()
    if(moving&&map.getZoom()>9)map.triggerRepaint()
  })

  // Riding with a party: the same clock, run from the roadside.
  function loop(now){
    if(!ride)return
    frame=requestAnimationFrame(loop)
    const dt=clamp((now-last)/1000,0,.12);last=now
    const c=trains().find(c=>c.id===ride)
    if(!c&&typeof ride!=='string'){leave(true);return}
    going=pace?RATE[pace]:0
    if(pace&&!map.isEasing?.()){
      owed+=dt*RATE[pace]/60*(c&&resting(w,c)&&pace>2?8:1)
      const n=Math.floor(owed),hour=minuteOfDay(w)/HOUR|0
      owed-=n
      for(let i=0;i<n;i++){minute(w,'road');if(w.events.some(e=>e.tone==='bad'))break}
      within=owed
      if(n){after('road');if((minuteOfDay(w)/HOUR|0)!==hour)store()}
    }
    if(c&&follow&&now>held&&!landing){
      const to=spotAt(c,clamp(spot(c)-c.dir*12,0,reachOf(c))),at=map.getCenter()
      if(Math.hypot(to[0]-at.lng,to[1]-at.lat)>2e-6)map.jumpTo({center:to})
    }
  }
  let landing=false
  function see(id){
    const c=trains().find(c=>c.id===id)
    if(!c)return
    const {length}=road(),[x]=onField(c.at),{turn}=seat(c,c.at),here=spotAt(c,c.at),bearing=map.getZoom()>12?map.getBearing():Math.round((90-turn*180/Math.PI)/15)*15+35
    // Beside the city or the fort their own clock is the one that runs.
    if(c.at<2600||!c.way&&c.at>length-3000&&x<1100){leave();travel({center:here,zoom:15.4,bearing});return}
    ride=id;follow=true;landing=true;pace=0;owed=within
    travel({center:here,zoom:19,bearing},()=>{if(ride===id){landing=false;pace=1;previous=1;panels()}})
    cancelAnimationFrame(frame);last=performance.now();frame=requestAnimationFrame(loop);panels();map.triggerRepaint()
  }
  // Stand by a village. The clock runs from here as it does beside a party.
  function stay(id){
    const p=C.placeOf(id),{turn}=p.far?C.wayOf(id).at(C.wayOf(id).length-60):along(p.s)
    ride=id;follow=false;landing=true;pace=0;owed=within
    travel({center:land.degrees(p.x,p.y),zoom:p.town?16.4:18,bearing:Math.round((90-turn*180/Math.PI)/15)*15+35},()=>{if(ride===id){landing=false;pace=1;previous=1;panels()}})
    cancelAnimationFrame(frame);last=performance.now();frame=requestAnimationFrame(loop);panels();map.triggerRepaint()
  }
  function leave(arrived){
    if(!ride)return
    ride=null;pace=0;going=0;cancelAnimationFrame(frame);store();panels();map.triggerRepaint()
    if(arrived)flush()
  }
  const setPace=v=>{if(v)previous=v;pace=v;hud()}
  map.on('dragstart',()=>{if(ride&&!landing){follow=false;hud()}})
  on(map.getCanvas(),'wheel',()=>{held=performance.now()+450},{passive:true})
  on(document,'click',e=>{
    const r=e.target.closest('[data-ride]')
    if(r){
      if(e.detail)r.blur()
      const v=r.dataset.ride
      if(v==='leave')leave();else if(v==='follow'){follow=!follow;hud()}else setPace(+v)
      return
    }
    const q=e.target.closest('[data-spot]')
    if(q&&w){if(e.detail)q.blur();const [k,v]=q.dataset.spot.split(':');k==='pick'?choose(picked===v&&!house?null:v):act(k,v);return}
    const b=e.target.closest('[data-supply]')
    if(!b||!w)return
    if(e.detail)b.blur()
    const [k,v]=b.dataset.supply.split(':'),n=+v
    if(k==='see')return see(n)
    if(k==='go')return go(v)
    if(k==='daily')setDaily(w,n)
    else if(k==='escort')C.setEscort(w,n)
    else{
      const r=k==='recruit'?cityOrder(w.city,{type:'recruit'}):send(w,k,n)
      note(r.ok?k==='recruit'?'已募得厢军':`${describe(r.train)}已出发，约 ${span(eta(w,r.train))}后到`:r.text)
    }
    store();after('order')
  })
  page.keys(e=>{
    if((e.code==='Space'||e.key==='Enter')&&e.target.closest?.('button'))return false
    if(e.code==='Space')setPace(pace?0:previous)
    else if(/^[0-4]$/.test(e.key))setPace(+e.key)
    else if(e.key==='Escape')opened?(lift(null),placeCard()):picked?choose(null):leave()
    else return false
    return true
  },()=>!!ride)
  on(window,'pagehide',()=>{if(ride)store()})

  const self={box:side=>boxes[side],panels,store,leave,riding:()=>!!ride,stay,choose,click,family:(id,k)=>familyOf(w,id,k),country:C,state:()=>w,place:lnglat,
    refresh(){if(ride&&!allowed())leave();if(w){for(const id of known.keys()){const p=C.placeOf(id);land.stir(p.x,p.y,900)}waste(true);placeCard()}map.triggerRepaint()},
    month:()=>w?woods.month(w.city):null,campAt:()=>land.degrees(...camp),
    fighting:()=>!!w&&fighting(w),waiting:()=>!!w&&waiting(w),
    // Two hours of the city, and all that happens on the road and at the pass.
    // True when something happened that the player should see at once.
    cityTick(){within=0;advance(w,120-w.city.pass.min,'city');return w.events.some(e=>e.tone==='bad')},
    tenth(){return tenth(w)},within(f){within=clamp(f,0,1)},
    after,
    begin(){openFight(w);after('pass')},
    renew(player,seed){const b=renew(w,player,seed);after('pass');return b},
    refound(city){refound(w,city)},
    chip(){
      if(!w||drilling(w))return null
      if(fighting(w))return ['交战',true]
      return waiting(w)?[Math.ceil(daysLeft(w))+' 日后',daysLeft(w)<=3]:[w.battle.over.winner==='d'?'已守住':'失守',w.battle.over.winner==='a']
    }}
  // Tie the two places together, and let go of them again.
  ctx.cleanup(()=>{cancelAnimationFrame(frame);if(ride)leave();store();w=null;host.classList.remove('riding');cityLayer.link(null);warLayer.link(null)})
  ports.city=cityLayer.link(self);ports.war=warLayer.link(self)
  w=join(ports.city.get(),ports.war.get())
  ctx.cleanup(signUp(w,ctx.clock.raw,{city:false}))
  ctx.map.click(click);ctx.map.changed(self.refresh);ctx.map.busy(()=>!!ride)
  // The season follows the city's own calendar while its year is on the map.
  ctx.map.season(()=>ctx.map.shown()?woods.month(w.city):null)
  after('order')
  return self
}
