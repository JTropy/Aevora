import surfaceTints from './data/biomes.bin'

// A cartographic relief material. Work in world coordinates, including
// derivatives sampled across tile borders. Texture never changes the DEM.
// Colours shared with the live ground in land/ground.mjs. Needs `variation`
// and `styleMode` in scope.
export const PALETTE=`  vec3 straw=mix(vec3(.80,.716,.50),vec3(.70,.732,.496),variation);
  vec3 leaf=mix(vec3(.22,.359,.257),vec3(.49,.57,.368),variation);
  vec3 alpine=vec3(.53,.516,.396);
  vec3 cragBase=mix(vec3(.474,.453,.363),vec3(.654,.63,.54),variation);
  vec3 dune=mix(vec3(.74,.53,.335),vec3(.95,.831,.578),variation);
  vec3 snowCol=vec3(.907,.923,.906);
  vec3 deepForest=vec3(.164,.371,.275);
  vec3 shadowTint=vec3(.31,.415,.47);
  vec3 shadowLift=vec3(.018,.033,.048);
  vec3 bright=vec3(1.,.94,.762);
  vec3 contourCol=vec3(.202,.171,.10);
  float contourBoost=1.;
  if(styleMode==1){
    // Parchment: warm antique paper lowlands, sepia foliage and etched ridges
    straw=mix(vec3(.85,.78,.60),vec3(.80,.74,.55),variation);
    leaf=mix(vec3(.56,.54,.39),vec3(.69,.65,.47),variation);
    alpine=vec3(.64,.56,.42);
    cragBase=mix(vec3(.53,.45,.34),vec3(.70,.61,.48),variation);
    dune=mix(vec3(.80,.68,.48),vec3(.90,.82,.64),variation);
    snowCol=vec3(.94,.91,.84);
    deepForest=vec3(.46,.47,.33);
    shadowTint=vec3(.42,.33,.23);
    shadowLift=vec3(.028,.018,.008);
    bright=vec3(.99,.95,.83);
    contourCol=vec3(.34,.23,.13);
    contourBoost=1.45;
  }else if(styleMode==2){
    // Celadon: Song dynasty mineral green-and-azurite landscape painting
    straw=mix(vec3(.85,.82,.69),vec3(.77,.80,.67),variation);
    leaf=mix(vec3(.22,.49,.42),vec3(.44,.65,.51),variation);
    alpine=vec3(.26,.47,.52);
    cragBase=mix(vec3(.20,.39,.47),vec3(.36,.56,.58),variation);
    dune=mix(vec3(.78,.66,.46),vec3(.88,.80,.62),variation);
    snowCol=vec3(.95,.96,.92);
    deepForest=vec3(.16,.43,.37);
    shadowTint=vec3(.18,.34,.38);
    shadowLift=vec3(.015,.032,.036);
    bright=vec3(.97,.95,.85);
    contourCol=vec3(.14,.25,.25);
    contourBoost=1.25;
  }else if(styleMode==3){
    // Obsidian: dark tactical relief with cool slate ridges and amber contours
    straw=mix(vec3(.15,.19,.22),vec3(.18,.22,.24),variation);
    leaf=mix(vec3(.11,.20,.19),vec3(.16,.26,.23),variation);
    alpine=vec3(.23,.26,.30);
    cragBase=mix(vec3(.20,.24,.28),vec3(.32,.36,.41),variation);
    dune=mix(vec3(.26,.22,.17),vec3(.34,.29,.22),variation);
    snowCol=vec3(.62,.68,.73);
    deepForest=vec3(.09,.18,.17);
    shadowTint=vec3(.18,.24,.30);
    shadowLift=vec3(.004,.008,.012);
    bright=vec3(.66,.74,.78);
    contourCol=vec3(.84,.66,.34);
    contourBoost=1.35;
  }else if(styleMode==4){
    // Modern Atlas: crisp, bright natural cartography
    straw=mix(vec3(.78,.85,.63),vec3(.71,.82,.58),variation);
    leaf=mix(vec3(.28,.54,.35),vec3(.48,.69,.44),variation);
    alpine=vec3(.68,.64,.50);
    cragBase=mix(vec3(.56,.54,.48),vec3(.74,.72,.66),variation);
    dune=mix(vec3(.88,.73,.48),vec3(.96,.87,.65),variation);
    snowCol=vec3(.97,.98,.99);
    deepForest=vec3(.22,.48,.31);
    shadowTint=vec3(.38,.48,.58);
    shadowLift=vec3(.025,.038,.052);
    bright=vec3(1.,.99,.94);
    contourCol=vec3(.30,.33,.34);
    contourBoost=.92;
  }
`
const vert=`#version 300 es
void main(){
  vec2 corner=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(corner*2.-1.,0.,1.);
}`

const frag=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
out vec4 color;
uniform sampler2D dem;
uniform sampler2D resolution;
uniform sampler2D palette;
uniform float zoom;
uniform vec2 origin;
uniform float side;
uniform int pad;
uniform int styleMode;
ivec2 cell;
float elev(int x,int y){return texelFetch(dem,cell+ivec2(x,y),0).r;}
vec2 grad(int s){
  return vec2(elev(s,0)-elev(-s,0),elev(0,s)-elev(0,-s))/(float(s)*2.);
}
float hollows(int s,float h){
  return (.25*(elev(s,0)+elev(-s,0)+elev(0,-s)+elev(0,s))-h)/float(s);
}
float hash(vec2 p){
  uvec2 a=uvec2(ivec2(p))*uvec2(1597334677u,3812015801u);
  uint n=a.x^a.y; n^=n>>16; n*=2246822519u; n^=n>>13;
  return float(n&65535u)/65535.;
}
float noise(vec2 p){
  vec2 q=floor(p),w=fract(p);
  w=w*w*(3.-2.*w);
  return mix(mix(hash(q),hash(q+vec2(1,0)),w.x),
             mix(hash(q+vec2(0,1)),hash(q+vec2(1)),w.x),w.y);
}
// Mottled and terraced lowlands. The parcels are decorative at a view-
// dependent frequency, without simulated roads, towns or recorded claims.
float fields(vec2 uv){
  vec2 block=floor(uv/112.);
  float a=hash(block)*2.5-.6;
  vec2 g=mod(uv,112.)*mat2(cos(a),sin(a),-sin(a),cos(a));
  g/=vec2(9.+hash(block+1.)*10.,4.5+hash(block+2.)*4.);
  vec2 cut=min(fract(g),1.-fract(g));
  float edge=smoothstep(.0,.105,min(cut.x,cut.y));
  return hash(floor(g)+17.*block)*.9-.34-(1.-edge)*.23;
}
// The surface pattern is locked to projected metres in close-up. Work
// in local blocks to avoid loss of float precision near the date line.
float fissures(vec2 p){
  vec2 frame=vec2(.82*p.x+.56*p.y,-.56*p.x+.82*p.y);
  frame*=vec2(.38,1.);
  float r=noise(frame*.21);
  float a=noise(frame*.058+1.25*r);
  float b=noise(frame*.162+.73*a);
  return abs(a-.5)+.55*abs(b-.5)+.17*r;
}
float crown(vec2 p){
  vec2 id=floor(p);
  vec2 uv=fract(p)-.5;
  float best=0.;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
    vec2 k=vec2(i,j);
    float n=hash(id+k);
    vec2 local=uv-k-(vec2(n,hash(id+k+81.))-.5)*.89;
    float h=1.-length(local)*1.51;
    best=max(best,h*(.67+.49*hash(id+k+198.)));
  }
  return best;
}
void main(){
  vec2 pos=vec2(gl_FragCoord.x,side-gl_FragCoord.y);
  cell=ivec2(pos)+pad;
  vec2 w=origin+pos;
  float lat=3.14159265*(1.-2.*w.y/exp2(zoom+8.));
  float stepM=40075016.6856/(exp2(zoom+8.)*cosh(lat));
  float h=elev(0,0);
  float demZoom=texelFetch(resolution,cell,0).r;
  float fidelity=smoothstep(4.1,8.5,demZoom);
  vec2 d1=grad(1)/stepM,d4=grad(4)/stepM,d13=grad(13)/stepM;
  vec2 sl=.46*d1+.34*d4+.20*d13;
  float s=length(sl);
  float curvature=(hollows(2,h)*.30+hollows(6,h)*.36+hollows(16,h)*.34)/stepM;
  float fine=(noise(w*.31)-.5)*.64+(hash(floor(w))-.5)*.5;
  vec2 uv=w*exp2(min(0.,13.-zoom));
  float variation=noise(uv*.025)*.46+noise(uv*.071)*.34+noise(uv*.15)*.2;
  // Under sparse coverage, only the appearance of the material is detailed.
  float latitude=atan(sinh(lat));
  vec2 land=texture(palette,vec2(w.x/exp2(zoom+8.),.5-latitude/3.14159265)).rg;
  float sand=smoothstep(.18,.89,land.g);
  float forest=smoothstep(.62,.94,land.r)*(1.-smoothstep(1550.,3800.,h));
  float polar=max(smoothstep(61.,68.,-degrees(latitude)),smoothstep(69.,82.,degrees(latitude)));
  float wooded=max(.9*forest,smoothstep(.027,.16,s+variation*.07-.036))*(1.-sand*.87)*(1.-polar*.91);
  float rock=smoothstep(.27,.62,s+variation*.14-.07);
${PALETTE}  vec3 base=mix(straw,leaf,wooded);
  base=mix(base,alpine,smoothstep(1460.,2890.,h)*.78);
  base=mix(base,cragBase,rock*.84);
  // A coarse Natural Earth land colour reference, independent of the height
  // field. Temperature and canopy are visual choices, not historical land use.
  base=mix(base,dune,sand*(1.-rock*.32));
  float snowline=clamp(5400.-pow(abs(degrees(latitude))/55.,2.)*3060.,550.,4800.);
  float snow=max(polar*.94,smoothstep(snowline-620.,snowline+530.,h+variation*310.-s*800.));
  base=mix(base,snowCol,snow);
  base=mix(base,deepForest,forest*.33*(1.-snow));
  float scale=3.4+1.2*(1.-fidelity)+max(0.,10.-zoom)*.32;
  vec3 n=normalize(vec3(-sl*scale,1.));
  vec3 light=normalize(vec3(-.68,-.56,.76));
  float incident=dot(n,light);
  float slopeLight=clamp((incident-.65)*.80+dot(d1-sl,vec2(.57,.5)),-.78,.44);
  float occ=clamp(-1.38*curvature,-.29,.25);
  float shade=clamp(slopeLight+occ,-.79,.54);
  vec3 dark=base*shadowTint+shadowLift;
  vec3 ink=mix(base,dark,clamp(-shade*1.34,0.,1.));
  ink=mix(ink,bright,clamp((styleMode==3?.45:.97)*shade,0.,.78));
  ink+=(variation-.45)*(styleMode==3?vec3(.04,.045,.05):vec3(.105,.10,.063));
  float closeup=smoothstep(11.,14.5,zoom)*fidelity;
  ink+=fine*(.049+wooded*.142+rock*.045)*(1.-.61*closeup)*(styleMode==3?.45:1.);
  if(zoom>12.&&fidelity>.1){
    vec2 p=uv*4.;
    // Fine cut-stone shadows and canopy highlights are a visual material.
    // Do not perturb the height samples used for slopes or the mesh.
    float crag=clamp(.26+.77*rock+smoothstep(1950.,3100.,h),0.,1.);
    float canopy=wooded*(1.-snow)*(1.-smoothstep(2010.,3150.,h))*(1.-.72*rock);
    float ridges=fissures(p+vec2(1.,1.))-fissures(p-vec2(1.,1.));
    ink+=closeup*crag*ridges*(styleMode==3?.42:.78);
    vec2 leafCoord=p*.14;
    float leaves=crown(leafCoord+.15)-crown(leafCoord-.15);
    ink+=closeup*canopy*(leaves*.35-vec3(.047,.01,.031))*(styleMode==3?.45:1.);
  }
  ink+=fields(uv+variation*3.)*(1.-wooded)*(1.-snow)*(1.-sand)*(1.-forest)*.082*smoothstep(9.,12.,zoom)*(styleMode==3?.35:1.);
  // Adaptive contour spacing and a gradient-dependent ink width prevent
  // tight stacked contours from filling steep slopes with solid colour.
  float interval=zoom<9.5?400.:zoom<11.5?200.:zoom<13.5?100.:50.;
  float delta=abs(fract(h/interval+.5)-.5);
  float fw=max(.00001,fwidth(h)/interval);
  float contour=(1.-smoothstep(.10*fw,.83*fw,delta))*(1.-smoothstep(.13,.34,fw))*smoothstep(.005,.02,fw);
  ink=mix(ink,contourCol,clamp((.23-.11*closeup)*contourBoost,0.,.55)*contour*fidelity);
  if(h<1.)ink=mix(base+fine*.031,ink,smoothstep(-6.,1.,h));
  color=vec4(ink,1.);
}`

export function reliefRenderer(size){
  const canvas=new OffscreenCanvas(size,size)
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false})
  if(!gl)throw Error('地形绘制需要 WebGL 2')
  const program=gl.createProgram()
  for(const [type,source] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
    const shader=gl.createShader(type)
    gl.shaderSource(shader,source)
    gl.compileShader(shader)
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program,shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const uniform=k=>gl.getUniformLocation(program,k)
  gl.uniform1i(uniform('dem'),0)
  gl.uniform1i(uniform('resolution'),1)
  gl.uniform1i(uniform('palette'),2)
  gl.activeTexture(gl.TEXTURE2)
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.REPEAT)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RG8,1024,512,0,gl.RG,gl.UNSIGNED_BYTE,surfaceTints)
  gl.uniform1f(uniform('side'),size)
  for(let i=0;i<2;i++){
    gl.activeTexture(gl.TEXTURE0+i)
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
    for(const p of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,p,gl.NEAREST)
    for(const p of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,p,gl.CLAMP_TO_EDGE)
  }
  return (patch,z,x,y,style=0)=>{
    const {dim,heights,detail}=patch
    gl.uniform1i(uniform('pad'),(dim-size)/2)
    gl.uniform1i(uniform('styleMode'),style)
    gl.uniform1f(uniform('zoom'),z+Math.log2(size/256))
    gl.uniform2f(uniform('origin'),x*size,y*size)
    for(let i=0;i<2;i++){
      gl.activeTexture(gl.TEXTURE0+i)
      gl.texImage2D(gl.TEXTURE_2D,0,gl.R32F,dim,dim,0,gl.RED,gl.FLOAT,i?detail:heights)
    }
    gl.drawArrays(gl.TRIANGLES,0,3)
    return canvas.transferToImageBitmap()
  }
}
