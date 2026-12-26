// Parametric map pieces, in model space. Buildings are illustrative. The
// ground plane is tangent at the settlement marker, not a surveyed footprint.
import places from './data/places.json' with {type:'json'}
import {styleKey,titles} from './town-style.mjs'
import {worldTown} from './town-world.mjs'

const cache=new Map()
const defaultYear=p=>Math.max(p?.from??-3000,Math.min(p?.to??2012,1100))
export function townSize(place,year=defaultYear(place)){
  if(!place?.name || !year || year<place.from || year>place.to || (place.kind && place.kind!=='城邑'))return 0
  if(place.kind==='城邑'){
    if(place.name.endsWith('府'))return 1
    return place.name.endsWith('镇')?.46:place.name.endsWith('州')?.8:.57
  }
  if(place.name==='京兆府'||place.name==='东京开封府')return 1
  return place.rank===3?.62:place.rank===2?.82:1
}

export function townStyle(place,year=defaultYear(place)){
  return townSize(place,year)?titles[styleKey(place,year)]:''
}

function random(name){
  let seed=1
  for(const c of name)seed=(31*seed+c.codePointAt(0))>>>0
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
}
const jade=['#253b40','#466268','#71938e','#adc1a6']
const umber=['#493a33','#735345','#a08060','#d7ae73']
const grey=['#313b3c','#5d6360','#898a78','#bbb398']
const gold=['#6e3720','#a84c26','#c57b32','#f7c563']
const wood=['#572c25','#a64528','#853620','#e28a46']
const stone=['#524b3f','#9a8b6f','#76674f','#c3b896']
const lime=['#634535','#ddc7a0','#947c60','#eed8b1']
const turn=-.204
const C=Math.cos(turn),S=Math.sin(turn)
const point=(x,y,z)=>[x*C-y*S,x*S+y*C,z]
export function townModel(place,major,year=defaultYear(place)){
  if(typeof place==='string'){
    const name=place
    place=places.find(p=>p.name===name && p.from<=year && year<=p.to) || places.find(p=>p.name===name) || {name}
  }
  const {name}=place
  const style=styleKey(place,year)
  const rand=random(name),ground=[],shadows=[],blocks=[]
  let batch=ground
  function group(x,y,order=0){
    batch=[]
    blocks.push({order:point(x,y,0)[1]+order,batch})
  }
  function poly(color,...p){batch.push([color,p.map(q=>point(...q))])}
  function quad(x,y,z,a,b,tint){
    poly(tint,[x-a,y-b,z],[x+a,y-b,z],[x+a,y+b,z],[x-a,y+b,z])
  }
  function shadow(x,y,w,d,h){
    const last=batch
    batch=shadows
    const a=x-w/2,b=x+w/2,c=y-d/2,f=y+d/2,r=.52*h,l=.47*h
    poly('#24160e56',[a,c,0],[b,c,0],[b+r,c+l,0],[b+r,f+l,0],[a+r,f+l,0],[a,f,0])
    batch=last
  }
  function box(x,y,z,w,d,h,pal){
    const a=x-w/2,b=x+w/2,c=y-d/2,f=y+d/2,t=z+h
    poly(pal[2],[a,c,z],[a,f,z],[a,f,t],[a,c,t])
    poly(pal[1],[a,f,z],[b,f,z],[b,f,t],[a,f,t])
    quad(x,y,t,w/2,d/2,pal[3])
  }
  function hip(x,y,z,w,d,h,pal){
    const a=w/2,b=d/2,l=Math.max(.2,a-b*.52),u=h*.22
    const nw=[x-a,y-b,z+u],ne=[x+a,y-b,z+u],sw=[x-a,y+b,z+u],se=[x+a,y+b,z+u]
    const left=[x-l,y,z+h],right=[x+l,y,z+h]
    poly(pal[0],[x-a,y+b,z-.7],[x+a,y+b,z-.7],se,sw)
    poly(pal[2],nw,ne,right,left)
    poly(pal[0],ne,se,right)
    poly(pal[2],sw,nw,left)
    poly(pal[1],sw,se,right,left)
    quad(x,y,z+h+.2,l+.7,.55,pal[3])
  }
  function tree(x,y,r){
    batch=ground
    quad(x+r*.48,y+r*.6,0,r,r*.70,'#372c1d4d')
    group(x,y)
    const a=rand()
    box(x,y,0,1.1,.9,3,wood)
    const base=a<.22?'#874622':a<.38?'#585024':'#354627'
    const light=a<.22?'#d78c31':a<.38?'#ae9f3d':'#808333'
    const tip=[x-r*.23,y-r*.18,r*2.72],l=[x-r,y,3],b=[x,y+r,2],t=[x,y-r,4],s=[x+r,y,3]
    poly(base,l,t,s,b)
    poly(base,tip,s,b,l)
    poly(light,l,t,s,tip)
    poly(light,l,tip,[x-r*.48,y+r*.3,2.5])
  }
  function house(x,y,w,d){
    const h=3+rand()*2,roof=rand()<.33?umber:rand()<.38?jade:grey
    batch=ground
    shadow(x,y,w+1,d+2,h+3)
    group(x,y)
    box(x,y,0,w,d,h,lime)
    box(x,y+d/2,0,2,.36,h*.82,wood)
    quad(x,y,h,w*.55,d*.62,roof[0])
    hip(x,y,h+.35,w+1.5,d+1.6,3,roof)
  }
  function hall(x,y,z,w,d,h,pal=jade){
    shadow(x,y,w+1,d+2,z+h+5)
    box(x,y,z,w,d,h,wood)
    for(let j=-2;j<=2;j++){
      const l=x+j*w*.18
      box(l,y+d*.5,z+.8,w*.128,1,h-1.8,j===0?jade:lime)
    }
    box(x,y,z+h-1,w+2,d+2,1,wood)
    hip(x,y,z+h,w+6,d+5,Math.max(4,w*.19),pal)
  }
  function standard(x,y,z){
    box(x,y,z,1,1,21,stone)
    poly('#902912',[x,y,z+20],[x+12,y,z+17],[x+9,y,z+14],[x+12,y,z+10],[x,y,z+12])
    poly('#fed369',[x+.3,y,z+19],[x+8,y,z+17.1],[x+.3,y,z+17.5])
    box(x,y,z+20,1.5,1.5,1.7,gold)
  }
  const finish=()=>ground.concat(shadows,...blocks.sort((a,b)=>a.order-b.order).map(b=>b.batch))
  if(style!=='walled'){
    worldTown(style,major,{quad,group,box,tree,shadow,hip,poly,rand,floor:()=>{batch=ground}})
    return finish()
  }

  // Outer moat, banks, main streets and causeways.
  for(const [offset,pal] of [[16,'#43372042'],[13,'#716b4385'],[10,'#426960'],[8,'#5b8980'],[4,'#c4a269'],[1,'#967e51'],[-3,'#c7ae7e']])
    quad(offset>14?3:0,offset>14?4:0,0,144+offset,108+offset,pal)
  for(const [x,y,w,h] of [[0,0,5,137],[0,0,176,4]]){
    quad(x,y,.1,w,h,'#ebcf99')
    for(const sign of [-1,1]){
      if(h>w)quad(x,sign*115,.1,6,7,'#a98d5b')
      else quad(sign*152,y,.1,7,5,'#a98d5b')
    }
  }
  for(let i=0;i<6;i++)for(let j=0;j<4;j++){
    const x=(i-2.5)*44,y=(j-1.5)*48
    if((i===2||i===3)&&(j===1||j===2))continue
    batch=ground
    quad(x,y,0,18.7,21,rand()<.4?'#ac8c5a':'#b49b6a')
    quad(x,y,0,17.3,19,'#c1ac80')
    if(i===1&&j===2&&major){
      quad(x,y,0,16,18,'#dcc594')
      tree(x-13,y+10,4);tree(x+12,y+10,4)
      continue
    }
    if(rand()<.23){
      house(x,y-12,27,9)
      house(x-9,y+2,10,11);house(x+9,y+2,10,11)
      house(x,y+13,14,6)
      tree(x,y,4)
      continue
    }
    for(let row=-1;row<=1;row++)for(let col of [-1,1]){
      const l=x+col*8.6+rand()*1.5-1,m=y+row*13
      if(rand()<.83)house(l,m,10+rand()*5,6+rand()*2)
      else tree(l,m,3+rand()*2)
    }
    tree(x-18,y+12,2.8+rand()*2)
  }
  batch=ground
  quad(0,-12,0,40,33,'#795f44')
  quad(0,-12,0,38,31,'#ddbf88')
  quad(0,-12,0,5.5,31,'#e9d3aa')
  for(const sign of [-1,1]){
    for(let j=0;j<4;j++)house(sign*31,-32+j*13,10,8)
    for(let j=0;j<5;j++)tree(sign*20,-36+j*12,3.8)
    for(let i=0;i<2;i++)house(sign*29,29+i*11,17,7)
  }
  group(0,-12)
  box(0,-17,0,34,24,3,stone)
  hall(0,-17,3,28,17,9,gold)
  hall(0,-17,17,20,12,6,gold)
  group(0,15)
  hall(0,15,0,17,8,6,jade)
  if(major){
    const tx=-66,ty=24
    group(tx,ty)
    shadow(tx,ty,16,16,40)
    box(tx,ty,0,22,21,4,stone)
    for(let i=0;i<6;i++){
      const w=14-i*1.45
      box(tx,ty,4+i*6,w,w,4,wood)
      hip(tx,ty,8+i*6,w+5,w+5,4,jade)
    }
    box(tx,ty,41,1.2,1.2,9,gold)
  }
  for(const sign of [-1,1]){
    for(let i=-14;i<=14;i++)if(i!==0){
      const x=sign*144,y=i*7.2
      group(x,y)
      box(x,y,0,6,7.4,8,stone)
      box(x+sign*2,y,8,2,4,1.8,stone)
    }
    shadow(0,sign*108,288,7,11)
    shadow(sign*144,0,6,210,8)
    group(0,sign*108)
    box(0,sign*108,0,288,7,9,stone)
    for(let j=-30;j<=30;j++)box(j*4.7,sign*111,9,2.6,1.5,1.8,stone)
    for(const dx of [-1,1]){
      const x=dx*144,y=sign*108
      group(x,y,dx===sign?31:4)
      box(x,y,0,15,15,12,stone)
      hall(x,y,12,11,10,5)
    }
    for(const [x,y] of [[sign*144,0],[0,sign*108]]){
      group(x,y,2)
      box(x,y,0,26,16,12,stone)
      box(x,y+8,0,7,1,8,jade)
      hall(x,y,12,19,12,7)
      if(y||major)standard(x-8,y,18)
    }
    for(let i=0;i<28;i++){
      const a=rand()*2-1
      if(Math.abs(a)<.10)continue
      if(i%2)tree(a*155,(128+rand()*7)*sign,2.5+rand()*2.7)
      else tree((164+rand()*7)*sign,a*107,3+rand()*2)
    }
  }
  return finish()
}

export function drawTown(ctx,place,size,x,y,zoom,pitch,viewport,factor=1,year=defaultYear(place)){
  if(!size)return 0
  const key=styleKey(place,year)+'/'+place.name+'/'+(size>.7)
  let model=cache.get(key)
  if(!model){
    model=townModel(place,size>.7,year)
    if(cache.size>=5)cache.delete(cache.keys().next().value)
    cache.set(key,model)
  }
  const scale=1.38*size*2**(zoom-13)*factor
  const cos=Math.cos(pitch*Math.PI/180),sin=Math.sin(pitch*Math.PI/180)
  ctx.save()
  ctx.translate(x,y)
  ctx.globalAlpha=clampAlpha(zoom)
  ctx.lineJoin='round'
  ctx.strokeStyle='#291e164a'
  ctx.lineWidth=Math.max(.32,scale*.47)
  for(const [color,pts] of model){
    ctx.beginPath()
    for(const [a,b,h] of pts){
      const k=scale/(1-(b*sin+h*cos)*scale/(Math.max(450,viewport*1.5)))
      ctx.lineTo(a*k,(b*cos-h*sin)*k)
    }
    ctx.closePath()
    ctx.fillStyle=color;ctx.fill()
    if(zoom>11.6)ctx.stroke()
  }
  ctx.restore()
  return 178*scale*cos+16
}
function clampAlpha(z){return Math.max(0,Math.min(1,(z-10.55)*2.5))}
