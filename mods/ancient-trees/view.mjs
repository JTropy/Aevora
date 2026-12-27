// Trees with names of their own: where they stand, in which years, and the tag
// and card that tell of them. Places follow published coordinates; ages rest
// on tradition or rough estimates, as each note says.
import list from './ancients.json' with {type:'json'}
import {world} from '../../web/land/features.mjs'
import {dress} from '../../web/land/trees.mjs'
export const ANCIENTS=list
export const stands=(t,year)=>year>=t.from&&year<=(t.to??9999)
const COAT={oak:'camphor',cypress:'cypress',fir:'fir',pine:'pine',olive:'olive',acacia:'acacia',camphor:'camphor'}
// The year a jump should land in when the tree does not stand in this one.
export const bestYear=(t,year)=>stands(t,year)?year:t.to?Math.round(t.to-(t.to-t.from)*.3):Math.max(t.from+100,1100)
export function look(t,month,h){
  const lat=t.at[1]
  if(!t.deciduous)return dress(COAT[t.habit],lat,h,month,.5)
  const d=dress('oak',lat,h,month,.5)
  // Its model keeps its leaves; in winter they hang on, dry and brown.
  return d.bare?{tint:[134,108,78]}:d
}
const age=t=>t.from<0?`前 ${-t.from} 年`:`${t.from} 年`
export function createAncients({map:{raw:map,year,mode},land,ui,on}){
  const shown=()=>!['grid','tech'].includes(mode()),box=ui.mount(Object.assign(document.createElement('div'),{id:'ancients'})),tags=new Map()
  const card=ui.mount(Object.assign(document.createElement('section'),{id:'elder',className:'hamlet',hidden:true}))
  card.setAttribute('aria-label','名木')
  card.innerHTML='<div class="top"><h3></h3><button data-elder="close" aria-label="关闭">×</button></div><p></p>'
  const spots=list.map(t=>({...t,lnglat:t.at,at:world(t.at),look:(m,h)=>look(t,m,h)}))
  let now=[],picked=null
  function refresh(){
    now=shown()?spots.filter(t=>stands(t,year())):[];land.veterans(now)
    if(picked&&!now.includes(picked))pick(null)
  }
  function pick(t){
    picked=t;card.hidden=!t
    if(t){card.querySelector('h3').textContent=t.name;card.querySelector('p').textContent=`${t.place}。模型高 ${t.tall} 米，干围 ${t.girth} 米。${age(t)}起${t.to?`至 ${t.to} 年`:''}显示。${t.note}`}
  }
  function draw(){
    const z=map.getZoom(),c=map.getCanvas(),live=[]
    if(z>10.5)for(const t of now){
      const b=map.getBounds();if(!b.contains(t.lnglat)&&z<14)continue
      const q=land.project(...t.at,t.tall+3);if(!q||q[0]<20||q[0]>c.clientWidth-20||q[1]<70||q[1]>c.clientHeight-50)continue
      live.push(t.id);let el=tags.get(t.id)
      if(!el){el=box.appendChild(Object.assign(document.createElement('button'),{textContent:t.name}));el.dataset.elder=t.id;tags.set(t.id,el)}
      el.style.transform=`translate(${q[0].toFixed(1)}px,${q[1].toFixed(1)}px) translate(-50%,-100%)`
    }
    for(const [id,el] of tags)if(!live.includes(id)){el.remove();tags.delete(id)}
    if(picked&&z<10.5)pick(null)
  }
  map.on('render',draw)
  on(document,'click',e=>{const b=e.target.closest('[data-elder]');if(b)pick(b.dataset.elder==='close'?null:spots.find(t=>t.id===b.dataset.elder))})
  return {refresh,pick:id=>pick(now.find(t=>t.id===id)??null)}
}
