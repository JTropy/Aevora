// The buildings and people of one city. The land engine owns the camera, the
// ground, the sun and the shadows; this reads simulation state and draws.
import {STREETS,GATES,X,Y,stream} from '../../web/kit/plan.mjs'
import {lotMesh,sceneryMesh} from '../../web/kit/mesh.mjs'
import {cart} from '../../web/land/people.mjs'
import {createMen,ACT,STRIDE} from '../../web/land/men.mjs'
import {FIRE} from './sim.mjs'
import {COLS,EXTENT,GRID,upload} from '../../web/land/objects.mjs'

const PEOPLE=720,CARTS=54,SMOKE=1400

export function createScene(gl,plan,routes){
  const upright=()=>{gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_ALIGNMENT,4)}
  upright()
  const base=upload(gl,lotMesh(plan.lots.map(lot=>({lot,kind:lot.kind})))),scenery=upload(gl,sceneryMesh())
  const men=createMen(gl,{folk:PEOPLE}),wagons=upload(gl,cart(),CARTS)
  let changed=null,changedKey=''

  const texture=(unit_,make)=>{
    const t=gl.createTexture()
    gl.activeTexture(gl.TEXTURE0+unit_);gl.bindTexture(gl.TEXTURE_2D,t);make()
    return t
  }
  const filter=(min,mag=min,wrap=gl.CLAMP_TO_EDGE)=>{
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,min);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,mag)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,wrap);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,wrap)
  }
  const rows=Math.ceil(plan.lots.length/COLS),stateData=new Uint8Array(COLS*rows*4),overData=new Uint8Array(COLS*rows*4)
  const stateTexture=texture(2,()=>{gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,COLS,rows);filter(gl.NEAREST)})
  const overTexture=texture(3,()=>{gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,COLS,rows);filter(gl.NEAREST)})
  const landTexture=texture(4,()=>{gl.texStorage2D(gl.TEXTURE_2D,1,gl.R32F,GRID,GRID);filter(gl.NEAREST)})
  const puffs=gl.createVertexArray(),puffBuffer=gl.createBuffer()
  gl.bindVertexArray(puffs);gl.bindBuffer(gl.ARRAY_BUFFER,puffBuffer);gl.bufferData(gl.ARRAY_BUFFER,SMOKE*16,gl.DYNAMIC_DRAW)
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,16,0);gl.vertexAttribDivisor(0,1);gl.bindVertexArray(null)

  let smoking=0,info={people:1,open:{},aid:false,wind:{dir:0,force:.4}}

  const walkers=crowd(plan,routes)
  function sync(s,overlay=()=>null){
    const list=[],fires=[]
    s.lots.forEach((l,i)=>{
      const p=plan.lots[i],q=i*4,swap=l.k!==p.kind
      stateData[q]=l.s;stateData[q+1]=Math.round(Math.min(1,l.p)*255)
      stateData[q+2]=p.cap?Math.round(255*Math.min(1,l.n/p.cap)):255;stateData[q+3]=swap?255:0
      const c=overlay(l,p)
      overData[q]=c?c[0]:0;overData[q+1]=c?c[1]:0;overData[q+2]=c?c[2]:0;overData[q+3]=c?c[3]:0
      if(swap)list.push({lot:p,kind:l.k})
      if(l.s===FIRE)fires.push(p)
    })
    upright()
    for(const [unit_,t,data] of [[2,stateTexture,stateData],[3,overTexture,overData]]){
      gl.activeTexture(gl.TEXTURE0+unit_);gl.bindTexture(gl.TEXTURE_2D,t);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,COLS,rows,gl.RGBA,gl.UNSIGNED_BYTE,data)
    }
    const key=list.map(l=>l.lot.i+l.kind).join()
    if(key!==changedKey){changedKey=key;changed?.free();changed=list.length?upload(gl,lotMesh(list)):null}
    smoking=0
    if(fires.length){
      const each=Math.max(1,Math.min(14,Math.floor(SMOKE/fires.length))),data=[]
      for(const p of fires)for(let j=0;j<each&&data.length<SMOKE*4;j++)data.push(p.x,p.y,0,(p.i*.6180339+j*.377)%1)
      gl.bindBuffer(gl.ARRAY_BUFFER,puffBuffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,new Float32Array(data))
      smoking=data.length/4
    }
    const pop=s.lots.reduce((n,l)=>n+l.n,0)
    info={people:pop/(s.norm/.016),open:s.roads,wind:s.wind,flow:s.flow??s.norm,norm:s.norm}
  }
  function drawMeshes({u},withFigures){
    gl.uniform1i(u.uState,2);gl.uniform1i(u.uOver,3)
    const one=(m,pass)=>{gl.uniform1i(u.uPass,pass);gl.bindVertexArray(m.vao);gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_INT,0)}
    gl.uniform1i(u.uFigure,0)
    one(base,0);one(scenery,0);if(changed)one(changed,1)
    if(!withFigures)return
    gl.uniform1i(u.uFigure,1)
    men.draw(u)
    for(const [m,n] of [[wagons,walkers.carts]])if(n){gl.bindVertexArray(m.vao);gl.drawElementsInstanced(gl.TRIANGLES,m.count,gl.UNSIGNED_INT,0,n)}
  }
  function bind(){
    ;[stateTexture,overTexture,landTexture].forEach((t,i)=>{gl.activeTexture(gl.TEXTURE2+i);gl.bindTexture(gl.TEXTURE_2D,t)})
  }
  function prepare({cam,floor,time,moving,land}){
    men.begin(cam);walkers.update(time,moving,info,cam.h,men.put,floor);men.end()
    for(const [m,data] of [[wagons,walkers.wagons]]){gl.bindBuffer(gl.ARRAY_BUFFER,m.instances);gl.bufferSubData(gl.ARRAY_BUFFER,0,data)}
    if(land){upright();gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,landTexture);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,GRID,GRID,gl.RED,gl.FLOAT,land)}
  }
  // Smoke goes last, over everything solid.
  function smoke({u}){
    if(!smoking)return
    gl.uniform2f(u.uWind,Math.cos(info.wind.dir)*info.wind.force,Math.sin(info.wind.dir)*info.wind.force)
    gl.bindVertexArray(puffs)
    for(const flame of [1,0]){gl.uniform1i(u.uFlame,flame);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,smoking)}
  }
  return {sync,prepare,bind,drawMeshes,smoke}
}

// Walkers follow the street graph. Their number reflects the population and
// the open roads, but they are decoration and carry no simulation state.
function crowd(plan,roads){
  const lines=[...STREETS,...plan.lanes].map(([x0,y0,x1,y1,w])=>x0===x1
    ?{v:true,at:x0,a:Math.min(y0,y1)+(w>20?0:3),b:Math.max(y0,y1)-3,w}:{v:false,at:y0,a:Math.min(x0,x1)+3,b:Math.max(x0,x1)-3,w})
  lines.forEach(l=>{l.cross=lines.filter(o=>o.v!==l.v&&o.at>=l.a-8&&o.at<=l.b+8&&l.at>=o.a-8&&l.at<=o.b+8).map(o=>({line:o,at:o.at}))})
  const rand=stream(31),wagons=new Float32Array(CARTS*8)
  const robes=[[.38,.43,.47],[.62,.55,.42],[.46,.36,.28],[.72,.67,.55],[.35,.42,.36],[.56,.30,.24],[.30,.33,.42]]
  const wide=lines.filter(l=>l.w>20),streets=lines.filter(l=>l.w>8&&l.w<20)
  const agents=Array.from({length:PEOPLE},(_,i)=>{
    const pool=i%8<4?wide:i%8<6?streets:lines,line=pool[Math.floor(rand()*pool.length)]
    return {line,t:line.a+rand()*(line.b-line.a),dir:rand()<.5?-1:1,side:(rand()-.5)*.72,speed:1+rand()*.45,p:rand()*6,color:robes[i%robes.length]}
  })
  // Inside the walls carts follow the main streets; outside, the real roads.
  const inner={e:[[X,60],[215,60],[215,44]],w:[[-X,60],[210,60],[210,44]],s:[[0,-Y],[0,60],[212,60],[212,44]],n:[[-160,Y],[-160,60],[208,60],[208,44]]}
  const routes=GATES.map(g=>({g,path:[...roads[g.key],...inner[g.key]]}))
  for(const r of routes){r.len=[0];for(let i=1;i<r.path.length;i++)r.len.push(r.len[i-1]+Math.hypot(r.path[i][0]-r.path[i-1][0],r.path[i][1]-r.path[i-1][1]))}
  const loads=Array.from({length:CARTS},(_,i)=>{const r=routes[[0,0,1,0,2,1,3,2][i%8]];return {r,t:rand()*2,speed:.85+rand()*.25}})
  let last=null
  const out={wagons,people:0,carts:0,update(time,moving,info,h,man,floor){
    const dt=last===null?0:Math.min(.1,time-last)*(moving?1:0);last=time
    out.people=Math.max(0,Math.min(PEOPLE,Math.round(PEOPLE*info.people)))
    const scale=Math.min(1.4,Math.max(1,h/600))
    for(let i=0;i<out.people;i++){
      const a=agents[i],before=a.t
      a.t+=a.dir*a.speed*dt;a.p=(a.p+a.speed*dt/STRIDE*6.2832)%6.2832
      const turn=a.line.cross.find(c=>(c.at-before)*(c.at-a.t)<0)
      if(turn&&rand()<.42){const from=a.line;a.line=turn.line;a.t=from.at;a.dir=rand()<.5?-1:1}
      if(a.t<a.line.a){a.t=a.line.a;a.dir=1}else if(a.t>a.line.b){a.t=a.line.b;a.dir=-1}
      const o=a.side*a.line.w+a.dir*.7,x=a.line.v?a.line.at+o:a.t,y=a.line.v?a.t:a.line.at-o
      man('folk',x,y,.12,a.line.v?a.dir*Math.PI/2:a.dir>0?0:Math.PI,a.color,scale*(.93+a.speed%.1),a.p,moving?a.speed/1.3:0,ACT.walk,time%3600+i,floor)
    }
    let n=0
    const busy=Math.min(1,(info.flow??0)/Math.max(1,info.norm??1))
    loads.forEach((c,i)=>{
      const total=c.r.len.at(-1)
      c.t+=c.speed*dt/total
      if(c.t>=2)c.t-=2
      if(!info.open[c.r.g.key]||i/CARTS>.25+busy*.75)return
      const back=c.t>1,s=(back?2-c.t:c.t)*total,k=Math.max(1,c.r.len.findIndex(v=>v>=s))
      const [p,q]=[c.r.path[k-1],c.r.path[k]],f=(s-c.r.len[k-1])/(c.r.len[k]-c.r.len[k-1])
      const dir=Math.atan2(q[1]-p[1],q[0]-p[0])+(back?Math.PI:0)
      wagons.set([p[0]+(q[0]-p[0])*f+Math.sin(dir)*2.6,p[1]+(q[1]-p[1])*f-Math.cos(dir)*2.6,.15,dir,1,1,1,Math.min(2.6,scale)],n++*8)
    })
    out.carts=n
  }}
  return out
}
