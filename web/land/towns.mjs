// Walled towns of the open map, at true scale and on the same ground as the
// rest. Three sizes of plan are invented once and shared; names, positions and
// years come from the place list, streets and houses do not.
import {createPlan,GATES,X,Y,stream} from '../kit/plan.mjs'
import {lotMesh,wallMesh,NONE} from '../kit/mesh.mjs'
import {world} from './features.mjs'
import {DIM,HALO,FIELD} from './sheet.mjs'
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),smooth=v=>{v=clamp(v,0,1);return v*v*(3-2*v)}

function layout(w,h,seed,wide){
  const rand=stream(seed),x=w/2,y=h/2,in_=13,lots=[],streets=[[0,-y,0,y,wide],[-x,0,x,0,wide]],lanes=[]
  const cols=w>600?[-x,-x/2,0,x/2,x]:[-x,0,x],rows=h>520?[-y,-y/2,0,y/2,y]:[-y,0,y]
  for(const c of cols.slice(1,-1))if(c)streets.push([c,-y,c,y,9])
  for(const r of rows.slice(1,-1))if(r)streets.push([-x,r,x,r,9])
  const gap=v=>v?5.5:wide/2,special=w>600?[['temple',108,136],['office',86,92],['market',80,58]]:[['office',74,80],['market',46,36]]
  const add=l=>lots.push({...l,i:NONE,ex:(l.face==='e'||l.face==='w'?l.d:l.w)/2,ey:(l.face==='e'||l.face==='w'?l.w:l.d)/2,seed:Math.floor(rand()*2**31)})
  let turn=0
  for(let i=0;i+1<cols.length;i++)for(let j=0;j+1<rows.length;j++){
    const a=cols[i]+(i?gap(cols[i]):in_),b=cols[i+1]-(i+2<cols.length?gap(cols[i+1]):in_),c=rows[j]+(j?gap(rows[j]):in_),d=rows[j+1]-(j+2<rows.length?gap(rows[j+1]):in_)
    const spot=(i+j*2+seed)%3===0&&turn<special.length?special[turn++]:null,keep=[]
    if(spot){
      const [kind,sw,sd]=spot,s={kind,name:'',x:(a+b)/2,y:j<rows.length/2-1?d-sd/2-3:c+sd/2+3,w:Math.min(sw,b-a-4),d:Math.min(sd,d-c-4),face:'s',rich:2}
      keep.push(s);add(s)
    }
    const n=Math.max(1,Math.round((d-c)/28)),pitch=(d-c)/n
    for(let r=0;r<n;r++){
      const low=c+r*pitch+(r?4:0),high=c+(r+1)*pitch
      if(r)lanes.push([a-4,low-2,b+4,low-2,4])
      for(let u=a;b-u>8;){
        let sw=11+rand()*9;if(b-u-sw<9)sw=b-u
        const main=Math.abs(rows[j+1])<1&&r===n-1||Math.abs(rows[j])<1&&r===0,face=Math.abs(rows[j])<1&&r===0?'s':r===n-1&&Math.abs(rows[j+1])<1?'n':'s',box={x:u+sw/2,y:(low+high)/2}
        const chance=rand();u+=sw
        if(keep.some(k=>Math.abs(k.x-box.x)<k.w/2+sw/2+1&&Math.abs(k.y-box.y)<k.d/2+(high-low)/2+1)||chance>.9)continue
        add({kind:main?'shop':chance>.84?'garden':'home',name:'',...box,face,w:sw-.7,d:high-low-.6,rich:chance<.3?0:chance<.72?1:2})
      }
    }
  }
  const gates=[{key:'e',x,y:0},{key:'w',x:-x,y:0},{key:'s',x:0,y:-y},{key:'n',x:0,y}]
  return {x,y,lots,streets,lanes,gates}
}
const PLANS={
  market:()=>({...layout(300,240,11,11),open:true}),
  county:()=>({...layout(470,410,23,14),height:7.5}),
  prefecture:()=>({...layout(800,680,37,18),height:9.5,moat:30}),
  capital:()=>{const p=createPlan(2207);return {x:X,y:Y,lots:p.lots.map(l=>({...l,i:NONE})),streets:p.streets??[[0,-Y,0,60,26],[-X,60,X,60,26],[-160,-Y,-160,Y,13],[160,-Y,160,Y,13],[-430,-Y,-430,Y,12],[430,-Y,430,Y,12],[-X,-270,X,-270,12],[-X,330,X,330,12]],lanes:p.lanes,gates:GATES,height:10.5,moat:34}},
}
const made=new Map()
const planOf=k=>{if(!made.has(k))made.set(k,PLANS[k]());return made.get(k)}
export const sizeClass=(name,size)=>name.endsWith('镇')?'market':size>=.99?'capital':size>=.8?'prefecture':'county'
export const meshOf=kind=>{const p=planOf(kind);return [lotMesh(p.lots.map(lot=>({lot,kind:lot.kind}))),...p.open?[]:[wallMesh(p.x,p.y,p.gates,p.height)]]}

export function createTown(place,size){
  const kind=sizeClass(place.name,size),plan=planOf(kind),at=world(place.at),metre=40075016.686*Math.cos(place.at[1]*Math.PI/180)/2**26
  let h=0;for(const c of place.name)h=Math.imul(h^c.codePointAt(0),16777619)
  const turn=((h>>>8)%1000/1000-.5)*.24,C=Math.cos(turn),S=Math.sin(turn)
  const globe=(x,y)=>[at[0]+(x*C-y*S)/metre,at[1]-(x*S+y*C)/metre]
  const local=(ux,uy)=>{const x=(ux-at[0])*metre,y=(at[1]-uy)*metre;return [x*C+y*S,y*C-x*S]}
  const outside=(x,y)=>Math.hypot(Math.max(0,Math.abs(x)-plan.x),Math.max(0,Math.abs(y)-plan.y)),R=Math.hypot(plan.x,plan.y)
  const ring=g=>{const p=[],X=plan.x+g,Y=plan.y+g,c=[[-X,-Y],[X,-Y],[X,Y],[-X,Y],[-X,-Y]];for(let i=0;i<4;i++)for(let k=0;k<12;k++){const x=c[i][0]+(c[i+1][0]-c[i][0])*k/12,y=c[i][1]+(c[i+1][1]-c[i][1])*k/12,q=g>30?1+.012*Math.sin(x/60+y/47+h%7):1;p.push(globe(x*q,y*q))}p.push(p[0]);return p}
  const reach=(R+900)/metre
  return {place,kind,at,turn,C,S,R,plan,plane:null,asked:false,
    keep:(ux,uy,margin=plan.moat?66:24)=>Math.abs(ux-at[0])*metre<R+margin&&Math.abs(uy-at[1])*metre<R+margin&&outside(...local(ux,uy))<margin,
    touches:(z,x,y,r=reach)=>{const s=2**(26-z);return x*s<at[0]+r&&(x+1)*s>at[0]-r&&y*s<at[1]+r&&(y+1)*s>at[1]-r},
    // Level ground: the plane that best fits the elevation model under it.
    fit(data,z,x,y){
      const span=2**(26-z),m=Array.from({length:3},()=>[0,0,0,0])
      for(let j=0;j<DIM;j++)for(let i=0;i<DIM;i++){
        const u=((x+(i-HALO+.5)/FIELD)*span-at[0])*metre,v=(at[1]-(y+(j-HALO+.5)/FIELD)*span)*metre
        if(outside(u*C+v*S,v*C-u*S)>60)continue
        const b=[1,u/1000,v/1000]
        for(let r=0;r<3;r++){for(let k=0;k<3;k++)m[r][k]+=b[r]*b[k];m[r][3]+=b[r]*data[j*DIM+i]}
      }
      for(let c=0;c<3;c++)for(let r=0;r<3;r++)if(r!==c){const f=m[r][c]/m[c][c];for(let k=c;k<4;k++)m[r][k]-=f*m[c][k]}
      const p=m.map((r,i)=>r[3]/r[i])
      if(p.every(Number.isFinite)){const g=Math.hypot(p[1],p[2]),k=Math.min(1,45/g);this.plane=[p[0],p[1]*k/1000,p[2]*k/1000]}
    },
    level(data,z,x,y){
      const span=2**(26-z),p=this.plane
      for(let j=0;j<DIM;j++)for(let i=0;i<DIM;i++){
        const u=((x+(i-HALO+.5)/FIELD)*span-at[0])*metre,v=(at[1]-(y+(j-HALO+.5)/FIELD)*span)*metre,off=outside(u*C+v*S,v*C-u*S)
        if(off<480){const k=j*DIM+i;data[k]+=(p[0]+p[1]*u+p[2]*v-data[k])*(1-smooth((off-80)/400))}
      }
    },
    area:plan.moat?[{p:[...ring(plan.moat+13),...ring(18).reverse()],hole:true}]:[],
    paint(c,put){
      const line=([x0,y0,x1,y1,w],color,less=0)=>{c.beginPath();c.moveTo(...put(...globe(x0,y0)));c.lineTo(...put(...globe(x1,y1)));c.strokeStyle=color;c.lineWidth=(w-less)*put.scale;c.stroke()}
      const g=plan.open?6:14,area=(grow,color)=>{const X=plan.x+grow,Y=plan.y+grow;c.beginPath();for(const p of [[-X,-Y],[X,-Y],[X,Y],[-X,Y]])c.lineTo(...put(...globe(...p)));c.closePath();c.fillStyle=color;c.fill()}
      if(!plan.open)area(g,'#a08c5e')
      area(0,'#ad966a')
      for(const g of plan.gates){const o=plan.open?0:26,dx=Math.sign(Math.abs(g.x)===plan.x?g.x:0),dy=dx?0:Math.sign(g.y);line([g.x-dx*8,g.y-dy*8,g.x+dx*o,g.y+dy*o,11],'#bfa574')}
      for(const s of plan.streets){line(s,'#9d865a');line(s,s[4]>16?'#c9b388':'#bda679',2.4)}
      for(const s of plan.lanes)line(s,'#b59d70')
    },
    // Bend a road that ends here so that it comes in by the nearest gate.
    enter(line){
      const dist=p=>Math.hypot(p[0]-at[0],p[1]-at[1])*metre,back=dist(line[0])>dist(line.at(-1)),l=back?[...line].reverse():line
      if(dist(l[0])>50)return line
      const rest=l.filter(p=>dist(p)>R+700)
      if(!rest.length)return line
      const [u,v]=local(...rest[0]);let best=plan.gates[0],top=-Infinity
      for(const g of plan.gates){const e=Math.abs(Math.abs(g.x)-plan.x)<1,s=e?Math.sign(g.x)*u:Math.sign(g.y)*v;if(s>top){top=s;best=g}}
      const e=Math.abs(Math.abs(best.x)-plan.x)<1,dx=e?Math.sign(best.x):0,dy=e?0:Math.sign(best.y)
      const a=[best.x+dx*150,best.y+dy*150],c=[best.x+dx*480,best.y+dy*480]
      const curve=[.2,.4,.6,.8].map(t=>[0,1].map(i=>(1-t)*(1-t)*a[i]+2*t*(1-t)*c[i]+t*t*[u,v][i]))
      const out=[[best.x,best.y],[best.x+dx*50,best.y+dy*50],a,...curve].map(p=>globe(...p)).concat(rest)
      return back?out.reverse():out
    },
    corners:()=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>globe(a*plan.x,b*plan.y))}
}
