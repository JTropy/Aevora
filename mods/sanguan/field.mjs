// The battlefield: heights, stream, walls and who can go where. Metres from
// the centre, x east and y north. Nothing here knows about the screen.
import net from './data/pass.json' with {type:'json'}
import {REACH,STEP} from './origin.mjs'
export {AT,REACH,STEP} from './origin.mjs'
export const N=2*REACH/STEP+1
const heights=(()=>{const b=atob(net.heights),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return new Int16Array(u.buffer)})()
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export function height(x,y){
  const u=clamp((x+REACH)/STEP,0,N-1.001),v=clamp((y+REACH)/STEP,0,N-1.001),i=Math.floor(u),j=Math.floor(v),p=u-i,q=v-j,o=j*N+i
  return ((heights[o]*(1-p)+heights[o+1]*p)*(1-q)+(heights[o+N]*(1-p)+heights[o+N+1]*p)*q)*net.unit
}

// Walls run between corners. Gates sit in the middle of their own stretch.
const A=[-398,-222],C=[-345,-332],D=[-235,-247],E=[-90,-205],F=[-95,-108],G=[-245,-148]
const mid=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],W1=mid(A,C,.34),W2=mid(A,C,.66)
export const CORNERS=[A,C,D,E,F,G]
export const WALLS=[
  {name:'水栅',a:[-478,-20],b:A},
  {name:'西墙北段',a:A,b:W1},
  {name:'西门',a:W1,b:W2,gate:true},
  {name:'西墙南段',a:W2,b:C},
  {name:'南墙西段',a:C,b:D},
  {name:'南墙东段',a:D,b:E},
  {name:'东门',a:E,b:F,gate:true},
  {name:'北墙东段',a:F,b:G},
  {name:'北墙西段',a:G,b:A},
].map((w,i)=>{
  const dx=w.b[0]-w.a[0],dy=w.b[1]-w.a[1],len=Math.hypot(dx,dy),at=mid(w.a,w.b,.5)
  // The fort lies on the left of every stretch from a to b, east of the palisade.
  const inward=[-dy/len,dx/len]
  return {...w,i,len,at,inward,inside:[at[0]+inward[0]*22,at[1]+inward[1]*22],foot:[at[0]-inward[0]*22,at[1]-inward[1]*22]}
})
export const YARD=[-225,-198],WEST=2,EAST=6
export const STREAM=[[-1600,0],[-1540,25],[-1480,38],[-1430,-2],[-1357,-11],[-1305,-39],[-1163,-44],[-1100,-68],[-1014,-123],[-939,-123],[-837,-176],[-703,-239],[-539,-288],[-458,-231],[-376,-190],[-252,-123],[-100,-80],[43,-77],[111,-27],[152,56],[153,214],[183,330],[253,374],[354,382],[524,320],[620,336],[718,380],[762,442],[907,511],[1017,582],[1152,672],[1178,838],[1247,911],[1349,940],[1451,1068],[1600,1240]]
export const ROAD=[[-1600,-75],[-1350,-125],[-1050,-195],[-800,-285],[-660,-325],[-560,-330],[-470,-305],WALLS[2].at,[-300,-228],YARD,[-150,-172],WALLS[6].at,[-30,-135],[40,-112],[85,-40],[105,60],[110,190],[135,285],[215,345],[330,355],[440,325],[530,293],[640,312],[740,352],[830,415],[920,468],[1040,545],[1170,625],[1235,730],[1245,840],[1290,970],[1400,1090],[1600,1290]]
export const CAMPS={d:[-225,-198],a:[-1330,-150]}
export const EDGE={d:[1560,1255],a:[-1580,-80]}
const segment=(x,y,a,b)=>{const u=b[0]-a[0],v=b[1]-a[1],t=clamp(((x-a[0])*u+(y-a[1])*v)/(u*u+v*v||1),0,1);return Math.hypot(x-a[0]-t*u,y-a[1]-t*v)}
export const toLine=(x,y,line)=>{let d=Infinity;for(let i=1;i<line.length;i++)d=Math.min(d,segment(x,y,line[i-1],line[i]));return d}
export const toWall=(x,y,i)=>segment(x,y,WALLS[i].a,WALLS[i].b)
export function inFort(x,y){
  let c=false
  for(let i=0,j=CORNERS.length-1;i<CORNERS.length;j=i++){const [a,b]=CORNERS[i],[d,e]=CORNERS[j];if(b>y!==e>y&&x<(d-a)*(y-b)/(e-b)+a)c=!c}
  return c
}
const side=(a,b,x,y)=>(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0])
// First wall between two points, or -1.
export function crossing(x0,y0,x1,y1){
  for(const w of WALLS){
    const p=side(w.a,w.b,x0,y0),q=side(w.a,w.b,x1,y1)
    if(p>0===q>0)continue
    if(side([x0,y0],[x1,y1],...w.a)>0!==side([x0,y0],[x1,y1],...w.b)>0)return w.i
  }
  return -1
}

export const STEEP=.95
// Share of marching speed left on a slope.
export const pace=s=>1/(1+(s/.24)**2)
const DIRS=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]]
const edges=new Float32Array(N*N*8),blocks=new Int8Array(N*N*8).fill(-1)
const pos=c=>[(c%N)*STEP-REACH,Math.floor(c/N)*STEP-REACH]
export const nodeAt=(x,y)=>clamp(Math.round((y+REACH)/STEP),0,N-1)*N+clamp(Math.round((x+REACH)/STEP),0,N-1)
for(let c=0;c<N*N;c++)for(let k=0;k<8;k++){
  const x=c%N+DIRS[k][0],y=Math.floor(c/N)+DIRS[k][1]
  if(x<0||y<0||x>=N||y>=N){edges[c*8+k]=Infinity;continue}
  const n=y*N+x,d=Math.hypot(...DIRS[k])*STEP,s=Math.abs(heights[n]-heights[c])*net.unit/d,[x0,y0]=pos(c),[x1,y1]=pos(n)
  // On the made road the going is even, whatever the coarse net says.
  const road=toLine((x0+x1)/2,(y0+y1)/2,ROAD)<23,wet=!road&&toLine((x0+x1)/2,(y0+y1)/2,STREAM)<14
  edges[c*8+k]=s>STEEP&&!road?Infinity:d/pace(road?Math.min(s,.09):s)*(road?.85:wet?2.6:1)
  blocks[c*8+k]=crossing(x0,y0,x1,y1)
}
// Costs from everywhere to one point, for a side that may pass the walls in
// `open`. Follow the returned links downhill.
const known=new Map()
export function field(tx,ty,open){
  const key=nodeAt(tx,ty)+'/'+open.map(Number).join('')
  let f=known.get(key)
  if(f)known.delete(key);else f=search(tx,ty,open)
  known.set(key,f)
  if(known.size>90)known.delete(known.keys().next().value)
  return f
}
function search(tx,ty,open){
  const cost=new Float64Array(N*N).fill(Infinity),next=new Int32Array(N*N).fill(-1),heap=[],goal=nodeAt(tx,ty)
  const push=(f,c)=>{let i=heap.push([f,c])-1;while(i){const p=i-1>>1;if(heap[p][0]<=f)break;heap[i]=heap[p];i=p}heap[i]=[f,c]}
  const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){let i=0;for(;;){let k=2*i+1;if(k>=heap.length)break;if(k+1<heap.length&&heap[k+1][0]<heap[k][0])k++;if(heap[k][0]>=last[0])break;heap[i]=heap[k];i=k}heap[i]=last}return top}
  cost[goal]=0;push(0,goal)
  while(heap.length){
    const [f,c]=pop()
    if(f>cost[c])continue
    for(let k=0;k<8;k++){
      const e=edges[c*8+k]
      if(e===Infinity)continue
      const w=blocks[c*8+k]
      if(w>=0&&!open[w])continue
      const n=c+DIRS[k][0]+DIRS[k][1]*N,g=f+e
      if(g<cost[n]){cost[n]=g;next[n]=c;push(g,n)}
    }
  }
  return {cost,next,goal}
}
export function route(x,y,tx,ty,open){
  const f=field(tx,ty,open)
  let c=nodeAt(x,y)
  // A unit in a narrow spot may stand nearest to a node across a wall.
  const reach=n=>f.cost[n]<Infinity&&(w=>w<0||open[w])(crossing(x,y,...pos(n)))
  if(!reach(c)){
    let best=Infinity,at=-1
    for(let j=-2;j<3;j++)for(let i=-2;i<3;i++){const n=c+i+j*N;if(n<0||n>=N*N||!reach(n))continue;const d=f.cost[n]+Math.hypot(pos(n)[0]-x,pos(n)[1]-y)*3;if(d<best){best=d;at=n}}
    if(at<0)return null
    c=at
  }
  const minutes=f.cost[c],path=[]
  for(let n=c;n>=0&&n!==f.goal;n=f.next[n])path.push(pos(n))
  if(path.length>1)path.shift()
  if((w=>w<0||open[w])(crossing(...(path.at(-1)??[x,y]),tx,ty)))path.push([tx,ty])
  return {path,cost:minutes}
}
export const slope=(x,y)=>Math.hypot(height(x+15,y)-height(x-15,y),height(x,y+15)-height(x,y-15))/30
