// The country along the road: villages, relay posts, the river, and the enemy's
// raiders in the hills. No DOM or drawing. The land itself is surveyed once by
// tools/valley.mjs; the save keeps only what has changed on it. Village names,
// stocks and raiders are invented.
import valley from './data/valley.json' with {type:'json'}
import {hash,layVillage} from '../../web/land/pattern.mjs'
import {note,TICKS} from '../fengxiang/api.mjs'
import {FAR,TOWNS,VILLAGES,under,wayOf} from './plain.mjs'
import {hideOf,HIDDEN,woodsMove,woodsDay,burning} from './woods.mjs'
export {TOWNS,VILLAGES,under,wayOf}

export const {crossings:CROSSINGS,narrows:NARROWS}=valley
export const RIVER=CROSSINGS.reduce((a,b)=>b.w>a.w?b:a)
export const PLACES=[...valley.villages.map(v=>({...v,post:false,x:v.cell[2],y:v.cell[3]})),...valley.posts.map(p=>({...p,post:true,homes:1,x:p.at[0],y:p.at[1]}))].sort((a,b)=>a.s-b.s)
const byId=new Map([...PLACES,...FAR].map(p=>[p.id,p]))
export const placeOf=id=>byId.get(id)
export const CELLS=new Map([...valley.villages,...VILLAGES].map(v=>[v.cell[0]+','+v.cell[1],v.id]))
export const rows=()=>[...valley.villages,...VILLAGES].map(v=>v.cell),bare=()=>valley.bare
const plans=new Map()
// The houses of a village as they stand on the map, in the order they burn.
export function houses(id){
  if(!plans.has(id)){
    const p=byId.get(id)
    if(p.post)plans.set(id,[{x:p.x,y:p.y,turn:p.turn}])
    else{const gone=new Set(p.cell[5]);plans.set(id,layVillage(...p.cell.slice(0,5)).houses.filter((_,k)=>!gone.has(k)))}
  }
  return plans.get(id)
}

// Going. Effort is the length of level road that would take as long. Hills and
// fords cost more; at the Wei a party is ferried over unless there is a bridge.
export const FERRY=2100
const table=[[],[]],marks=[]
{
  const cuts=new Set([0,valley.length+200]);for(let s=0;s<=valley.length;s+=100)cuts.add(s)
  for(const c of CROSSINGS){cuts.add(c.from);cuts.add(c.to)}
  marks.push(...[...cuts].sort((a,b)=>a-b))
  for(const bridge of [0,1]){
    let e=0
    marks.forEach((s,i)=>{
      if(i){
        const a=marks[i-1],m=(a+s)/2,g=(valley.grade[Math.min(valley.grade.length-1,Math.round(m/100))]??0)/1000,c=CROSSINGS.find(c=>m>c.from&&m<c.to)
        e+=(s-a)*(1+Math.min(.7,(g/.14)**2))*(c===RIVER?bridge?1.3:FERRY/(c.to-c.from):c?1.8:1)
      }
      table[bridge].push(e)
    })
  }
}
const lerp=(xs,ys,x)=>{let a=0,b=xs.length-1;if(x<=xs[0])return ys[0];if(x>=xs[b])return ys[b];while(b-a>1){const m=a+b>>1;if(xs[m]<=x)a=m;else b=m}return ys[a]+(ys[b]-ys[a])*(x-xs[a])/(xs[b]-xs[a])}
export const effort=(s,bridge)=>lerp(marks,table[+!!bridge],s)
export const reach=(e,bridge)=>lerp(table[+!!bridge],marks,e)
export const bridged=w=>w.city.pass.land.bridge===1
export const crossing=s=>CROSSINGS.find(c=>s>c.from&&s<c.to)

export const HOLD=4,GARRISON=200,BAND=120,BRIDGE=200,LEAST=20
export const POST=120
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export const fresh=()=>({v:{},bands:[],bridge:0,escort:0,next:1,fallen:0})
const stock=p=>p.town?p.store:p.post?POST:p.homes*HOLD
// What a place is like now. Untouched places are not in the save.
export const stateOf=(w,id)=>w.city.pass.land.v[id]??{g:stock(byId.get(id)),m:70,n:0,b:[]}
const touch=(w,id)=>w.city.pass.land.v[id]??=stateOf(w,id)
export const stationed=touch
export const minuteNow=w=>w.city.tick*120+w.city.pass.min
export const standing=(w,id)=>byId.get(id).homes-stateOf(w,id).b.length
export const watchOf=p=>NARROWS.reduce((a,n)=>Math.abs(n.s-p.s)<=3500&&(!a||Math.abs(n.s-p.s)<Math.abs(a.s-p.s))?n:a,null)
export const sees=(p,s)=>{const k=Math.floor(s/100);return Math.abs(p.s-s)<150||p.sees.some(([a,b])=>k>=a&&k<=b)}
const tell=(w,type,text,tone,at)=>{w.events.push({type,text,tone,at});note(w.city,text,null,tone)}

const no=text=>({ok:false,text})
const cut=w=>w.city.pass.shut>w.city.tick
function push(w,c){const t={id:w.city.pass.next++,cost:0,...c};w.city.pass.trains.push(t);return t}
export function levy(w,id,share){
  if(byId.get(id)?.far||byId.get(id)?.town)return haul(w,id,share)
  const p=byId.get(id),v=stateOf(w,id),n=Math.floor(v.g*share),cost=Math.round(n*.15)
  if(!p||!(share>0&&share<=1))return no('不明白要征什么')
  if(cut(w))return no('南路断绝，粮运不出去')
  if(n<5)return no(p.name+'已无余粮')
  if(!p.post&&v.m<25)return no(p.name+'的人躲进山里，不肯交粮')
  if(w.city.cash<cost)return no('府库不足 '+cost+' 贯')
  const t=touch(w,id);t.g-=n;if(!p.post)t.m=clamp(t.m-(share>.6?45:18),0,100);w.city.cash-=cost
  const c=push(w,{kind:'grain',n,cost,at:p.s,dir:1})
  note(w.city,`${p.name}征粮 ${n} 石，运往大散关`)
  return {ok:true,train:c}
}
// From beyond the road to the pass everything comes to Fengxiang first. Oxen
// and carters eat on the way, so far grain arrives smaller than it left.
export const PACE=43*600 // metres of level road an ox cart makes in a day
export const EAT=.02,BUY=1,GATHER=2,BARRACKS=2000
export const journey=p=>p.far?wayOf(p.id).length*wayOf(p.id).weight/PACE:0
export const eaten=(p,n)=>Math.round(n*Math.min(.6,EAT*journey(p)))
export const freight=(p,n)=>Math.round(n*(p.far?.02+.03*journey(p):.15))
const shut=(w,p)=>p.far?w.city.roads[p.gate]?null:(p.gate==='e'?'东':'西')+'路粮道已断':cut(w)?'南路断绝':null
const depart=(w,p,c)=>push(w,p.far?{...c,at:wayOf(p.id).length,dir:-1,way:p.id}:{...c,at:p.s,dir:1})
export function haul(w,id,share,buy=false){
  const p=byId.get(id),v=stateOf(w,id),n=Math.floor(v.g*share),bad=shut(w,p),cost=freight(p,n)+(buy?n*BUY:0)
  if(!(share>0&&share<=1))return no('不明白要征什么')
  if(bad)return no(bad)
  if(n<5)return no(p.name+'已无余粮')
  if(!p.town&&!buy&&v.m<25)return no(p.name+'的人躲开差役，不肯交粮')
  if(w.city.cash<cost)return no('府库不足 '+cost+' 贯')
  const t=touch(w,id),lost=eaten(p,n);t.g-=n;w.city.cash-=cost
  if(!p.town&&!buy)t.m=clamp(t.m-(share>.6?45:18),0,100)
  const c=depart(w,p,{kind:'grain',n:n-lost,cost})
  note(w.city,`${p.name}${p.town?'开仓调':buy?'和籴':'征'}粮 ${n} 石，运往${p.far?'凤翔':'大散关'}`)
  return {ok:true,train:c,lost}
}
// What a whole county would give if every village sent a quarter of its store.
export function assessment(w,id){
  let n=0,homes=0
  for(const p of under(byId.get(id))){const v=stateOf(w,p.id);if(v.m>=25){n+=Math.floor(v.g*.25);homes+=p.homes}}
  return {n,homes}
}
export function assess(w,id){
  const p=byId.get(id),bad=shut(w,p),{n}=assessment(w,id),cost=freight(p,n)
  if(!p.town)return no('只有县城能摊派')
  if(bad)return no(bad)
  if(n<20)return no(p.name+'各村已无粮可派')
  if(w.city.cash<cost)return no('府库不足 '+cost+' 贯')
  for(const q of under(p)){const v=stateOf(w,q.id);if(v.m<25)continue;const k=Math.floor(v.g*.25);if(!k)continue;const t=touch(w,q.id);t.g-=k;t.m=clamp(t.m-10,0,100)}
  w.city.cash-=cost
  const c=depart(w,p,{kind:'grain',n:n-eaten(p,n),cost,rise:minuteNow(w)+GATHER*1440})
  note(w.city,`${p.name}向各村摊派粮 ${n} 石，${GATHER} 日后起运`)
  return {ok:true,train:c}
}
// Men: a town's militia, or lads taken on in the villages.
export const levyMen=(w,id)=>{const p=byId.get(id),v=stateOf(w,id);return p.town?Math.floor(v.k??p.militia):Math.max(0,Math.floor(p.homes*.5)-Math.ceil(v.r??0))}
export function muster(w,id){
  const p=byId.get(id),{city}=w,n=levyMen(w,id),bad=shut(w,p),cost=Math.round(n*(p.town?.5:2))
  if(bad)return no(bad)
  if(n<5)return no(p.name+'已抽不出人')
  if(!p.town&&stateOf(w,id).m<40)return no(p.name+'民心不附，无人应募')
  if(p.far&&city.guard+city.pass.trains.reduce((k,c)=>k+(c.kind==='men'&&c.dir<0?c.n:0),0)+n>BARRACKS)return no('府城营房已满，住不下更多兵')
  if(city.cash<cost)return no('府库不足 '+cost+' 贯')
  const t=touch(w,id),l=city.pass.land;city.cash-=cost
  l.guests??={};l.guests[id]=(l.guests[id]??0)+n;if(l.pool!==undefined)l.pool+=n
  if(p.town)t.k=0;else{t.r=(t.r??0)+n;t.m=clamp(t.m-15,0,100)}
  const c=depart(w,p,{kind:'men',n,cost:0})
  note(city,`${p.name}${p.town?'调驻兵':'募乡兵'} ${n} 人，开往${p.far?'凤翔':'大散关'}`)
  return {ok:true,train:c}
}
// Men of the counties serve among the city's own until they are sent home. The
// city pays and feeds them meanwhile. guests holds how many each place has lent.
export function serving(w){
  const {city,battle}=w,p=city.pass
  return city.guard+p.depot.men+Object.values(p.land.v).reduce((n,v)=>n+v.n,0)+p.trains.reduce((n,c)=>n+(c.back?0:c.kind==='men'?c.n:c.escort??0),0)+(battle.settled?0:battle.units.reduce((n,u)=>n+(u.city&&u.state!=='gone'?u.men:0),0))
}
// Nobody counts whose men fell or ran: every place bears its share.
function reckon(w){
  const l=w.city.pass.land,now=serving(w)
  if(l.guests&&now<l.pool)for(const id in l.guests)if((l.guests[id]*=now/l.pool)<1)delete l.guests[id]
  l.pool=now
}
// A save from before this was kept: what the places lack is what they have lent.
export function recollect(w){
  const l=w.city.pass.land;if(l.guests)return
  l.guests={}
  for(const [id,v] of Object.entries(l.v)){const n=v.k!==undefined?Math.round(byId.get(id).militia-v.k):Math.round(v.r??0);if(n>0)l.guests[id]=n}
  const all=lent(w),most=Math.max(0,serving(w)-800)
  if(all>most)for(const id in l.guests)if((l.guests[id]*=most/all)<1)delete l.guests[id]
}
export const lent=(w,id)=>{const g=w.city.pass.land.guests??{};return id?Math.floor(g[id]??0):Object.values(g).reduce((n,k)=>n+Math.floor(k),0)}
// How many could leave now: only those who are in the city.
export const leaving=(w,id)=>Math.min(lent(w,id),Math.floor(w.city.guard))
export function dismiss(w,id){
  const {city}=w,l=city.pass.land;let n=0,bad=null,train=null
  if(!lent(w,id))return no('没有'+(id?placeOf(id).name:'各州县')+'来的兵')
  if(city.guard<1)return no('他们还不在城里，等回到凤翔再遣')
  const ids=id?[id]:Object.keys(l.guests).sort((a,b)=>journey(byId.get(a))-journey(byId.get(b)))
  for(const q of ids){
    const p=byId.get(q),k=leaving(w,q),stop=p.far?shut(w,p):cut(w)||!city.roads.s?'南路断绝':null
    if(k<1)continue
    if(stop){bad=stop;continue}
    city.guard-=k;if(l.pool!==undefined)l.pool-=k
    if((l.guests[q]-=k)<1)delete l.guests[q]
    train=push(w,{kind:'men',n:k,at:0,dir:1,back:true,...p.far?{way:q}:{to:q}});n+=k
  }
  if(!n)return no(bad)
  note(city,`${id?byId.get(id).name:'各州县'}的兵 ${n} 人离城还乡`)
  return {ok:true,n,train,bad}
}
// Home again: a town has its militia back, a village its hands.
export function homed(w,c){
  const id=c.way??c.to,p=byId.get(id),t=touch(w,id)
  if(p.town){if(t.k!==undefined)t.k=Math.min(p.militia,t.k+c.n)}
  else{t.r=Math.max(0,(t.r??0)-c.n);if(t.m<70)t.m=Math.min(70,t.m+15*Math.min(1,c.n/Math.max(1,p.homes*.5)))}
  note(w.city,`${p.name}的兵 ${c.n} 人到家`,null,'good')
}
export function station(w,id,n){
  const p=byId.get(id),{city}=w,due=stateOf(w,id).n+city.pass.trains.reduce((k,c)=>k+(c.to===id&&!c.back?c.n:0),0)
  if(!p||!(n>0))return no('不明白要派多少人')
  if(cut(w)||!city.roads.s)return no('南路不通')
  if(city.guard<n)return no('城中厢军不足 '+n+' 人')
  if(due+n>GARRISON)return no(p.name+`至多驻 ${GARRISON} 人`)
  city.guard-=n
  const c=push(w,{kind:'men',n,at:0,dir:1,to:id})
  note(city,`厢军 ${n} 人出南门，往${p.name}驻守`)
  return {ok:true,train:c}
}
export function recall(w,id){
  const v=stateOf(w,id),p=byId.get(id)
  if(!v.n)return no(p.name+'没有驻军')
  const c=push(w,{kind:'men',n:v.n,at:p.s,dir:-1});Object.assign(touch(w,id),{n:0,lie:undefined})
  return {ok:true,train:c}
}
export function lurk(w,id,on){
  const p=byId.get(id),n=watchOf(p),v=stateOf(w,id)
  if(!v.n)return no(p.name+'没有驻军')
  if(on&&!n)return no('附近没有可设伏的险段')
  if(on&&burning(w,n.id))return no('那片林子正烧着')
  if(on&&hideOf(w,n)<HIDDEN)return no('那里的林木已经伐尽或烧光，藏不住人')
  touch(w,id).lie=on?n.id:undefined
  return {ok:true}
}
export function scorch(w,id){
  const p=byId.get(id),v=stateOf(w,id)
  if(standing(w,id)<=0)return no(p.name+'已经烧毁')
  if(cut(w))return no('南路断绝')
  const n=Math.floor(v.g),t=touch(w,id)
  if(n>=5)push(w,{kind:'grain',n,at:p.s,dir:1})
  t.g=0;t.m=0;t.cut=true;t.at=minuteNow(w)-t.b.length*2;t.pace=2
  t.b=houses(id).map((_,k)=>k)
  w.city.mood=w.city.mood.map(m=>Math.max(0,m-2))
  note(w.city,`${p.name}坚壁清野，存粮运往大散关，房屋烧毁，树木伐尽`,null,'bad')
  return {ok:true}
}
export function span(w){
  const {city}=w,l=city.pass.land
  if(l.bridge===1)return no('浮桥已在')
  if(l.bridge>1)return no('浮桥正在搭')
  if(cut(w))return no('南路断绝')
  if(city.cash<BRIDGE)return no('府库不足 '+BRIDGE+' 贯')
  city.cash-=BRIDGE;l.bridge=city.tick+2*TICKS;note(city,'渭河开始搭浮桥，两日可成')
  return {ok:true}
}
export function unspan(w){
  const l=w.city.pass.land
  if(!l.bridge)return no('渭河上没有浮桥')
  l.bridge=0;note(w.city,'渭河浮桥已拆，人马改走渡船');return {ok:true}
}
export const setEscort=(w,n)=>{w.city.pass.land.escort=[0,50,100].includes(n)?n:0}

// Two bodies of men meet. The weaker loses near half; the stronger less, the
// more it outweighs the other. True when the first one holds the field.
export function clash(a,b,ka=1,kb=1){
  const r=a.n*ka/Math.max(1e-6,b.n*kb),win=r>=1,q=.45/(win?r:1/r)**1.5
  const la=Math.min(a.n,Math.round(a.n*(win?q:.45))),lb=Math.min(b.n,Math.round(b.n*(win?.45:q)))
  a.n-=la;b.n-=lb
  return {win,la,lb}
}
export const edge=hide=>1+hide/9*1.6

const dice=(w,k)=>hash(w.city.seed*7+w.city.pass.land.next*131+k*17,w.city.tick*31+k)
const pickBy=(list,weigh,r)=>{const all=list.map(weigh),sum=all.reduce((a,b)=>a+b,0);if(sum<=0)return null;let t=r*sum;for(let i=0;i<list.length;i++){t-=all[i];if(t<=0)return list[i]}return list.at(-1)}
// Raiders slip round the pass after dark. The river stops them, unless a
// bridge has been thrown over it for the carts.
export function sendBand(w,entry,burn=false){
  const l=w.city.pass.land,near=RIVER.to+200,open=bridged(w),r=dice(w,1)
  const homes=PLACES.filter(p=>standing(w,p.id)>0&&p.s<entry&&(p.s>near||open&&p.s>RIVER.from-9000)&&!l.bands.some(b=>b.goal===p.id))
  const lie=NARROWS.filter(n=>n.s<entry&&hideOf(w,n)>=HIDDEN&&!burning(w,n.id)&&!l.bands.some(b=>b.goal===n.id))
  let mode='lie',goal=null,s=0
  if(open&&!burn&&r<.3){mode='bridge';goal='bridge';s=RIVER.to+40}
  else if(!burn&&r<.72){const n=pickBy(lie,n=>hideOf(w,n)**2,dice(w,2));if(n){goal=n.id;s=n.s}}
  if(!goal){const p=pickBy(homes,p=>(5+stateOf(w,p.id).g)*(stateOf(w,p.id).n?.35:1),dice(w,3));if(!p)return null;mode='burn';goal=p.id;s=p.s}
  const b={id:l.next++,n:BAND,at:entry,mode,goal,s,state:'go',until:0}
  l.bands.push(b);return b
}
const guards=(w,p)=>stateOf(w,p.id).n
const lose=(w,n)=>{w.city.pass.land.fallen+=n}
export const bandOf=(w,id)=>w.city.pass.land.bands.find(b=>b.id===id)
const beaten=(w,b)=>{const l=w.city.pass.land.bands;l.splice(l.indexOf(b),1)}
const go=b=>{b.state='back'}

// One minute of the raiders and those who watch for them.
export function bandsMove(w,entry,war){
  const l=w.city.pass.land,m=(w.city.tick%TICKS*120+w.city.pass.min),dark=m<330||m>=1140,now=minuteNow(w)
  woodsMove(w,c=>push(w,c),tell,go)
  for(const b of [...l.bands]){
    const to=b.state==='back'?entry:b.s
    if((b.state==='go'||b.state==='back')&&(dark||b.state==='back'&&b.seen)){
      const d=to-b.at;b.at+=clamp(d,-45,45)
      if(Math.abs(d)<=45){if(b.state==='back'){beaten(w,b);continue}arrive(w,b,now);if(!l.bands.includes(b))continue}
    }
    if(b.state==='burn'){
      const v=touch(w,b.goal),all=houses(b.goal).length
      if((now-b.since)%6===0&&v.b.length<all){const left=[...Array(all).keys()].filter(k=>!v.b.includes(k));if(!v.b.length||v.pace!==6){v.at=now-v.b.length*6;v.pace=6}v.b.push(left[0])}
      if(v.b.length>=all||now-b.since>150){tell(w,'raid',placeOf(b.goal).name+`遭攻军游兵焚掠，毁屋 ${v.b.length} 处`,'bad',b.at);go(b);b.seen=true}
    }else if(b.state==='lie'&&now>=b.until)go(b)
    if(!b.seen)for(const p of PLACES){
      const v=l.v[p.id];if(!v?.n||v.lie)continue
      const d=Math.abs(p.s-b.at)
      if(d<(dark?500:2200)&&sees(p,b.at)){b.seen=true;tell(w,'spy',`${p.name}驻军望见攻军游兵 ${b.n} 人，在${where(b.at)}`,'bad',b.at);break}
    }
    // Those who see them go out to meet them.
    if(b.seen&&b.state!=='back'&&!w.city.pass.trains.some(c=>c.hunt===b.id)){
      const p=PLACES.filter(p=>guards(w,p)>=50&&!l.v[p.id].lie&&Math.abs(p.s-b.at)<3500).sort((a,c)=>Math.abs(a.s-b.at)-Math.abs(c.s-b.at))[0]
      if(p){const v=touch(w,p.id);push(w,{kind:'men',n:v.n,at:p.s,dir:b.at>p.s?1:-1,to:p.id,hunt:b.id});v.n=0;note(w.city,p.name+'驻军出击，迎战游兵')}
    }
  }
}
function arrive(w,b,now){
  const l=w.city.pass.land
  // Men of ours may be lying at the very same spot, or guard the village.
  const trap=b.mode==='lie'&&PLACES.find(p=>l.v[p.id]?.n&&l.v[p.id].lie===b.goal),home=b.mode==='burn'&&guards(w,placeOf(b.goal))&&placeOf(b.goal)
  const p=trap||home
  if(p){
    const v=touch(w,p.id),n=trap&&NARROWS.find(n=>n.id===b.goal),r=clash(v,b,trap?edge(hideOf(w,n)):1.5);lose(w,r.la)
    if(v.n<LEAST){lose(w,v.n);v.n=0;v.lie=undefined}
    b.seen=true
    tell(w,'fight',trap?`${p.name}驻军在险段伏击游兵，${r.win?'大胜':'未能取胜'}，杀伤 ${r.lb} 人，折 ${r.la} 人`:`游兵夜袭${p.name}，驻军${r.win?'将其击退':'不敌'}，折 ${r.la} 人`,r.win?'good':'bad',b.at)
    if(r.win||trap){beaten(w,b);return}
  }
  if(b.mode==='bridge'){
    if(l.bridge===1){l.bridge=0;tell(w,'raid','攻军游兵烧断渭河浮桥，人马改走渡船','bad',b.at)}
    return go(b)
  }
  b.state=b.mode;b.since=now;b.until=now+1.6*1440
  if(b.mode==='burn'){const v=touch(w,b.goal);b.took=v.g/2;v.g/=2;v.m=clamp(v.m-20,0,100);if(w.battle.food&&!w.battle.over)w.battle.food.a+=b.took*50}
}
export const where=s=>{const p=PLACES.reduce((a,b)=>Math.abs(b.s-s)<Math.abs(a.s-s)?b:a),d=Math.abs(p.s-s);return d<250?p.name:`${p.name}${s>p.s?'以南':'以北'}约 ${(d/1000).toFixed(1)} 公里`}

// A party on the road meets what is in its way. True when it is no more.
export function meet(w,c){
  const l=w.city.pass.land
  if(c.hunt){
    const b=bandOf(w,c.hunt)
    if(!b||Math.abs(b.at-c.at)>130){if(!b)c.hunt=undefined;return false}
    const r=clash(c,b);lose(w,r.la);c.hunt=undefined
    tell(w,'fight',`驻军与游兵交战，${r.win?'将其击溃':'退回'}，杀伤 ${r.lb} 人，折 ${r.la} 人`,r.win?'good':'bad',c.at)
    if(r.win)beaten(w,b);else go(b)
    return false
  }
  const b=l.bands.find(b=>b.state==='lie'&&Math.abs(b.at-c.at)<110)
  if(!b)return false
  const n=NARROWS.find(n=>n.id===b.goal),men=c.kind==='men',side={n:men?c.n:c.escort??0},had=side.n
  const r=had?clash(side,b,1,b.seen?1:edge(hideOf(w,n))):{win:false,la:0,lb:0};lose(w,r.la)
  if(men)c.n=side.n;else if(had)c.escort=side.n
  const what=men?`厢军 ${had} 人`:c.kind==='arms'?'军械队':c.kind==='wood'?'木料队':`粮队 ${c.n} 石`
  if(r.win){beaten(w,b);tell(w,'fight',`${what}在${where(c.at)}遇伏，${men?'':'护兵'}杀退游兵，折 ${r.la} 人`,'good',c.at);return false}
  b.seen=true;go(b)
  if(men){tell(w,'raid',`${what}在${where(c.at)}中伏，折 ${r.la} 人`,'bad',c.at);return c.n<LEAST&&(lose(w,c.n),true)}
  if(c.kind==='grain'&&w.battle.food&&!w.battle.over)w.battle.food.a+=c.n*25
  if(c.escort)push(w,{kind:'men',n:c.escort,at:c.at,dir:-1})
  tell(w,'raid',`${what}在${where(c.at)}遇伏被劫${had?`，护兵折 ${r.la} 人`:'，没有护兵'}`,'bad',c.at)
  return true
}
// A known ambush ahead stops those who could not fight their way through.
export const barred=(w,c)=>!c.hunt&&w.city.pass.land.bands.some(b=>b.seen&&b.state==='lie'&&(c.kind==='men'?c.n:c.escort??0)<b.n&&Math.abs(b.at-c.at)<1500&&Math.sign(b.at-c.at)===c.dir)

export function join(w,id,n){const v=touch(w,id);v.n+=n;return v}
// Once a day: stores fill, garrisons eat, burnt houses are built again.
export function countryDay(w){
  const l=w.city.pass.land,today=Math.floor(w.city.tick/TICKS)
  reckon(w);woodsDay(w)
  if(l.bridge>1&&w.city.tick>=l.bridge){l.bridge=1;note(w.city,'渭河浮桥搭成，车马可以直接过河',null,'good')}
  for(const [id,v] of Object.entries(l.v)){
    const p=byId.get(id),share=p.town?1:p.homes?1-v.b.length/p.homes:0,most=stock(p)*share
    if(v.g<most)v.g=Math.min(most,v.g+stock(p)*share/(p.post?20:150))
    if(v.n){const eat=v.n/50;if(v.g>=eat)v.g-=eat;else{v.g=0;v.m=clamp(v.m-3,0,100)}}
    v.m=v.m<70?Math.min(70,v.m+.5):v.m
    if(v.b.length&&!l.bands.length&&!cut(w)&&today%3===0&&minuteNow(w)-(v.at??0)>5*1440)v.b.pop()
    if(v.k!==undefined&&(v.k+=p.militia/90)>=p.militia)delete v.k
    if(v.r&&(v.r-=p.homes/240)<=0)delete v.r
    if(!v.n&&!v.b.length&&v.m>=70&&v.g>=most-1e-6&&v.k===undefined&&!v.r&&!v.cut)delete l.v[id]
  }
}
// Houses that burn or smoke at this moment, for the eye.
export function fires(w,id){
  const v=w.city.pass.land.v[id];if(!v?.b.length||v.at===undefined)return []
  const now=minuteNow(w),step=v.pace??6
  return v.b.map((k,q)=>({k,age:now-v.at-q*step})).filter(f=>f.age>=0&&f.age<150)
}
