// Lay plausible road courses between Guanzhong towns of 1100 on real terrain.
// The town pairs and least-cost courses are inferred; they are not a survey of
// Song roads. Run from the project root when town positions change.
import fs from 'node:fs'
import index from '../web/data/heights.json' with {type:'json'}
import places from '../web/data/guanzhong.json' with {type:'json'}
import world from '../web/data/places.json' with {type:'json'}
import {heightStore,lonLatToWorld} from '../web/surface.mjs'

const Z=10,N=256*2**Z,box=[105.6,33.0,110.6,35.7]
const [x0,y0]=lonLatToWorld([box[0],box[3]]),[x1,y1]=lonLatToWorld([box[2],box[1]])
const X=Math.floor(x0*N),Y=Math.floor(y0*N),W=Math.ceil(x1*N)-X,H=Math.ceil(y1*N)-Y
const store=heightStore(index,fs.readFileSync('web/data/heights.bin'))
const h=new Float32Array(W*H)
for(let ty=Math.floor(Y/256);ty<=(Y+H)/256;ty++)for(let tx=Math.floor(X/256);tx<=(X+W)/256;tx++){
  const {heights}=await store.patch(Z,tx,ty,256,0)
  for(let j=0;j<256;j++)for(let i=0;i<256;i++){
    const a=tx*256+i-X,b=ty*256+j-Y
    if(a>=0&&b>=0&&a<W&&b<H)h[b*W+a]=heights[j*256+i]
  }
}
const step=40075016.686*Math.cos(34.4*Math.PI/180)/N
console.log('格网',W,H,'每格',step.toFixed(0),'米')
const towns=places.filter(p=>p.kind!=='山峰'&&p.kind!=='地名')
const cellOf=p=>{const [x,y]=lonLatToWorld(p.at);return Math.floor(y*N-Y)*W+Math.floor(x*N-X)}
const used=new Uint8Array(W*H),D=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]
function route(from,to){
  const cost=new Float64Array(W*H).fill(Infinity),back=new Int32Array(W*H).fill(-1),heap=[]
  const tx=to%W,ty=Math.floor(to/W),guess=c=>Math.hypot(c%W-tx,Math.floor(c/W)-ty)*step*.55
  const push=(f,c)=>{let i=heap.push([f,c])-1;while(i){const p=i-1>>1;if(heap[p][0]<=f)break;heap[i]=heap[p];i=p}heap[i]=[f,c]}
  const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){let i=0;for(;;){let k=2*i+1;if(k>=heap.length)break;if(k+1<heap.length&&heap[k+1][0]<heap[k][0])k++;if(heap[k][0]>=last[0])break;heap[i]=heap[k];i=k}heap[i]=last}return top}
  cost[from]=0;push(guess(from),from)
  while(heap.length){
    const [f,c]=pop()
    if(c===to)break
    if(f>cost[c]+guess(c)+1e-6)continue
    const cx=c%W,cy=Math.floor(c/W)
    for(const [dx,dy] of D){
      const x=cx+dx,y=cy+dy
      if(x<0||y<0||x>=W||y>=H)continue
      const n=y*W+x,d=Math.hypot(dx,dy)*step,s=Math.abs(h[n]-h[c])/d
      const g=cost[c]+d*(1+(s/.07)**2)*(used[n]?.55:1)
      if(g<cost[n]){cost[n]=g;back[n]=c;push(g+guess(n),n)}
    }
  }
  const path=[];for(let c=to;c>=0;c=back[c])path.push(c)
  path.forEach(c=>{used[c]=1})
  return path.reverse()
}
const far=(a,b)=>Math.hypot((a.at[0]-b.at[0])*.825,a.at[1]-b.at[1])*111
// Relative neighbours: join two towns unless a third lies between them.
const pairs=[]
for(const a of towns)for(const b of towns)if(a.name<b.name&&far(a,b)<150&&!towns.some(c=>c!==a&&c!==b&&Math.max(far(a,c),far(b,c))<far(a,b)))pairs.push([a,b])
pairs.sort((p,q)=>q[0].rank-p[0].rank||far(...p)-far(...q))
// Main roads that the rule misses: the post road down the Wei valley, and
// those that meet at Jingzhao. They follow the courses laid before them.
const capital=world.find(p=>p.name==='京兆府')
const find=n=>n==='京兆府'?capital:places.find(p=>p.name===n)
for(const [a,b] of [['岐山县','扶风县'],['武功县','兴平县'],['兴平县','京兆府'],['泾阳县','京兆府'],['秦渡镇','京兆府'],['临潼县','京兆府'],['蓝田县','京兆府']])pairs.push([find(a),find(b)])
const lnglat=c=>[((c%W+X+.5)/N)*360-180,Math.atan(Math.sinh(Math.PI*(1-2*(Math.floor(c/W)+Y+.5)/N)))*180/Math.PI]
const roads=pairs.map(([a,b])=>{
  let line=route(cellOf(a),cellOf(b)).map(lnglat)
  line[0]=a.at;line[line.length-1]=b.at
  // Thin the staircase, then round it.
  line=line.filter((_,i)=>i===0||i===line.length-1||i%3===0)
  for(let k=0;k<3;k++)line=line.map((p,i)=>i&&i<line.length-1?p.map((v,j)=>(line[i-1][j]+2*v+line[i+1][j])/4):p)
  return {from:a.name,to:b.name,line:line.map(p=>p.map(v=>+v.toFixed(5)))}
})
fs.writeFileSync('web/data/roads.json',JSON.stringify(roads.filter(r=>r.line.length>1)))
console.log(roads.length,'条',roads.map(r=>r.from+'—'+r.to).join('　'))
