// Static layout of one walled city, in metres (x east, y north). The street
// plan, ward names and houses are invented from a seed; they are not a survey.
// Lot order and IDs are part of the save format: change VERSION when they move.
export const VERSION=1
export const X=700,Y=600
export const GATES=[
  {key:'e',name:'东门',x:X,y:60,share:.4},{key:'s',name:'南门',x:0,y:-Y,share:.25},
  {key:'w',name:'西门',x:-X,y:60,share:.2},{key:'n',name:'北门',x:-160,y:Y,share:.15}]
const WALL=18

import {stream} from './random.mjs'
export {stream}
// [x0,y0,x1,y1,width]
export const STREETS=[
  [0,-Y,0,60,26],[-X,60,X,60,26],
  [-160,-Y,-160,Y,13],[160,-Y,160,Y,13],[-430,-Y,-430,Y,12],[430,-Y,430,Y,12],
  [-X,-270,X,-270,12],[-X,330,X,330,12],
  [-X+12,-Y+12,-X+12,Y-12,9],[X-12,-Y+12,X-12,Y-12,9],[-X+12,-Y+12,X-12,-Y+12,9],[-X+12,Y-12,X-12,Y-12,9]]

// wealth: 0 poor, 1 ordinary, 2 well off
const NAMES=[
  ['永丰坊',0],['通济坊',0],['安仁坊',1],['嘉会坊',1],['和丰坊',1],['里仁坊',0],
  ['延康坊',0],['常乐坊',1],['宣化坊',2],['崇义坊',2],['丰乐坊',1],['清平坊',1],
  ['太平坊',1],['集贤坊',2],['府署',2],['兴贤坊',2],['仁寿坊',1],
  ['敦化坊',0],['武成坊',1],['营仓',1],['德政坊',1],['永宁坊',0]]
const SPECIAL=[
  {kind:'yamen',name:'凤翔府署',x:0,y:195,w:270,d:210},
  {kind:'barracks',name:'厢军营',x:-76,y:465,w:130,d:200},
  {kind:'granary',name:'州仓',x:75,y:420,w:130,d:84,size:6000},
  {kind:'granary',name:'常平仓',x:478,y:5,w:62,d:56,size:2500},
  {kind:'market',name:'东市',x:216,y:6,w:92,d:66},
  {kind:'temple',name:'开元寺',x:300,y:476,w:108,d:136},
  {kind:'tower',name:'望火楼',x:132,y:20,w:16,d:16},
]
export const BUILDS={
  granary:{name:'粮仓',cash:300,days:30,size:1500},
  market:{name:'集市',cash:250,days:20},
  tower:{name:'望火楼',cash:150,days:12},
  home:{name:'民居',cash:60,days:20},
}
export const KINDS={home:'民居',shop:'临街铺屋',garden:'空地',yamen:'官署',barracks:'军营',granary:'粮仓',market:'集市',temple:'寺院',tower:'望火楼'}
const cache=new Map()

export function createPlan(seed=1100){
  if(cache.has(seed))return cache.get(seed)
  const rand=stream(seed),lots=[],wards=[],lanes=[]
  const xs=[-X,-430,-160,160,430,X],ys=[-Y,-270,60,330,Y]
  const insetX=x=>Math.abs(x)===X?WALL:x===0?13:Math.abs(x)===160?6.5:6
  const insetY=y=>Math.abs(y)===Y?WALL:y===60?13:6
  const blocks=[]
  for(let r=0;r<4;r++){
    const cuts=r<2?[...xs.slice(0,3),0,...xs.slice(3)]:xs
    for(let c=0;c+1<cuts.length;c++)blocks.push([cuts[c],ys[r],cuts[c+1],ys[r+1]])
  }
  const add=lot=>{
    const turned=lot.face==='e'||lot.face==='w'
    lots.push({...lot,i:lots.length,ex:(turned?lot.d:lot.w)/2,ey:(turned?lot.w:lot.d)/2,seed:Math.floor(rand()*2**31)})
  }
  blocks.forEach(([x0,y0,x1,y1],ward)=>{
    const [name,rich]=NAMES[ward]
    const a=x0+insetX(x0),b=x1-insetX(x1),c=y0+insetY(y0),d=y1-insetY(y1)
    wards.push({i:ward,name,rich,x:(a+b)/2,y:(c+d)/2,box:[a,c,b,d]})
    const inside=SPECIAL.filter(s=>s.x>a&&s.x<b&&s.y>c&&s.y<d)
    inside.forEach((s,n)=>add({...s,id:ward+'-s'+n,ward,face:'s',rich:2,cap:0}))
    if(name==='府署'||name==='营仓')return
    const alley=(a+b)/2+(rand()-.5)*24
    const rows=Math.round((d-c)/27.5),pitch=(d-c)/rows,lane=4.6
    lanes.push([alley,c-6,alley,d+6,4])
    for(let r=0;r<rows;r++){
      const low=c+r*pitch+(r?lane:0),high=c+(r+1)*pitch
      if(r)lanes.push([a-6,c+r*pitch+lane/2,b+6,c+r*pitch+lane/2,lane])
      let n=0
      for(const [from,to] of [[a,alley-2],[alley+2,b]]){
        let x=from
        while(to-x>7){
          let w=[9,12.5,18][rich]+rand()*[4,6,9][rich]
          if(to-x-w<8)w=to-x
          const west=x===from&&from===a&&x0===0,east=Math.abs(x+w-to)<.01&&to===b&&x1===0
          const north=r===rows-1&&y1===60,south=r===0&&y0===60
          const face=west?'w':east?'e':north?'n':'s'
          const box={x:x+w/2,y:(low+high)/2,hx:w/2-.35,hy:(high-low)/2-.3}
          x+=w;n++
          if(inside.some(s=>Math.abs(s.x-box.x)<s.w/2+box.hx+2&&Math.abs(s.y-box.y)<s.d/2+box.hy+2))continue
          const front=west||east||north||south,chance=rand()
          const kind=front||chance<.035?'shop':chance>.955?'garden':'home'
          const turned=face==='e'||face==='w'
          const area=box.hx*box.hy*4
          const class_=Math.max(0,Math.min(2,rich+(rand()<.16?1:rand()<.15?-1:0)))
          add({id:ward+'-'+r+'-'+n,ward,kind,name:'',x:box.x,y:box.y,face,rich:class_,
            w:2*(turned?box.hy:box.hx),d:2*(turned?box.hx:box.hy),
            cap:kind==='garden'?0:Math.max(4,Math.round(area/[27,36,58][class_]))})
        }
      }
    }
  })
  const plan={seed,lots,wards,lanes,near:neighbours(lots),byId:new Map(lots.map(l=>[l.id,l.i]))}
  cache.set(seed,plan)
  return plan
}

// Fire spreads across the gap between footprints, so a cleared row matters.
function neighbours(lots){
  const size=40,grid=new Map(),key=(x,y)=>x+','+y
  const span=l=>[l.x-l.ex,l.x+l.ex,l.y-l.ey,l.y+l.ey].map(v=>Math.floor(v/size))
  for(const l of lots){
    const [a,b,c,d]=span(l)
    for(let x=a;x<=b;x++)for(let y=c;y<=d;y++){
      if(!grid.has(key(x,y)))grid.set(key(x,y),[])
      grid.get(key(x,y)).push(l)
    }
  }
  return lots.map(l=>{
    const found=new Set(),[a,b,c,d]=span(l)
    for(let x=a-1;x<=b+1;x++)for(let y=c-1;y<=d+1;y++)for(const o of grid.get(key(x,y))||[])if(o!==l)found.add(o)
    return [...found].map(o=>{
      const dx=Math.max(0,Math.abs(o.x-l.x)-o.ex-l.ex),dy=Math.max(0,Math.abs(o.y-l.y)-o.ey-l.ey)
      return {i:o.i,gap:Math.hypot(dx,dy),dir:Math.atan2(o.y-l.y,o.x-l.x)}
    }).filter(o=>o.gap<28).sort((p,q)=>p.i-q.i)
  })
}
