// Where Fengxiang meets the land: levelled ground under the walls, moat and
// lake, roads that leave by the gates for real towns, and houses along them.
import {X,Y,GATES,stream} from '../../web/kit/plan.mjs'
import {moat,lake,paintTown} from './ground.mjs'
import {warp,unwarp} from '../../web/kit/warp.mjs'
import {world,within} from '../../web/land/features.mjs'
import {DIM,HALO,FIELD} from '../../web/land/sheet.mjs'
import courses from '../../web/data/roads.json' with {type:'json'}

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),smooth=v=>{v=clamp(v,0,1);return v*v*(3-2*v)}
// Quadratic fit of the 30 m elevation model within a kilometre of the centre.
// Walls and streets need even ground; the model shows today's buildings.
const BED=[785.43,-6.78,9.03,-.76,-.6,-1.63]
const bed=(x,y)=>{x/=1000;y/=1000;return BED[0]+BED[1]*x+BED[2]*y+BED[3]*x*x+BED[4]*x*y+BED[5]*y*y}
const outside=(x,y)=>Math.hypot(Math.max(0,Math.abs(x)-X),Math.max(0,Math.abs(y)-Y))
export function createSite(lnglat,plan){
  const at=world(lnglat),lat=lnglat[1]*Math.PI/180,metre=40075016.686*Math.cos(lat)/2**26
  const local=(ux,uy)=>[(ux-at[0])*metre,(at[1]-uy)*metre],globe=([x,y])=>[at[0]+x/metre,at[1]-y/metre]
  const box=line=>{const b=[Infinity,Infinity,-Infinity,-Infinity];for(const [x,y] of line){b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],y);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],y)}return b}

  // Each inferred road enters by the gate that faces it.
  const aims={e:'岐山县',s:'虢县',w:'汧阳县'},bend={e:[1,0],w:[-1,0],n:[0,1],s:[0,-1]},paths={}
  for(const g of GATES){
    const [dx,dy]=bend[g.key],r=courses.find(r=>[r.from,r.to].includes('凤翔府')&&[r.from,r.to].includes(aims[g.key]))
    const start=[0,24,140,330].map(d=>warp(g.x+dx*d,g.y+dy*d))
    let rest=[[-60,1500],[120,2300],[80,3100],[330,4000],[260,5200],[500,6500]]
    if(r){
      const line=(r.from==='凤翔府'?r.line:[...r.line].reverse()).map(p=>local(...world(p)))
      rest=line.filter(p=>Math.hypot(...p)>2300)
      const a=start.at(-1),b=rest[0],c=[a[0]+dx*700,a[1]+dy*700]
      rest.unshift(...[.2,.4,.6,.8].map(t=>[0,1].map(i=>(1-t)*(1-t)*a[i]+2*t*(1-t)*c[i]+t*t*b[i])))
    }
    paths[g.key]=[...start,...rest]
  }
  const roads=Object.values(paths).map(p=>({line:p.map(globe),width:18,touches:true}))
  // Carts run from the open country to the gate, in plan metres.
  const routes=Object.fromEntries(Object.entries(paths).map(([k,p])=>[k,p.filter(q=>Math.hypot(...q)<3600).reverse().map(q=>unwarp(...q))]))

  // Houses that grew along the road outside each gate.
  const rand=stream(7717),outer=[]
  for(const [key,reach] of [['e',620],['s',480],['w',360],['n',220]]){
    const p=paths[key]
    let run=0
    for(let i=1;i<p.length&&run<reach+80;i++){
      const [a,b]=[p[i-1],p[i]],len=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/len,dy=(b[1]-a[1])/len
      for(let t=0;t<len;t+=15.5){
        const d=run+t
        if(d<82||d>reach)continue
        for(const side of [-1,1])for(let deep=0;deep<(d<reach*.6?2:1);deep++){
          if(rand()<.08+.5*d/reach*(deep+.4))continue
          const off=side*(15+deep*19+rand()*2),x=a[0]+dx*t-dy*off,y=a[1]+dy*t+dx*off
          if(outside(...unwarp(x,y))<62)continue
          // The front, -v in the model, looks back at the road.
          const turn=Math.atan2(dy,dx)+(side>0?0:Math.PI)+(rand()-.5)*.08
          outer.push([...globe([x,y]),turn,deep?2+Math.floor(rand()*2):3+Math.floor(rand()*2),rand()])
        }
      }
      run+=len
    }
  }
  const [wall,bank]=moat.map(l=>l.map(globe)),pond=lake.map(globe),range=1100/metre
  return {at,metre,local,globe,roads,routes,paths,
    // Kept clear of trees, or with a wider margin of whole villages.
    keep(ux,uy,margin=66){
      const [x,y]=local(ux,uy)
      if(Math.abs(x)>1300+margin||Math.abs(y)>1000+margin)return false
      const q=unwarp(x,y)
      return outside(...q)<margin||Math.hypot((x-965)/(175+margin*.3),(y+190)/(275+margin*.3))<1
    },
    suburb:([a,b,c,d])=>outer.filter(([x,y])=>x>=a&&x<c&&y>=b&&y<d),
    // Moat, lake, and the ditch that feeds them from the nearest stream.
    areas(rivers){
      const hole=[...bank,bank[0],...[...wall].reverse()]
      const far=[pond[42][0],pond[42][1]],b=[far[0]-9000,far[1]-9000,far[0]+9000,far[1]+9000]
      let best=null
      for(const l of within(rivers,b))for(const p of l.p){const d=Math.hypot(p[0]-far[0],p[1]-far[1]);if(p[1]>at[1]&&(!best||d<best.d))best={d,p}}
      const ditch=[]
      const run=(from,to,sway)=>{
        const dx=to[0]-from[0],dy=to[1]-from[1],len=Math.hypot(dx,dy),line=Array.from({length:25},(_,i)=>{const t=i/24,o=Math.sin(t*Math.PI)*Math.sin(t*9+1)*sway*len;return [from[0]+dx*t-dy/len*o,from[1]+dy*t+dx/len*o]})
        ditch.push(line)
      }
      run(globe(warp(X+40,-250)),globe([850,-230]),.02)
      if(best&&best.d<9000)run(globe([950,-410]),best.p,.05)
      for(const p of ditch)rivers.push({p,b:box(p),width:9/metre,rank:1})
      return [{p:hole,b:box(bank),hole:true},{p:pond,b:box(pond)}]
    },
    level(data,z,x,y){
      const span=2**(26-z)
      if(x*span>at[0]+range*1.4||(x+1)*span<at[0]-range*1.4||y*span>at[1]+range*1.4||(y+1)*span<at[1]-range*1.4)return
      for(let j=0;j<DIM;j++)for(let i=0;i<DIM;i++){
        const [u,v]=local((x+(i-HALO+.5)/FIELD)*span,(y+(j-HALO+.5)/FIELD)*span),off=outside(u,v),k=j*DIM+i
        if(off<1000)data[k]+=(bed(u,v)-data[k])*(1-smooth((off-430)/570))
      }
    },
    covers(z,x,y){const span=2**(26-z),r=1000/metre;return z>=9&&x*span<at[0]+r&&(x+1)*span>at[0]-r&&y*span<at[1]+r&&(y+1)*span>at[1]-r},
    paint(c,z,x,y){
      const span=2**(26-z),k=992/span/metre,[u,v]=local(x*span,y*span)
      c.setTransform(k,0,0,-k,16-u*k,16+v*k);paintTown(c,plan)
    },
  }
}
