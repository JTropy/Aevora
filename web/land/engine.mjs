// Draws the world itself at close range: one ground surface from the height
// field, with rivers, roads, fields, woods, villages and the city on it, under
// one sun. It takes over from the atlas' pre-drawn tiles as the view closes in.
// MapLibre keeps the camera, gestures, borders and labels.
import {heightField} from '../terrain.mjs'
import {bytes,unzip} from '../core.mjs'
import {UNITS,forgetVillages,fixVillages} from './pattern.mjs'
import {biome} from './biome.mjs'
import biomes from '../data/biomes.bin'
import {world,degrees,course,paintFeatures} from './features.mjs'
import {GROUND_V,GROUND_F,GROUND_DEPTH,SUN,DIM,CELLS} from './ground.mjs'
import {MESH_V,MESH_F,DEPTH_F,PUFF_V,PUFF_F,program,upload} from './objects.mjs'
import {createCover,KINDS,MODELS} from './cover.mjs'
import {model as tree,veteran,CLUMPS,SPECKS,SUMMER} from './trees.mjs'
import {createTown,meshOf} from './towns.mjs'
import {home,HOMES} from './homes.mjs'
import {cart} from './people.mjs'
import {createMen} from './men.mjs'
import {boulder,ruin,post,boat,deck,stack} from './props.mjs'
import {figure as soldier} from '../kit/gear.mjs'
import courses from '../data/roads.json' with {type:'json'}

export const FROM=9.7,FULL=10.7,DEEP=21.8
const EARTH=40075016.686,LEVEL=15,BASE=13,MOST=12000,FINEST=1500,SPECK=40000
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export const smooth=(a,b,v)=>{v=clamp((v-a)/(b-a),0,1);return v*v*(3-2*v)}
// Double precision: at street zoom the world is hundreds of millions of pixels wide.
export function invert(m){
  const a=Array.from({length:4},(_,r)=>[0,1,2,3].map(c=>m[c*4+r]).concat([0,1,2,3].map(c=>+(c===r))))
  for(let c=0;c<4;c++){
    let top=c
    for(let r=c+1;r<4;r++)if(Math.abs(a[r][c])>Math.abs(a[top][c]))top=r
    ;[a[c],a[top]]=[a[top],a[c]]
    const d=a[c][c]
    for(let k=0;k<8;k++)a[c][k]/=d
    for(let r=0;r<4;r++)if(r!==c){const f=a[r][c];for(let k=0;k<8;k++)a[r][k]-=f*a[c][k]}
  }
  const o=new Float64Array(16)
  for(let r=0;r<4;r++)for(let c=0;c<4;c++)o[c*4+r]=a[r][4+c]
  return o
}
const mul=(a,b)=>{const o=new Float64Array(16);for(let i=0;i<4;i++)for(let j=0;j<4;j++)for(let k=0;k<4;k++)o[j*4+i]+=a[k*4+i]*b[j*4+k];return o}
const sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const unit=a=>{const l=Math.hypot(...a);return a.map(x=>x/l)}
function lookAt(eye,at,up){
  const z=unit(sub(eye,at)),x=unit(cross(up,z)),y=cross(z,x)
  return [x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]
}
const ortho=(r,n,f)=>[1/r,0,0,0,0,1/r,0,0,0,0,-2/(f-n),0,0,0,-(f+n)/(f-n),1]

export function createLand(map,{options,year,places,onError,month=()=>SUMMER}){
  const sheet=new Map(),heights=new Map(),jobs=new Set(),marks=new Map(),town=new Map()
  let gl,failed=false,cam=null,visible=[],version=0,style=0,programs,empty,shadow,target,light,lastShadow='',flora=null,florasign='',shades=0
  let frame=null,raised=0,last=null
  // Parties on the open road: a source of instances in frame metres.
  const MADE={rock:boulder,ruin,stack},FIXED=['post','deck','boat'],SMOKE=400
  const BAND={cart:[cart,200],banner:[soldier,24],post:[post,4],deck:[deck,120],boat:[boat,60]},MARCH={spear:1600,sword:900,folk:500}
  let open=null
  // Several mods may each add to the land. What one of them says is kept under
  // its own name, so that it can be taken back without touching the others.
  const bands=new Map(),fates=new Map(),axes=new Map(),fords=new Map(),elders=new Map()
  const put=(store,owner,value)=>{if(value)store.set(owner,value);else store.delete(owner)}
  const first=(store,...a)=>{for(const f of store.values()){const v=f(...a);if(v)return v}return null}
  // A site that throws is reported to its owner, who takes it away.
  const safely=(v,run)=>{try{return run()}catch(e){if(!v.fault)throw e;v.fault(e)}}
  // Trees that have names stand by themselves, each with a model of its own.
  let old=[];const olds=new Map(),still=matchMedia('(prefers-reduced-motion:reduce)')
  // Places with buildings and people of their own: the city and the pass.
  const sites=[],shown=()=>sites.filter(v=>v.shown()),guarded=(x,y,margin)=>sites.some(v=>v.shown()&&v.keep(x,y,margin))
  const lines={rivers:[],roads:[],areas:[]}
  let towns=[],named=new Map()
  const prefabs=new Map()

  // Heights.
  const keyOf=(z,x,y)=>z+'/'+x+'/'+y
  function height(ux,uy){
    // Neighbouring points nearly always share a sheet.
    if(last&&(ux<last.x||uy<last.y||ux>=last.x+last.box||uy>=last.y+last.box))last=null
    for(let z=last?.z??LEVEL;z>=9;z--){
      const span=2**(26-z),x=Math.floor(ux/span),y=Math.floor(uy/span),h=last?.h??heights.get(keyOf(z,x,y))
      if(!h?.data)continue
      // Good for the whole of the smallest sheet there could be here.
      if(!last){const box=2**(26-LEVEL);last={h,z,x:Math.floor(ux/box)*box,y:Math.floor(uy/box)*box,box}}
      const u=20+(ux/span-x)*256-.5,v=20+(uy/span-y)*256-.5,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,o=j*DIM+i,d=h.data
      return (d[o]*(1-a)+d[o+1]*a)*(1-b)+(d[o+DIM]*(1-a)+d[o+DIM+1]*a)*b
    }
    return null
  }
  const fine=(ux,uy)=>{const s=2**(26-BASE);return !!heights.get(keyOf(BASE,Math.floor(ux/s),Math.floor(uy/s)))?.data}
  function site(ux,uy){
    if(!fine(ux,uy))return null
    const d=90,m=frame.metre
    let steep=0
    for(const [a,b] of [[d,0],[0,d],[3*d,d],[-d,3*d]]){
      const p=height(ux+a,uy+b),q=height(ux-a,uy-b)
      steep=Math.max(steep,Math.abs(p-q)/(2*Math.hypot(a,b)*m))
    }
    const [forest,sand]=biome(ux,uy),h=height(ux,uy)
    return steep<.055&&h>2&&h<2300&&forest<.8&&sand<.5&&!guarded(ux,uy,420)&&!towns.some(t=>t.keep(ux,uy,300))
  }
  function ask(z,x,y){
    const key=keyOf(z,x,y),old=heights.get(key)
    if(old){heights.delete(key);heights.set(key,old);return}
    if(jobs.has(key)||jobs.size>=5||y<0||y>=2**z)return
    jobs.add(key)
    const born=version
    heightField(map,z,x,y).then(data=>{
      // An answer from before the heights were forgotten: the entry in jobs is no longer ours.
      if(born!==version)return
      jobs.delete(key)
      for(const v of shown())v.level?.(data,z,x,y)
      for(const t of towns)if(t.plane&&t.touches(z,x,y))t.level(data,z,x,y)
      heights.set(key,{data,tex:null});last=null
      if(heights.size>230){const [k,h]=heights.entries().next().value;heights.delete(k);if(h.tex)gl.deleteTexture(h.tex)}
      florasign='';raised++;for(const v of sites)v.raised(z,x,y)
      map.triggerRepaint()
    }).catch(e=>{if(born!==version)return;jobs.delete(key);heights.set(key,{data:null});onError(e)})
  }
  // A town settles once its surroundings are known, then the sheets that were
  // already loaded are levelled under it.
  function settle(t){
    if(t.asked)return
    t.asked=true
    const z=11,s=2**(26-z),x=Math.floor(t.at[0]/s),y=Math.floor(t.at[1]/s),born=version
    heightField(map,z,x,y).then(data=>{
      if(born!==version||!towns.includes(t))return
      t.fit(data,z,x,y)
      if(!t.plane)return
      for(const [key,h] of heights){
        const [a,b,c]=key.split('/').map(Number)
        if(!h.data||!t.touches(a,b,c))continue
        t.level(h.data,a,b,c)
        if(h.tex){gl.deleteTexture(h.tex);h.tex=null}
      }
      florasign='';for(const v of sites)v.raised();flora?.clear();map.triggerRepaint()
    }).catch(e=>{t.asked=false;onError(e)})
  }
  function ancestor(store,z,x,y,least){
    for(let k=z;k>=least;k--){
      const f=2**(z-k),X=Math.floor(x/f),Y=Math.floor(y/f),t=store.get(keyOf(k,X,Y))
      if(t&&(t.data||t.tex))return {t,z:k,box:[(x/f)-X,(y/f)-Y,1/f]}
    }
    return null
  }
  const upright=()=>{gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_ALIGNMENT,4)}
  function texture(make,filter=gl.LINEAR){
    const t=gl.createTexture()
    gl.activeTexture(gl.TEXTURE7);gl.bindTexture(gl.TEXTURE_2D,t);make()
    for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter)
    return t
  }
  const heightTexture=h=>h.tex??=texture(()=>gl.texImage2D(gl.TEXTURE_2D,0,gl.R32F,DIM,DIM,0,gl.RED,gl.FLOAT,h.data))

  // Vectors. Brooks and rivers come from the same sheets as the atlas lines.
  const inSheet=([x,y])=>x>106.72&&x<110.2&&y>33.3&&y<34.84
  let local=[],stamp=''
  const sizes={2:[150,0],3:[120,0],4:[70,0],5:[42,1],6:[22,1],7:[10,2],8:[8,2],9:[5,2]}
  unzip(document.getElementById('data-streams').textContent).then(data=>{
    local=data.features.map(f=>{const [w,r]=sizes[f.properties.rank]||[8,2];return course(f.geometry.coordinates.map(world),w/.49,r)})
    refreshLines(true)
  }).catch(onError)
  function refreshLines(force){
    const rivers=options().water?[...local]:[]
    const seen=new Set()
    if(options().water&&map.getSource('basin'))for(const f of map.querySourceFeatures('basin',{sourceLayer:'flow'})){
      const g=f.geometry,size=f.properties.size??0
      for(const p of g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[]){
        if(p.length<2||inSheet(p[p.length>>1]))continue
        const id=p[0].join()+p.at(-1).join()+p.length
        if(seen.has(id))continue
        seen.add(id);rivers.push(course(p.map(world),[8,24,90][size]/.49,2-size,2))
      }
    }
    const next=rivers.length+'/'+seen.size+'/'+year()
    if(!force&&next===stamp)return
    stamp=next
    lines.rivers=rivers
    towns=options().towns&&options().cities?places().map(([p,size])=>named.get(p.name)??createTown(p,size)):[]
    named=new Map(towns.map(t=>[t.place.name,t]))
    const y=year(),dated=y>=1085&&y<=1103
    lines.roads=dated?[...sites.flatMap(v=>v.roads??[]),...plain.filter(r=>!sites.some(v=>v.instead?.some(n=>n===r.from||n===r.to)))].map(r=>course(r.fixed?r.line:[...sites,...towns].reduce((l,t)=>t.enter?.(l)??l,r.line),r.width??15,0,1)):[]
    lines.areas=[...shown().flatMap(v=>v.areas?.(lines.rivers)??[]),...towns.flatMap(t=>t.area.map(a=>({...a,b:course(a.p,0,0,0).b})))]
    wipe()
  }
  const plain=courses.map(r=>({from:r.from,to:r.to,line:r.line.map(world)}))
  function wipe(){
    for(const store of [marks,town]){for(const t of store.values())gl?.deleteTexture(t.tex);store.clear()}
    forgetVillages();flora?.clear();florasign='';raised++
    map.triggerRepaint()
  }
  let pending=0
  map.on('sourcedata',e=>{if(e.sourceId==='basin'&&e.tile&&!pending)pending=setTimeout(()=>{pending=0;refreshLines()},250)})

  const keep=(store,most,used)=>{for(const [k,t] of store){if(store.size<=most)break;if(!used.has(t)){store.delete(k);gl.deleteTexture(t.tex)}}}
  function mark(z,x,y){
    const canvas=paintFeatures(z,x,y,{...lines,cuts:[...fords.values()].flat(),site,metre:frame.metre})
    marks.set(keyOf(z,x,y),{tex:texture(()=>{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,canvas);gl.generateMipmap(gl.TEXTURE_2D)},gl.LINEAR_MIPMAP_LINEAR)})
  }

  let sheetCanvas
  function streets(z,x,y,mine,others){
    const canvas=sheetCanvas??=Object.assign(document.createElement('canvas'),{width:1024,height:1024}),c=canvas.getContext('2d'),span=2**(26-z),k=992/span
    c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,1024,1024);c.lineCap='butt'
    for(const v of mine)safely(v,()=>v.paint(c,z,x,y))
    c.setTransform(1,0,0,1,0,0)
    const put=Object.assign((u,v)=>[16+(u-x*span)*k,16+(v-y*span)*k],{scale:k/frame.metre})
    for(const t of others)t.paint(c,put)
    return canvas
  }
  function setup(context){
    gl=context;gl.getExtension('OES_texture_float_linear')
    programs={ground:program(gl,GROUND_V,GROUND_F),bed:program(gl,GROUND_V,GROUND_DEPTH),mesh:program(gl,MESH_V,MESH_F),depth:program(gl,MESH_V,DEPTH_F),puff:program(gl,PUFF_V,PUFF_F)}
    empty=gl.createVertexArray();upright()
    programs.biome=texture(()=>gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,1024,512,0,gl.RG,gl.UNSIGNED_BYTE,biomes))
    programs.none=texture(()=>gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4)))
    shades=Math.min(4096,gl.getParameter(gl.MAX_TEXTURE_SIZE))
    shadow=texture(()=>gl.texStorage2D(gl.TEXTURE_2D,1,gl.DEPTH_COMPONENT24,shades,shades))
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_COMPARE_MODE,gl.COMPARE_REF_TO_TEXTURE)
    target=gl.createFramebuffer()
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,shadow,0)
    gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);gl.bindFramebuffer(gl.FRAMEBUFFER,null)
    programs.band=Object.fromEntries(Object.entries(BAND).map(([k,[make,n]])=>[k,upload(gl,make(k),n)]))
    programs.march=createMen(gl,MARCH)
    programs.models=MODELS.map(k=>{const fixed=KINDS.includes(k),most=fixed||k.endsWith('~')||CLUMPS.includes(k)?MOST:SPECKS.includes(k)?SPECK:FINEST;return Object.assign(upload(gl,MADE[k]?MADE[k]():HOMES.includes(k)?home(k):fixed?home(k.slice(0,-4),true):tree(k),most),{most,tree:!fixed,far:CLUMPS.includes(k)})})
    open={vao:gl.createVertexArray(),buffer:gl.createBuffer(),n:0}
    gl.bindVertexArray(open.vao);gl.bindBuffer(gl.ARRAY_BUFFER,open.buffer);gl.bufferData(gl.ARRAY_BUFFER,SMOKE*16,gl.DYNAMIC_DRAW)
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,4,gl.FLOAT,false,16,0);gl.vertexAttribDivisor(0,1);gl.bindVertexArray(null)
    flora=createCover({height,biome,lines:()=>lines,site,metre:()=>frame.metre,blocked:(x,y)=>guarded(x,y)||towns.some(t=>t.keep(x,y))||old.some(t=>Math.hypot(t.at[0]-x,t.at[1]-y)*frame.metre<t.spread*.8+6),fate:(key,k)=>first(fates,key,k),felled:(x,y,r)=>first(axes,x,y,r),month,suburb:box=>shown().flatMap(v=>v.suburb?.(box)??[])})
  }

  // One local frame in metres serves ground, objects and shadows. It is centred
  // on the nearest site when one is in reach, otherwise on a fixed point nearby.
  function setFrame(){
    const c=map.getCenter(),[x,y]=world([c.lng,c.lat])
    let ox,oy
    const far=v=>Math.hypot(x-v.at[0],y-v.at[1]),near=sites.filter(v=>far(v)<80000).sort((a,b)=>far(a)-far(b))[0]
    if(near)[ox,oy]=near.at
    else{const s=2**15;ox=(Math.floor(x/s)+.5)*s;oy=(Math.floor(y/s)+.5)*s}
    if(frame&&frame.x===ox&&frame.y===oy)return
    const lat=Math.atan(Math.sinh(Math.PI*(1-2*oy/UNITS)))
    frame={x:ox,y:oy,metre:EARTH*Math.cos(lat)/UNITS};florasign='';lastShadow=''
  }
  function aim(args){
    const zoom=map.getZoom(),size=512*2**zoom,k=size/UNITS,m=args.modelViewProjectionMatrix
    const near=map.getCanvas().clientHeight*1.5*.03,far=map.getCanvas().clientHeight*1.5*60
    const base=Float64Array.from(m),a=(far+near)/(far-near)
    // Own depth range: the atlas fits its far plane to its own terrain mesh.
    for(let c=0;c<4;c++)base[c*4+2]=a*base[c*4+3]
    base[14]-=2*far*near/(far-near)
    const s=k/frame.metre,o=new Float64Array(16),X=frame.x*k,Y=frame.y*k
    for(let r=0;r<4;r++){
      o[r]=base[r]*s;o[4+r]=-base[4+r]*s;o[8+r]=base[8+r];o[12+r]=base[r]*X+base[4+r]*Y+base[12+r]
    }
    const c=map.getCenter(),[ux,uy]=world([c.lng,c.lat]),b=map.getBearing()*Math.PI/180,p=map.getPitch()*Math.PI/180
    cam={zoom,k,base,matrix:o,inverse:invert(o),ground:map.getTerrain()?1.65:0,rise:1,h:map.getCanvas().clientHeight/s,ux,uy,
      x:(ux-frame.x)*frame.metre,y:(frame.y-uy)*frame.metre,pitch:p,bearing:b,
      right:[Math.cos(b),-Math.sin(b),0],up:[Math.sin(b)*Math.cos(p),Math.cos(b)*Math.cos(p),Math.sin(p)]}
    cam.objects=smooth(13.1,13.8,zoom)
    // Each site sees the camera in its own metres.
    cam.sites=shown().map(v=>{
      const q=frame.metre/v.metre,sx=(v.at[0]-frame.x)*frame.metre,sy=(frame.y-v.at[1])*frame.metre,view={...cam,x:(cam.x-sx)/q,y:(cam.y-sy)/q,h:cam.h/q}
      if(!v.near(view))return null
      view.matrix=mul(o,[q,0,0,0,0,q,0,0,0,0,1,0,sx,sy,0,1]);view.inverse=invert(view.matrix)
      return {v,view,shift:[sx,sy,q]}
    }).filter(Boolean)
  }
  // Split the ground until every sheet covers a similar share of the screen.
  function cut(){
    const m=cam.matrix,v=cam.inverse,eye=[v[8]/v[11],v[9]/v[11],v[10]/v[11]],focal=map.getCanvas().clientHeight*1.5,out=[]
    const level=(height(cam.ux,cam.uy)??0)*cam.ground
    const visit=(z,x,y)=>{
      const n=2**z,span=2**(26-z)
      if(y<0||y>=n)return
      const a=(x*span-frame.x)*frame.metre,b=(frame.y-(y+1)*span)*frame.metre,s=span*frame.metre
      const known=height((((x+.5)%n+n)%n)*span,(y+.5)*span),base=known===null?level:known*cam.ground,tall=Math.min(1800,s*.45+60)*(cam.ground||.02)
      const box=[[a,a+s],[b,b+s],[base-tall,base+tall]],outside=[0,0,0,0,0]
      for(let k=0;k<8;k++){
        const p=box.map((r,i)=>r[k>>i&1]),q=[0,1,3].map(r=>m[r]*p[0]+m[4+r]*p[1]+m[8+r]*p[2]+m[12+r])
        if(q[0]<-q[2])outside[0]++;if(q[0]>q[2])outside[1]++;if(q[1]<-q[2])outside[2]++;if(q[1]>q[2])outside[3]++;if(q[2]<=0)outside[4]++
      }
      if(outside.includes(8))return
      const far=Math.hypot(...box.map(([l,h],i)=>i===2?eye[2]-base:Math.max(l-eye[i],0,eye[i]-h)))
      if(z<18&&s*focal/Math.max(far,1)>740&&out.length<120)for(let k=0;k<4;k++)visit(z+1,x*2+(k&1),y*2+(k>>1))
      else out.push({z,x:(x%n+n)%n,y,wrap:Math.floor(x/n),far})
    }
    const x=Math.floor(cam.ux/2**18),y=Math.floor(cam.uy/2**18)
    for(let i=-2;i<3;i++)for(let j=-2;j<3;j++)visit(8,x+i,y+j)
    return out.sort((a,b)=>a.far-b.far)
  }
  // Which tiles to draw, and what each still lacks.
  function select(){
    const tiles=cut()
    visible=[]
    const used=new Set()
    let budget=5,missing=false
    for(const t of tiles){
      const {z,x,y,wrap}=t
      const top=Math.min(z,LEVEL),f=2**(z-top),hx=Math.floor(x/f),hy=Math.floor(y/f)
      // A coarse sheet first, so nothing ever opens on a hole.
      const g=Math.max(8,Math.min(top,BASE)-3),e=2**(top-g)
      ask(g,Math.floor(hx/e),Math.floor(hy/e));if(top>BASE){const q=2**(top-BASE);ask(BASE,Math.floor(hx/q),Math.floor(hy/q))}ask(top,hx,hy)
      const h=ancestor(heights,z,x,y,8)
      if(!h?.t.data){missing=true;continue}
      if(h.z<top)missing=true
      heightTexture(h.t)
      const key=keyOf(z,x,y)
      if(!marks.has(key)&&(z<12||h.z>=Math.min(z,BASE))){if(budget-->0)mark(z,x,y);else missing=true}
      else if(marks.has(key)){const m=marks.get(key);marks.delete(key);marks.set(key,m)}
      const s=ancestor(marks,z,x,y,8)
      used.add(s?.t)
      let paint=null
      const mine=shown().filter(v=>v.covers(z,x,y)),others=towns.filter(t=>t.touches(z,x,y,(t.R+30)/frame.metre))
      if(mine.length||others.length){
        if(!town.has(key)){if(budget-->0)town.set(key,{tex:texture(()=>{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,gl.RGBA,gl.UNSIGNED_BYTE,streets(z,x,y,mine,others));gl.generateMipmap(gl.TEXTURE_2D)},gl.LINEAR_MIPMAP_LINEAR)});else missing=true}
        else{const p=town.get(key);town.delete(key);town.set(key,p)}
        paint=ancestor(town,z,x,y,8);used.add(paint?.t)
      }
      visible.push({z,x,y,wrap,h,s,paint})
    }
    keep(marks,Math.max(150,visible.length*2),used);keep(town,Math.max(30,visible.length+8),used)
    if(missing||jobs.size)map.triggerRepaint()
  }
  function inView(){
    cam.towns=[]
    if(cam.zoom<10.2)return
    const m=cam.matrix,h=(height(cam.ux,cam.uy)??0)*cam.ground
    for(const t of towns){
      const x=(t.at[0]-frame.x)*frame.metre,y=(frame.y-t.at[1])*frame.metre
      if(Math.hypot(x-cam.x,y-cam.y)>Math.min(60000,cam.h*7+3000))continue
      const [a,b,w]=[0,1,3].map(r=>m[r]*x+m[4+r]*y+m[8+r]*(t.plane?t.plane[0]*cam.ground:h)+m[12+r]),r=w+m[11]*0+Math.abs(t.R*3*cam.k/frame.metre)
      if(w<-r||Math.abs(a)>w+r*1.2||Math.abs(b)>w+r*1.2)continue
      if(t.plane)cam.towns.push(t);else settle(t)
    }
  }
  function grove(){
    if(!cam.objects)return
    // Single trees near by, patches of wood beyond them, painted ground behind.
    const wide=clamp(cam.h*1.5,420,2100),reach={woods:clamp(cam.h*1.5,900,1750),up:cam.h,fine:cam.h<420?clamp(cam.h*1.15+70,130,460):0,horizon:cam.pitch>.35?clamp(cam.h*5,4200,6500):0},far=Math.max(wide,reach.woods),lead=Math.min(.5,Math.tan(cam.pitch)*.3)*far
    const fx=cam.x+Math.sin(cam.bearing)*lead,fy=cam.y+Math.cos(cam.bearing)*lead,step=far*.12
    const back=cam.h*.75*Math.sin(cam.pitch),near=[cam.x-Math.sin(cam.bearing)*back,cam.y-Math.cos(cam.bearing)*back],turn=reach.fine/5||1e9
    const sign=[Math.round(near[0]/turn),Math.round(near[1]/turn),Math.round(fx/step),Math.round(fy/step),Math.round(Math.log2(far)*4),frame.x,reach.fine>0,Math.round(reach.up/60),reach.horizon>0,Math.round(cam.bearing*4),month().toFixed(1)].join()
    cam.focus=[flora.fx??fx,flora.fy??fy,flora.far??far];cam.reach=flora.reach??reach
    if(sign===florasign)return
    const since=performance.now()
    const {packed,waiting}=flora.gather(frame.x+fx/frame.metre,frame.y-fy/frame.metre,{far,...reach,eye:[frame.x+near[0]/frame.metre,frame.y-near[1]/frame.metre],ahead:[Math.sin(cam.bearing),-Math.cos(cam.bearing)]},(x,y)=>[(x-frame.x)*frame.metre,(frame.y-y)*frame.metre])
    packed.forEach((a,i)=>{
      const m=programs.models[i],n=Math.min(m.most,a.length/8)
      m.live=n
      if(n){gl.bindBuffer(gl.ARRAY_BUFFER,m.instances);gl.bufferSubData(gl.ARRAY_BUFFER,0,a.subarray(0,n*8))}
    })
    flora.fx=fx;flora.fy=fy;flora.far=far;flora.reach=cam.reach=reach;cam.focus=[fx,fy,far]
    sown=Math.round(performance.now()-since)
    florasign=waiting?'':sign;lastShadow=''
    if(waiting)map.triggerRepaint()
  }
  // Named trees in reach. Their models are built the first time they are seen.
  function veterans(){
    cam.old=[]
    if(!cam.objects)return
    for(const t of old){
      const x=(t.at[0]-frame.x)*frame.metre,y=(frame.y-t.at[1])*frame.metre
      if(Math.hypot(x-cam.x,y-cam.y)>2600+cam.h)continue
      const h=height(...t.at);if(h===null)continue
      let m=olds.get(t.id);if(!m){m=upload(gl,veteran(t),1);m.live=1;olds.set(t.id,m)}
      const now=t.look(month(),h),row=[x,y,h,0,...now.tint.map(c=>c/200),1].join()
      if(m.row!==row){m.row=row;gl.bindBuffer(gl.ARRAY_BUFFER,m.instances);gl.bufferSubData(gl.ARRAY_BUFFER,0,new Float32Array(row.split(',').map(Number)));lastShadow=''}
      cam.old.push(m)
    }
  }
  function parties(){
    cam.band=false;open.n=0
    if(!bands.size||cam.zoom<=12.8)return
    for(const m of Object.values(programs.band))m.live=0
    programs.march.begin(cam)
    const all=[...bands.values()].map(f=>f(cam,frame,programs.march.put)).filter(Boolean)
    const rows=all.length<2?all[0]:all.reduce((sum,q)=>{for(const k in q)sum[k]=(sum[k]??[]).concat(q[k]);return sum},{})
    if(programs.march.end())cam.band=true
    // Smoke of the open country: x, y, ground height and a seed.
    if(rows?.fire?.length){open.n=Math.min(SMOKE,rows.fire.length/4);gl.bindBuffer(gl.ARRAY_BUFFER,open.buffer);gl.bufferSubData(gl.ARRAY_BUFFER,0,new Float32Array(rows.fire.slice(0,open.n*4)))}
    for(const [k,list] of Object.entries(rows??{})){
      if(!BAND[k])continue
      const m=programs.band[k],n=Math.min(BAND[k][1],list.length/8)
      m.live=n
      if(!n)continue
      cam.band=true;gl.bindBuffer(gl.ARRAY_BUFFER,m.instances);gl.bufferSubData(gl.ARRAY_BUFFER,0,new Float32Array(list.slice(0,n*8)))
    }
  }
  const place=({u},{v,shift})=>{
    v.scene.bind()
    gl.uniform3f(u.uShift,...shift);gl.uniform2f(u.uNet,...v.net);gl.uniform1i(u.uBent,v.bent?1:0)
  }
  function objects(p,people){
    const {u}=p
    gl.uniform3f(u.uFocus,...cam.focus??[0,0,1])
    for(const s of cam.sites)if(s.v.scene){
      place(p,s);gl.uniform1i(u.uPick??null,s.v.picked??-1);gl.uniform1i(u.uHover??null,s.v.hovered??-1)
      safely(s.v,()=>s.v.scene.drawMeshes(p,people))
    }
    gl.uniform1i(u.uFigure,3);gl.uniform1i(u.uPass,0)
    for(const t of cam.towns){
      if(!prefabs.has(t.kind))prefabs.set(t.kind,meshOf(t.kind).map(d=>upload(gl,d)))
      gl.uniform4f(u.uTown,(t.at[0]-frame.x)*frame.metre,(frame.y-t.at[1])*frame.metre,t.C,t.S);gl.uniform3f(u.uPlane,...t.plane)
      for(const m of prefabs.get(t.kind)){gl.bindVertexArray(m.vao);gl.drawElements(gl.TRIANGLES,m.count,gl.UNSIGNED_INT,0)}
    }
    if(!people&&cam.band){
      gl.uniform1i(u.uFigure,2);gl.uniform3f(u.uFocus,cam.x,cam.y,1e7)
      for(const k of FIXED){const m=programs.band[k];if(m.live){gl.bindVertexArray(m.vao);gl.drawElementsInstanced(gl.TRIANGLES,m.count,gl.UNSIGNED_INT,0,m.live)}}
      gl.uniform3f(u.uFocus,...cam.focus??[0,0,1])
    }
    if(people&&cam.band){
      gl.uniform1i(u.uFigure,2);gl.uniform3f(u.uFocus,cam.x,cam.y,1e7)
      for(const m of Object.values(programs.band))if(m.live){gl.bindVertexArray(m.vao);gl.drawElementsInstanced(gl.TRIANGLES,m.count,gl.UNSIGNED_INT,0,m.live)}
      programs.march.draw(u)
      gl.uniform3f(u.uFocus,...cam.focus??[0,0,1])
    }
    if(!cam.objects)return
    gl.uniform1i(u.uFigure,2)
    const put=m=>{gl.bindVertexArray(m.vao);gl.drawElementsInstanced(gl.TRIANGLES,m.count,gl.UNSIGNED_INT,0,m.live)}
    for(const m of programs.models)if(m.live&&!m.tree)put(m)
    const [x,y]=cam.focus,sway=(on,n)=>gl.uniform1f(u.uSway??null,on?Math.max(1e-6,n):0)
    sway(true,cam.wind)
    if(cam.reach.woods){gl.uniform3f(u.uFocus,x,y,cam.reach.woods);for(const m of programs.models)if(m.live&&m.tree&&!m.far)put(m)}
    // The far woods cast no shadows of their own: the ground below is dark.
    if(people&&cam.reach.horizon){
      sway(true,0);gl.uniform3f(u.uFocus,x,y,cam.reach.horizon);gl.uniform1f(u.uInner??null,cam.reach.woods)
      for(const m of programs.models)if(m.live&&m.far)put(m)
      gl.uniform1f(u.uInner??null,0)
    }
    gl.uniform3f(u.uFocus,cam.x,cam.y,1e7);sway(true,cam.wind*.35)
    for(const m of cam.old)put(m)
    sway(false);gl.uniform3f(u.uFocus,...cam.focus)
  }
  function state(){
    gl.disable(gl.CULL_FACE);gl.disable(gl.STENCIL_TEST);gl.disable(gl.SCISSOR_TEST)
    gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.depthRange(0,1);gl.colorMask(true,true,true,true)
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,shadow)
  }
  function cast(){
    const r=clamp(cam.h*1.35,90,2300),step=r/shades*32,at=[Math.round(cam.x/step)*step,Math.round(cam.y/step)*step,0]
    light=mul(ortho(r,10,6800),lookAt(at.map((v,i)=>v+SUN[i]*3300),at,[0,1,0]))
    const key=[r.toFixed(1),...at,cam.sites.map(s=>s.v.name+s.v.revision),cam.objects.toFixed(2),cam.towns.map(t=>t.place.name),cam.old.length,cam.band&&FIXED.map(k=>programs.band[k].live)].join()
    if(key===lastShadow)return
    lastShadow=key
    gl.disable(gl.BLEND)
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);gl.viewport(0,0,shades,shades);gl.clearDepth(1)
    // A texture cannot be read and written at once, even by an unused sampler.
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,null)
    gl.clear(gl.DEPTH_BUFFER_BIT)
    const {p,u}=programs.depth
    gl.useProgram(p);gl.uniformMatrix4fv(u.uView,false,new Float32Array(light));gl.uniform1i(u.uFlat,1);gl.uniform1i(u.uLand,4)
    if(zoomed())objects(programs.depth,false)
    gl.bindVertexArray(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null)
  }
  const zoomed=()=>cam.zoom>FROM
  // Sheets of unlike detail do not quite meet; a hem hangs from every edge.
  const span0=t=>Math.min(60,6+2**(17-t.z)*3)
  function terrain(prog,colour){
    const {p,u}=prog,size=512*2**cam.zoom
    gl.useProgram(p);gl.uniform1f(u.uRise,cam.ground);gl.uniform1i(u.uHeight,0);gl.bindVertexArray(empty)
    if(colour){
      gl.uniformMatrix4fv(u.uSun,false,new Float32Array(light))
      for(const [name,n] of [['uShadow',1],['uFeature',2],['uPaint',3],['uBiome',4]])gl.uniform1i(u[name]??null,n)
      gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,programs.biome)
      gl.uniform1f(u.uTexel,1/shades);gl.uniform1f(u.uTime??null,performance.now()/1000%3600);gl.uniform1f(u.uZoom,cam.zoom);gl.uniform1f(u.uMonth??null,month())
      gl.uniform1f(u.uAlpha,smooth(FROM,FULL,cam.zoom));gl.uniform1i(u.styleMode,style)
    }
    for(const t of visible){
      const n=2**t.z,px=size/n,x=(t.x+t.wrap*n)*px,y=t.y*px,b=cam.base,m=new Float32Array(16)
      for(let r=0;r<4;r++){m[r]=b[r]*px;m[4+r]=b[4+r]*px;m[8+r]=b[8+r];m[12+r]=b[r]*x+b[4+r]*y+b[12+r]}
      gl.uniformMatrix4fv(u.uView,false,m);gl.uniform3f(u.uBox,...t.h.box)
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,t.h.t.tex)
      if(colour){
        const span=2**(26-t.z)
        gl.uniform1f(u.uSpan,span);gl.uniform2i(u.uOrigin,t.x*span,t.y*span)
        gl.uniform3f(u.uFrame,(t.x*span-frame.x)*frame.metre,(frame.y-t.y*span)*frame.metre,span*frame.metre)
        const lat=Math.PI*(1-2*(t.y+.5)/n);gl.uniform1f(u.uTexelM,EARTH/Math.cosh(lat)/2**(t.h.z+8));gl.uniform1f(u.uStep,2**Math.max(0,t.h.z-BASE))
        gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,t.s?.t.tex??programs.none);gl.uniform3f(u.uFeatBox,...t.s?.box??[0,0,0])
        gl.uniform1f(u.uFeatSpan,2**(26-(t.s?.z??t.z)))
        gl.activeTexture(gl.TEXTURE3);gl.bindTexture(gl.TEXTURE_2D,t.paint?.t.tex??programs.none);gl.uniform3f(u.uPaintBox,...t.paint?.box??[0,0,0])
      }
      gl.uniform1f(u.uSkirt,cam.ground?span0(t):0);gl.drawArrays(gl.TRIANGLES,0,(CELLS+2)**2*6)
    }
  }
  let breeze=0,sown=0
  const guard=run=>(context,args)=>{
    if(failed)return
    try{run(context,args)}catch(e){failed=true;cam=null;onError(Error('实景地面无法显示　'+e.message))}
  }
  const active=()=>!failed&&map.getZoom()>FROM&&options().land!==false
  map.addLayer({id:'land',type:'custom',renderingMode:'3d',
    prerender:guard((context,args)=>{
      cam=null
      if(!active())return
      if(!gl)setup(context)
      upright();setFrame();aim(args);inView();select()
      for(const v of [...sites])safely(v,()=>v.prepare(gl,cam.sites.find(s=>s.v===v)?.view??null))
      cam.wind=options().wind!==false&&!still.matches&&cam.h<900&&cam.objects?1:0
      grove();veterans();parties();state();cast();surface()
      cam.ready=visible.length>0
    }),
    render:guard(()=>{
      if(!cam?.ready)return
      state();gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight)
      gl.clearDepth(1);gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.BLEND)
      gl.colorMask(false,false,false,false);terrain(programs.bed,false)
      gl.colorMask(true,true,true,true);gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
      terrain(programs.ground,true)
      gl.clear(gl.DEPTH_BUFFER_BIT);gl.bindVertexArray(null)
    }),
  },'region')
  // Objects stand above borders and tints, but behind the hills.
  map.addLayer({id:'standing',type:'custom',renderingMode:'3d',render:guard(()=>{
    if(!cam?.ready||!(cam.objects||cam.towns.length||cam.sites.length||cam.band))return
    state();gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight)
    gl.clearDepth(1);gl.clear(gl.DEPTH_BUFFER_BIT);gl.disable(gl.BLEND)
    gl.colorMask(false,false,false,false);gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1.5,500)
    terrain(programs.bed,false)
    gl.disable(gl.POLYGON_OFFSET_FILL);gl.colorMask(true,true,true,true)
    const time=performance.now()/1000,common=({p,u})=>{
      gl.useProgram(p);gl.uniformMatrix4fv(u.uView,false,new Float32Array(cam.matrix));gl.uniform1i(u.uFlat,0);gl.uniform1i(u.uLand,4)
      gl.uniform1f(u.uRise,cam.rise);gl.uniform1f(u.uGround,cam.ground);gl.uniform1f(u.uTime??null,time%600)
    }
    const {mesh,puff}=programs,{u}=mesh
    common(mesh);gl.uniformMatrix4fv(u.uSun,false,new Float32Array(light));gl.uniform1i(u.uShadow,1);gl.uniform1f(u.uTexel,1/shades)
    gl.uniform1f(u.uFade,smooth(FROM+.3,FULL+.3,cam.zoom));gl.uniform1f(u.uDim,style===3?.5:1)
    objects(mesh,cam.zoom>12.8)
    if(cam.sites.some(s=>s.v.scene)||open.n){
      gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
      common(puff);gl.uniform3fv(puff.u.uRight,cam.right);gl.uniform3fv(puff.u.uUp,cam.up)
      gl.depthMask(false);gl.uniform1i(puff.u.uOpen,0);for(const s of cam.sites)if(s.v.scene){place(puff,s);safely(s.v,()=>s.v.scene.smoke?.(puff))}
      if(open.n){gl.uniform1i(puff.u.uOpen,1);gl.uniform1i(puff.u.uBent,0);gl.uniform3f(puff.u.uShift,0,0,1);gl.uniform2f(puff.u.uWind,.32,.14);gl.bindVertexArray(open.vao);for(const flame of [1,0]){gl.uniform1i(puff.u.uFlame,flame);gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,open.n)}}
      gl.depthMask(true)
    }
    gl.bindVertexArray(null)
    // Leaves move at half the usual rate while nothing else does.
    if(cam.wind&&!breeze&&!document.hidden)breeze=setTimeout(()=>{breeze=0;map.triggerRepaint()},33)
  })})
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)map.triggerRepaint()})
  map.on('webglcontextlost',()=>{gl=null;cam=null;for(const s of [heights,marks,town,prefabs,olds])s.clear();florasign='';lastShadow='';last=null;for(const v of sites)v.lost()})

  // The view leans forward by itself as it closes in, evenly with the zoom.
  // Only the player's own gestures add to that.
  let begun=null,held=false,leaning=()=>false,limit=()=>DEEP
  const lean=z=>54*smooth(11.6,15.4,z)
  // Backing out to atlas scale lays the view flat and brings north up again.
  const flat=z=>smooth(10.9,12,z),ease=z=>Math.min(1,flat(z)/Math.max(flat(begun),1e-3))
  map.on('movestart',()=>{begun=map.getZoom();held=false})
  map.on('moveend',()=>{held=false})
  // In a narrow valley the eye would end up inside the hill behind it. It rises
  // over the slope instead: the most lean that leaves it in the open.
  function clearing(center,zoom,pitch,bearing){
    if(!map.getTerrain()||!frame||zoom<12.5||pitch<8||options().land===false)return pitch
    const [x,y]=world([center.lng,center.lat]),h=height(x,y),b=bearing*Math.PI/180,far=map.getCanvas().clientHeight*1.5*UNITS/(512*2**zoom)
    if(h===null)return pitch
    const free=p=>{
      const a=p*Math.PI/180
      for(const t of [1,.86]){
        const d=far*Math.sin(a)*t,up=far*Math.cos(a)*t*frame.metre,g=height(x-Math.sin(b)*d,y+Math.cos(b)*d)
        if(g!==null&&(g-h)*1.65+Math.min(25,up*.12)>up)return false
      }
      return true
    }
    if(free(pitch))return pitch
    let low=0,high=pitch
    for(let k=0;k<7;k++){const m=(low+high)/2;if(free(m))low=m;else high=m}
    return low
  }
  let lifting=0
  function surface(){
    if(lifting||map.isMoving())return
    const p=map.getPitch(),q=clearing(map.getCenter(),map.getZoom(),p,map.getBearing())
    if(q<p-.5)lifting=setTimeout(()=>{lifting=0;if(!map.isMoving())map.easeTo({pitch:q,duration:350})},0)
  }
  map.setTransformCameraUpdate(({center,zoom,pitch,bearing})=>{
    const out={},most=limit(center,zoom)
    if(zoom>most)out.zoom=zoom=most
    // One gesture keeps its lean to the end, even past the point where the map
    // goes flat: its own proposal still carries the pitch it began with.
    if(begun!==null&&(held||=leaning())){
      const k=ease(zoom)
      out.pitch=clamp(pitch+lean(zoom)-lean(begun),0,63)*(zoom<begun?k:1)
      if(zoom<begun&&bearing)out.bearing=bearing*k
    }
    const p=out.pitch??pitch,q=clearing(center,zoom,p,out.bearing??bearing)
    if(q<p-.01)out.pitch=q
    return out
  })
  function forgetHeights(){version++;for(const t of towns){t.asked=false;t.plane=null}for(const h of heights.values())if(h.tex)gl?.deleteTexture(h.tex);heights.clear();last=null;jobs.clear()}
  return {
    get cam(){return cam},height,degrees,world,frame:()=>frame,
    metre:()=>frame?.metre,
    lean,setLeaning(f){leaning=f},setLimit(f){limit=f},
    // Puts a site on the land and answers how to take it off again. Ground that
    // was already loaded has to be read anew where a site levels it.
    attach(v){
      sites.push(v);if(v.level&&heights.size)forgetHeights();refreshLines(true)
      return ()=>{
        const i=sites.indexOf(v);if(i<0)return
        sites.splice(i,1);cam=null;if(v.level)forgetHeights();refreshLines(true)
        if(gl)v.scene?.free?.()
      }
    },
    // The rest is told per owner; null takes it back.
    travellers(f,owner=''){put(bands,owner,f);map.triggerRepaint()},
    // Houses that are gone ('ruin') or stand open ('open'), and river crossings without a bridge.
    country(f,owner=''){put(fates,owner,f);florasign=''},
    stir(x,y,r){flora?.stir(x,y,r);florasign='';lastShadow='';map.triggerRepaint()},
    // What has become of a tree: 'stump', 'snag' or null while it stands.
    woods(f,owner=''){put(axes,owner,f);florasign=''},
    veterans(list,owner=''){put(elders,owner,list?.length&&list);old=[...elders.values()].flat();flora?.clear();florasign='';lastShadow='';map.triggerRepaint()},
    trees:(x,y,r)=>flora?.trees(x,y,r)??[],
    season(){florasign='';map.triggerRepaint()},
    // Where a spot `up` metres over the ground is on the screen; null behind the eye.
    project(u,v,up=0){
      const h=cam&&frame?height(u,v):null,c=map.getCanvas()
      if(h===null){const p=map.project(degrees(u,v));return [p.x,p.y]}
      const x=(u-frame.x)*frame.metre,y=(frame.y-v)*frame.metre,z=h*cam.ground+up,m=cam.matrix,q=m[3]*x+m[7]*y+m[11]*z+m[15]
      return q<=0?null:[((m[0]*x+m[4]*y+m[8]*z+m[12])/q*.5+.5)*c.clientWidth,(.5-(m[1]*x+m[5]*y+m[9]*z+m[13])/q*.5)*c.clientHeight]
    },
    ferries(list,owner=''){put(fords,owner,list?.length&&list);wipe()},
    // Villages whose places are known in advance, see pattern.mjs.
    villages(rows,bare,owner=''){fixVillages(rows,bare,owner);wipe()},
    update(){refreshLines(true)},
    restyle(n){style=n;map.triggerRepaint()},
    resetHeights(){forgetHeights();wipe()},
    // Screen box of a town that stands here, [] while it settles, null if none.
    box(p){
      const t=named.get(p.name)
      if(!t||failed||map.getZoom()<10.2)return null
      if(!cam||!t.plane)return []
      const q=t.corners().map(([u,v])=>{
        const x=(u-frame.x)*frame.metre,y=(frame.y-v)*frame.metre,h=t.plane[0]*cam.ground+20,m=cam.matrix,w=m[3]*x+m[7]*y+m[11]*h+m[15],c=map.getCanvas()
        return w>0?[((m[0]*x+m[4]*y+m[8]*h+m[12])/w*.5+.5)*c.clientWidth,(.5-(m[1]*x+m[5]*y+m[9]*h+m[13])/w*.5)*c.clientHeight]:null})
      if(q.some(v=>!v))return []
      const xs=q.map(v=>v[0]),ys=q.map(v=>v[1]);return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]
    },
    stands:p=>named.has(p.name),
    failed:()=>failed,
    status:()=>({sown,tiles:visible.length,waiting:jobs.size,heights:heights.size,plants:programs?.models.map(m=>m.live||0),made:Object.fromEntries(MODELS.map((k,i)=>[k,programs?.models[i].live||0]))}),
  }
}
