// Where the pass meets the land: the real road runs through its two gates, the
// yard and the camp are trodden bare, and trees keep clear of the walls. The
// ground itself is left as it is.
import {AT,REACH,ROAD,CORNERS,CAMPS,WALLS,YARD,inFort,toWall,toLine} from './field.mjs'
import {world} from '../../web/land/features.mjs'
const LAT=AT[1]*Math.PI/180
export function createSite(){
  const at=world(AT),metre=40075016.686*Math.cos(LAT)/2**26
  const local=(ux,uy)=>[(ux-at[0])*metre,(at[1]-uy)*metre],globe=([x,y])=>[at[0]+x/metre,at[1]-y/metre]
  const boxes=[[-500,-370,-60,0],[CAMPS.a[0]-190,CAMPS.a[1]-150,CAMPS.a[0]+200,CAMPS.a[1]+140]]
  return {at,metre,local,globe,
    roads:[{line:ROAD.map(globe),width:9/metre,fixed:true}],
    // Longer roads come in along the made one instead of over the hills.
    enter(line){
      const inside=p=>Math.max(...local(...p).map(Math.abs))<REACH
      if(!line.some(inside))return line
      const flip=inside(line[0]),l=flip?[...line].reverse():line,i=l.findIndex(inside)
      const from=local(...l[Math.max(0,i-1)]),ends=[ROAD[0],ROAD.at(-1)],e=Math.hypot(from[0]-ends[0][0],from[1]-ends[0][1])<Math.hypot(from[0]-ends[1][0],from[1]-ends[1][1])?ends[0]:ends[1]
      return [...l.slice(0,i),globe(e)]
    },
    keep(ux,uy,margin=14){
      const [x,y]=local(ux,uy)
      if(Math.abs(x)>REACH+margin||Math.abs(y)>REACH+margin)return false
      return inFort(x,y)||WALLS.some((_,i)=>toWall(x,y,i)<margin+(i?16:5))||Math.hypot((x-CAMPS.a[0])/1.35,y-CAMPS.a[1])<105+margin||
        // The garrison keeps the approach to the west gate open.
        x<-380&&x>-600&&toLine(x,y,ROAD)<70
    },
    covers(z,x,y){
      const span=2**(26-z)
      return z>=11&&boxes.some(([a,b,c,d])=>{const [l,t]=globe([a,d]),[r,m]=globe([c,b]);return x*span<r&&(x+1)*span>l&&y*span<m&&(y+1)*span>t})
    },
    paint(c,z,x,y){
      const span=2**(26-z),k=992/span/metre,[u,v]=local(x*span,y*span)
      c.setTransform(k,0,0,-k,16-u*k,16+v*k);c.lineCap=c.lineJoin='round'
      const path=(p,shut)=>{c.beginPath();p.forEach((q,i)=>i?c.lineTo(...q):c.moveTo(...q));if(shut)c.closePath()}
      path(CORNERS,true);c.strokeStyle='#8f7d54';c.lineWidth=22;c.stroke();c.fillStyle='#a8936a';c.fill()
      const road=ROAD.filter(([x])=>x>-480&&x<10)
      path(road);c.strokeStyle='#bfa97c';c.lineWidth=11;c.stroke()
      c.beginPath();c.ellipse(...YARD,34,25,.45,0,7);c.fillStyle='#bca679';c.fill()
      // The ground reads colours as already multiplied by their cover.
      c.beginPath();c.ellipse(...CAMPS.a,148,97,-.15,0,7);c.fillStyle='rgba(75,66,46,.5)';c.fill()
    },
  }
}
