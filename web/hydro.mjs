// Keep both licensed data sets separate. Clip only display copies of lines
// crossing into the detailed sheet. Register the cut ends with the nearest
// same-river junction, never with an arbitrary tributary on the edge.
const shared={Wei:'渭河',Jing:'泾河',Dan:'丹江',Jialing:'嘉陵江'}
const near=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
export function clipOverview(overview,local){
  const [w,s,e,n]=local.bbox
  const inside=([x,y])=>x>=w&&x<=e&&y>=s&&y<=n
  const ends={}
  for(const f of local.features){
    const pts=f.geometry.coordinates
    for(const pt of [pts[0],pts.at(-1)])if(pt[0]===w||pt[0]===e||pt[1]===s||pt[1]===n)
      (ends[f.properties.name]??=[]).push(pt)
  }
  const features=[]
  for(const f of overview.features){
    const shape=f.geometry, name=shared[f.properties.name]
    if(!name||!shape.type.includes('Line')){features.push(f);continue}
    for(const pts of shape.type==='LineString'?[shape.coordinates]:shape.coordinates){
      if(!pts.some(inside)){features.push({...f,geometry:{type:'LineString',coordinates:pts}});continue}
      let part=[]
      const connect=pt=>ends[name]?.find(v=>near(pt,v)<.18)
      function flush(){
        if(part.length>=2)features.push({...f,geometry:{type:'LineString',coordinates:part}})
        part=[]
      }
      let cut=false
      for(const pt of pts){
        if(inside(pt)){
          if(part.length){
            const end=connect(pt)
            if(end)part.push(end)
            flush()
          }
          cut=true
        }else{
          if(cut){const end=connect(pt);if(end)part.push(end)}
          part.push(pt)
          cut=false
        }
      }
      flush()
    }
  }
  return {type:'FeatureCollection',features}
}

export const riverLabels=[]
export function waterways(data){
  const labels=[]
  for(const f of data.features){
    const {name,rank}=f.properties
    if(!name||rank>6)continue
    const pts=f.geometry.coordinates
    let length=0,previous=pts[0]
    for(let i=1;i<pts.length;i++){
      length+=near(previous,pts[i]);previous=pts[i]
      if(length<.065||i===pts.length-1)continue
      length=0
      labels.push({point:pts[i],before:pts[Math.max(0,i-6)],after:pts[Math.min(pts.length-1,i+6)],name,rank})
    }
  }
  riverLabels.splice(0,riverLabels.length,...labels.sort((a,b)=>a.rank-b.rank))
}

const rank=['get','rank']
const byRank=(a,b,c,d)=>['step',rank,a,4,b,6,c,8,d]
const levels=(...v)=>['interpolate',['linear'],['zoom'],...v]
// From here on the live ground in land/ draws the water itself.
const line={source:'streams',type:'line',layout:{'line-cap':'round','line-join':'round'}}
export const hydrology=[
  {...line,id:'stream-bank',minzoom:6,paint:{
    'line-width':levels(6,1,8,byRank(4.5,2.4,1.5,.75),11,byRank(9,5.5,3,2),13,byRank(24,12,6,3.5)),
    'line-color':'#f7edc2',
    'line-opacity':levels(6,0,8,byRank(.86,.38,.14,0),10.1,byRank(.92,.57,.36,.17),10.9,0)}},
  {...line,id:'streams',paint:{
    'line-color':byRank('#2a718e','#377d92','#3b7786','#467e89'),
    'line-width':levels(3,.5,6,byRank(1.35,.8,.45,0),8,byRank(2.9,1.42,.92,.4),11,byRank(7,3.7,2,1.1),13,byRank(20,9,4.5,2.2)),
    'line-opacity':levels(3,byRank(.5,0,0,0),6,byRank(.94,.42,0,0),8,byRank(1,.88,.66,0),10.1,byRank(1,.94,.92,.63),10.9,0)}}
]
