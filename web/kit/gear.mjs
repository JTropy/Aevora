// Engines, flags and gear at the origin, for armies and parties on the road.
import {Builder,MAT,COLOR,box,gable} from './mesh.mjs'
const {TIMBER}=COLOR,WHITE=[255,255,255]
// Engines and gear at the origin, facing +x. White parts take the unit's colour.
export function figure(kind){
  const b=new Builder(),T=(u,v,z)=>[u,v,z]
  const shade=(l,w)=>b.face([T(-w,-w,.04),T(l,-w,.04),T(l,w,.04),T(-w,w,.04)],[70,62,44],MAT.floor)
  if(kind==='ram'){
    shade(4.6,1.9)
    for(const s of [-1,1])for(const u of [-2.3,0,2.3])box(b,T,u,s*1.5,0,1,.2,1,TIMBER,MAT.wood)
    for(const s of [-1,1])for(const u of [-2.9,2.9])box(b,T,u,s*1.3,.5,.22,.22,2.5,TIMBER,MAT.wood)
    box(b,T,1,0,1.2,7.6,.62,.62,[96,68,46],MAT.wood);box(b,T,4.9,0,1.12,.7,.8,.8,[84,86,88],MAT.wood)
    gable(b,T,0,0,2.9,6.4,3,1.5,[128,104,72],[112,90,62],.3)
  }else if(kind==='ladder'){
    // Leans against the wall ahead of it.
    for(let i=0;i<7;i++)for(const s of [-1,1])box(b,T,-3.7+i*.57+.28,s*.42,i*1.42,.6,.1,1.5,[122,88,54],MAT.wood)
    for(let i=0;i<14;i++)box(b,T,-3.6+i*.285,0,.4+i*.71,.09,.84,.09,[140,104,66],MAT.wood)
  }else if(kind==='banner'){
    box(b,T,0,0,0,.13,.13,6.6,TIMBER,MAT.wood)
    for(const x of [0,.02])b.face([T(x,.08,3.6),T(x,2.5,3.9),T(x,2.3,6.1),T(x,.08,6.4)],WHITE,MAT.wood,[[0,0],[2.4,0],[2.4,2.5],[0,2.5]])
  }else if(kind==='arrow')box(b,T,0,0,0,1.5,.07,.07,[58,44,34],MAT.wood)
  else if(kind==='door'){
    for(const s of [-1,1])box(b,T,0,s*1.55,0,.34,3,4.6,[108,66,42],MAT.wood)
    for(const z of [.9,2.3,3.7])box(b,T,.2,0,z,.14,6,.24,[70,66,62],MAT.wood)
  }
  return b.done()
}
