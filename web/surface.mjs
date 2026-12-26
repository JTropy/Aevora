// Terrain data and projection are independent of the renderer. Integer XYZ
// addresses always refer to 256 samples and each sample lies at a pixel center.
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

// Decode only tiles touching the requested footprint, including the halo for
// finite differences. Blend border strips into the next coarser available level.
export function heightStore(index,pack,fetchTile){
  const cache=new Map()
  function load(key){
    const local=index[key]
    let task=cache.get(key)
    if(!task)task=local?decodeHeights(pack.subarray(local[0],local[0]+local[1])):fetchTile(key)
    else cache.delete(key)
    cache.set(key,task)
    if(cache.size>192)cache.delete(cache.keys().next().value)
    return task
  }
  const keyAt=(z,i,j)=>z+'/'+mod(i,2**z)+'/'+Math.max(0,Math.min(2**z-1,j))
  async function build(ax,ay,step,dim,limit,onlineZ=0){
    const heights=new Float32Array(dim*dim),detail=new Float32Array(dim*dim)
    const plans=[]
    for(let z=limit;z>=4;--z){
      const scale=256*2**z,delta=step*scale,xStart=ax*scale-.5,yStart=ay*scale-.5
      const l=Math.floor(xStart)-1,t=Math.floor(yStart)-1
      const r=Math.floor(xStart+delta*(dim-1))+2,b=Math.floor(yStart+delta*(dim-1))+2
      const w=r-l+1,h=b-t+1
      const exists=key=>z===onlineZ||index[key]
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
          if(west&&xs<24||east&&xe>231||north&&ys<24||south&&ye>231)full=false
          tiles.push({task:load(k),tx,ty,west,east,north,south,xs,xe,ys,ye})
        }
      if(tiles.length)plans.push({z,xStart:xStart-l,yStart:yStart-t,delta,l,t,w,h,tiles,full})
      if(full)break
    }
    // Attach error handlers to concurrent fetches before reading them in order.
    if(onlineZ)await Promise.all(plans.flatMap(p=>p.tiles.map(t=>t.task)))
    for(const p of plans.reverse()){
      const {w,h,l,t,xStart,yStart,delta,tiles,full,z}=p
      const src=new Float32Array(w*h),blend=full?null:new Float32Array(w*h)
      for(const {task,tx,ty,west,east,north,south,xs,xe,ys,ye} of tiles){
        const tile=await task
        for(let j=ys;j<=ye;j++){
          const index=(ty*256+j-t)*w+(tx*256-l)
          const fade=Math.min(24,north?j-1:24,south?254-j:24)
          const offset=z===4?Math.max(0,Math.min(4095,ty*256+j))-Math.max(0,Math.min(15,ty))*256:j
          src.set(tile.subarray(offset*256+xs,offset*256+xe+1),index+xs)
          if(!full)for(let i=xs;i<=xe;i++)
            blend[index+i]=smooth(clamp(Math.min(fade,west?i-1:24,east?254-i:24)/24))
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
  function patch(z,x,y,n,pad){
    const step=1/(n*2**z)
    return build((x*n-pad+.5)*step,(y*n-pad+.5)*step,step,n+pad*2,Math.min(12,Math.max(4,z+Math.log2(n/256))),fetchTile&&z>=6?Math.min(12,z):0)
  }
  async function measure(pt,target=0){
    const [x,y]=lonLatToWorld(pt),z=Math.max(atLevel(index,x,y),fetchTile?target:0)
    if(!z)return null
    const step=1/(256*2**z),{heights:h,detail}=await build(x-step,y-step,step,3,z,fetchTile?target:0)
    const spacing=groundSpacing(detail[4],y)
    const slope=Math.atan(Math.hypot(h[5]-h[3],h[7]-h[1])/(2*groundSpacing(z,y)))*180/Math.PI
    return {altitude:Math.round(h[4]),slope:Math.round(slope),spacing:Math.round(spacing),level:z}
  }
  return {patch,measure}
}
