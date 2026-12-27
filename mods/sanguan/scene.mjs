// Draws the battle. Men, arrows and smoke follow the state of the fight and
// never change it. Every man in the ranks is one figure.
import {fortMesh,figure,TOP} from './mesh.mjs'
import {WALLS,CAMPS,YARD,WEST,EAST,toWall} from './field.mjs'
import {upload} from '../../web/land/objects.mjs'
import {createMen,stride,ACT,WALK,JOG,RUN,BRISK} from '../../web/land/men.mjs'
import {stream} from '../../web/kit/plan.mjs'

export const NET=321
const LIMIT={ram:8,ladder:60,banner:48,arrow:900,door:2},MEN={spear:5600,sword:4000,cross:1000,bow:3000},FALLEN=3000,SMOKE=160
const TINT={d:[.70,.24,.16],a:[.22,.27,.38]},FLAG={d:[.80,.20,.13],a:[.16,.24,.42]}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))

export function createScene(gl){
  const upright=()=>{gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_ALIGNMENT,4)}
  upright()
  const fort=upload(gl,fortMesh()),kinds=Object.fromEntries(Object.entries(LIMIT).map(([k,n])=>[k,{mesh:upload(gl,figure(k),n),rows:new Float32Array(n*8),n:0}]))
  const men=createMen(gl,MEN)
  const land=gl.createTexture()
  gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,land);gl.texStorage2D(gl.TEXTURE_2D,1,gl.R32F,NET,NET)
  for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.NEAREST)
  for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE)
  const blank=gl.createTexture()
  gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,blank);gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,1,1)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
  const puffs=gl.createVertexArray(),puffBuffer=gl.createBuffer()
  gl.bindVertexArray(puffs);gl.bindBuffer(gl.ARRAY_BUFFER,puffBuffer);gl.bufferData(gl.ARRAY_BUFFER,SMOKE*16,gl.DYNAMIC_DRAW)
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,16,0);gl.vertexAttribDivisor(0,1);gl.bindVertexArray(null)
  let smoking=0
  const troops=createTroops()

  function prepare(view){
    if(view.net){upright();gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,land);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,NET,NET,gl.RED,gl.FLOAT,view.net)}
    for(const k of Object.values(kinds))k.n=0
    const put=(kind,x,y,z,turn,c,size)=>{const k=kinds[kind];if(k.n<LIMIT[kind])k.rows.set([x,y,z,turn,c[0],c[1],c[2],size],k.n++*8)}
    men.begin(view.cam)
    const fires=troops.update(view,put,men.put)
    men.end()
    for(const k of Object.values(kinds))if(k.n){gl.bindBuffer(gl.ARRAY_BUFFER,k.mesh.instances);gl.bufferSubData(gl.ARRAY_BUFFER,0,k.rows.subarray(0,k.n*8))}
    smoking=Math.min(SMOKE,fires.length/4)
    if(smoking){gl.bindBuffer(gl.ARRAY_BUFFER,puffBuffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,new Float32Array(fires.slice(0,smoking*4)))}
  }
  return {prepare,reset:troops.reset,counts:()=>({...Object.fromEntries(Object.entries(kinds).map(([k,v])=>[k,v.n])),...troops.counts(),...men.counts()}),sample:troops.sample,
    bind(){[blank,blank,land].forEach((t,i)=>{gl.activeTexture(gl.TEXTURE2+i);gl.bindTexture(gl.TEXTURE_2D,t)})},
    drawMeshes({u},people){
      gl.uniform1i(u.uState,2);gl.uniform1i(u.uOver,3);gl.uniform1i(u.uPass,0);gl.uniform1i(u.uFigure,0)
      gl.bindVertexArray(fort.vao);gl.drawElements(gl.TRIANGLES,fort.count,gl.UNSIGNED_INT,0)
      if(!people)return
      gl.uniform1i(u.uFigure,1)
      for(const k of Object.values(kinds))if(k.n){gl.bindVertexArray(k.mesh.vao);gl.drawElementsInstanced(gl.TRIANGLES,k.mesh.count,gl.UNSIGNED_INT,0,k.n)}
      men.draw(u)
    },
    smoke({u}){
      if(!smoking)return
      gl.uniform2f(u.uWind,.32,.14);gl.bindVertexArray(puffs)
      for(const flame of [1,0]){gl.uniform1i(u.uFlame,flame);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,smoking)}
    }}
}

// Every man walks to his own place in the ranks at a man's speed, so a unit on
// the march strings out along its path and closes up again when it halts.
const FILE=1.05,DEPTH=1.45,ABREAST=5,VOLLEY=14,FLIGHT=55
function createTroops(){
  const rand=stream(909)
  let units=new Map(),fallen=[],arrows=[],battle=null,clock=0
  const reset=()=>{units=new Map();fallen=[];arrows=[]}
  const ladders=w=>{const n=Math.max(2,Math.min(6,Math.floor(w.len/8)));return Array.from({length:n},(_,i)=>{const t=(i+.5)/n;return [w.a[0]+(w.b[0]-w.a[0])*t-w.inward[0]*3.4,w.a[1]+(w.b[1]-w.a[1])*t-w.inward[1]*3.4]})}
  // rate: how many times faster than life the clock runs, nothing when it stands.
  function update({battle:s,at,dt,rate,h,ground,relief},put,man){
    if(s!==battle){battle=s;reset()}
    const size=clamp(h/600,1,1.4),fires=[],sim=dt*rate,live=dt*Math.min(rate,BRISK)
    clock=(clock+live)%5040
    const shooting=new Map(s.shots)
    for(const u of s.units){
      let g=units.get(u.id)
      const [x,y]=at(u),born=!g
      if(!g){g={men:[],trail:[[x,y]],rams:[]};units.set(u.id,g)}
      const head=g.trail[0]
      if(Math.hypot(x-head[0],y-head[1])>3){
        // A leap, as after reading a save, takes the men along at once.
        if(Math.hypot(x-head[0],y-head[1])>600)g.trail=[]
        g.trail.unshift([x,y]);if(g.trail.length>90)g.trail.pop()
      }
      const want=u.state==='gone'?0:Math.ceil(u.men),tint=TINT[u.side]
      // The minute's losses fall one by one, and the last man fills the gap.
      for(let over=g.men.length-want;over>0&&g.men.length;over--){
        if(u.state!=='gone'&&!(rand()<sim/18))continue
        const i=Math.floor(rand()*g.men.length),m=g.men[i],last=g.men.pop()
        if(i<g.men.length)g.men[i]=last
        if(u.state!=='gone'||rand()<.3){fallen.push([m.x,m.y,m.z>TOP*.8?m.z:0,m.turn+(rand()-.5),tint,0,m.kind]);if(fallen.length>FALLEN)fallen.shift()}
      }
      while(g.men.length<want){const j=rand(),k=rand();g.men.push({x,y,z:0,turn:u.face,j,k,p:k*6.28,a:0,s:0,kind:u.kind==='bow'?u.side==='d'&&u.name.startsWith('神臂')?'cross':'bow':u.kind==='foot'&&j<.38?'sword':'spear',c:tint.map(v=>v*(.82+k*.34))})}
      if(!want)continue
      const n=g.men.length,wall=u.on>=0?WALLS[u.on]:null,storm=!wall&&u.order.type==='storm'&&!u.path.length&&u.kind==='foot'&&toWall(u.x,u.y,u.order.wall)<40&&s.ladders>=100?WALLS[u.order.wall]:null
      const moving=u.path.length>0&&!wall,rout=u.state==='rout',c=Math.cos(u.face),q=Math.sin(u.face)
      if(!moving)g.trail.length=1
      const ram=u.kind==='ram'?Math.ceil(u.men/76):0,crew=ram*24
      const cols=moving?rout?8:ABREAST:Math.max(4,Math.ceil(Math.sqrt(n*2.6))),rows=Math.ceil(n/cols),rungs=storm?ladders(storm):null
      const clash=u.state==='ok'&&u.kind==='foot'&&s.tick-(u.clash??-9)<3,target=u.state==='ok'&&shooting.get(u.id),foe=target===undefined||target===false?null:units.get(target)
      const top=wall?wall.gate?[5.6,4.6,-5.5]:[1.9,.7,-.6]:null,per=wall?Math.floor((wall.len-4)/(wall.gate?1.15:1.05)):0
      const lift=wall?(wall.gate?ground(...wall.at)*relief:0):0
      for(let r=0;r<ram;r++){
        // Each engine rolls no faster than its crew can push.
        const o=(r-(ram-1)/2)*7,tx=x+c*5+q*o,ty=y+q*5-c*o,e=g.rams[r]??=born?{x:tx,y:ty,turn:u.face}:{x:tx,y:ty,turn:u.face},d=Math.hypot(tx-e.x,ty-e.y),f=d>300?1:Math.min(1,1.2*sim/(d||1))
        e.x+=(tx-e.x)*f;e.y+=(ty-e.y)*f;e.go=sim>0&&f*d/sim>.1
        let w=u.face-e.turn;w=Math.atan2(Math.sin(w),Math.cos(w));e.turn+=w*Math.min(1,live*.8)
        e.roll=!u.path.length&&u.order.type==='storm'?Math.sin(clock*2.2)*.9:0
        put('ram',e.x+Math.cos(e.turn)*e.roll,e.y+Math.sin(e.turn)*e.roll,.05,e.turn,[1,1,1],1)
      }
      let seg=0,run=0
      for(let i=0;i<n;i++){
        const m=g.men[i],row=Math.floor(i/cols),col=i%cols-(cols-1)/2
        let tx,ty,tz=0,face=u.face,act=ACT.walk,when=clock+m.k*6,near=4.5
        if(wall&&i<per*3){
          // Three ranks along the walk behind the parapet; a gate tower is wider.
          const t=((i%per)+.5)/per*(wall.len-4)+2+(m.j-.5)*.3,o=top[Math.floor(i/per)]+(m.k-.5)*.2,cx=wall.a[0]+(wall.b[0]-wall.a[0])*t/wall.len,cy=wall.a[1]+(wall.b[1]-wall.a[1])*t/wall.len
          tx=cx-wall.inward[0]*o;ty=cy-wall.inward[1]*o;tz=TOP+(wall.gate?2+lift:ground(cx,cy)*relief)-ground(tx,ty)*relief
          face=Math.atan2(-wall.inward[1],-wall.inward[0]);near=wall.gate?9:5
        }else if(wall){
          // Those who find no room above wait at the foot of the steps.
          const k=i-per*3,line=Math.max(6,Math.floor(wall.len/1.1)),t=((k%line)+.5)/line*wall.len+(m.j-.5)*.4,o=(wall.gate?10:7)+Math.floor(k/line)*1.4+(m.k-.5)*.4
          tx=wall.a[0]+(wall.b[0]-wall.a[0])*t/wall.len+wall.inward[0]*o;ty=wall.a[1]+(wall.b[1]-wall.a[1])*t/wall.len+wall.inward[1]*o
          face=Math.atan2(-wall.inward[1],-wall.inward[0])
        }else if(storm&&i<rungs.length*6){
          // Up the ladder, a fight at the top, and down again.
          const r=rungs[i%rungs.length],w=(clock*(.03+.008*m.j)+Math.floor(i/rungs.length)/6)%1,f=.94*(1-Math.abs(2*w-1)),o=3.5*(1-f)
          tx=r[0]-storm.inward[0]*o;ty=r[1]-storm.inward[1]*o;tz=f*TOP;near=1.3
          face=Math.atan2(storm.inward[1],storm.inward[0])
        }else if(i<crew){
          const e=g.rams[Math.floor(i/24)],k=i%24,out=k%4>1?2.35:1,side=(k%2?1:-1)*out,a=-2.7+Math.floor(k/4)*1.08
          const C=Math.cos(e.turn),S=Math.sin(e.turn),f=a+(out<2?e.roll:0);tx=e.x+C*f-S*side;ty=e.y+S*f+C*side;face=e.turn;if(e.go||e.roll)act=ACT.push
        }else if(moving){
          // Back along the way it came. Files that have not set out yet wait.
          const back=row*DEPTH*(rout?1.5:1)+m.j*(rout?9:.3)
          while(seg<g.trail.length-1){const l=Math.hypot(g.trail[seg][0]-g.trail[seg+1][0],g.trail[seg][1]-g.trail[seg+1][1]);if(run+l>=back)break;run+=l;seg++}
          if(seg>=g.trail.length-1&&back>run+.01){tx=m.x;ty=m.y;face=m.turn}
          else{
            const p=g.trail[seg],r=g.trail[Math.min(seg+1,g.trail.length-1)],d=Math.hypot(r[0]-p[0],r[1]-p[1]),f=d?Math.min(1,(back-run)/d):0,ux=d?(p[0]-r[0])/d:c,uy=d?(p[1]-r[1])/d:q
            const side=col*(rout?1.9:FILE)+(m.k-.5)*(rout?1.6:.25)
            tx=p[0]+(r[0]-p[0])*f-uy*side;ty=p[1]+(r[1]-p[1])*f+ux*side
          }
        }else{
          const a=(rows/2-row)*DEPTH+(m.j-.5)*.35,b=col*FILE+(m.k-.5)*.25
          tx=x+c*a-q*b;ty=y+q*a+c*b
        }
        let dx=tx-m.x,dy=ty-m.y,d=Math.hypot(dx,dy),went=0
        if(born||d>400){m.x=tx;m.y=ty;m.z=tz;m.turn=face}
        else if(sim>0){
          if(d<near&&(tz>0||m.z>0)&&Math.abs(tz-m.z)>.02||tz===0&&m.z>0){
            // Between the ground and the wall: steps or a ladder.
            const v=(storm&&d<near&&m.z>0?1.4:.7)*sim,w=tz-m.z;m.z+=clamp(w,-v,v);if(Math.abs(w)>.4){act=ACT.climb;when=clock*4+m.k*6}
          }
          if(!(tz===0&&m.z>.4)&&d>.04){
            const v=(rout?RUN:d>14?JOG:WALK)*(.94+m.j*.12)*sim,f=Math.min(1,v/d)
            m.x+=dx*f;m.y+=dy*f;went=d*f
            if(d>.5&&went/sim>.25)face=Math.atan2(dy,dx)
          }
          if(storm&&tz>0&&d<near){act=ACT.climb;when=clock*4+m.k*6;went=0}
          stride(m,went,sim,live)
          let w=face-m.turn;w=Math.atan2(Math.sin(w),Math.cos(w));m.turn+=w*Math.min(1,live*6)
        }else if(storm&&tz>0&&d<near)act=ACT.climb
        if(act===ACT.walk&&m.a<.3){
          if(clash&&(wall?i<per:row<3)){act=ACT.strike;when=clock*(1.9+m.j)+m.k*6.28}
          else if(foe&&(!wall||i<per*3)){
            // Loose, span, take aim: about four shots a minute.
            when=clock/VOLLEY+m.k;act=ACT.shoot
            const shot=Math.floor(when-.05);if(shot!==m.s){
              if(live&&m.s&&foe.men.length&&arrows.length<LIMIT.arrow){
                const r=foe.men[Math.floor(rand()*foe.men.length)],ax=r.x+(rand()-.5)*7,ay=r.y+(rand()-.5)*7
                arrows.push([m.x,m.y,ground(m.x,m.y)*relief+m.z+1.4,ax,ay,ground(ax,ay)*relief+r.z+.5,0,FLIGHT/Math.max(20,Math.hypot(ax-m.x,ay-m.y))])
              }
              m.s=shot
            }
            const w=Math.atan2(foe.trail[0][1]-m.y,foe.trail[0][0]-m.x)-m.turn;m.turn+=Math.atan2(Math.sin(w),Math.cos(w))*Math.min(1,live*4)
          }
        }
        man(m.kind,m.x,m.y,m.z+.02,m.turn+(m.k-.5)*.3,m.c,size*(.95+m.j*.1),m.p,m.a,act,when,ground(m.x,m.y)*relief+m.z)
      }
      if(storm)for(const [lx,ly] of rungs)put('ladder',lx,ly,0,Math.atan2(storm.inward[1],storm.inward[0]),[1,1,1],1.06)
      const m=g.men[Math.min(n-1,Math.floor(cols/2))];put('banner',m.x-Math.cos(m.turn)*.35,m.y-Math.sin(m.turn)*.35,m.z,.5+Math.sin(clock*1.3+u.id)*.16,FLAG[u.side],size)
    }
    WALLS.forEach((w,i)=>{if(i)put('banner',w.at[0]+w.inward[0]*1.8,w.at[1]+w.inward[1]*1.8,TOP+(w.gate?2:0),.6+Math.sin(clock*1.1+i)*.18,FLAG[s.walls[i].own],1.15)})
    ;[WEST,EAST].forEach((g,k)=>{const w=WALLS[g];if(s.gate[k]>0){const shake=!k&&s.tick-(s.ramming??-9)<2&&rate?Math.sin(clock*21)*.12:0;put('door',w.at[0]-w.inward[0]*(7.2+shake),w.at[1]-w.inward[1]*(7.2+shake),(ground(...w.at)-ground(w.at[0]-w.inward[0]*7.2,w.at[1]-w.inward[1]*7.2))*relief,Math.atan2(-w.inward[1],-w.inward[0]),[1,1,1],1)}})
    for(const f of fallen){f[5]=Math.min(1,f[5]+live*1.3);man(f[6],f[0],f[1],f[2],f[3],f[4],size,0,0,ACT.fall,f[5],ground(f[0],f[1])*relief+f[2])}
    arrows=arrows.filter(a=>(a[6]+=live*a[7])<1)
    for(const [x0,y0,z0,x1,y1,z1,f] of arrows){
      const ax=x0+(x1-x0)*f,ay=y0+(y1-y0)*f,arc=Math.hypot(x1-x0,y1-y0)*.4*f*(1-f)
      put('arrow',ax,ay,z0+(z1-z0)*f+arc-ground(ax,ay)*relief,Math.atan2(y1-y0,x1-x0),[1,1,1],clamp(h/250,.55,1.3))
    }
    // Cooking fires, and burning oil under the wall.
    const [cx,cy]=CAMPS.a
    ;[[-30,34],[62,-34],[-78,-22],[104,26]].forEach(([a,b],i)=>{for(let k=0;k<2;k++)fires.push(cx+a,cy+b,-1.6,(i*.31+k*.47)%1)})
    for(let k=0;k<2;k++)fires.push(YARD[0]+44,YARD[1]+26,-1.6,(.17+k*.5)%1)
    if(s.fire&&s.tick-s.fire.t<24)for(let k=0;k<26;k++)fires.push(s.fire.x+((k*7)%13-6)*1.5,s.fire.y+((k*5)%11-5)*1.5,0,(k*.377)%1)
    return fires
  }
  // For checks: every man in the field, and where some of one unit stand.
  const counts=()=>{const n={foot:0,bow:0,fallen:fallen.length};for(const u of battle?.units??[]){const k=u.kind==='bow'?'bow':'foot';n[k]+=units.get(u.id)?.men.length??0}return n}
  return {update,reset,counts,sample:id=>units.get(id)?.men.map(m=>[m.x,m.y,m.z,m.a])}
}
