import years from './data/history/index.json' with {type:'json'}
import east from './data/east/index.json' with {type:'json'}
import cities from './data/point-history.json' with {type:'json'}
import names from './data/names.json' with {type:'json'}

export {years,east}
export const phase = y=>!Number.isInteger(y)||y===0?undefined:east.find(e=>e.from<=y&&e.to>=y)
export const labelAt = (pt,y)=>cities.find(c=>c.year===y&&distance(c.at,pt)<1.2)
export function eastName(p,y){
  const n=p.NAME.replace(/\s*·\s*/g,'、')
  if(p.layer==='region')return n
  if(n==='宋' && y>=960)return y<1127?'北宋':'南宋'
  if(n==='金')return '金朝'
  if(n==='唐')return '唐朝'
  if(n==='清')return '清朝'
  if(n==='明')return '明朝'
  if(n==='元')return '元朝'
  if(n.startsWith('日本（'))return '日本'
  if(n==='大理国')return '大理'
  if(n==='高丽国')return '高丽'
  if(n==='辽朝')return '辽'
  return n
}
export const mapKey = (year,china)=>china&&phase(year)?phase(year).file:period(year)
export const eastYears=()=>[...new Set([...east.map(p=>p.from),...cities.map(p=>p.year),east.at(-1).to])].sort((a,b)=>a-b)

export const fmt = y => (y<0?'公元前 ':'')+Math.abs(y)+' 年'
export const short = y => (y<0?'前':'')+Math.abs(y)
export const containsYear = (t,y)=> t.from<=y && t.to>=y
export const clamp = (n,a,b)=>Math.max(a,Math.min(n,b))
export const indexAt = year => years.findLastIndex(v=>v<=year)
export const period = y=>!Number.isInteger(y)||y===0||y>years.at(-1)?undefined:years[indexAt(y)]
export function yearValue(s) {
  const m=String(s).trim().replace(/年$/,'').replaceAll(/\s/g,'').match(/^(公元前|前|-|公元)?(\d{1,4})$/)
  if(!m) return null
  const y=Number(m[2])*(m[1]&&m[1]!=='公元'?-1:1)
  return y && y>=years[0] && y<=years.at(-1)?y:null
}
export const fc = (features=[])=>({type:'FeatureCollection',features})
export const polygons = g=>g.type==='Polygon'?[g.coordinates]:g.coordinates
export const lang = n => Object.hasOwn(names,n)?names[n]:n
export const lonWrap = x=>((x+180)%360+360)%360-180
const culture = /文化|族群|原住民|采集|部落|诸族|部族|游牧|部众|人群|文明|族$|人$|农民|狩猎|部群|cultures?|hunter|forag|chiefdoms|tribes|peoples|farmers|aboriginal|nomad/i

// Keep the source as evidence. A chronologically impossible polygon is withheld,
// never silently reassigned to another state. See docs/校勘.md.
const conflicts = {
  500:['Jin Empire'],700:['Sui Empire','Koguryo','Paekche','Sasanian Empire','Sasanian dependencies'],
  1000:['Kingdom of Sukhotai'],1100:['Kingdom of Sukhotai'],
  1200:['Liao','Song Empire','Fatimid Caliphate','Buwayhid Emirates','Buyid dynasty'],
  1400:['Great Khanate'],1700:['Dutch Formosa','Post-Ming Warlords'],
  1715:['Post-Ming Warlords'],1914:['Manchu Empire'],1920:['Manchu Empire'],1930:['Manchu Empire'],1938:['Manchu Empire']
}
export function identity(p,y) {
  let n=p.NAME
  if(p.layer){
    const label=eastName(p,y)
    return {label,code:label,kind:p.layer==='region'?'一级政区':culture.test(label)?'文化与族群':'历史区域'}
  }
  if(!n) return {label:'缺少区域记录',kind:'空白',code:''}
  if(conflicts[y]?.includes(n)) return {label:'疆域待核',kind:'待核',code:'',warning:'底图标为“'+lang(n)+'”，与所选年代冲突，暂不推定实际边界。'}
  let label=lang(n), warning=''
  if(n==='Song Empire' && y<=1100)label='北宋'
  if(n==='Han'||n==='Han Empire')label=y<0?'西汉':'东汉'
  if(n==='Imperial Japan (Fujiwara)'||n==='Shogun Japan (Kamakura)')label='日本'
  if(n==='Great Khanate'&&[1279,1300].includes(y))label='元朝'
  if(n==='Korea'&&y>=918&&y<=1392)label='高丽'
  if(n==='Korea'&&y>=1393&&y<1897)label='朝鲜'
  if(n==='Nan Chao'&&y>=1000&&y<=1200) {
    label='大理'
    warning='原图沿用南诏之名。按当地朝代改标大理，边界沿用源图，仅供示意。'
  }
  if(n==='Manchu Empire'&&y>=1650&&y<=1900) label='清朝'
  if(n==='Ming Chinese Empire'||n==='Ming Empire')label='明朝'
  if(n==='Tang Empire')label='唐朝'
  if(n==='Tibet'&&y>=900&&y<=1200)label='吐蕃诸部'
  if(n==='Xixia'&&y===1000)label='党项'
  if(n==='Xixia'&&y>1000)label='西夏'
  if(n==='Liao'&&y<=1100)label='辽'
  if(n==='Chagatai Khanate'&&y>=1492)warning='原图将大片北方草原概括为同一范围，分部及控制范围待校。'
  if(n==='Zhoa'||n==='Xia') {label='中原地区';warning='上古分布示意，不据此推定王朝的边界。'}
  if(n==='White Russia'&&y===1930)label='苏联'
  if(n==='USSR'&&y===1920){label='俄国内战时期';warning='该期原名与年代不符，疆域仅表大致范围。'}
  if(n==='Kingdom of Brazil'&&y>=1822&&y<1889)label='巴西帝国'
  if(n==='Zaire'&&(y===1960||y>=1997))label='刚果（金）'
  if(n==='Thai Kingdoms'&&y<0||n==='Thai'&&y<0||n==='Tai'&&y<0) {label='早期人群分布';warning='人群归属与分布有待复核。'}
  const isCulture=culture.test(label+' '+n)||culture.test(label)||n==='Zhoa'||n==='Xia'||/culture|tribe/i.test(p.TYPE||'')
  return {label,code:label,kind:isCulture?'文化与族群':'历史区域',warning}
}

export function distance(a,b) {
  const r=Math.PI/180, h=Math.sin((b[1]-a[1])*r/2)**2+Math.cos(a[1]*r)*Math.cos(b[1]*r)*Math.sin((b[0]-a[0])*r/2)**2
  return 12742*Math.asin(Math.sqrt(Math.min(1,h)))
}
export function insideRing([x,y],ring) {
  let odd=false
  for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const [a,b]=ring[i],[c,d]=ring[j]
    if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a) odd=!odd
  }
  return odd
}
export const inside = (pt,poly)=>insideRing(pt,poly[0])&&!poly.slice(1).some(r=>insideRing(pt,r))
export function bounds(ring) {
  let x=180,y=90,X=-180,Y=-90
  for(const [a,b] of ring){x=Math.min(x,a);X=Math.max(X,a);y=Math.min(y,b);Y=Math.max(Y,b)}
  return [x,y,X,Y]
}
export const covers = ([x,y,X,Y],[a,b])=>x<=a&&a<=X&&y<=b&&b<=Y
export const hit = (data,pt)=>data.features.filter(f=>f.properties.NAME&&polygons(f.geometry).some(p=>inside(pt,p)))
export const at = (data,pt)=>hit(data,pt).at(-1)

// Get an interior anchor, even in concave or multipart territory. Prefer the
// most central long horizontal section, ignoring holes and narrow peninsulas.
export function representative(g) {
  let best=null
  for(const poly of polygons(g)) {
    const outer=poly[0]
    const [w,s,e,n]=bounds(outer)
    const cos=Math.cos((n+s)*Math.PI/360), box=(e-w)*(n-s)*cos
    if(best && box<best.area) continue
    let area=0
    for(let i=1;i<outer.length;i++) area+=(outer[i][0]-w)*(outer[i-1][1]-s)-(outer[i-1][0]-w)*(outer[i][1]-s)
    area=Math.abs(area)*cos/2
    if(best && area<=best.area)continue
    let score=-1,center=outer[0]
    for(let j=1;j<12;j++) {
      const y=s+(n-s)*j/12, cuts=[]
      for(const ring of poly) for(let i=1;i<ring.length;i++){
        const [a,b]=ring[i-1],[c,d]=ring[i]
        if((b>y)!==(d>y))cuts.push(a+(c-a)*(y-b)/(d-b))
      }
      cuts.sort((a,b)=>a-b)
      for(let k=1;k<cuts.length;k+=2){
        const val=(cuts[k]-cuts[k-1])*(1-0.68*Math.abs(j-6)/6)
        if(val>score){score=val;center=[(cuts[k]+cuts[k-1])/2,y]}
      }
    }
    best={center,area,box:[w,s,e,n]}
  }
  return best
}
export function regions(fc,y){
  const records=[]
  for(const f of fc.features){
    const i=identity(f.properties,y)
    if(!i.code)continue
    const meta=representative(f.geometry)
    if(!meta)continue
    records.push({...meta,...i,raw:f.properties.NAME,id:f.id})
  }
  return records.sort((a,b)=>b.area-a.area)
}
export function compact(rows) {
  const result=[]
  for(const row of rows) {
    const prev=result.at(-1)
    if(prev && prev.name===row.name)prev.last=row.year
    else result.push({...row,last:row.year})
  }
  return result
}
export const bytes = b64=>Uint8Array.fromBase64?Uint8Array.fromBase64(b64):Uint8Array.from(atob(b64),c=>c.charCodeAt(0))
export async function unzip(b64) {
  const stream=new Blob([bytes(b64)]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).json()
}
