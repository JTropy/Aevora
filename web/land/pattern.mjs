// World-locked patterns shared by the ground shader and the objects on it.
// One unit is 1/2^26 of the world width, about half a metre in Guanzhong.
// Everything here is decoration generated from position, not a survey.
export const UNITS=2**26
export function hash(x,y){
  let n=Math.imul(x,1597334677)^Math.imul(y,3812015801)
  n^=n>>>16;n=Math.imul(n,2246822519);n^=n>>>13
  return (n&65535)/65535
}
export const HASH=`
float hash(ivec2 p){
  uvec2 a=uvec2(p)*uvec2(1597334677u,3812015801u);uint n=a.x^a.y;n^=n>>16;n*=2246822519u;n^=n>>13;
  return float(n&65535u)/65535.;
}`
export const FIELD=10
// Centre of a patch of fields that share one orientation, in units.
export function patch(i,j){return [(i+.18+.64*hash(i,j))*2**FIELD,(j+.18+.64*hash(i+71,j-37))*2**FIELD]}
// Distance to the lane between two patches of fields.
export function lane(x,y){
  const i=Math.floor(x/2**FIELD),j=Math.floor(y/2**FIELD)
  let a=Infinity,b=Infinity
  for(let u=-1;u<2;u++)for(let v=-1;v<2;v++){
    const p=patch(i+u,j+v),d=Math.hypot(p[0]-x,p[1]-y)
    if(d<a){b=a;a=d}else if(d<b)b=d
  }
  return (b-a)/2
}
export const VILLAGE=11
const villages=new Map()
// Farm villages, one at most to a cell of about a kilometre. `site` answers
// whether ground can carry one; null means its heights are not loaded yet.
const fixed=new Map(),settled=new Map()
// Villages the rules of the game know by name are settled in advance: a row
// [i,j,x,y,small,missing houses], or null for a cell that is to stay empty.
// Each owner settles its own; without rows its villages are given back.
export function fixVillages(rows,bare=[],owner=''){
  settled.delete(owner);if(rows)settled.set(owner,{rows,bare});fixed.clear();villages.clear()
  for(const {rows,bare} of settled.values()){for(const c of bare)fixed.set(c,null);for(const r of rows)fixed.set(r[0]+','+r[1],r)}
}
export function village(i,j,site){
  const key=i+','+j
  if(villages.has(key))return villages.get(key)
  let made=null
  const known=fixed.get(key)
  if(known!==undefined){
    if(known){made=layVillage(...known.slice(0,5));made.key=key;const gone=new Set(known[5]);made.houses=made.houses.filter((_,k)=>!gone.has(k))}
    villages.set(key,made);return made
  }
  const size=2**VILLAGE,x=(i+.15+.7*hash(i-9,j+4))*size,y=(j+.15+.7*hash(i+5,j-13))*size
  if(hash(i+331,j+77)<.5){
    const ok=site(x,y)
    if(ok===null)return null
    if(ok)made=layVillage(i,j,x,y)
  }
  if(villages.size>4000)villages.delete(villages.keys().next().value)
  villages.set(key,made)
  return made
}
export const forgetVillages=()=>villages.clear()
// Guanzhong builds by district: vaulted earth dwellings on the loess north of
// the Wei, half-gabled sheds and courts everywhere. Invented house by house.
const LOESS=(.5-Math.log(Math.tan(Math.PI/4+34.5*Math.PI/360))/(2*Math.PI))*UNITS
function styleOf(kind,x,y){
  const r=hash(Math.round(x)*3+11,Math.round(y)*7-5)
  if(kind===2)return r<.5?'court':'hall'
  if(y<LOESS&&r>.55)return 'cave'
  return kind===1?r<.32?'shed':'farm':r<.3?'shed':'hut'
}
export function layVillage(i,j,x,y,small){
  let n=0
  const rand=()=>hash(i*131+n++,j*197-n*7)
  const angle=(rand()-.5)*.7,c=Math.cos(angle),s=Math.sin(angle),houses=[],trees=[],lanes=[]
  const at=(u,v)=>[x+u*c-v*s,y+u*s+v*c]
  const rows=small?1+Math.floor(rand()*2):2+Math.floor(rand()*4),half=small?70+rand()*60:60+rand()*rand()*230
  for(let r=0;r<rows;r++){
    const v=(r-(rows-1)/2)*68,reach=half*(.6+.4*rand()),shift=(rand()-.5)*70,bend=(rand()-.5)*30
    const course=u=>v+bend*Math.sin(u/90+r)
    lanes.push(Array.from({length:9},(_,k)=>{const u=shift+reach*(k/4-1);return at(u,course(u))}))
    for(let u=-reach;u<reach;u+=30+rand()*12){
      if(rand()<.13)continue
      const p=at(u+shift,course(u+shift)-23-rand()*7)
      houses.push({x:p[0],y:p[1],turn:-angle+(rand()-.5)*.16,kind:rand()<.62?0:rand()<.7?1:2})
      if(rand()<.55){const q=at(u+shift+13*(rand()<.5?-1:1),course(u+shift)-41-rand()*12);trees.push([q[0],q[1],.8+rand()*.6])}
    }
  }
  // One lane runs across, joining the rows.
  lanes.push(Array.from({length:7},(_,k)=>{const v=(k/3-1)*(rows*34+30);return at(9*Math.sin(v/50),v)}))
  for(let k=0;k<14;k++){const a=rand()*6.283,d=half+40+rand()*70;const p=at(Math.cos(a)*d,Math.sin(a)*(rows*34+30+rand()*50));trees.push([p[0],p[1],.9+rand()*.7])}
  for(const h of houses)h.style=styleOf(h.kind,h.x,h.y)
  return {x,y,r:half+rows*20+90,houses,trees,lanes}
}
