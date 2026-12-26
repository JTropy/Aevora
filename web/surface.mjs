// Terrain data and projection are independent of the renderer. Integer XYZ
// addresses always refer to 256 samples and each sample lies at a pixel center.
export const maxDemLevel=13
export const circumference=40075016.686
export const lonLatToWorld=([lon,lat])=>[
  ((lon+180)/360%1+1)%1,
  Math.max(0,Math.min(.999999999,(1-Math.asinh(Math.tan(Math.min(85.051129,Math.max(-85.051129,lat))*Math.PI/180))/Math.PI)/2))
]
const mod=(x,n)=>(x%n+n)%n
const clamp=v=>Math.max(0,Math.min(1,v))
const smooth=t=>t*t*(3-2*t)
export function groundSpacing(z,worldY){
  return circumference/(256*2**z*Math.cosh(Math.PI*(1-2*worldY)))
}

const keyAt=(z,i,j)=>z+'/'+mod(i,2**z)+'/'+Math.max(0,Math.min(2**z-1,j))
// At most one neighbouring ring: the shader needs a 16 px halo, bicubic
// interpolation two samples and the local/remote transition 24 samples.
function nearby(z,x,y,r){
  const keys=new Set([keyAt(z,Math.floor(x),Math.floor(y))])
  for(let j=Math.floor(y-r);j<=Math.floor(y+r);j++)
    for(let i=Math.floor(x-r);i<=Math.floor(x+r);i++)keys.add(keyAt(z,i,j))
  return [...keys]
}
export function patchKeys(z,x,y,level=Math.min(z,maxDemLevel)){
  if(z<6||level>z+3)return []
  const size=2**(level-z)
  return nearby(level,(x+.5)*size,(y+.5)*size,size/2+28/256)
}
export function probeKeys(point,z){
  const [x,y]=lonLatToWorld(point)
  const level=Math.min(z,maxDemLevel)
  return nearby(level,x*2**level,y*2**level,28/256)
}
export function atLevel(index,x,y,limit=12){
  for(let z=limit;z>=4;--z)if(index[z+'/'+Math.floor(x*2**z)+'/'+Math.floor(y*2**z)])return z
  return 0
}
export async function decodeHeights(block){
  const stream=new Blob([block]).stream().pipeThrough(new DecompressionStream('gzip'))
  const a=new Int16Array(await new Response(stream).arrayBuffer())
  if(a.length!==65536)throw Error('高程瓦片尺寸不符')
  for(let i=0;i<a.length;i+=256)for(let j=i+1;j<i+256;j++)a[j]+=a[j-1]
  return a
}

const curve=(a,b,c,d,t)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
function row(a,i,t){
  return curve(a[i-1],a[i],a[i+1],a[i+2],t)
}

function weight(tile,i,j){
  const {north,south,west,east,corners}=tile
  let d=Math.min(north?j-1:24,south?254-j:24,west?i-1:24,east?254-i:24)
  for(const [cx,cy] of corners)d=Math.min(d,Math.max(Math.abs(i-cx),Math.abs(j-cy))-1)
  return smooth(clamp(d/24))
}

// A distant 256 px mesh can span 8×8 DEM tiles. At strides 4 and 8,
// the centred four-tap stencil lies within a single tile. Sample it
// directly instead of allocating two 2048² temporary grids per patch.
async function downsample(plan,heights,detail,dim){
  const {z,delta,l,t,xStart,yStart,tiles,full}=plan
  for(const part of tiles){
    const {tx,ty}=part,src=await part.task
    const x0=l+xStart-tx*256,y0=t+yStart-ty*256
    const left=Math.max(0,Math.ceil(-x0/delta)),right=Math.min(dim,Math.ceil((256-x0)/delta))
    const top=Math.max(0,Math.ceil(-y0/delta)),bottom=Math.min(dim,Math.ceil((256-y0)/delta))
    for(let j=top;j<bottom;j++){
      const y=Math.floor(y0+j*delta)
      for(let i=left;i<right;i++){
        const x=Math.floor(x0+i*delta),k=j*dim+i
        const a=full?1:(weight(part,x,y)+weight(part,x+1,y)+weight(part,x,y+1)+weight(part,x+1,y+1))*.25
        const idx=y*256+x
        const q=ty<0?row(src,x,.5):ty>=2**z?row(src,255*256+x,.5):
          curve(row(src,idx-256,.5),row(src,idx,.5),row(src,idx+256,.5),row(src,idx+512,.5),.5)
        heights[k]+=a*(q-heights[k])
        detail[k]+=a*(z-detail[k])
      }
    }
  }
}

// Decode only tiles touching the requested footprint, including the halo for
// finite differences. Blend border strips into the next coarser available level.
export function heightStore(index,pack,tilesOnline,fromDisk){
  const cache=new Map()
  function load(key){
    const local=index[key]
    if(!local)return tilesOnline.get(key)
    let task=cache.get(key)
    if(!task)task=local==='disk'?fromDisk(key).then(decodeHeights):decodeHeights(pack.subarray(local[0],local[0]+local[1]))
    else cache.delete(key)
    cache.set(key,task)
    if(cache.size>192)cache.delete(cache.keys().next().value)
    return task
  }

  async function build(ax,ay,step,dim,limit,onlineZ=0){
    const heights=new Float32Array(dim*dim),detail=new Float32Array(dim*dim)
    const plans=[]
    for(let z=limit;z>=4;--z){
      const scale=256*2**z,delta=step*scale,xStart=ax*scale-.5,yStart=ay*scale-.5
      const l=Math.floor(xStart)-1,t=Math.floor(yStart)-1
      const r=Math.floor(xStart+delta*(dim-1))+2,b=Math.floor(yStart+delta*(dim-1))+2
      const w=r-l+1,h=b-t+1
      const exists=key=>index[key]||z===onlineZ&&tilesOnline.has(key)
      const tiles=[]
      let full=true
      for(let ty=Math.floor(t/256);ty<=Math.floor(b/256);ty++)
        for(let tx=Math.floor(l/256);tx<=Math.floor(r/256);tx++){
          const k=keyAt(z,tx,ty)
          if(!exists(k)){full=false;continue}
          const west=!exists(keyAt(z,tx-1,ty)),east=!exists(keyAt(z,tx+1,ty))
          const north=!exists(keyAt(z,tx,ty-1)),south=!exists(keyAt(z,tx,ty+1))
          const xs=Math.max(0,l-tx*256),xe=Math.min(255,r-tx*256)
          const ys=Math.max(0,t-ty*256),ye=Math.min(255,b-ty*256)
          if(west&&xs<25||east&&xe>230||north&&ys<25||south&&ye>230)full=false
          // A missing diagonal matters even when both cardinal neighbours
          // are present. Without a fade here the cubic stencil sees a zero.
          const corners=[]
          for(const dx of [-1,1])for(const dy of [-1,1]){
            if((dx<0?west||xs>=26:east||xe<230)||(dy<0?north||ys>=26:south||ye<230))continue
            if(!exists(keyAt(z,tx+dx,ty+dy))){
              corners.push([dx<0?0:255,dy<0?0:255])
              full=false
            }
          }
          tiles.push({task:load(k),tx,ty,west,east,north,south,xs,xe,ys,ye,corners})
        }
      if(tiles.length)plans.push({z,xStart:xStart-l,yStart:yStart-t,delta,l,t,w,h,tiles,full})
      if(full)break
    }
    for(const p of plans.reverse()){
      const {w,h,l,t,xStart,yStart,delta,tiles,full,z}=p
      if(delta>=4){
        await downsample(p,heights,detail,dim)
        continue
      }
      const src=new Float32Array(w*h),blend=full?null:new Float32Array(w*h)
      for(const part of tiles){
        const {task,tx,ty,xs,xe,ys,ye}=part
        const tile=await task
        for(let j=ys;j<=ye;j++){
          const index=(ty*256+j-t)*w+(tx*256-l)
          const offset=ty<0?0:ty>=2**z?255:j
          src.set(tile.subarray(offset*256+xs,offset*256+xe+1),index+xs)
          if(!full)for(let i=xs;i<=xe;i++)blend[index+i]=weight(part,i,j)
        }
      }
      for(let j=0;j<dim;j++){
        const v=yStart+delta*j,y=Math.floor(v),fy=v-y
        for(let i=0;i<dim;i++){
          const u=xStart+delta*i,x=Math.floor(u),fx=u-x
          const idx=y*w+x,k=j*dim+i
          const a=full?1:(1-fy)*((1-fx)*blend[idx]+fx*blend[idx+1])+fy*((1-fx)*blend[idx+w]+fx*blend[idx+w+1])
          if(a<=0)continue
          const q=fx===0&&fy===0?src[idx]:curve(row(src,idx-w,fx),row(src,idx,fx),row(src,idx+w,fx),row(src,idx+w*2,fx),fy)
          heights[k]+=a*(q-heights[k])
          detail[k]+=a*(z-detail[k])
        }
      }
    }
    return {heights,detail,dim}
  }
  function patch(z,x,y,n,pad,level=Math.min(z,maxDemLevel)){
    const step=1/(n*2**z)
    const target=tilesOnline&&z>=6&&level<=z+3?level:0
    const local=Math.min(12,Math.max(4,z+Math.log2(n/256)))
    return build((x*n-pad+.5)*step,(y*n-pad+.5)*step,step,n+pad*2,Math.max(local,target),target)
  }
  async function measure(pt,target=0){
    target=Math.min(target,maxDemLevel)
    const [x,y]=lonLatToWorld(pt)
    const online=target>=6&&tilesOnline?.has(probeKeys(pt,target)[0])?target:0
    const z=Math.max(atLevel(index,x,y),online)
    if(!z)return null
    const step=1/(256*2**z),{heights:h,detail}=await build(x-step,y-step,step,3,z,online)
    const spacing=groundSpacing(detail[4],y)
    const slope=Math.atan(Math.hypot(h[5]-h[3],h[7]-h[1])/(2*groundSpacing(z,y)))*180/Math.PI
    return {altitude:Math.round(h[4]),slope:Math.round(slope),spacing:Math.round(spacing),level:detail[4]}
  }
  return {patch,measure}
}
