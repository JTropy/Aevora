// Both commanders. They see the same state as the player and give the same
// orders. The side the player leads is left alone, except for one thing: units
// that were never given a task keep to their post.
import {WALLS,YARD,CAMPS,WEST,EAST,toWall,inFort} from './field.mjs'
const far=(u,p)=>Math.hypot(u.x-p[0],u.y-p[1])
export function think(s,order){
  for(const side of ['a','d'])if(side!==s.player||s.auto)(side==='a'?assault:defend)(s,(u,o)=>{
    const now=u.order
    if(now.type===o.type&&now.wall===o.wall&&now.target===o.target&&(o.type!=='move'||Math.hypot(now.x-o.x,now.y-o.y)<30))return true
    // Finding no way costs a search of the whole field, so do not ask again at once.
    const key=[o.type,o.wall,o.target,o.x,o.y].join()
    if(u.no?.key===key&&s.tick<u.no.until)return false
    const ok=order(s,u.id,o,true).ok
    if(!ok)u.no={key,until:s.tick+40}
    return ok
  })
}
export const REST=[[150,20],[150,-45],[70,35],[70,-60],[10,-15],[-60,30],[-60,-45],[110,-10],[25,50],[20,-85],[-110,0],[-20,-20],[-90,-15]]
function assault(s,give){
  const p=s.plan,mine=s.units.filter(u=>u.side==='a'&&u.state==='ok'),hour=s.tick%1440/60,day=hour>=5.5&&hour<18
  const foot=mine.filter(u=>u.kind==='foot'),first=s.units.findIndex(u=>u.side==='a')
  const camp=u=>{const o=REST[u.id-first];if(far(u,[CAMPS.a[0]+o[0],CAMPS.a[1]+o[1]])>40&&!(u.order.type==='move'&&u.path.length))give(u,{type:'move',x:CAMPS.a[0]+o[0],y:CAMPS.a[1]+o[1]});else if(u.order.type!=='move')give(u,{type:'hold'})}
  if(s.ladders>=100)p.ready??=s.tick+p.wait
  if(s.ladders<100||s.tick<p.ready){for(const u of mine)if(!u.busy)camp(u);return}
  // A breach anywhere draws everyone who can still fight.
  const gate=s.gate[0]<=0,lost=s.walls.findIndex((w,i)=>w.own==='a'&&i>0)
  const fresh=u=>u.morale>(u.back?70:34)&&u.tired<(u.back?25:88)&&u.men>u.full*(gate||lost>=0?.16:.3)
  const flank=p.style?foot.slice(-p.style).map(u=>u.id):[]
  // The columns gather by the confluence, out of bowshot, and go in together.
  const main=mine.filter(u=>!flank.includes(u.id)&&fresh(u)),there=main.filter(u=>far(u,[-690,-300])<130)
  if(p.go&&main.filter(u=>u.kind==='foot').length<2&&!gate&&lost<0)p.go=false
  if(!p.go&&main.filter(u=>u.kind==='foot').length>=(p.waves?3:4)&&there.length>=main.length*.85&&day){p.go=true;p.waves=(p.waves??0)+1}
  let k=0,i_=0
  for(const u of mine){
    if(!fresh(u)){u.back=true;if(!(u.on>=0))camp(u);continue}
    u.back=false;i_++
    const close=s.units.filter(v=>v.side==='d'&&v.state==='ok'&&v.on<0&&!inFort(v.x,v.y)).sort((a,b)=>far(u,[a.x,a.y])-far(u,[b.x,b.y]))[0]
    if(close&&far(u,[close.x,close.y])<170&&u.kind!=='ram'){give(u,{type:'attack',target:close.id});continue}
    if(!day&&!gate&&lost<0){if(!flank.includes(u.id)||far(u,CAMPS.a)<300)camp(u);continue}
    if(!p.go&&!gate&&lost<0&&!flank.includes(u.id)){
      if(main.filter(v=>v.kind==='foot').length<(p.waves?3:4)){camp(u);continue}
      const o=REST[u.id-first];give(u,{type:'move',x:-690+o[0]*.45,y:-300+o[1]*.5});continue
    }
    if(u.kind==='ram'){if(!gate)give(u,{type:'storm',wall:WEST});else camp(u);continue}
    if(u.kind==='bow'){
      const spot=[[-505,-330],[-500,-270],[-520,-390],[-540,-220]][k++%4]
      give(u,{type:'move',x:spot[0],y:spot[1]});continue
    }
    if(gate||lost>=0){
      const prey=inFort(u.x,u.y)||u.on>=0?s.units.filter(v=>v.side==='d'&&v.state!=='gone'&&(inFort(v.x,v.y)||v.on>=0)&&v.state==='ok').sort((a,b)=>far(u,[a.x,a.y])-far(u,[b.x,b.y]))[0]:null
      if(prey&&i_%4!==1){give(u,{type:'attack',target:prey.id});continue}
      if(!give(u,{type:'move',x:YARD[0],y:YARD[1]}))give(u,{type:'storm',wall:3});continue}
    if(flank.includes(u.id)){
      if(s.tick<p.ready+p.delay){camp(u);continue}
      // Over the north spur to the road behind the fort, then at the back gate wall.
      const bare=[5,7,6].find(w=>!s.units.some(v=>v.side==='d'&&v.state==='ok'&&v.on===w))
      if(u.x<-60&&!inFort(u.x,u.y)&&u.order.type!=='storm')give(u,{type:'move',x:40,y:-112})
      else give(u,{type:'storm',wall:bare??5})
      continue
    }
    const targets=[[1,3,2,3,1,4,3],[3,1,4,3,2,1,3],[4,3,1,3,4,1,2],[1,2,3,1,3,4,1]][p.turn],held=w=>s.units.filter(v=>v.side==='d'&&v.state==='ok'&&v.on===w).reduce((n,v)=>n+v.men*v.morale,0)
    const i=foot.indexOf(u)
    if(u.order.type!=='storm')give(u,{type:'storm',wall:[targets[i%7],1,2,3].sort((a,b)=>held(a)-held(b)+(a===targets[i%7]?-9000:0)+(b===targets[i%7]?9000:0))[0]})
  }
}
function defend(s,give){
  const mine=s.units.filter(u=>u.side==='d'&&u.state==='ok'),foes=s.units.filter(u=>u.side==='a'&&u.state==='ok')
  const danger=WALLS.map((w,i)=>foes.reduce((n,v)=>n+(toWall(v.x,v.y,i)<190&&v.kind!=='bow'?v.men/(60+toWall(v.x,v.y,i)):0),0)+(s.walls[i].own==='a'?20:0))
  danger[0]*=.15
  // Columns in the hills north or behind are watched before they arrive.
  const behind=foes.filter(v=>v.kind==='foot'&&v.x>-520&&(v.y>-60||v.x>-60)||v.kind==='foot'&&v.y<-420)
  if(behind.length)for(const i of [6,7,5])danger[i]+=behind.length*(i===6?1.6:1.3)
  const guard=WALLS.map((_,i)=>mine.filter(u=>u.on===i||u.order.type==='man'&&u.order.wall===i))
  // A handful of men on a stretch is not yet a guard.
  const thin=i=>guard[i].filter(u=>u.men>=200).length
  // The strongest company off the walls stays in the yard. It leaves only for a
  // stretch nobody holds.
  const reserve=mine.filter(u=>u.kind==='foot'&&u.on<0&&u.order.type!=='man').sort((a,b)=>b.men-a.men),kept=reserve[0]
  // Enemies loose inside are met from the walls too, when the yard is too weak:
  // by whoever stands on a quiet or doubled stretch.
  const loose=foes.filter(v=>v.kind!=='ram'&&v.on<0&&inFort(v.x,v.y)),sum=l=>l.reduce((n,u)=>n+u.men,0)
  const called=new Set()
  if(loose.length){
    let short=sum(loose)*1.2-sum(mine.filter(u=>u.kind==='foot'&&u.on<0&&u.order.type!=='man'))
    const stay=WALLS.map((_,i)=>mine.filter(u=>u.on===i).length)
    for(const u of mine.filter(u=>u.kind==='foot'&&u.on>=0&&u.morale>=35).sort((a,b)=>(stay[b.on]>1)-(stay[a.on]>1)||danger[a.on]-danger[b.on])){
      if(short<=0)break
      if(stay[u.on]<2&&danger[u.on]>1)continue
      stay[u.on]--;called.add(u);short-=u.men
    }
  }
  for(const u of mine){
    if(called.has(u)){give(u,{type:'attack',target:loose.sort((a,b)=>far(u,[a.x,a.y])-far(u,[b.x,b.y]))[0].id});continue}
    if(u.on>=0&&!s.over){
      const under=foes.filter(v=>toWall(v.x,v.y,u.on)<38)
      if(s.oil&&(under.some(v=>v.kind==='ram')||under.length>1)&&s.tick%60===0)give(u,{type:'oil'})
      // A worn unit is relieved when another stands on the same stretch.
      if(u.morale<30&&guard[u.on].length>1)give(u,{type:'move',x:YARD[0],y:YARD[1]})
      else if(danger[u.on]===0&&guard[u.on].length>1&&u.kind==='foot')give(u,{type:'move',x:YARD[0],y:YARD[1]})
      else if(danger[u.on]<.3){
        const worse=[1,3,4,5,8,6,7,2].filter(w=>s.walls[w].own==='d'&&!guard[w].length&&danger[w]>2)[0]
        if(worse!==undefined&&u.on!==WEST){give(u,{type:'man',wall:worse});guard[worse].push(u)}
      }
      continue
    }
    if(u.order.type==='man'&&u.path.length||u.kind!=='foot'&&u.busy)continue
    const intruder=foes.filter(v=>inFort(v.x,v.y)||v.on>=0).sort((a,b)=>far(u,[a.x,a.y])-far(u,[b.x,b.y]))[0]
    if(intruder&&u.kind==='foot'){give(u,{type:'attack',target:intruder.id});continue}
    if(u.morale<45||u.tired>75){if(far(u,YARD)>90)give(u,{type:'move',x:YARD[0],y:YARD[1]});continue}
    const taken=s.walls.findIndex((w,i)=>i&&w.own==='a')
    if(taken>=0&&u.kind==='foot'){give(u,{type:'move',x:WALLS[taken].inside[0],y:WALLS[taken].inside[1]});continue}
    const wall=WALLS.map((_,i)=>i).filter(i=>i&&s.walls[i].own==='d'&&danger[i]>1&&thin(i)<(i===WEST||danger[i]>8?2:1)).sort((a,b)=>thin(a)-thin(b)||danger[b]-danger[a])[0]
    if(wall!==undefined&&!(u===kept&&guard[wall].length)){if(give(u,{type:'man',wall}))guard[wall].push(u);continue}
    if(u.kind==='foot'&&far(u,YARD)>140&&!u.path.length)give(u,{type:'move',x:YARD[0],y:YARD[1]})
    // Archers without a post go back to the western walls.
    if(u.kind==='bow'){const free=[1,3,4,8,5].find(w=>s.walls[w].own==='d'&&!guard[w].length);if(free){give(u,{type:'man',wall:free});guard[free].push(u)}}
  }
}
