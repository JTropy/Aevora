// The rest of Guanzhong: county towns and the villages along the other roads,
// and the way from each of them to Fengxiang. Everything from there passes
// through the city, by its east or west gate. Surveyed by tools/plain.mjs.
// Village names, stocks and militia are invented. No DOM or drawing.
import plain from './data/plain.json' with {type:'json'}
import valley from './data/valley.json' with {type:'json'}
import {hash} from '../../web/land/pattern.mjs'
import {HOME,ROADS,lineOf,placeAt,pointOn,measure,metreAt} from './lines.mjs'
import {world} from '../../web/land/features.mjs'
import {road} from './road.mjs'

const {roads}=plain,size=2**11
// Shortest ways over the roads, as a tree with the city at its root.
const FERRY=2100,ferry=(c,k)=>c[1]<70?c[1]*.8:roads[k].cross.find(o=>o[1]>=70&&o[2]===c[2])===c?FERRY:FERRY/5
const tables=roads.map((r,k)=>{
  const marks=[0],sums=[0]
  r.heavy.forEach((h,i)=>{const to=Math.min(r.length,(i+1)*1000);let e=(to-i*1000)*h/100;for(const c of r.cross)if(c[0]>=i*1000&&c[0]<(i+1)*1000)e+=ferry(c,k);marks.push(to);sums.push(sums[i]+e)})
  return {marks,sums}
})
const lerp=(xs,ys,x)=>{let a=0,b=xs.length-1;if(x<=xs[0])return ys[0];if(x>=xs[b])return ys[b];while(b-a>1){const m=a+b>>1;if(xs[m]<=x)a=m;else b=m}return ys[a]+(ys[b]-ys[a])*(x-xs[a])/((xs[b]-xs[a])||1)}
const tree=new Map([[HOME,{e:0,s:0}]])
for(let changed=true;changed;){
  changed=false
  roads.forEach((r,k)=>{for(const [a,b] of [[r.a,r.b],[r.b,r.a]]){
    const t=tree.get(a);if(!t)continue
    const e=t.e+tables[k].sums.at(-1);if(!(tree.get(b)?.e<=e)){tree.set(b,{e,s:t.s+r.length,up:a,k});changed=true}
  }})
}
const gateOf=n=>{for(;;){const t=tree.get(n);if(t.up===HOME)return n==='岐山县'?'e':'w';n=t.up}}

// County towns and garrison towns, with what their granaries usually hold.
const KIND=n=>n==='京兆府'?['府',6000,600]:n.endsWith('州')?['州',2400,300]:n.endsWith('县')?['县',900,120]:n.endsWith('镇')?['镇',300,40]:null
export const TOWNS=[...tree.keys(),'虢县','宝鸡县'].filter(n=>n!==HOME&&KIND(n)).map(name=>{
  const [x,y]=world(placeAt(name).at),t=tree.get(name),[rank,store,militia]=KIND(name),trunk=t?null:road().marks[name==='虢县'?0:1]
  return {id:'c'+name,name,town:true,rank,store,militia,homes:0,x,y,...t?{far:true,s:t.s,e:t.e,gate:gateOf(name)}:{s:trunk}}
})
const FIRST='王李张刘赵杨陈白马韩冯段郭罗梁高董田何曹石吕任袁姚杜秦侯彭孟贺康谢雷尚魏巨强焦柳温孙宋郑唐许邓曾萧程蔡潘余叶苏卢蒋贾丁薛阎范方邹熊陆孔崔毛邱顾龙万钱汤尹黎易常武乔赖龚文庞樊殷施陶洪翟安倪严牛俞章鲁葛毕聂丛齐庄涂左耿祁甘'.split(''),LAST=['村','庄','堡','家营','家庄','家堡','家寨','家河','家坡','家坪','坊','家滩'],SIDE=['东','西','南','北','上','下','前','后','大','小']
const seat=new Map(TOWNS.map(t=>[t.name,t]))
export const VILLAGES=plain.villages.map(([k,s10,i,j,homes,gone=[]],n)=>{
  const s=s10*10,r=roads[k],x=(i+.15+.7*hash(i-9,j+4))*size,y=(j+.15+.7*hash(i+5,j-13))*size,sum=lerp(tables[k].marks,tables[k].sums,s)
  // By whichever end of its road the city is nearer.
  const a=tree.get(r.a),b=tree.get(r.b),ea=a.e+sum,eb=b.e+tables[k].sums.at(-1)-sum,first=ea<=eb
  return {id:'f'+i+'.'+j,homes,cell:[i,j,Math.round(x),Math.round(y),0,gone],x,y,far:true,k,off:s,first,s:first?a.s+s:b.s+r.length-s,e:Math.min(ea,eb),n}
})
{
  const used=new Set(valley.villages.map(v=>v.name))
  for(const v of VILLAGES){
    for(let t=0;;t++){
      const h=q=>hash(v.cell[0]*5+t*31+q,v.cell[1]*3-q*7),name=(t>3?SIDE[Math.floor(h(3)*SIDE.length)%SIDE.length]:'')+FIRST[Math.floor(h(1)*FIRST.length)%FIRST.length]+LAST[Math.floor(h(2)*LAST.length)%LAST.length]
      if(!used.has(name)){used.add(name);v.name=name;break}
    }
    const r=roads[v.k],up=v.first?r.a:r.b
    // Which county it answers to is guessed from the nearer county town.
    let best=null;for(const t of TOWNS)if(t.rank!=='镇'){const d=Math.hypot(t.x-v.x,t.y-v.y);if(!best||d<best.d)best={d,t}}
    {const [x,y]=world(placeAt(HOME).at);if(Math.hypot(x-v.x,y-v.y)<best.d)best={t:null}}
    v.of=best.t?.name??HOME;v.gate=up===HOME?(r.a===HOME?r.b:r.a)==='岐山县'?'e':'w':gateOf(up)
  }
}
export const FAR=[...TOWNS,...VILLAGES]
const byId=new Map(FAR.map(p=>[p.id,p]))
export const under=t=>VILLAGES.filter(v=>v.of===t.name)

// The whole way from a place to the city: metres count from the city gate, as
// on the road to the pass. Laid when someone first walks it.
const laid=new Map()
export function wayOf(id){
  if(laid.has(id))return laid.get(id)
  const p=byId.get(id),legs=[],marks=[]
  let at=p.name
  if(!p.town){
    // From the village straight to its road, then along it to the nearer end.
    const l=lineOf(p.k),q=pointOn(l,p.off).at,part=p.first?l.points.filter((_,i)=>l.runs[i]<p.off).reverse():l.points.filter((_,i)=>l.runs[i]>p.off)
    legs.push([q,...part]);at=p.first?roads[p.k].a:roads[p.k].b
  }
  const names=[]
  while(at!==HOME){const t=tree.get(at),l=lineOf(t.k);names.push([at,legs.length]);legs.push([world(placeAt(at).at)]);legs.push(ROADS[t.k].from===at?l.points:[...l.points].reverse());at=t.up}
  const back=[];legs.forEach((l,i)=>{for(const [n,k] of names)if(k===i)marks.push([n,back.length]);back.push(...l)})
  const points=back.reverse(),runs=measure(points),length=runs.at(-1),towns=marks.map(([n,i])=>[n,runs[points.length-1-i]])
  const w={id,points,runs,length,towns,gate:p.gate,weight:Math.max(1,p.e/length),at:s=>pointOn(w,s)}
  laid.set(id,w);if(laid.size>60)laid.delete(laid.keys().next().value)
  return w
}
export function whereOn(way,s){
  const near=way.towns.reduce((a,t)=>!a||Math.abs(t[1]-s)<Math.abs(a[1]-s)?t:a,null)
  if(s<1500)return '到凤翔府'+(way.gate==='e'?'东':'西')+'门外'
  return (near&&Math.abs(near[1]-s)<900?'正过'+near[0]:near&&Math.abs(near[1]-s)<9000?'近'+near[0]:'在途')+'　离凤翔 '+Math.round(s/1000)+' 公里'
}
// Where these roads cross water, for the eye: bridges small, ferries large.
export const CROSSINGS=roads.flatMap((r,k)=>r.cross.map(([s,w,name])=>({k,s,w,name})))
export const crossingAt=c=>{const l=lineOf(c.k),half=c.w/2+(c.w>30?9:4),p=pointOn(l,c.s);return {l,from:c.s-half,to:c.s+half,at:p.at,turn:p.turn,metre:metreAt(p.at[1])}}
