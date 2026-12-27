// Survey the other roads of Guanzhong once: farm villages beside them, water
// they cross, and how heavy the going is. Heights are the same sheets the live
// ground uses. Villages are invented; the courses of the roads are inferred.
// Run from the project root with AtlasData in place, after tools/valley.mjs.
import fs from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {nativeGrid} from '../web/native-dem.mjs'
import {heightStore} from '../web/surface.mjs'
import {settlePlains} from '../web/landforms.mjs'
import {course,world,clearance,within} from '../web/land/features.mjs'
import {layVillage,hash,UNITS} from '../web/land/pattern.mjs'
import {FIELD,HALO,DIM} from '../web/land/sheet.mjs'
import {ROADS,lineOf,townOf,pointOn,metreAt} from '../mods/guanzhong/lines.mjs'
import {road} from '../mods/guanzhong/road.mjs'
import index from '../web/data/heights.json' with {type:'json'}
import valley from '../mods/guanzhong/data/valley.json' with {type:'json'}

const dir='AtlasData/',scope={}
new Function('globalThis','window',fs.readFileSync(dir+'coverage.js','utf8'))(scope,scope)
const read=async n=>{let out;new Function('AevoraData','window',fs.readFileSync(dir+n+'.js','utf8'))((i,b)=>out=b,{AevoraData:(i,b)=>out=b});return Buffer.from(typeof out==='string'?out:out[n]||Object.values(out)[0],'base64')}
const native=nativeGrid((scope.AevoraHeights||globalThis.AevoraHeights).tiles,read),base=heightStore(index,fs.readFileSync('web/data/heights.bin'))
const Z=13,SPAN=2**(26-Z),sheets=new Map()
async function load(points,margin){
  const need=new Set()
  for(const [x,y] of points)for(const a of [-margin,margin])for(const b of [-margin,margin])need.add(Math.floor((x+a)/SPAN)+'/'+Math.floor((y+b)/SPAN))
  for(const key of need)if(!sheets.has(key)){
    const [x,y]=key.split('/').map(Number),p=await base.patch(Z,x,y,FIELD,HALO,Z);await native.refine(p,Z,x,y,FIELD,HALO);settlePlains(p,Z,y,FIELD,HALO);sheets.set(key,p.heights)
  }
}
const height=(x,y)=>{
  const X=Math.floor(x/SPAN),Y=Math.floor(y/SPAN),d=sheets.get(X+'/'+Y);if(!d)return NaN
  const u=HALO+(x/SPAN-X)*FIELD-.5,v=HALO+(y/SPAN-Y)*FIELD-.5,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,o=j*DIM+i
  return (d[o]*(1-a)+d[o+1]*a)*(1-b)+(d[o+DIM]*(1-a)+d[o+DIM+1]*a)*b
}
const biomes=fs.readFileSync('web/data/biomes.bin'),forest=(x,y)=>{const lat=Math.atan(Math.sinh(Math.PI*(1-2*y/UNITS)))/Math.PI;return biomes[(Math.floor((.5-lat)*512)*1024+Math.floor(x/UNITS*1024))*2]/255}
const sizes={2:[150,0],3:[120,0],4:[70,0],5:[42,1],6:[22,1],7:[10,2],8:[8,2],9:[5,2]}
const rivers=JSON.parse(gunzipSync(fs.readFileSync('web/data/streams.json.gz'))).features.map(f=>{const [w,k]=sizes[f.properties.rank]||[8,2];return Object.assign(course(f.geometry.coordinates.map(world),w/.49,k),{w,name:f.properties.name})})
const lines=ROADS.map((_,k)=>lineOf(k)),trunk=road(),ways=[...lines.map(l=>course(l.points,30,0,0)),course(trunk.points,30,0,0)]
const towns=[...new Set(ROADS.flatMap(r=>[r.from,r.to]))].map(townOf).filter(Boolean)
const settled=new Set([...valley.villages.map(v=>v.cell[0]+','+v.cell[1]),...valley.bare]),size=2**11,cells=new Map(),roads=[]
for(const [k,l] of lines.entries()){
  await load(Array.from({length:Math.ceil(l.length/1500)+1},(_,i)=>pointOn(l,i*1500).at),3600)
  // Crossings, once per stream and place.
  const cross=[],near=within(rivers,course(l.points,0,0,0).b)
  for(let i=1;i<l.points.length;i++){
    const a=l.points[i-1],b=l.points[i]
    for(const q of near){if(q.b[0]>Math.max(a[0],b[0])||q.b[2]<Math.min(a[0],b[0])||q.b[1]>Math.max(a[1],b[1])||q.b[3]<Math.min(a[1],b[1]))continue;for(let n=1;n<q.p.length;n++){
      const c=q.p[n-1],d=q.p[n],D=(b[0]-a[0])*(d[1]-c[1])-(b[1]-a[1])*(d[0]-c[0]);if(!D)continue
      const t=((c[0]-a[0])*(d[1]-c[1])-(c[1]-a[1])*(d[0]-c[0]))/D,u=((c[0]-a[0])*(b[1]-a[1])-(c[1]-a[1])*(b[0]-a[0]))/D
      if(t<0||t>=1||u<0||u>=1)continue
      const sin=Math.abs(D)/Math.hypot(b[0]-a[0],b[1]-a[1])/Math.hypot(d[0]-c[0],d[1]-c[1])
      cross.push([Math.round(l.runs[i-1]+t*(l.runs[i]-l.runs[i-1])),Math.round(q.w/Math.max(.45,sin)),q.w>=70?q.name||'':''])
    }}
  }
  cross.sort((a,b)=>a[0]-b[0]);const kept=[];for(const c of cross){const p=kept.at(-1);if(p&&c[0]-p[0]<(c[1]+p[1])/2+12){if(c[1]>p[1])kept[kept.length-1]=c}else kept.push(c)}
  // Weight of the going for every kilometre, in hundredths of level road.
  const heavy=[]
  for(let s=0;s<l.length;s+=1000){let e=0,n=0;for(let t=s;t<Math.min(l.length,s+1000);t+=100){const g=Math.min(.3,Math.abs(height(...pointOn(l,t+100).at)-height(...pointOn(l,t-100).at))/200);e+=1+Math.min(.7,(g/.14)**2);n++}heavy.push(Math.round(e/n*100))}
  if(heavy.some(Number.isNaN))throw Error('缺高程 '+ROADS[k].from+ROADS[k].to)
  roads.push({a:ROADS[k].from,b:ROADS[k].to,length:Math.round(l.length),heavy,cross:kept})
  for(let s=0;s<=l.length;s+=250){const [x,y]=pointOn(l,s).at,m=metreAt(y);for(let a=-2;a<3;a++)for(let b=-2;b<3;b++){
    const i=Math.floor(x/size)+a,j=Math.floor(y/size)+b,key=i+','+j,px=(i+.15+.7*hash(i-9,j+4))*size,py=(j+.15+.7*hash(i+5,j-13))*size,d=Math.hypot(px-x,py-y)*m,c=cells.get(key)
    if(!settled.has(key)&&(!c||d<c.d))cells.set(key,{i,j,x:px,y:py,d,k,s})
  }}
}
const slope=(x,y,d)=>{const m=metreAt(y);return Math.max(...[[1,0],[0,1],[.95,.32],[-.32,.95]].map(([a,b])=>Math.abs(height(x+a*d/m,y+b*d/m)-height(x-a*d/m,y-b*d/m))/(2*d)))}
const villages=[]
for(const c of cells.values()){
  const {i,j,x,y}=c
  if(c.d<110||c.d>1400||hash(i+331,j+77)>=.5||!(slope(x,y,44)<.055&&slope(x,y,140)<.055)||forest(x,y)>=.8||trunk.city.keep(x,y,420)||towns.some(t=>t.keep(x,y,300)))continue
  const v=layVillage(i,j,x,y,0),box=[x-v.r,y-v.r,x+v.r,y+v.r],wet=within(rivers,box,120),lanes=within(ways,box,120),gone=[]
  v.houses.forEach((h,n)=>{if(clearance(wet,h.x,h.y)<26||clearance(lanes,h.x,h.y)<17)gone.push(n)})
  const homes=v.houses.length-gone.length;if(homes<5)continue
  villages.push([c.k,Math.round(c.s/10),i,j,homes,...gone.length?[gone]:[]])
}
villages.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
fs.writeFileSync('mods/guanzhong/data/plain.json',JSON.stringify({roads,villages}))
console.log('路',roads.length,'条',Math.round(roads.reduce((n,r)=>n+r.length,0)/1000),'公里；村',villages.length,'户',villages.reduce((n,v)=>n+v[4],0),(fs.statSync('mods/guanzhong/data/plain.json').size/1024).toFixed(0)+'KB')
console.log(roads.map(r=>`${r.a}—${r.b} ${(r.length/1000).toFixed(0)}km ×${(r.heavy.reduce((a,b)=>a+b)/r.heavy.length/100).toFixed(2)} ${r.cross.filter(c=>c[1]>=70).map(c=>c[2]+c[1]).join('/')}`).join('\n'))
