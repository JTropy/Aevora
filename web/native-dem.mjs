// Geographic DSM samples are grid posts at the NW corner. At high latitudes
// Copernicus uses fewer columns than rows. Keep the original aspect ratio.
const clamp=(a,l,h)=>Math.max(l,Math.min(h,a))
const wrap=x=>x-360*Math.floor((x+180)/360)
const lat=y=>Math.atan(Math.sinh(Math.PI*(1-2*y)))*180/Math.PI
const id=(n,x,y)=>'d'+n+'_'+wrap(x)+'_'+y
export function detailAt(tiles,lon,latitude){
  const x=Math.floor(lon),y=Math.ceil(latitude)-1
  return tiles?.[id(30,x,y)]?30:tiles?.[id(90,x,y)]?90:0
}
export async function unpack(data,cols,q){
  const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
  const src=new Uint8Array(await new Response(stream).arrayBuffer())
  const a=new Int16Array(cols*1200)
  let i=0,k=0
  for(let y=0;y<1200;y++){
    let left=0,nw=0
    for(let x=0;x<cols;x++,k++){
      let v=src[i++]
      if(v>=128){
        v=(v&127)+(src[i++]<<7)
        if(v>=16384)v=(v&16383)+(src[i++]<<14)
      }
      const up=y?a[k-cols]:0
      left+=up-nw+q*((v>>>1)^-(v&1))
      a[k]=left;nw=up
    }
  }
  if(i!==src.length)throw Error('高程分区长度错误')
  return a
}
const curve=(a,b,c,d,t)=>b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
function row(a,i,u){return curve(a[i-1],a[i],a[i+1],a[i+2],u)}
function sample(a,w,u,v,halo){
  // Continue the cubic stencil across partition boundaries. Clamping the
  // stencil inside a file would duplicate up to three posts on either side.
  if(u<1||u>=w-2||v<1||v>=1198){
    const x=Math.floor(u),y=Math.floor(v)
    function at(c,r){
      const dx=c<0?-1:c>=w?1:0,dy=r<0?-1:r>=1200?1:0
      if(!dx&&!dy)return a[r*w+c]
      const grid=halo?.[4+dx+dy*3]
      if(!grid?.a)return a[clamp(r,0,1199)*w+clamp(c,0,w-1)]
      const col=clamp((c-dx*w)*grid.w/w,0,grid.w-1)
      const offset=(r-dy*1200)*grid.w,lo=Math.floor(col)
      const p=grid.a[offset+lo]
      return p+(col-lo)*(grid.a[offset+Math.min(lo+1,grid.w-1)]-p)
    }
    const line=r=>curve(at(x-1,r),at(x,r),at(x+1,r),at(x+2,r),u-x)
    return curve(line(y-1),line(y),line(y+1),line(y+2),v-y)
  }
  const x=Math.floor(u),y=Math.floor(v),i=y*w+x,t=u-x
  return curve(row(a,i-w,t),row(a,i,t),row(a,i+w,t),row(a,i+2*w,t),v-y)
}
export function nativeGrid(tiles,read){
  const cache=new Map()
  async function load(key,i,j){
    const m=key.startsWith('d30')?3:1,w=tiles[key][0]/m
    const name=key+'_'+i+'_'+j
    let task=cache.get(name)
    if(!task)task=read(name).then(raw=>unpack(raw,w,m===3?1:3)).catch(()=>null)
    cache.delete(name);cache.set(name,task)
    if(cache.size>28)cache.delete(cache.keys().next().value)
    return {a:await task,w}
  }
  async function neighbours(res,a,b,west,east,north,south){
    const m=res===30?3:1,halo=[],tasks=[]
    for(let dx=west?-1:0;dx<=(east?1:0);dx++)
      for(let dy=north?-1:0;dy<=(south?1:0);dy++){
        if(!dx&&!dy)continue
        const c=a+dx,r=b-dy,X=Math.floor(c/m),Y=Math.floor(r/m)
        const key=id(res,X,Y)
        if(tiles[key])tasks.push(load(key,c-X*m,(Y+1)*m-r-1).then(g=>{halo[4+dx+dy*3]=g}))
      }
    if(tasks.length)await Promise.all(tasks)
    return halo
  }
  async function measure([lng,latitude]){
    const lon=wrap(lng),x=Math.floor(lon),y=Math.ceil(latitude)-1
    for(const n of [30,90]){
      const name=id(n,x,y)
      if(!tiles[name])continue
      const m=n===30?3:1,U=(lon-x)*m,V=(y+1-latitude)*m
      const i=Math.floor(U),j=Math.floor(V)
      const {a,w}=await load(name,i,j)
      if(!a)continue
      const u=(U-i)*w,v=(V-j)*1200,dy=111195/(m*1200),dx=111195*Math.cos(latitude*Math.PI/180)/(m*w)
      const halo=await neighbours(n,x*m+i,(y+1)*m-j-1,u<2,u>=w-3,v<2,v>=1197)
      const gx=(sample(a,w,u+1,v,halo)-sample(a,w,u-1,v,halo))/(2*dx)
      const gy=(sample(a,w,u,v+1,halo)-sample(a,w,u,v-1,halo))/(2*dy)
      return {altitude:Math.round(sample(a,w,u,v,halo)),spacing:n,source:n,slope:Math.round(Math.atan(Math.hypot(gx,gy))*180/Math.PI)}
    }
  }
  async function refine(field,z,x,y,n,pad){
    if(z<9)return field
    const {dim,heights,detail}=field,S=2**z*n
    const lon=i=>(x*n-pad+i+.5)*360/S-180
    const phi=i=>lat((y*n-pad+i+.5)/S)
    const west=lon(0),east=lon(dim-1),north=phi(0),south=phi(dim-1)
    for(const res of [90,30]){
      if(res===30&&z<10)continue
      const m=res===30?3:1,parts=[]
      for(let a=Math.floor(west*m);a<=Math.floor(east*m);a++){
        for(let b=Math.ceil(south*m)-1;b<Math.ceil(north*m);b++){
          const X=Math.floor(a/m),Y=Math.floor(b/m),name=id(res,X,Y)
          if(!tiles[name])continue
          parts.push(load(name,a-X*m,(Y+1)*m-b-1).then(async ({a:data,w})=>{
            if(!data)return
            const halo=await neighbours(res,a,b,(west*m-a)*w<1,(east*m-a)*w>=w-2,
              (b+1-north*m)*1200<1,(b+1-south*m)*1200>=1198)
            const edgeW=!tiles[id(res,X-1,Y)],edgeE=!tiles[id(res,X+1,Y)]
            const edgeN=!tiles[id(res,X,Y+1)],edgeS=!tiles[id(res,X,Y-1)]
            const start=clamp(Math.ceil((a/m-west)*S/360),0,dim)
            const end=clamp(Math.ceil(((a+1)/m-west)*S/360),0,dim)
            for(let j=0;j<dim;j++){
              const p=phi(j),v=(b+1-p*m)*1200
              if(v<0||v>=1200)continue
              const vy=Math.min(edgeN?Y+1-p:1,edgeS?p-Y:1)
              for(let i=start,k=j*dim+i;i<end;i++,k++){
                if(res===90&&detail[k]>=11)continue
                const l=lon(i),u=(l*m-a)*w
                const blend=clamp(45*Math.min(vy,edgeW?l-X:1,edgeE?X+1-l:1),0,1)
                const f=blend*blend*(3-2*blend)
                heights[k]+=f*(sample(data,w,u,v,halo)-heights[k])
                detail[k]+=f*((res===30?12:10.75)-detail[k])
              }
            }
          }))
        }
      }
      await Promise.all(parts)
    }
    return field
  }
  return {measure,refine}
}
