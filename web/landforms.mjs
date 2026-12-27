// Metre-scale display geometry. Generated in a common projected coordinate
// frame for the mesh and for the light pass, never for surveys or pathfinding.
const unit=x=>Math.max(0,Math.min(1,x))
function hash(x,y){
  let a=Math.imul(x,1597334677)^Math.imul(y,3812015801)
  a=Math.imul(a^(a>>>16),2246822519)
  return ((a^(a>>>13))>>>0)/4294967296
}
function noise(x,y){
  const i=Math.floor(x),j=Math.floor(y)
  let u=x-i,v=y-j
  u=u*u*(3-2*u);v=v*v*(3-2*v)
  return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v
}
export function shapeLand({heights,detail,dim},z,x,y,n,pad){
  if(z<11)return
  const side=n*2**z,scale=40075016.686/side
  const base=heights.slice()
  const gain=unit((z-10)/3)
  for(let j=0;j<dim;j++){
    const v=y*n+j-pad+.5,Y=v*scale
    const latitude=Math.atan(Math.sinh(Math.PI*(1-2*v/side)))
    const step=scale*Math.cos(latitude)
    const line=4200-2500*Math.pow(Math.abs(latitude),1.55)
    const r=Math.min(5,Math.max(1,Math.round(36/step)))
    const back=Math.max(0,j-r)*dim,front=Math.min(dim-1,j+r)*dim
    for(let i=0;i<dim;i++){
      const k=j*dim+i,h=base[k]
      if(h<28||detail[k]<9.5)continue
      const a=base[j*dim+Math.min(i+r,dim-1)]-base[j*dim+Math.max(i-r,0)]
      const b=base[front+i]-base[back+i]
      const slope=Math.sqrt(a*a+b*b)/(2*r*step)
      if(slope<.075)continue
      const X=(x*n+i-pad+.5)*scale
      const u=(X*.8-Y*.6)/58,w=(Y*.8+X*.6)/58
      const warp=noise(u*.62,w*.62)
      const rock=unit((slope-.22)*3+.3*unit((h-line)/500))
      const ridge=1-2*Math.abs(noise(u*.83+warp,w*2.15-warp)-.5)
      const vein=1-2*Math.abs(noise(w*2.8+ridge,u*3.1+warp)-.5)
      const crag=(ridge-.64)*7.5+(vein-.64)*2.8
      const grove=unit((warp-.33)*3)*unit((line-h)/240)*unit((.52-slope)*5)
      const canopy=noise(u*3.3+vein*.24,w*3.3+warp)
      const offset=rock*crag+grove*canopy*canopy*6
      heights[k]+=gain*offset
    }
  }
}

// The elevation model still shows modern villages, embankments and road cuts
// as small bumps on the plain. Keep valley edges and hills, and replace only
// gentle ground by its local mean.
export function settlePlains({heights,dim},z,y,n,pad){
  if(z<10)return
  const side=n*2**z,lat=Math.atan(Math.sinh(Math.PI*(1-2*(y+.5)/2**z)))
  const step=40075016.686/side*Math.cos(lat)
  const r=Math.min(Math.floor(pad*.45),Math.round(125/step))
  if(r<1)return
  const wide=heights.slice(),row=new Float32Array(dim)
  for(let pass=0;pass<2;pass++)for(const across of [1,dim]){
    const along=across===1?dim:1
    for(let j=0;j<dim;j++){
      let sum=0
      const at=i=>wide[j*along+Math.max(0,Math.min(dim-1,i))*across]
      for(let i=-r;i<=r;i++)sum+=at(i)
      for(let i=0;i<dim;i++){row[i]=sum/(2*r+1);sum+=at(i+r+1)-at(i-r)}
      for(let i=0;i<dim;i++)wide[j*along+i*across]=row[i]
    }
  }
  for(let j=0;j<dim;j++)for(let i=0;i<dim;i++){
    const k=j*dim+i,a=Math.max(0,i-r),b=Math.min(dim-1,i+r),c=Math.max(0,j-r),d=Math.min(dim-1,j+r)
    const slope=Math.hypot((wide[j*dim+b]-wide[j*dim+a])/(b-a),(wide[d*dim+i]-wide[c*dim+i])/(d-c))/step
    const t=unit((slope-.035)/.055)
    heights[k]=wide[k]+(heights[k]-wide[k])*t*t*(3-2*t)
  }
}
