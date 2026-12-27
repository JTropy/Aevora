// Rules of the fight for the pass. No DOM, clock or drawing: the same state and
// orders always give the same result. One tick is a minute. The two sides,
// their numbers and all rates are game balance, not a record of any battle.
import {height,slope,pace,route,crossing,toWall,toLine,inFort,WALLS,YARD,ROAD,CAMPS,EDGE,WEST,EAST} from './field.mjs'
import {think} from './ai.mjs'
export const VERSION=1,DAY=1440,START=360,END=START+3*DAY
export const KINDS={
  foot:{name:'刀枪手',power:1,speed:62,reach:42},
  bow:{name:'弓弩手',power:.42,speed:62,reach:42,range:165},
  ram:{name:'冲车队',power:.15,speed:30,reach:30},
}
export const VOLLEYS=90,FLIGHT=1.8
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),far=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
export function draw(s){s.rng=s.rng+0x6D2B79F5>>>0;let t=s.rng;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}
export const NAMES={d:'守军',a:'攻军'}

export function createBattle({seed=1100,player='d',linked=false}={}){
  // Tied to the city, the garrison has little in store and lives on what comes.
  const s={v:VERSION,seed,player,linked,tick:START,rng:seed*7919>>>0,units:[],walls:WALLS.map(()=>({own:'d',climb:0})),
    gate:[100,100],ladders:0,stones:900,oil:6,food:{d:3400*(linked?.8:2.6),a:8040*2.2},open:{d:true,a:true},hold:0,plan:{},over:null,log:[]}
  const add=(side,kind,name,men,x,y,on=-1)=>s.units.push({id:s.units.length,side,kind,name,men,full:men,x,y,on,path:[],order:{type:'hold'},morale:side==='d'?82:84,tired:0,shots:kind==='bow'?VOLLEYS:0,state:'ok',busy:0,face:side==='d'?Math.PI:0,lost:0})
  add('d','bow','神臂一营',400,...WALLS[1].at,1);add('d','bow','神臂二营',400,...WALLS[3].at,3)
  add('d','bow','弓手三营',400,...WALLS[4].at,4);add('d','bow','弓手四营',400,...WALLS[8].at,8)
  add('d','foot','刀枪一营',500,...WALLS[2].at,2);add('d','foot','刀枪二营',500,-285,-215)
  add('d','foot','刀枪三营',500,...YARD);add('d','foot','乡兵营',400,-140,-165)
  const C=CAMPS.a
  ;[['foot','先锋营',820,150,20],['foot','选锋营',820,150,-45],['foot','左营',820,70,35],['foot','右营',820,70,-60],['foot','中营',820,10,-15],['foot','后营',820,-60,30],['foot','游奕营',820,-60,-45],
    ['bow','弓一营',500,110,-10],['bow','弓二营',500,25,50],['bow','弓三营',500,20,-85],['bow','弓四营',500,-110,0],
    ['ram','冲车甲队',150,-20,-20],['ram','冲车乙队',150,-90,-15]].forEach(([k,n,m,x,y])=>add('a',k,n,m,C[0]+x,C[1]+y))
  const luck=draw(s)
  // How the enemy means to do it: front only, one flanking column or two, when
  // the flank sets out, and which stretches the first wave prefers.
  s.plan={style:luck<.3?0:luck<.7?1:2,delay:Math.floor(draw(s)*7)*60,south:draw(s)<.4,turn:Math.floor(draw(s)*4),wait:Math.floor(draw(s)*3)*60}
  say(s,'攻军扎营河谷，正在赶造云梯','')
  return s
}
export const clock=s=>({day:Math.floor(s.tick/DAY)+1,hour:Math.floor(s.tick%DAY/60),minute:s.tick%60})
export const night=s=>{const h=s.tick%DAY/60;return h<5.5||h>=19}
export const live=(s,side)=>s.units.filter(u=>u.side===side&&u.state==='ok')
export const strength=(s,side)=>s.units.reduce((n,u)=>n+(u.side===side&&u.state!=='gone'?u.men:0),0)
export const foe=side=>side==='d'?'a':'d'
export function say(s,text,tone='',at=null){s.log.push({t:s.tick,text,tone,at});if(s.log.length>80)s.log.shift()}
// Walls a side may walk through. Defenders use both gates; others must break in.
export function passable(s,side){
  return WALLS.map((w,i)=>w.gate?side==='d'&&s.walls[i].own==='d'||s.walls[i].own===side||s.gate[i===WEST?0:1]<=0:side==='a'&&s.walls[i].own==='a')
}
const home=u=>u.side==='d'?CAMPS.d:CAMPS.a
// Shut out: a wall stands between two units and neither is on it.
function shut(s,u,v){
  if(u.on>=0||v.on>=0)return false
  const w=crossing(u.x,u.y,v.x,v.y)
  return w>=0&&!(WALLS[w].gate&&s.gate[w===WEST?0:1]<=0)&&!(s.walls[w].own==='a')
}
const gap=(u,v)=>v.on>=0?toWall(u.x,u.y,v.on):u.on>=0?toWall(v.x,v.y,u.on):far(u,v)
export const level=u=>height(u.x,u.y)+(u.on>=0?9:0)
const vigour=u=>(.35+.65*u.morale/100)*(1-.5*u.tired/100)

function go(s,u,x,y){
  if(u.on>=0){const [a,b]=u.side==='a'&&!inFort(x,y)?WALLS[u.on].foot:WALLS[u.on].inside;u.on=-1;u.x=a;u.y=b}
  const r=route(u.x,u.y,x,y,passable(s,u.side))
  if(!r){u.path=[];return false}
  u.path=r.path;u.cost=Math.round(r.cost/KINDS[u.kind].speed)
  return true
}
// Orders: move {x,y}, attack {target}, man {wall}, storm {wall}, hold, oil, mend.
export function order(s,id,o,forced=false){
  const u=s.units[id],bad=text=>({ok:false,text})
  if(s.over)return bad('战事已了')
  if(!u||u.state!=='ok')return bad('这支队伍已不听号令')
  if(o.type==='move'){
    if(!go(s,u,o.x,o.y))return bad('走不到那里')
    u.order={type:'move',x:o.x,y:o.y}
  }else if(o.type==='attack'){
    const v=s.units[o.target]
    if(!v||v.side===u.side||v.state==='gone')return bad('没有这个目标')
    u.order={type:'attack',target:o.target};u.path=[];u.look=0
  }else if(o.type==='man'){
    if(u.side!=='d'&&s.walls[o.wall].own!=='a')return bad('城墙还在守军手里')
    if(u.kind==='ram')return bad('冲车上不了城墙')
    if(s.walls[o.wall].own!==u.side)return bad('那段城墙已经失守，先把敌人赶下去')
    if(u.on===o.wall){u.order={type:'man',wall:o.wall};return {ok:true}}
    const p=WALLS[o.wall].inside
    if(!go(s,u,...(o.wall?p:WALLS[8].inside)))return bad('走不到那段城墙')
    u.order={type:'man',wall:o.wall}
  }else if(o.type==='storm'){
    if(u.side!=='a')return bad('这是自家的城墙')
    const w=WALLS[o.wall]
    if(u.kind==='bow')return bad('弓弩手不能登城')
    if(u.kind==='ram'&&!w.gate)return bad('冲车只能撞城门')
    if(u.kind==='foot'&&s.ladders<100)return bad('云梯还没有造好')
    if(!go(s,u,...w.foot))return bad('走不到那段城墙')
    u.order={type:'storm',wall:o.wall}
  }else if(o.type==='hold'){u.order={type:'hold'};u.path=[]}
  else if(o.type==='oil'){
    if(u.side!=='d'||u.on<0)return bad('要在城墙上才能倾倒火油')
    if(!s.oil)return bad('火油已经用完')
    if(s.tick<(s.boil??0))return bad('火油还在烧热')
    const hit=s.units.filter(v=>v.side==='a'&&v.state==='ok'&&toWall(v.x,v.y,u.on)<38)
    if(!hit.length)return bad('城下没有敌军')
    s.oil--;s.boil=s.tick+45;const v=hit.sort((a,b)=>(b.kind==='ram')-(a.kind==='ram')||a.id-b.id)[0]
    hurt(v,v.kind==='ram'?45:70);v.morale-=16;s.fire={x:v.x,y:v.y,t:s.tick}
    say(s,`${u.name}倾下火油，${v.name}大乱`,'good',[v.x,v.y])
  }else return bad('不明白这道命令')
  if(!forced)u.led=s.tick
  return {ok:true}
}
function hurt(u,n){n=Math.min(u.men,n);u.men-=n;u.lost+=n;u.morale-=n/u.full*88}

// Men move ten times a minute; blows, losses and spirit are reckoned once.
export const BEATS=10
export function step(s){do beat(s);while(s.part&&!s.over);return s}
// Seconds since the first midnight.
export const seconds=s=>(s.part?s.tick-1+s.part/BEATS:s.tick)*60
export function beat(s){
  if(s.over)return s
  if(!s.part){
    s.tick++
    if(s.tick%5===0)think(s,order)
    for(const u of s.units)u.busy=Math.max(0,u.busy-1)
  }
  move(s,1/BEATS)
  s.part=((s.part??0)+1)%BEATS
  if(!s.part)resolve(s)
  return s
}
function move(s,span){
  const dark=night(s),ways={a:passable(s,'a'),d:passable(s,'d')}
  for(const u of s.units){
    if(u.state==='gone')continue
    const o=u.order
    if(o.type==='attack'&&u.state==='ok'){
      const v=s.units[o.target]
      if(v.state!=='ok'){u.order={type:'hold'};u.path=[]}
      else{
        const d=gap(u,v),want=u.kind==='bow'&&u.shots?KINDS.bow.range*.8:26
        if(d<want&&!shut(s,u,v))u.path=[]
        else if(s.tick>=(u.look??0)){u.look=s.tick+12;const on=u.on;if(!go(s,u,...(v.on>=0?(u.side==='a'?WALLS[v.on].foot:WALLS[v.on].inside):[v.x,v.y]))){u.on=on;u.order={type:'hold'}}}
      }
    }
    let left=span*KINDS[u.kind].speed*(u.state==='rout'?FLIGHT:1-.4*u.tired/100)*(dark&&u.state==='ok'?.75:1)*(s.tick-(u.clash??-9)<3&&u.state==='ok'?.35:1)
    while(left>0&&u.path.length){
      const [x,y]=u.path[0],d=Math.hypot(x-u.x,y-u.y)
      if(d<1){u.path.shift();continue}
      const w=crossing(u.x,u.y,x,y),free=ways[u.side]
      if(w>=0&&!free[w]&&u.state==='ok'){u.path=[];if(o.type==='move'&&!go(s,u,o.x,o.y))u.order={type:'hold'};break}
      const rise=(height(x,y)-height(u.x,u.y))/d,road=toLine(u.x,u.y,ROAD)<23,sl=road?Math.min(.09,Math.abs(rise)):Math.abs(rise),q=Math.min(d,left*pace(sl))
      u.x+=(x-u.x)/d*q;u.y+=(y-u.y)/d*q;u.face=Math.atan2(y-u.y,x-u.x)
      left-=q/pace(sl);u.tired=clamp(u.tired+(.05+Math.max(0,rise)*.35+sl*.12)*q/62/pace(sl),0,100)
      if(q>=d)u.path.shift()
    }
    if(!u.path.length&&u.state==='ok'){
      if(o.type==='move')u.order={type:'hold'}
      if(o.type==='man'&&u.on!==o.wall&&s.walls[o.wall].own===u.side){u.on=o.wall;[u.x,u.y]=WALLS[o.wall].at;const n=WALLS[o.wall].inward;u.face=Math.atan2(-n[1],-n[0])}
      if(o.type==='man'&&s.walls[o.wall].own!==u.side)u.order={type:'hold'}
    }
  }
}
function resolve(s){
  const ok=s.units.filter(u=>u.state==='ok'),dark=night(s)
  // Formations keep apart unless one of them is on a wall.
  for(let i=0;i<ok.length;i++)for(let j=i+1;j<ok.length;j++){
    const u=ok[i],v=ok[j],d=far(u,v)
    if(u.on>=0||v.on>=0||d>34||u.side!==v.side||u.path.length||v.path.length)continue
    const a=d>.5?Math.atan2(u.y-v.y,u.x-v.x):i*2.4,q=1.6
    for(const [m,k] of [[u,1],[v,-1]]){const x=m.x+Math.cos(a)*q*k,y=m.y+Math.sin(a)*q*k;if(crossing(m.x,m.y,x,y)<0&&slope(x,y)<.6){m.x=x;m.y=y}}
  }
  // Losses are worked out from the state before anyone falls.
  const harm=new Map(),add=(v,n,by)=>{const h=harm.get(v)??{n:0,by:0};h.n+=n;if(by)h.by++;harm.set(v,h)}
  s.shots=[]
  for(const u of ok){
    const foes=ok.filter(v=>v.side!==u.side)
    let near=null,best=KINDS[u.kind].reach
    for(const v of foes){const d=gap(u,v);if(d<best&&!shut(s,u,v)){best=d;near=v}}
    if(near){
      const climbs=near.on>=0&&u.on<0&&!(u.side==='d'&&true),stuck=climbs&&(s.ladders<100||u.kind!=='foot')
      const up=clamp((level(u)-level(near))/35,-.35,.55)
      if(!stuck){
        // Men on ladders meet a formed line one at a time.
        const power=u.men*KINDS[u.kind].power*vigour(u)*(1+up)*(climbs?.57:u.on>=0&&near.on<0?near.kind==='ram'?.12:1.25:1)
        add(near,power*.0036*(.8+.4*draw(s)),true)
        u.clash=near.clash=s.tick;u.busy=3;u.tired=clamp(u.tired+(climbs?.42:.24),0,100)
        if(!u.path.length)u.face=Math.atan2(near.y-u.y,near.x-u.x)
      }
      if(u.on>=0&&near.on<0&&s.stones>0&&u.side==='d'){add(near,near.kind==='ram'?.10:.8);s.stones=Math.max(0,s.stones-.5);u.busy=3}
    }
    if(u.kind==='bow'&&u.shots>0&&(!near||u.on>=0)){
      const aim=u.order.type==='attack'?s.units[u.order.target]:null
      const reach=v=>KINDS.bow.range*(dark?.5:1)+clamp(level(u)-level(v),-60,60)*1.1
      let mark=null,score=Infinity
      for(const v of foes){const d=gap(u,v),q=d-(v===aim?500:0)-(v.busy?25:0);if(d<reach(v)&&q<score){score=q;mark=v}}
      if(mark&&!u.path.length){
        const cover=mark.on>=0?.24:mark.kind==='ram'?.13:inFort(mark.x,mark.y)!==inFort(u.x,u.y)?.6:1
        add(mark,u.men*.0042*vigour(u)*cover*(dark?.6:1)*(.7+.6*draw(s)))
        u.shots--;u.busy=2;u.tired=clamp(u.tired+.07,0,100);s.shots.push([u.id,mark.id])
        u.face=Math.atan2(mark.y-u.y,mark.x-u.x)
      }
    }
  }
  for(const [u,h] of harm){hurt(u,h.n);u.busy=Math.max(u.busy,2);if(h.by>1)u.morale-=.14*(h.by-1)}
  gates(s,ok);climb(s,ok);supply(s)
  // Spirit, rest and rout.
  for(const u of s.units){
    if(u.state==='gone')continue
    if(u.men<u.full*.14){u.state='gone';u.men=Math.floor(u.men);say(s,u.name+'溃散，不复成军',u.side===s.player?'bad':'good',[u.x,u.y]);shake(s,u);continue}
    const base=Math.hypot(u.x-home(u)[0],u.y-home(u)[1])<(u.side==='d'?190:260),hungry=s.food[u.side]<=0
    if(!u.busy){
      u.tired=clamp(u.tired-(u.path.length?0:base?.32:.2),0,100)
      u.morale=clamp(u.morale+(hungry?0:base?.13:.035),0,86)
    }
    if(hungry)u.morale=clamp(u.morale-.1,0,100)
    if(u.tired>92)u.morale-=.05
    u.morale=clamp(u.morale,0,100)
    if(u.kind==='bow'&&base&&!u.busy)u.shots=Math.min(VOLLEYS,u.shots+1.5)
    if(u.kind==='bow'&&u.on>=0&&s.tick%4===0)u.shots=Math.min(VOLLEYS,u.shots+1)
    if(u.state==='ok'&&u.morale<17)rout(s,u)
    else if(u.state==='rout'){
      const chased=s.units.some(v=>v.side!==u.side&&v.state==='ok'&&far(u,v)<150)
      if(!u.path.length&&!chased){u.morale=clamp(u.morale+.11,0,86);if(u.morale>44){u.state='ok';u.order={type:'hold'};say(s,u.name+'重新整队',u.side===s.player?'good':'')}}
      if(chased&&s.tick%4===0)hurt(u,2.5)
    }
  }
  finish(s)
}
// The flight of a small company unnerves its neighbours less.
function shake(s,u){for(const v of s.units)if(v!==u&&v.side===u.side&&v.state==='ok'&&far(u,v)<170)v.morale-=6*Math.min(1,u.full/400)}
function rout(s,u){
  u.state='rout';u.order={type:'hold'}
  const to=u.side==='a'?CAMPS.a:s.hold>0||!inFort(u.x,u.y)&&crossing(u.x,u.y,...CAMPS.d)<0?EDGE.d:CAMPS.d
  if(!go(s,u,...to))u.path=[]
  say(s,u.name+'溃退',u.side===s.player?'bad':'good',[u.x,u.y]);shake(s,u)
}
function gates(s,ok){
  ;[WEST,EAST].forEach((w,g)=>{
    if(s.gate[g]>0)for(const u of ok)if(u.side==='a'&&u.kind==='ram'&&u.order.type==='storm'&&u.order.wall===w&&!u.path.length&&toWall(u.x,u.y,w)<30){
      s.gate[g]=Math.max(0,s.gate[g]-.8*vigour(u)*u.men/u.full);u.busy=3;s.ramming=s.tick
      if(!s.gate[g])say(s,WALLS[w].name+'被撞破',s.player==='a'?'good':'bad',WALLS[w].at)
    }
    const pressed=ok.some(u=>u.side==='a'&&toWall(u.x,u.y,w)<110),crew=ok.some(u=>u.side==='d'&&toWall(u.x,u.y,w)<60)
    if(!pressed&&crew&&s.gate[g]<100){const was=s.gate[g];s.gate[g]=Math.min(100,was+.22);if(!was)say(s,'守军开始修补'+WALLS[w].name)}
  })
}
// A stretch with nobody on it falls to whoever climbs it for twelve minutes.
function climb(s,ok){
  s.walls.forEach((w,i)=>{
    const on=ok.filter(u=>u.on===i),up=ok.find(u=>u.side==='a'&&u.kind==='foot'&&u.order.type==='storm'&&u.order.wall===i&&!u.path.length&&toWall(u.x,u.y,i)<40)
    if(w.own==='d'){
      if(up&&s.ladders>=100&&!on.some(u=>u.side==='d')){
        up.busy=3
        if(++w.climb>=12){w.own='a';w.climb=0;up.on=i;[up.x,up.y]=WALLS[i].at;up.order={type:'man',wall:i};say(s,`${up.name}登上${WALLS[i].name}`,s.player==='a'?'good':'bad',WALLS[i].at);for(const u of ok)if(u.side==='d')u.morale-=5}
      }else w.climb=Math.max(0,w.climb-1)
    }else{
      const back=ok.find(u=>u.side==='d'&&u.kind==='foot'&&u.on<0&&toWall(u.x,u.y,i)<40)
      if(back&&!on.some(u=>u.side==='a')){if(++w.climb>=6){w.own='d';w.climb=0;say(s,`${back.name}夺回${WALLS[i].name}`,s.player==='d'?'good':'bad',WALLS[i].at)}}
      else w.climb=Math.max(0,w.climb-1)
    }
  })
  // The camp works only while enough men are there.
  if(s.ladders<100){
    const n=ok.filter(u=>u.side==='a'&&u.kind==='foot'&&!u.busy&&Math.hypot(u.x-CAMPS.a[0],u.y-CAMPS.a[1])<300).length
    s.ladders=Math.min(100,s.ladders+n*.075)
    if(s.ladders>=100)say(s,'攻军云梯造成',s.player==='a'?'good':'bad',CAMPS.a)
  }
}
const REAR=ROAD.slice(11),FRONT=ROAD.slice(0,3)
function supply(s){
  for(const side of ['d','a']){
    const men=strength(s,side),had=s.food[side]>0
    s.food[side]=Math.max(0,s.food[side]-men/DAY)
    if(had&&!s.food[side])say(s,NAMES[side]+'断粮',side===s.player?'bad':'good')
    const line=side==='d'?REAR:FRONT,cut=s.units.some(u=>u.side!==side&&u.state==='ok'&&u.on<0&&toLine(u.x,u.y,line)<70)
    // A road that opens and shuts by the minute is reported once: as cut at
    // the start, and as open again only when it has stayed open for an hour.
    s.told??={...s.open};s.since??={d:0,a:0}
    if(cut===s.open[side]){s.open[side]=!cut;s.since[side]=s.tick}
    if(s.told[side]!==s.open[side]&&(cut||s.tick-s.since[side]>=60)){s.told[side]=!cut;say(s,NAMES[side]+(cut?'粮道被截':'粮道恢复'),(side===s.player)===cut?'bad':'good')}
    if(s.tick%360===0&&s.open[side]&&!(side==='d'&&s.linked))s.food[side]+=side==='d'?3400*.2:8040*.2
    if(s.tick%360===0&&s.open.d&&side==='d')s.stones=Math.max(s.stones,Math.min(900,s.stones+60))
  }
}
function finish(s){
  const end=(winner,text)=>{s.over={winner,text};say(s,text,winner===s.player?'good':'bad')}
  const ok=s.units.filter(u=>u.state==='ok'),within=(u,r)=>Math.hypot(u.x-YARD[0],u.y-YARD[1])<r
  const inside=ok.some(u=>u.side==='a'&&u.kind!=='ram'&&within(u,60)),held=ok.some(u=>u.side==='d'&&within(u,75))
  s.hold=inside&&!held?s.hold+1:0
  if(s.hold>=30)return end('a','关署陷落，大散关失守')
  if(!ok.some(u=>u.side==='d'))return end('a','守军全数溃散，大散关失守')
  const first=s.units.reduce((n,u)=>n+(u.side==='a'?u.full:0),0),now=ok.reduce((n,u)=>n+(u.side==='a'?u.men:0),0)
  if(now<first*.24)return end('d','攻军大溃，关城得守')
  if(s.tick>=END)return end('d',s.linked?'攻军久攻不下，拔营退走，关城得守':'凤翔援军赶到，攻军退走')
}
export function save(s){return JSON.stringify({...s,shots:[]})}
export function load(text){
  const s=JSON.parse(text)
  if(s?.v!==VERSION||!Array.isArray(s.units)||s.walls?.length!==WALLS.length||!s.units.every(u=>KINDS[u.kind]&&Number.isFinite(u.x+u.y+u.men+u.morale)))throw Error('存档版本不符或内容不完整')
  return s
}
