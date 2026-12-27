// Trees and farmhouses around the viewer. Positions come from the same hashes
// as the shaded ground, so a wood or village stands exactly where it is drawn.
import {hash,lane} from './pattern.mjs'
import {courseAt,bold} from './rock.mjs'
import {within,clearance,villagesIn} from './features.mjs'
import {HOMES} from './homes.mjs'
import * as T from './trees.mjs'
// Houses, houses with the roof off, and what else lies about. Then the trees.
const SMALL=85 // heights away at which a tree becomes a tuft
export const KINDS=[...HOMES,...HOMES.map(k=>k+'Open'),'rock','ruin','stack']
export const MODELS=[...KINDS,...T.MODELS]
const ROCK=KINDS.indexOf('rock'),RUIN=ROCK+1,STACK=ROCK+2
const slot=Object.fromEntries(MODELS.map((k,i)=>[k,i]))
const CELL=2**10,WIDE=2**12,TIGHT=2**7
const unit=v=>Math.max(0,Math.min(1,v))
export function createCover({height,biome,lines,site,metre,blocked,suburb,fate,felled,month}){
  const cells=new Map(),far_=new Map()
  // Slope over some 60 m, as the shader sees it.
  function slope(x,y){
    const d=64,a=height(x+d,y),b=height(x-d,y),c=height(x,y+d),e=height(x,y-d)
    return a===null||b===null||c===null||e===null?null:Math.hypot(a-b,c-e)/(2*d*metre())
  }
  function grow(i,j){
    const x0=i*CELL,y0=j*CELL,box=[x0,y0,x0+CELL,y0+CELL],{rivers,roads}=lines()
    const near=[...within(rivers,box,90),...within(roads,box,90)],wet=within(rivers,box,90),out=KINDS.map(()=>[]),trees=[]
    const [lng,lat]=T.degreesAt(x0+CELL/2,y0+CELL/2)
    const [forest,sand]=biome(x0+CELL/2,y0+CELL/2),free=(x,y,d)=>!blocked(x,y)&&clearance(near,x,y)>d
    const homes=villagesIn(box,site)
    const open=(x,y)=>!homes.some(v=>Math.hypot(v.x-x,v.y-y)<v.r&&v.houses.some(h=>Math.hypot(h.x-x,h.y-y)<24))
    // One tree: [x, y, turn, size, chance, kind]. Its height is size times grown.
    const plant=(x,y,turn,size,r,place)=>{
      const h=height(x,y),kind=T.choose(place?T.planted(lng,lat,h,sand,place):T.growth(lng,lat,h,forest,sand),place?hash(Math.round(x)*5+3,Math.round(y)*3-7):T.standing(x,y,hash(Math.round(x)*5+3,Math.round(y)*3-7))),[a,b]=T.TREES[kind].tall
      trees.push([x,y,turn,(a+(b-a)*r)*size/T.TALL[kind],r,kind])
    }
    const grid=12,step=CELL/grid,steep=[]
    for(let b=0;b<=grid;b++)for(let a=0;a<=grid;a++){
      const s=slope(x0+a*step,y0+b*step);if(s===null)return null
      steep.push(s)
    }
    const fine=34,count=Math.floor(CELL/fine)
    for(let b=0;b<count;b++)for(let a=0;a<count;a++){
      const r=hash(x0/fine+a|0,y0/fine+b|0),q=hash(a*91+i*7,b*57+j*13),x=x0+(a+.1+.8*r)*fine,y=y0+(b+.1+.8*q)*fine
      const s=steep[Math.min(grid,Math.round((y-y0)/step))*(grid+1)+Math.min(grid,Math.round((x-x0)/step))]
      const wood=Math.max(.9*unit((forest-.62)/.32),unit((s-.075)/.11)*unit((.85-s)/.25))*(1-sand*.9)
      const chance=hash(a*17+i*3,b*29+j*11)
      // Loose stones lie below the steepest slopes and along the hill streams.
      if(s>.46&&sand<.6){
        // Fallen stone below the cliffs, which are in the ground itself.
        const h=height(x,y),f=courseAt(x,y,h),b=bold(x,y,s)
        if((b>.3&&f>.5&&f<.86&&chance<.12||chance>.985)&&free(x,y,8)){out[ROCK].push([x,y,r*6.28,.3+q*q*q*1.5,r]);continue}
      }
      if(s>.09&&chance>.955-.05*unit((s-.2)/.3)&&free(x,y,4)){out[ROCK].push([x,y,r*6.28,.35+q*q*1.1,r]);continue}
      if(chance<wood*.8){
        const h=height(x,y);if(h>2900||!free(x,y,7)||!open(x,y))continue
        plant(x,y,r*6.28,.8+q*.35,q)
        // Closed woods have a second, younger storey between the first.
        const u=x+(r<.5?1:-1)*fine*.5,v=y+(q<.5?1:-1)*fine*.5
        if(wood>.4&&chance<wood*.72&&u>x0&&u<x0+CELL&&v>y0&&v<y0+CELL&&free(u,v,7)&&open(u,v))plant(u,v,q*6.28,.5+r*.42,r)
        const c=x+(q<.5?1:-1)*fine*.52,d=y+(r<.5?-1:1)*fine*.1
        if(wood>.55&&r+q<1.3&&c>x0&&c<x0+CELL&&d>y0&&d<y0+CELL&&free(c,d,7)&&open(c,d))plant(c,d,(r+q)*6.28,.62+q*.3,hash(a*7+j,b*5-i))
      }else if(s<.07&&chance>.42&&sand<.5&&lane(x,y)<17&&free(x,y,8)&&open(x,y))plant(x,y,r*6.28,.7+q*.35,q,clearance(wet,x,y)<70?'water':'lane')
    }
    for(const v of homes)for(const [list,tree] of [[v.houses,false],[v.trees,true]])list.forEach((h,k)=>{
      const x=tree?h[0]:h.x,y=tree?h[1]:h.y
      if(x<x0||x>=x0+CELL||y<y0||y>=y0+CELL||!free(x,y,tree?5:15))return
      const r=hash(k*7+i,k*3-j)
      if(tree)plant(x,y,r*6.28,.62+h[2]*.34,r,'home');else {const f=fate?.(v.key,k);out[f==='ruin'?RUIN:KINDS.indexOf(h.style+(f==='open'?'Open':''))].push([x,y,h.turn,.94+r*.16,r]);if(r<.3&&!f)out[STACK].push([x+Math.cos(h.turn)*17,y-Math.sin(h.turn)*17,r*20,.7+r,r])}
    })
    for(const [x,y,turn,kind,r] of suburb(box))if(clearance(wet,x,y)>14){if(kind<2)plant(x,y,turn,.7+r*.35,r,'home');else out[kind-2].push([x,y,turn,.95+r*.2,r])}
    return {out,trees}
  }
  // Woods seen from afar: patches of closed crowns, one to some sixty metres.
  function spread(i,j){
    const x0=i*WIDE,y0=j*WIDE,box=[x0,y0,x0+WIDE,y0+WIDE],near=within(lines().rivers,box,90),out=[],[lng,lat]=T.degreesAt(x0+WIDE/2,y0+WIDE/2)
    for(let b=0;b<WIDE/TIGHT;b++)for(let a=0;a<WIDE/TIGHT;a++){
      const r=hash(i*37+a,j*41+b),q=hash(b*59-i,a*43+j),x=x0+(a+.2+.6*r)*TIGHT,y=y0+(b+.2+.6*q)*TIGHT,s=slope(x,y)
      if(s===null)return null
      const [forest,sand]=biome(x,y),wood=Math.max(.9*unit((forest-.62)/.32),unit((s-.075)/.11)*unit((.85-s)/.25))*(1-sand*.9)
      if(wood*.95<r*.8+.12)continue
      const h=height(x,y);if(h>2900||blocked(x,y)||clearance(near,x,y)<40)continue
      const kind=T.choose(T.growth(lng,lat,h,forest,sand),T.standing(x,y,q))
      out.push([x,y,r*6.28,T.TREES[kind].tall[1]/14*(.62+.3*q),q,kind,h])
    }
    return out
  }
  // Cells near a point, nearest first; those not known yet are made, a few at
  // a time. True when some are still missing.
  function collect(store,size,make,most,fx,fy,r,use){
    const todo=[];let made=0,missing=false
    for(let i=Math.floor((fx-r)/size);i<=(fx+r)/size;i++)for(let j=Math.floor((fy-r)/size);j<=(fy+r)/size;j++){
      const dx=Math.max(i*size-fx,0,fx-(i+1)*size),dy=Math.max(j*size-fy,0,fy-(j+1)*size),d=Math.hypot(dx,dy)
      if(d<r)todo.push([d,i,j])
    }
    for(const [,i,j] of todo.sort((a,b)=>a[0]-b[0])){
      const key=i+','+j
      let c=store.get(key)
      if(!c){
        if(made>=most){missing=true;continue}
        c=make(i,j);made++
        if(!c){missing=true;continue}
        store.set(key,c)
        if(store.size>400)store.delete(store.keys().next().value)
      }else{store.delete(key);store.set(key,c)}
      use(c)
    }
    return missing
  }
  // Instance rows for every model. Things lie out to `far`, trees to `woods`,
  // the detailed ones to `fine`, and patches of wood beyond them to `horizon`.
  function gather(fx,fy,{far,woods,fine,up=0,horizon,eye=[fx,fy],ahead=[0,0]},place){
    const lists=MODELS.map(()=>[]),m=metre(),now=month(),R=woods/m,F=fine/m
    const [,lat]=T.degreesAt(fx,fy)
    const add=(k,x,y,z,turn,rgb,size)=>{const [u,v]=place(x,y);lists[k].push(u,v,z,turn,rgb[0],rgb[1],rgb[2],size)}
    const leaves=(tint,r)=>tint.map((c,i)=>c/T.GREY*(.86+(r*(3+i)*7%1)*.1+r*.16))
    let waiting=collect(cells,CELL,grow,5,fx,fy,far/m,({out,trees})=>{
      out.forEach((list,k)=>{for(const [x,y,turn,size,r] of list){const t=k===ROCK?.8+r*.4:.92+r*.14;add(k,x,y,height(x,y)??0,turn,[t,t,t*.96],size)}})
      for(const [x,y,turn,size,r,kind] of trees){
        const d=Math.hypot(x-fx,y-fy);if(d>R)continue
        const h=height(x,y)??0,off=Math.hypot(x-eye[0],y-eye[1]),lod=off<F?'':'~',gone=felled(x,y,r)
        if(gone){add(slot[gone+lod],x,y,h,turn,[1,1,1],gone==='stump'?.6+size*.5:size*T.TALL[kind]/T.TALL_FORM.snag*.8);continue}
        const {bare,tint}=T.dress(kind,lat,h,now,r)
        // A tree of a few pixels needs no branches.
        const away=Math.hypot(off*m,up)
        // Past a kilometre fewer and wider ones close the same canopy.
        const thin=Math.min(1,Math.max(0,(away-900)/700))*.5;if(thin&&r*13%1<thin)continue
        if(!bare&&away>SMALL*T.TALL[kind]*size){add(slot[T.speck(kind)],x,y,h,turn,leaves(tint,r),size*T.TALL[kind]/10*(1+thin*.5));continue}
        if(bare){const tall=['poplar','birch'].includes(kind)?'bareTall':'bare';add(slot[tall+lod],x,y,h,turn,[1,1,1],size*T.TALL[kind]/T.TALL_FORM[tall])}
        else add(slot[kind+lod],x,y,h,turn,leaves(tint,r),size)
      }
    })
    if(horizon)waiting=collect(far_,WIDE,spread,3,fx,fy,horizon/m,list=>{
      for(const [x,y,turn,size,r,kind,h] of list){
        const d=Math.hypot(x-fx,y-fy);if(d*m>horizon||d<R*.6||(x-fx)*ahead[0]+(y-fy)*ahead[1]<R*.25||felled(x,y,r))continue
        const {bare,tint}=T.dress(kind,lat,h,now,r)
        add(slot[kind==='fir'?'clumpFir':'clump'],x,y,h,turn,leaves(bare?[104,98,80]:tint.map((c,i)=>c*.42+[84,100,62][i]*.42),r),size)
      }
    })||waiting
    return {packed:lists.map(l=>new Float32Array(l)),waiting}
  }
  // Standing trees round a spot, for the pointer.
  function trees(x,y,r){
    const list=[]
    for(let i=Math.floor((x-r)/CELL);i<=(x+r)/CELL;i++)for(let j=Math.floor((y-r)/CELL);j<=(y+r)/CELL;j++)for(const t of cells.get(i+','+j)?.trees??[])if(Math.hypot(t[0]-x,t[1]-y)<r&&!felled(t[0],t[1],t[4]))list.push({x:t[0],y:t[1],kind:t[5],tall:t[3]*T.TALL[t[5]],r:t[4]})
    return list
  }
  return {gather,trees,clear(){cells.clear();far_.clear()},stir(x,y,r){for(const [store,size] of [[cells,CELL],[far_,WIDE]])for(const key of store.keys()){const [i,j]=key.split(',').map(Number);if((i+1)*size>x-r&&i*size<x+r&&(j+1)*size>y-r&&j*size<y+r)store.delete(key)}}}
}
