// Survey the road from Fengxiang to the pass once, so that the rules know the
// land without drawing it: villages, river crossings, steepness, places where
// men can hide, and what each village can see. Heights come from the offline
// 30 m sheets. Villages, their names and the relay posts are invented.
// Run from the project root with AtlasData in place, after tools/roads.mjs.
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {nativeGrid} from '../web/native-dem.mjs'
import {road,along} from '../mods/guanzhong/road.mjs'
import {course,world,degrees,clearance,within} from '../web/land/features.mjs'
import {layVillage,hash,UNITS} from '../web/land/pattern.mjs'
import {createTown} from '../web/land/towns.mjs'
import {townSize} from '../web/town.mjs'
import places from '../web/data/guanzhong.json' with {type:'json'}
import roads from '../web/data/roads.json' with {type:'json'}

const dir='AtlasData/',scope={}
new Function('globalThis','window',fs.readFileSync(dir+'coverage.js','utf8'))(scope,scope)
const read=async n=>{let out;new Function('AevoraData','window',fs.readFileSync(dir+n+'.js','utf8'))((i,b)=>out=b,{AevoraData:(i,b)=>out=b});return Buffer.from(typeof out==='string'?out:out[n]||Object.values(out)[0],'base64')}
const grid=nativeGrid((scope.AevoraHeights||globalThis.AevoraHeights).tiles,read)
const r=road(),{metre}=r.pass,box=[Infinity,Infinity,-Infinity,-Infinity]
for(const [x,y] of r.points){box[0]=Math.min(box[0],x);box[1]=Math.min(box[1],y);box[2]=Math.max(box[2],x);box[3]=Math.max(box[3],y)}
const M=5000/metre,STEP=25/metre,X=box[0]-M,Y=box[1]-M,W=Math.ceil((box[2]+M-X)/STEP),H=Math.ceil((box[3]+M-Y)/STEP),net=new Float32Array(W*H)
for(let j=0;j<H;j++)for(let i=0;i<W;i++)net[j*W+i]=(await grid.measure((([a,b])=>[Math.max(107.0001,a),b])(degrees(X+i*STEP,Y+j*STEP)))).altitude // no sheet west of 107 E
const height=(x,y)=>{const u=(x-X)/STEP,v=(y-Y)/STEP,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,o=j*W+i;return (net[o]*(1-a)+net[o+1]*a)*(1-b)+(net[o+W]*(1-a)+net[o+W+1]*a)*b}
const biomes=fs.readFileSync('web/data/biomes.bin'),forest=(x,y)=>{const lat=Math.atan(Math.sinh(Math.PI*(1-2*y/UNITS)))/Math.PI;return biomes[(Math.floor((.5-lat)*512)*1024+Math.floor(x/UNITS*1024))*2]/255}

// Water and roads, as the ground shows them.
const sizes={2:[150,0],3:[120,0],4:[70,0],5:[42,1],6:[22,1],7:[10,2],8:[8,2],9:[5,2]}
const rivers=within(JSON.parse(gunzipSync(fs.readFileSync('web/data/streams.json.gz'))).features.map(f=>{const [w,k]=sizes[f.properties.rank]||[8,2];return Object.assign(course(f.geometry.coordinates.map(world),w/.49,k),{w,name:f.properties.name})}),[X,Y,X+W*STEP,Y+H*STEP])
const main=course(r.points,15,0,0),towns=['虢县','宝鸡县'].map(n=>places.find(p=>p.name===n)).map(p=>createTown(p,townSize(p,1100)))
const lanes=[main,...roads.map(q=>course(q.line.map(world),15,0,1)),...Object.values(r.city.paths).map(p=>course(p.map(r.city.globe),18/metre,0,0))]

// Crossings. Small ones on the same spot count once.
const crossings=[]
for(let i=1;i<r.points.length;i++){
  const a=r.points[i-1],b=r.points[i]
  for(const l of rivers)for(let k=1;k<l.p.length;k++){
    const c=l.p[k-1],d=l.p[k],D=(b[0]-a[0])*(d[1]-c[1])-(b[1]-a[1])*(d[0]-c[0])
    if(!D)continue
    const t=((c[0]-a[0])*(d[1]-c[1])-(c[1]-a[1])*(d[0]-c[0]))/D,u=((c[0]-a[0])*(b[1]-a[1])-(c[1]-a[1])*(b[0]-a[0]))/D
    if(t<0||t>=1||u<0||u>=1)continue
    const sin=Math.abs(D)/Math.hypot(b[0]-a[0],b[1]-a[1])/Math.hypot(d[0]-c[0],d[1]-c[1]),half=l.w/2/Math.max(.45,sin)+(l.w>30?9:4),s=r.runs[i-1]+t*(r.runs[i]-r.runs[i-1])
    crossings.push({s:Math.round(s),from:Math.round(s-half),to:Math.round(s+half),w:l.w,name:l.name||'山溪'})
  }
}

// Road grade over 200 m, and the hills on either hand, every 100 m.
const N=Math.floor(r.length/100),grade=[],hide=[]
const near=(s,o)=>{const {at:[x,y],turn}=along(s);return [x+Math.sin(turn)*o/metre,y+Math.cos(turn)*o/metre]}
for(let k=0;k<=N;k++){
  const s=k*100,h=o=>height(...near(s,o)),e=v=>height(...along(v).at)
  grade.push(Math.round(Math.min(.3,Math.abs(e(s+100)-e(s-100))/200)*1000))
  // Cover: a wooded slope that climbs from the road within bowshot.
  hide.push([-1,1].map(q=>{
    const low=h(0),rise=Math.max(...[60,100,150,210].map(o=>(h(q*o)-low)/o)),steep=Math.min(1,Math.max(0,(rise-.08)/.3)),woods=Math.max(.35,forest(...near(s,q*150)))
    return Math.round(9*steep*(.55+.45*woods))}))
}

const slope=(x,y,d=45)=>Math.max(...[[1,0],[0,1],[.7,.7],[-.7,.7]].map(([a,b])=>Math.abs(height(x+a*d/metre,y+b*d/metre)-height(x-a*d/metre,y-b*d/metre))/(2*d)))
const nearest=(x,y)=>{let b=null;for(let s=0;s<=r.length;s+=25){const p=along(s).at,d=Math.hypot(p[0]-x,p[1]-y)*metre;if(!b||d<b.d)b={d,s}}return b}
const clear=(x,y)=>!r.city.keep(x,y,420)&&!r.pass.keep(x,y,420)&&!towns.some(t=>t.keep(x,y,300))
const taken=new Set(),bare=[],sites=[],size=2**11
const add=(i,j,x,y,small)=>{taken.add(i+','+j);sites.push([i,j,Math.round(x),Math.round(y),small])}
const cells=new Set();for(let s=0;s<=r.length;s+=100){const [x,y]=along(s).at;for(let a=-3;a<4;a++)for(let b=-3;b<4;b++)cells.add((Math.floor(x/size)+a)+','+(Math.floor(y/size)+b))}
for(const key of cells){
  const [i,j]=key.split(',').map(Number),x=(i+.15+.7*hash(i-9,j+4))*size,y=(j+.15+.7*hash(i+5,j-13))*size,n=nearest(x,y)
  if(n.d>1300)continue
  if(hash(i+331,j+77)<.5&&slope(x,y)<.06&&forest(x,y)<.8&&clear(x,y)&&n.d>110&&n.s<r.entry+900)add(i,j,x,y,0);else bare.push(key)
}
// The valleys have no broad level ground. A hamlet sits on the best there is.
for(let s=2600;s<r.entry+900;s+=s>42500?900:1800){
  const gap=s>42500?1000:1700
  if(sites.some(([,,x,y])=>Math.abs(nearest(x,y).s-s)<gap))continue
  let best=null
  for(let t=s-400;t<=s+400;t+=50)for(const q of [-1,1])for(let o=80;o<460;o+=30){
    const [x,y]=near(t,q*o),i=Math.floor(x/size),j=Math.floor(y/size)
    if(taken.has(i+','+j)||!clear(x,y)||clearance(rivers,x,y)*metre<45||nearest(x,y).d<70)continue
    const c=slope(x,y,40)+slope(x,y,80)*.5+o/9000
    if(!best||c<best.c)best={c,i,j,x,y,steep:slope(x,y,40)}
  }
  if(best&&best.steep<.2)add(best.i,best.j,best.x,best.y,1)
}
const NAMES='王李张刘赵杨陈白马韩冯段郭罗梁高董田何曹石吕任袁姚杜秦侯彭孟贺康谢雷尚魏巨强焦柳温'.split(''),TAIL={flat:['村','庄','家堡','家营'],hill:['家沟','家坡','家湾','家坪']}
const see=(x,y,s)=>{
  const [u,v]=along(s).at,d=Math.hypot(u-x,v-y)*metre,a=height(x,y)+7,b=height(u,v)+2
  if(d>3500)return false
  for(let t=60;t<d-40;t+=35){const f=t/d;if(height(x+(u-x)*f,y+(v-y)*f)>a+(b-a)*f)return false}
  return true
}
const villages=sites.map(p=>({p,n:nearest(p[2],p[3])})).sort((a,b)=>a.n.s-b.n.s).map(({p,n},k)=>{
  const v=layVillage(...p),gone=[]
  v.houses.forEach((h,i)=>{if(clearance(rivers,h.x,h.y)<26||clearance(lanes,h.x,h.y)<24||slope(h.x,h.y,12)>.3)gone.push(i)})
  const hill=slope(p[2],p[3],150)>.07,sees=[]
  for(let i=0;i<=N;i++)if(see(p[2],p[3],i*100)){if(sees.at(-1)?.[1]===i-1)sees.at(-1)[1]=i;else sees.push([i,i])}
  return {id:'v'+(k+1),name:NAMES[k%NAMES.length]+TAIL[hill?'hill':'flat'][(p[0]*7+p[1]*3)%4],s:Math.round(n.s),cell:[...p,gone],homes:v.houses.length-gone.length,sees:sees.filter(([a,b])=>b>a)}
}).filter(v=>{if(v.homes>=4)return true;bare.push(v.cell[0]+','+v.cell[1]);return false})
villages.forEach((v,k)=>v.id='v'+(k+1))
if(new Set(villages.map(v=>v.name)).size!==villages.length)throw Error('村名重复')

// Two relay posts, by the road, about a third of the way apart.
const posts=[[13500,'虢川驿'],[34000,'陈仓驿'],[47500,'清姜驿']].map(([want,name],k)=>{
  let best=null
  for(let s=want-2200;s<want+2200;s+=50)for(const q of [-1,1]){
    const [x,y]=near(s,q*48),c=slope(x,y,35)+Math.abs(s-want)/60000
    if(clearance(rivers,x,y)*metre<50||clearance(lanes,x,y)*metre<25||!clear(x,y)||villages.some(v=>Math.hypot(v.cell[2]-x,v.cell[3]-y)*metre<260))continue
    if(!best||c<best.c)best={c,s,x,y,q}
  }
  const sees=[];for(let i=0;i<=N;i++)if(see(best.x,best.y,i*100)){if(sees.at(-1)?.[1]===i-1)sees.at(-1)[1]=i;else sees.push([i,i])}
  // The model's front, -v, looks at the road.
  return {id:'y'+(k+1),name,s:best.s,at:[Math.round(best.x),Math.round(best.y)],turn:+(along(best.s).turn+(best.q>0?Math.PI:0)).toFixed(3),sees:sees.filter(([a,b])=>b>a)}
})

// Places where a wooded slope comes down to the road for some way.
const narrows=[]
for(const q of [0,1])for(let k=0,from=-1;k<=N+1;k++){
  const on=k<=N&&(hide[k][q]+(hide[k-1]?.[q]??0)+(hide[k+1]?.[q]??0))/3>=4.2&&k*100<r.entry-200
  if(on&&from<0)from=k
  if(!on&&from>=0){for(let a=from;a<k;a+=9){const b=Math.min(k-1,a+8);if(b-a>=2)narrows.push([a,b,q])}from=-1}
}
const chosen=narrows.map(([a,b,q])=>{
  let top=a;for(let i=a;i<=b;i++)if(hide[i][q]>hide[top][q])top=i
  const spots=[90,120,150,180].map(o=>({o,p:near(top*100,(q?1:-1)*o)})).filter(({p})=>slope(...p,20)<.95&&clearance(rivers,...p)*metre>20)
  return spots.length?{s:top*100,from:a*100,to:b*100,hide:hide[top][q],side:q?1:-1,off:spots[0].o,at:spots[0].p.map(Math.round)}:null
}).filter(Boolean).sort((a,b)=>b.hide-a.hide).reduce((l,n)=>l.some(o=>Math.abs(o.s-n.s)<900)?l:[...l,n],[]).sort((a,b)=>a.s-b.s)
chosen.forEach((n,k)=>n.id='n'+(k+1))
const out={length:Math.round(r.length),grade,hide:hide.map(a=>a[0]*10+a[1]),crossings,villages,bare,posts,narrows:chosen}
fs.writeFileSync('mods/guanzhong/data/valley.json',JSON.stringify(out))
console.log('村',villages.length,'户',villages.reduce((n,v)=>n+v.homes,0),villages.map(v=>v.name+' '+(v.s/1000).toFixed(1)+' '+v.homes).join('　'))
console.log('险段',chosen.map(n=>(n.s/1000).toFixed(1)+':'+n.hide).join(' '),'坡度',Math.max(...grade),grade.reduce((a,b)=>a+b)/grade.length)
console.log(posts.map(p=>p.name+p.s+' '+JSON.stringify(p.sees)).join('\n'),(fs.statSync('mods/guanzhong/data/valley.json').size/1024).toFixed(0)+'KB')
