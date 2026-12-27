// Draws crowds of people. Those near the eye get the fine model, the rest
// plainer ones; all take the same pose. Units are metres.
import {human,speck,ACT} from './people.mjs'
import {upload} from './objects.mjs'
export {ACT}
const ARMS={spear:1,sword:1,cross:2,bow:3,folk:4},ROW=12,NEAR=52,FINE=420,MID=130,PLAIN=900,FAR=340

// Where the camera stands, from the inverse of its matrix.
export function eyeOf(cam){const m=cam.inverse;return [m[8]/m[11],m[9]/m[11],m[10]/m[11]]}

// limits: the most of each kind, for example {spear:4000}.
export function createMen(gl,limits){
  const kinds=Object.entries(limits).map(([kind,n])=>({kind,arms:ARMS[kind],lods:[Math.min(n,FINE),Math.min(n,PLAIN),n,n].map((most,k)=>({most,n:0,rows:new Float32Array(most*ROW),mesh:upload(gl,k<2?human(kind,!k):speck(kind,k>2),most,true)}))}))
  const of=Object.fromEntries(kinds.map(k=>[k.kind,k]))
  let ex=0,ey=0,ez=0,m=null,W=1,U=1,V=1
  return {
    begin(cam){[ex,ey,ez]=eyeOf(cam);m=cam.matrix;W=Math.hypot(m[3],m[7],m[11]);U=Math.hypot(m[0],m[4],m[8]);V=Math.hypot(m[1],m[5],m[9]);for(const k of kinds)for(const l of k.lods)l.n=0},
    // z is what the shader adds to: the ground, or nothing where it finds that.
    // up is the height as drawn; whoever is four metres out of view is left out.
    put(kind,x,y,z,turn,color,size,phase,stride,act,clock,up){
      const dx=x-ex,dy=y-ey,dz=up-ez,d=dx*dx+dy*dy+dz*dz,w=m[3]*x+m[7]*y+m[11]*up+m[15]
      if(w<-4*W||Math.abs(m[0]*x+m[4]*y+m[8]*up+m[12])>Math.abs(w)+4*(U+W)||Math.abs(m[1]*x+m[5]*y+m[9]*up+m[13])>Math.abs(w)+4*(V+W))return
      const {lods}=of[kind],l=d<NEAR*NEAR&&lods[0].n<lods[0].most?lods[0]:d<MID*MID&&lods[1].n<lods[1].most?lods[1]:lods[d<FAR*FAR?2:3]
      if(l.n>=l.most)return
      const r=l.rows,i=l.n++*ROW
      r[i]=x;r[i+1]=y;r[i+2]=z;r[i+3]=turn;r[i+4]=color[0];r[i+5]=color[1];r[i+6]=color[2];r[i+7]=size
      r[i+8]=phase;r[i+9]=stride;r[i+10]=act;r[i+11]=clock
    },
    end(){let all=0;for(const k of kinds)for(const l of k.lods)if(l.n){all+=l.n;gl.bindBuffer(gl.ARRAY_BUFFER,l.mesh.instances);gl.bufferSubData(gl.ARRAY_BUFFER,0,l.rows.subarray(0,l.n*ROW))}return all},
    draw(u){
      const every=(from,count)=>{for(const k of kinds){gl.uniform1i(u.uArms,k.arms);for(const l of k.lods)if(l.n){gl.bindVertexArray(l.mesh.vao);gl.drawElementsInstanced(gl.TRIANGLES,count??l.mesh.count-from,gl.UNSIGNED_INT,from*4,l.n)}}}
      // Bodies first, unblended, so that hidden ones cost little. The first six
      // corners of each model are its shadow, which lets the ground through.
      every(6)
      gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.depthMask(false)
      every(0,6)
      gl.depthMask(true);gl.disable(gl.BLEND);gl.uniform1i(u.uArms,0)
    },
    counts:()=>({near:kinds.reduce((n,k)=>n+k.lods[0].n,0),far:kinds.reduce((n,k)=>n+k.lods.reduce((m,l)=>m+l.n,0)-k.lods[0].n,0)}),
  }
}

// How a body gets about: metres a second at a walk, hurrying, and in flight.
export const WALK=1.75,JOG=2.6,RUN=3.4,STRIDE=1.5
// The clock may run fast; legs and arms never move at more than this many times life.
export const BRISK=2.5
export function stride(m,went,sim,live){
  const v=sim>0?went/sim:0
  m.a+=(Math.min(1.7,v/1.12)-m.a)*Math.min(1,live*7)
  if(m.a<.02)m.a=0
  m.p=(m.p+Math.min(went,3.6*live)/STRIDE*6.2832)%6.2832
}
