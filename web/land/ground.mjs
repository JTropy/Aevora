// The live ground. Every pixel is shaded from the height field and world-locked
// patterns, so it keeps its detail at any zoom and carries rivers, roads,
// fields, villages and city streets in one material under one sun.
import {PALETTE} from '../paint.mjs'
import {FIELD,HALO,DIM} from './sheet.mjs'
import {HASH,FIELD as PATCH} from './pattern.mjs'
import {AIR} from './trees.mjs'
export {FIELD,HALO,DIM}
export const CELLS=48
// From the west and a little south: hills keep their relief and the fronts of
// buildings, which face south, still catch the light.
export const SUN=(()=>{const v=[-.74,-.24,.62],l=Math.hypot(...v);return v.map(x=>x/l)})()
const HEIGHT=`
uniform highp sampler2D uHeight;uniform vec3 uBox;
float heightAt(vec2 t){return textureLod(uHeight,(${HALO}.+(uBox.xy+t*uBox.z)*${FIELD}.)/${DIM}.,0.).r;}`
export const GROUND_V=`#version 300 es
precision highp float;precision highp int;
invariant gl_Position;
uniform mat4 uView,uSun;uniform float uRise,uSpan,uSkirt;uniform vec3 uFrame;
out vec2 vTile;out vec2 vLocal;out vec4 vSun;out vec2 vMetre;
${HEIGHT}
void main(){
 int c=gl_VertexID/6,k=gl_VertexID%6;
 ivec2 g=ivec2(c%${CELLS+2},c/${CELLS+2})+ivec2(k==1||k==2||k==4?1:0,k==2||k==4||k==5?1:0)-1,e=clamp(g,0,${CELLS});
 vec2 t=vec2(e)/${CELLS}.;
 vTile=t;vLocal=t*uSpan;vMetre=vec2(uFrame.x+t.x*uFrame.z,uFrame.y-t.y*uFrame.z);
 vSun=uSun*vec4(vMetre,.35,1);gl_Position=uView*vec4(t,heightAt(t)*uRise-(g==e?0.:uSkirt),1);
}`
export const GROUND_DEPTH=`#version 300 es
precision mediump float;void main(){}`
export const SHADOW=`
uniform highp sampler2DShadow uShadow;uniform float uTexel;
float lit(vec4 s,float f){
 vec3 q=s.xyz*.5+.5;vec2 e=min(q.xy,1.-q.xy);float edge=smoothstep(0.,.04,min(e.x,e.y));if(edge<=0.)return 1.;
 q.z-=.0006+.0011*(1.-f);float a=0.;
 for(int i=-1;i<2;i++)for(int j=-1;j<2;j++)a+=texture(uShadow,vec3(q.xy+vec2(i,j)*uTexel*1.15,q.z));
 return mix(1.,a/9.,edge);
}`
export const GROUND_F=`#version 300 es
precision highp float;precision highp int;
in vec2 vTile;in vec2 vLocal;in vec4 vSun;in vec2 vMetre;
uniform ivec2 uOrigin;uniform float uMetre,uStep,uTexelM,uLat,uTime,uAlpha,uZoom,uCity,uMonth;uniform int styleMode;
uniform sampler2D uFeature,uPaint,uBiome;uniform vec3 uFeatBox;uniform vec3 uPaintBox;
out vec4 o;
${HEIGHT}${HASH}${SHADOW}${AIR}
float px;
float N(int k,int salt){
 int m=(1<<k)-1;vec2 q=(vec2(uOrigin&m)+vLocal)/float(1<<k);vec2 f=floor(q),w=q-f;ivec2 c=(uOrigin>>k)+ivec2(f)+salt*7919;
 w=w*w*(3.-2.*w);
 return mix(mix(hash(c),hash(c+ivec2(1,0)),w.x),mix(hash(c+ivec2(0,1)),hash(c+ivec2(1)),w.x),w.y);
}
// Centred on zero, and gone once a cell is finer than the pixels.
float D(int k,int salt){return (N(k,salt)-.5)*(1.-smoothstep(.3,.9,px/float(1<<k)));}
float crown(int k,vec2 shift){
 int m=(1<<k)-1;vec2 q=(vec2(uOrigin&m)+vLocal+shift)/float(1<<k),f=floor(q),w=q-f-.5;ivec2 c=(uOrigin>>k)+ivec2(f);float best=0.;
 for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){ivec2 n=ivec2(i,j);float h=hash(c+n);
  vec2 d=w-vec2(n)-(vec2(h,hash(c+n+81))-.5)*.89;best=max(best,(1.-length(d)*1.5)*(.67+.49*hash(c+n+198)));}
 return best;
}
vec2 grad(float s){
 float t=s/(uBox.z*${FIELD}.);
 return vec2(heightAt(vTile+vec2(t,0))-heightAt(vTile-vec2(t,0)),heightAt(vTile+vec2(0,t))-heightAt(vTile-vec2(0,t)))/(2.*s*uTexelM);
}
float hollow(float s,float h){float t=s/(uBox.z*${FIELD}.);
 return (.25*(heightAt(vTile+vec2(t,0))+heightAt(vTile-vec2(t,0))+heightAt(vTile+vec2(0,t))+heightAt(vTile-vec2(0,t)))-h)/(s*uTexelM);}
// Patches of strip fields. Each patch has its own direction and crops.
vec4 fields(float bend){
 int k=${PATCH};float size=float(1<<k);vec2 q=(vec2(uOrigin&((1<<k)-1))+vLocal)/size,f=floor(q);ivec2 c=(uOrigin>>k)+ivec2(f);
 float a=9.,b=9.;vec2 to=vec2(0);ivec2 id=c;
 for(int i=-1;i<2;i++)for(int j=-1;j<2;j++){
  ivec2 n=c+ivec2(i,j);vec2 p=vec2(i,j)+.18+.64*vec2(hash(n),hash(n+ivec2(71,-37)))-(q-f);float d=length(p);
  if(d<a){b=a;a=d;to=p;id=n;}else if(d<b)b=d;
 }
 float edge=(b-a)*.5*size,turn=(hash(id+5)-.5)*.62;
 vec2 p=-to*size;p=vec2(p.x*cos(turn)-p.y*sin(turn),p.x*sin(turn)+p.y*cos(turn));p.x+=bend;
 // Holdings differ: some patches are cut into narrow strips, some hardly at all.
 float grain=hash(id+53),deep=170.+300.*hash(id+11),row=floor(p.y/deep);ivec2 r=id+ivec2(int(row)*3,int(row)*7);
 float wide=(grain<.3?30.:grain<.75?58.:105.)*(.8+.5*hash(r+23)),u=p.x+wide*3.*hash(r+3),strip=floor(u/wide);
 float crop=hash(id*31+ivec2(int(strip),int(row)*17)),kind=hash(r+ivec2(int(floor((strip+floor(crop*1.6))/3.)),7));
 vec3 tone=kind<.32?vec3(1.05,1.0,.86):kind<.54?vec3(.88,.95,.80):kind<.72?vec3(.96,1.0,.88):kind<.88?vec3(.93,.87,.79):vec3(.80,.89,.74);
 tone*=.95+.10*crop;
 // From afar strips merge into the mean colour of their patch, then the plain.
 float near=1.-smoothstep(7.,26.,px),mid=1.-smoothstep(16.,70.,px);
 float cut=min(min(fract(u/wide),1.-fract(u/wide))*wide,min(fract(p.y/deep),1.-fract(p.y/deep))*deep);
 tone=mix(mix(vec3(.985,.965,.90),vec3(.93+.08*hash(id+77),.93+.05*hash(id+79),.83+.09*hash(id+83)),mid),tone,near);
 tone*=1.-.20*(1.-smoothstep(1.,2.4+px,cut))*near;
 float fur=1.-smoothstep(.25,.8,px/3.2);
 tone*=1.+.12*fur*sin(p.x*1.96+D(5,2)*3.);
 return vec4(tone,edge);
}
void main(){
 px=sqrt(length(dFdx(vLocal))*length(dFdy(vLocal)))+1e-4;
 float h=heightAt(vTile),variation=N(10,0)*.46+N(9,1)*.34+N(7,2)*.2;
 // The same distances on the ground at every level of detail.
 vec2 g=.46*grad(uStep)+.34*grad(2.5*uStep)+.2*grad(min(18.,6.5*uStep));float s=length(g);
 float curvature=hollow(1.5*uStep,h)*.3+hollow(3.5*uStep,h)*.36+hollow(min(18.,8.*uStep),h)*.34;
 // Up close the light falls on the finer relief, and sheer faces are bare.
 float cliff=0.;
 if(uStep>1.){vec2 q=grad(1.);float sheer=length(q);cliff=smoothstep(.95,1.7,sheer);curvature=mix(curvature,hollow(1.5,h),.35);g=mix(g,q,.75);s=max(s,sheer*smoothstep(.55,1.1,sheer));}
 float north=(vec2(uOrigin).y+vLocal.y)/67108864.,latitude=atan(sinh(3.14159265*(1.-2.*north)));
 vec2 land=texture(uBiome,vec2((float(uOrigin.x)+vLocal.x)/67108864.,.5-latitude/3.14159265)).rg;
 float sand=smoothstep(.18,.89,land.g),forest=smoothstep(.62,.94,land.r)*(1.-smoothstep(1550.,3800.,h));
 float polar=max(smoothstep(61.,68.,-degrees(latitude)),smoothstep(69.,82.,degrees(latitude)));
 float wooded=max(.9*forest,smoothstep(.05,.18,s+variation*.07-.036))*(1.-sand*.87)*(1.-polar*.91);
 float rock=smoothstep(.33,.70,s+variation*.14-.07);
 vec3 feature=vec3(0);
 if(uFeatBox.z>0.){
  vec2 f=uFeatBox.xy+vTile*uFeatBox.z,shake=vec2(D(5,11),D(5,12))*5.+vec2(D(3,13),D(3,14))*2.;
  feature=texture(uFeature,(16.+f*480.)/512.).rgb;feature.r=max(feature.r*.25,texture(uFeature,(16.+(f+shake/uSpan2(uFeatBox.z))*480.)/512.).r);
 }
 vec4 paint=uPaintBox.z>0.?texture(uPaint,(16.+(uPaintBox.xy+vTile*uPaintBox.z)*992.)/1024.):vec4(0);
${PALETTE}
 // The year on the ground: woods that shed, grass that yellows. Midsummer is
 // the palette itself, so the atlas and the ground agree where they meet.
 vec2 now=air(degrees(latitude),h,uMonth);float seen0=smoothstep(11.,12.8,uZoom)*(styleMode==0?1.:.55)*step(.1,uMonth);
 float sheds=.72*smoothstep(1.,7.,27.-.5*max(0.,abs(degrees(latitude))-15.)-.006*max(0.,h))*(1.-smoothstep(15.,19.,27.-.5*max(0.,abs(degrees(latitude))-15.)-.006*max(0.,h)));
 float bareness=smoothstep(8.5,3.5,now.x+variation*2.-1.)*seen0,russet=(now.y<0.?smoothstep(15.,9.,now.x):0.)*(1.-bareness)*seen0,fresh=(now.y>0.?smoothstep(15.,9.,now.x):0.)*(1.-bareness)*seen0;
 float lum=dot(leaf,vec3(.3,.59,.11));
 leaf=mix(leaf,lum*vec3(1.22,1.06,.86),sheds*bareness);leaf=mix(leaf,lum*vec3(1.62,1.02,.52),sheds*russet*(.45+.5*variation));leaf=mix(leaf,leaf*vec3(1.18,1.14,.86),sheds*fresh);
 deepForest=mix(deepForest,vec3(.33,.31,.24),sheds*bareness);deepForest=mix(deepForest,vec3(.42,.31,.16),sheds*russet*.7);
 straw=mix(straw,dot(straw,vec3(.3,.59,.11))*vec3(1.06,.99,.84),bareness*.75);straw=mix(straw,straw*vec3(.86,1.02,.80),fresh*.7);
 vec3 base=mix(straw,leaf,wooded);
 // Farmland, on gentle ground only.
 float farm=(1.-smoothstep(.05,.13,s))*(1.-forest)*(1.-sand)*(1.-polar)*(1.-smoothstep(2300.,3300.,h));
 if(farm>.01){
  vec4 field=fields((N(9,5)-.5)*70.);
  float show=farm*(styleMode==3?.55:.92)*smoothstep(10.2,13.4,uZoom);
  base=mix(base,base*field.rgb*1.05,show);
  float lane=1.-smoothstep(3.6,5.2+px,field.a),verge=1.-smoothstep(5.,14.+px,field.a);
  float seen=show*(1.-smoothstep(3.,9.,px));
  base=mix(base,mix(leaf,base,.45),verge*seen*.6);base=mix(base,straw*vec3(1.02,.94,.80),lane*seen*.85);
 }
 base=mix(base,alpine,smoothstep(1460.,2890.,h)*.78);base=mix(base,cragBase,rock*.8);
 // Cliff faces show their beds: level seams, darker rock, streaks of water.
 if(cliff>0.){
  float bed=h*.55+D(6,71)*3.+D(4,72)*1.6,fineBed=1.-smoothstep(.5,2.4,px),seam=smoothstep(.72,.96,abs(sin(bed)))*fineBed,tone=.5+.5*sin(h*.19+D(7,73)*5.);
  base=mix(base,cragBase*mix(vec3(.74,.70,.66),vec3(.98,.92,.84),tone)*(1.-.30*seam)*(1.+D(3,74)*.22),cliff*.9);
 }
 base=mix(base,dune,sand*(1.-rock*.32));
 float snowline=clamp(5400.-pow(abs(degrees(latitude))/55.,2.)*3060.,550.,4800.);
 float snow=max(polar*.94,smoothstep(snowline-620.,snowline+530.,h+variation*310.-s*800.));
 base=mix(base,snowCol,snow);base=mix(base,deepForest,forest*.33*(1.-snow));
 float bare=clamp(feature.g+feature.b+paint.a+feature.r*2.,0.,1.);
 float woods=wooded*(1.-snow)*(1.-.7*rock)*(1.-bare);
 // Bare soil of villages, then roads.
 float soil=smoothstep(.22,.62,feature.b+D(4,21)*.5);
 base=mix(base,mix(straw,cragBase,.38)*vec3(1.0,.93,.82)*(1.+D(3,22)*.16),soil*.82);
 float road=smoothstep(.25,.6,feature.g+D(3,23)*.25);
 float kerb=smoothstep(.04,.2,feature.g)*(1.-road);base*=1.-.22*kerb*(1.-soil);
 base=mix(base,mix(straw,bright,.34)*vec3(1.02,.94,.80)*(1.+D(2,24)*.12),road*.95);
 // Relief: the atlas' own hill shading, turning to plain sunlight close up.
 float close=smoothstep(12.2,14.6,uZoom),ex=mix(3.6,1.8,close);
 vec3 L=normalize(mix(vec3(-.68,.56,.76),vec3(${SUN.map(v=>v.toFixed(4)).join()}),smoothstep(10.4,12.6,uZoom)));
 vec2 bump=vec2(D(5,31),D(5,32))*.30+vec2(D(3,33),D(3,34))*.24;
 vec3 n=normalize(vec3(-g.x*ex+bump.x*(rock*.9+woods*.6),g.y*ex+bump.y*(rock*.9+woods*.6),1));
 float shade=clamp((dot(n,L)-L.z)*mix(.8,1.05,close)+clamp(-1.38*curvature,-.24,.2)*(1.-.5*close),-.79,.50);
 float leaves=0.;
 if(woods>.05&&px<13.){vec2 off=vec2(1.6,-.8);float a=crown(4,off),b=crown(4,-off);leaves=(a-b)*(1.-smoothstep(4.,13.,px))*woods;
  base*=1.-woods*.20*(1.-smoothstep(4.,13.,px))*(1.-smoothstep(.05,.4,crown(4,vec2(0))));}
 vec3 c=mix(base,base*shadowTint+shadowLift,clamp(-shade*1.34,0.,1.));
 c=mix(c,bright,clamp((styleMode==3?.45:.8)*shade,0.,.6)*(1.-.35*close));
 float loud=styleMode==3?.4:1.;
 c+=(variation-.45)*vec3(.075,.07,.045)*loud*(1.-bare);
 c+=(leaves*.20+(D(3,41)*.05+D(1,42)*.05)*(1.-bare*.5)+D(5,43)*.05*(1.-bare)+rock*(D(4,44)*.16+D(2,45)*.12))*loud;
 // City streets and yards, painted into the same surface.
 vec3 town=paint.a>0.?paint.rgb/paint.a:vec3(0);
 town*=(1.+D(2,51)*.13+D(0,52)*.10)*(styleMode==3?.42:1.06);
 c=mix(c,town*(1.+shade*.6),paint.a);
 // Water keeps its true course and takes the bank with it.
 float water=smoothstep(.42,.62,feature.r),bank=smoothstep(.10,.34,feature.r)*(1.-water);
 c=mix(c,mix(straw,dune,.4)*vec3(.95,.92,.83),bank*.5*(1.-road)*(1.-paint.a));
 if(water>0.){
  float deep=smoothstep(.55,1.,feature.r),fine=1.-smoothstep(1.,6.,px);
  vec2 w=vMetre*.22+vec2(uTime*.10,uTime*.07);
  float ripple=sin(w.x+D(4,61)*6.)*sin(w.y*1.3+D(4,62)*6.);
  vec3 wet=mix(vec3(.36,.50,.48),vec3(.20,.37,.41),deep)*(styleMode==3?.55:1.);
  wet=mix(vec3(.22,.45,.53)*(styleMode==3?.6:1.),wet,smoothstep(12.2,15.,uZoom));
  wet+=vec3(.16,.18,.16)*(.35+variation*.3)*(1.-.4*deep)+ripple*.028*fine;
  c=mix(c,wet,water*(1.-road));
  c=mix(c,vec3(.47,.36,.25)*(1.+D(1,63)*.3),water*road);
 }
 if(styleMode==3)c=mix(c,(c*1.75+.012)*mix(1.,.78,road*(1.-paint.a)),close*(1.-paint.a));
 c*=mix(vec3(.50,.54,.64),vec3(1),lit(vSun,.8));
 o=vec4(clamp(c,0.,1.)*uAlpha,uAlpha);
}`.replace('uSpan2(uFeatBox.z)','(uFeatSpan)').replace('uniform vec3 uFeatBox;','uniform vec3 uFeatBox;uniform float uFeatSpan;')
