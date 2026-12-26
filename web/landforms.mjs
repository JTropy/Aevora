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
