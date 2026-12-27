// Men at life size: 1.68 m to the crown, modelled at the origin facing +x with
// the left hand towards +y. Each vertex names the bone that carries it and the
// vertex shader bends the joints. Dress and arms are a loose reading of Song
// lamellar armour, not a copy of any find.
import {Builder,MAT,COLOR,box} from '../kit/mesh.mjs'
const {TIMBER}=COLOR,SKIN=[201,154,116],HAIR=[38,31,27],STEEL=[138,138,132],DARKSTEEL=[84,86,88],LEATHER=[96,66,42],BOOT=[46,38,33],WRAP=[126,112,88],PLUME=[176,44,30]
export const BONE={body:0,thighL:1,calfL:2,thighR:3,calfR:4,armL:5,foreL:6,armR:7,foreR:8,weapon:9,shield:10,head:11,shade:12}
// The robe takes the colour of the instance; g is its light and shade.
const robe=g=>[255,Math.round(g*255),0]
// What each man does: how the arms and legs move is in the shader.
export const ACT={walk:0,strike:1,shoot:2,climb:3,fall:4,push:5,wait:6}

// A tube of elliptical rings [x,y,z,rx,ry], from the bottom up.
function loft(b,rings,n,col,mat,cap=true){
  const at=rings.map(([x,y,z,rx,ry],k)=>{
    const p=rings[Math.max(0,k-1)],q=rings[Math.min(rings.length-1,k+1)],lean=-((q[3]+q[4])-(p[3]+p[4]))/2/Math.max(.02,q[2]-p[2]),c=typeof col==='function'?col(k):col
    return Array.from({length:n+1},(_,i)=>{
      const a=i/n*Math.PI*2,cx=Math.cos(a),sy=Math.sin(a),nx=cx/rx,ny=sy/ry,l=Math.hypot(nx,ny),m=Math.hypot(1,lean)
      return b.vertex([x+cx*rx,y+sy*ry,z],[a*(rx+ry)/2,z],[nx/l/m,ny/l/m,lean/m],c,mat)
    })
  })
  for(let k=1;k<at.length;k++)for(let i=0;i<n;i++)b.index.push(at[k-1][i],at[k-1][i+1],at[k][i+1],at[k-1][i],at[k][i+1],at[k][i])
  if(cap)for(const [r,o,s] of [[rings.at(-1),at.at(-1),1],[rings[0],at[0],-1]]){
    const c=typeof col==='function'?col(s>0?rings.length-1:0):col,m=b.vertex([r[0],r[1],r[2]],[0,r[2]],[0,0,s],c,mat)
    for(let i=0;i<n;i++)s>0?b.index.push(m,o[i],o[i+1]):b.index.push(m,o[i+1],o[i])
  }
}
const T=(x,y,z)=>[x,y,z]

// kind: spear, sword, cross, bow or folk. fine: seen from close by.
export function human(kind,fine){
  const b=new Builder(),n=fine?10:5,m=fine?8:4,war=kind!=='folk'
  const part=(bone,rings,col,mat=MAT.skin,k=n,cap=fine)=>{b.lot=bone;loft(b,rings,k,col,mat,cap)}
  // Shadow on the ground, laid out by the shader along the light.
  b.lot=BONE.shade;b.face([T(0,-.24,0),T(1,-.17,0),T(1,.17,0),T(0,.24,0)],[34,32,24],MAT.shade,[[0,0],[1,0],[1,1],[0,1]])
  for(const s of [1,-1]){
    const L=s>0,y=s*.105,thigh=L?BONE.thighL:BONE.thighR,calf=L?BONE.calfL:BONE.calfR,arm=L?BONE.armL:BONE.armR,fore=L?BONE.foreL:BONE.foreR,q=s*.215
    part(thigh,fine?[[.01,y,.44,.066,.064],[0,y,.62,.082,.078],[0,y,.86,.098,.092]]:[[.01,y,.44,.068,.066],[0,y,.86,.098,.092]],war?[92,80,62]:robe(.55),MAT.cloth,m)
    part(calf,fine?[[-.01,y,.07,.044,.042],[-.018,y,.27,.062,.056],[.01,y,.47,.064,.062]]:[[-.01,y,.05,.05,.046],[.01,y,.47,.064,.062]],war?BOOT:WRAP,war?MAT.skin:MAT.cloth,m)
    b.lot=calf
    if(fine)loft(b,[[.055,y,0,.135,.05],[.05,y,.05,.125,.048],[.01,y,.1,.06,.046]],m,BOOT,MAT.skin)
    else box(b,T,.05,y,0,.25,.09,.08,BOOT,MAT.skin)
    part(arm,fine?[[0,q,1.1,.046,.045],[0,q,1.24,.056,.054],[0,q*.95,1.4,.062,.058]]:[[0,q,1.1,.05,.048],[0,q*.95,1.4,.062,.058]],robe(.86),MAT.cloth,m)
    part(fore,fine?[[0,q,.86,.032,.03],[0,q,1,.046,.042],[0,q,1.12,.05,.047]]:[[0,q,.86,.036,.034],[0,q,1.12,.05,.047]],war?LEATHER:robe(.78),war?MAT.skin:MAT.cloth,m)
    b.lot=fore
    if(fine)loft(b,[[.012,q,.755,.026,.018],[.01,q,.81,.042,.026],[0,q,.87,.03,.026]],m,SKIN,MAT.skin)
    else box(b,T,.01,q,.77,.07,.05,.1,SKIN,MAT.skin)
    // Shoulder guards of laced plates.
    if(war){b.lot=arm;loft(b,[[0,q+s*.012,1.14,.088,.07],[0,q+s*.01,1.3,.085,.072],[0,q*.86,1.43,.066,.06]],m,STEEL,MAT.plate,false)}
  }
  b.lot=BONE.body
  // Robe to the knee, open for the stride; then the coat of plates over it.
  loft(b,[[0,0,war?.47:.4,.185,.215],[0,0,.7,.165,.2],[0,0,.94,.132,.17]],n,k=>robe(k?.9:.72),MAT.cloth,false)
  loft(b,[[0,0,.9,.13,.168],[.008,0,1.05,.118,.158],[.012,0,1.28,.135,.198],[0,0,1.42,.085,.13],[0,0,1.47,.055,.06]],n,robe(1),MAT.cloth)
  if(war){
    loft(b,[[0,0,.6,.198,.232],[0,0,.8,.176,.212],[0,0,.97,.144,.182]],n,STEEL,MAT.plate,false)
    loft(b,[[.004,0,.98,.142,.178],[.012,0,1.12,.142,.18],[.016,0,1.3,.152,.206],[0,0,1.43,.098,.142]],n,STEEL,MAT.plate,false)
    loft(b,[[0,0,.955,.156,.192],[0,0,1.015,.15,.187]],n,LEATHER,MAT.skin,false)
    if(fine){box(b,T,.155,0,.95,.02,.07,.07,[170,138,74],MAT.skin);for(const s of [-1,1])box(b,T,.142,s*.07,1.02,.02,.026,.36,LEATHER,MAT.skin)}
  }else{
    loft(b,[[0,0,.95,.14,.178],[0,0,1,.136,.175]],n,[72,56,42],MAT.cloth,false)
    // Crossed collar.
    if(fine)for(const s of [-1,1])b.face([T(.136,s*.03,1.12),T(.146,-s*.03,1.12),T(.1,-s*.1,1.42),T(.09,-s*.05,1.44)],[214,204,180],MAT.cloth)
  }
  // Neck, face, ears, beard.
  b.lot=BONE.head
  loft(b,[[-.005,0,1.4,.05,.052],[-.005,0,1.5,.048,.05]],m,SKIN,MAT.skin,false)
  if(fine){
    loft(b,[[.022,0,1.455,.03,.03],[.022,0,1.48,.062,.05],[.012,0,1.53,.084,.066],[.004,0,1.58,.092,.074],[-.004,0,1.64,.088,.07],[-.006,0,1.68,.05,.044]],n,SKIN,MAT.skin)
    b.face([T(.09,-.012,1.545),T(.09,.012,1.545),T(.097,0,1.592)],[186,138,102],MAT.skin);b.face([T(.09,-.015,1.543),T(.112,0,1.548),T(.096,0,1.594)],[176,130,96],MAT.skin);b.face([T(.112,0,1.548),T(.09,.015,1.543),T(.096,0,1.594)],[206,158,120],MAT.skin)
    for(const s of [-1,1]){
      b.face([T(.088,s*.034-.013,1.583),T(.088,s*.034+.013,1.583),T(.089,s*.034+.011,1.594),T(.089,s*.034-.011,1.594)],HAIR,MAT.skin)
      b.face([T(.088,s*.035-.018,1.604),T(.088,s*.035+.018,1.604),T(.088,s*.035+.018,1.611),T(.088,s*.035-.018,1.611)],HAIR,MAT.skin)
      box(b,T,0,s*.076,1.545,.03,.016,.05,SKIN,MAT.skin)
    }
    b.face([T(.094,-.022,1.513),T(.094,.022,1.513),T(.093,.018,1.52),T(.093,-.018,1.52)],[150,88,70],MAT.skin)
    loft(b,[[.074,0,1.42,.008,.01],[.07,0,1.46,.024,.03],[.074,0,1.5,.026,.04]],6,HAIR,MAT.skin,false)
  }else loft(b,[[.012,0,1.46,.055,.045],[.008,0,1.56,.09,.072],[0,0,1.67,.06,.052]],n,SKIN,MAT.skin)
  if(war){
    // Helmet with a brim, a plate curtain over the neck, and a red tassel.
    loft(b,fine?[[-.004,0,1.612,.112,.096],[-.004,0,1.628,.106,.09],[-.006,0,1.7,.088,.075],[-.006,0,1.75,.045,.04],[-.006,0,1.79,.012,.012]]:[[-.004,0,1.61,.112,.096],[-.006,0,1.7,.088,.075],[-.006,0,1.79,.012,.012]],n,DARKSTEEL,MAT.steel,false)
    const k=fine?8:3,arc=(a,r,z)=>T(-.01+Math.cos(a)*r,Math.sin(a)*r*.92,z)
    for(let i=0;i<k;i++){const p=Math.PI*(.42+1.16*i/k),q=Math.PI*(.42+1.16*(i+1)/k);b.face([arc(p,.122,1.43),arc(q,.122,1.43),arc(q,.106,1.625),arc(p,.106,1.625)],STEEL,MAT.plate,[[p*.14,1.4],[q*.14,1.4],[q*.14,1.625],[p*.14,1.625]])}
    loft(b,[[-.02,0,1.775,.035,.035],[-.035,0,1.83,.05,.045],[-.02,0,1.87,.01,.01]],fine?6:4,PLUME,MAT.cloth,false)
  }else{
    // Cap or head cloth over a topknot.
    loft(b,[[-.008,0,1.6,.1,.083],[-.012,0,1.67,.09,.076],[-.02,0,1.72,.045,.045],[-.024,0,1.76,.03,.03]],n,[52,48,46],MAT.cloth,fine)
  }
  // Arms are modelled round the grip.
  b.lot=BONE.weapon
  const rod=(z0,z1,r,col)=>loft(b,[[0,0,z0,r,r],[0,0,z1,r,r]],fine?6:3,col,MAT.skin,false)
  if(kind==='spear'){
    rod(-1.05,1.5,.017,[128,92,56])
    loft(b,[[0,0,1.5,.022,.022],[0,0,1.56,.034,.01],[0,0,1.78,.003,.003]],4,[190,194,194],MAT.steel,false)
    if(fine)loft(b,[[0,0,1.36,.05,.05],[0,0,1.5,.02,.02]],6,PLUME,MAT.cloth,false)
  }else if(kind==='sword'){
    rod(-.12,.1,.017,LEATHER);box(b,T,0,0,.1,.13,.05,.018,[150,122,66],MAT.steel)
    b.face([T(.03,.006,.12),T(-.025,.006,.12),T(-.075,.004,.84),T(.01,.004,.72)],[196,200,200],MAT.steel);b.face([T(-.025,-.006,.12),T(.03,-.006,.12),T(.01,-.004,.72),T(-.075,-.004,.84)],[196,200,200],MAT.steel)
  }else if(kind==='cross'){
    // Stock ahead of the grip, prod across it, stirrup at the end.
    box(b,T,.2,0,-.02,.82,.045,.05,[112,74,46],MAT.skin)
    for(const s of [-1,1])for(let i=0;i<3;i++){const p=[.56-.05*i*i*.5,s*i*.19,.02],q=[.56-.05*(i+1)*(i+1)*.5,s*(i+1)*.19,.02],o=s>0?[p,q]:[q,p];b.face([T(o[0][0],o[0][1],0),T(o[1][0],o[1][1],0),T(o[1][0],o[1][1],.045),T(o[0][0],o[0][1],.045)],[64,46,34],MAT.skin)}
    b.face([T(.1,0,.034),T(.335,-.57,.034),T(.345,-.57,.04)],[220,210,180],MAT.skin);b.face([T(.1,0,.034),T(.345,.57,.034),T(.335,.57,.04)],[220,210,180],MAT.skin)
    if(fine)box(b,T,.68,0,-.03,.1,.13,.02,DARKSTEEL,MAT.steel)
  }
  b.lot=BONE.shield
  if(kind==='bow'){
    // Held upright in the left hand.
    const arc=[[-.17,-.74],[-.05,-.62],[.045,-.32],[0,0],[.045,.32],[-.05,.62],[-.17,.74]]
    for(let i=1;i<arc.length;i++){const [p,q]=[arc[i-1],arc[i]];for(const s of [-1,1])b.face(s>0?[T(p[0]+.014,.012,p[1]),T(p[0]-.014,.012,p[1]),T(q[0]-.014,.012,q[1]),T(q[0]+.014,.012,q[1])]:[T(p[0]-.014,-.012,p[1]),T(p[0]+.014,-.012,p[1]),T(q[0]+.014,-.012,q[1]),T(q[0]-.014,-.012,q[1])],[92,56,34],MAT.skin)}
    b.face([T(-.17,-.003,-.74),T(-.17,.003,-.74),T(-.17,.003,.74),T(-.17,-.003,.74)],[226,216,190],MAT.skin)
  }else if(kind==='sword'){
    // A round shield, strapped to the forearm and facing ahead.
    const R=.36,k=fine?14:7
    for(let i=0;i<k;i++){const p=i/k*6.2832,q=(i+1)/k*6.2832,at=(a,r,x)=>T(x,Math.cos(a)*r,Math.sin(a)*r)
      b.face([at(p,R*.35,.13),at(p,R,.07),at(q,R,.07),at(q,R*.35,.13)],i%2?[142,48,34]:[128,42,30],MAT.skin);b.face([at(q,R*.35,.13),T(.16,0,0),at(p,R*.35,.13)],[168,136,70],MAT.steel);b.face([at(q,R,.066),at(p,R,.066),T(.09,0,0)],LEATHER,MAT.skin)}
  }
  b.lot=BONE.body
  if(kind==='bow'||kind==='cross'){
    const C=.9,S=.44,Q=(x,y,z)=>T(x-.17,y*C-z*S*.6+.02,1.16+z*C+y*S*.6)
    box(b,Q,0,0,-.28,.1,.13,.5,LEATHER,MAT.skin);if(fine)for(const [x,y] of [[-.02,-.03],[.02,.01],[-.02,.04],[.02,-.045]])box(b,Q,x,y,.22,.012,.012,.16,[216,206,182],MAT.skin)
  }
  return b.done()
}

// The same man from afar: a few faces for each limb, the same joints.
export function speck(kind,tiny){
  if(tiny){
    // Two or three pixels high: legs, coat, head, and the shaft of a spear.
    const b=new Builder(),war=kind!=='folk',part=(bone,rings,col,mat,k=3)=>{b.lot=bone;loft(b,rings,k,col,mat,false)}
    b.lot=BONE.shade;b.face([T(0,-.24,0),T(1,-.17,0),T(1,.17,0),T(0,.24,0)],[34,32,24],MAT.shade,[[0,0],[1,0],[1,1],[0,1]])
    for(const s of [1,-1])part(s>0?BONE.thighL:BONE.thighR,[[.02,s*.105,0,.09,.07],[0,s*.105,.7,.1,.09]],war?BOOT:WRAP,MAT.skin)
    part(BONE.body,[[0,0,.5,.2,.26],[0,0,1.42,.13,.24]],war?STEEL:robe(1),war?MAT.plate:MAT.cloth,4)
    part(BONE.head,[[0,0,1.44,.09,.08],[0,0,1.62,.1,.085],[0,0,1.84,.015,.015]],k=>k?war?DARKSTEEL:[52,48,46]:SKIN,MAT.skin)
    if(kind==='spear')part(BONE.weapon,[[0,0,-1,.03,.03],[0,0,1.75,.02,.02]],[128,92,56],MAT.skin)
    return b.done()
  }
  const b=new Builder(),war=kind!=='folk',part=(bone,rings,col,mat,k=3)=>{b.lot=bone;loft(b,rings,k,col,mat,false)}
  b.lot=BONE.shade;b.face([T(0,-.24,0),T(1,-.17,0),T(1,.17,0),T(0,.24,0)],[34,32,24],MAT.shade,[[0,0],[1,0],[1,1],[0,1]])
  for(const s of [1,-1]){
    const L=s>0,y=s*.105,q=s*.215
    part(L?BONE.thighL:BONE.thighR,[[0,y,.44,.08,.075],[0,y,.8,.1,.09]],war?[92,80,62]:robe(.55),MAT.cloth)
    part(L?BONE.calfL:BONE.calfR,[[.02,y,0,.09,.06],[.01,y,.47,.07,.065]],war?BOOT:WRAP,MAT.skin)
    part(L?BONE.armL:BONE.armR,[[0,q,1.1,.06,.055],[0,q*.95,1.42,.09,.075]],war?STEEL:robe(.86),war?MAT.plate:MAT.cloth)
    part(L?BONE.foreL:BONE.foreR,[[.01,q,.78,.04,.035],[0,q,1.12,.055,.05]],war?LEATHER:robe(.78),MAT.skin)
  }
  part(BONE.body,[[0,0,.47,.185,.215],[0,0,.66,.18,.21]],robe(.8),MAT.cloth,5)
  part(BONE.body,[[0,0,.62,.198,.232],[0,0,.99,.148,.185],[.014,0,1.3,.15,.205],[0,0,1.45,.07,.09]],war?STEEL:robe(1),war?MAT.plate:MAT.cloth,5)
  part(BONE.head,[[.01,0,1.43,.055,.05],[.008,0,1.55,.09,.072],[0,0,1.64,.085,.07]],SKIN,MAT.skin,4)
  part(BONE.head,[[-.02,0,war?1.5:1.6,.11,.095],[-.006,0,1.68,.09,.078],[-.006,0,1.8,.012,.012]],war?DARKSTEEL:[52,48,46],war?MAT.steel:MAT.cloth,4)
  if(war)part(BONE.head,[[-.02,0,1.78,.045,.045],[-.03,0,1.87,.02,.02]],PLUME,MAT.cloth)
  if(kind==='spear'){part(BONE.weapon,[[0,0,-1.05,.02,.02],[0,0,1.5,.02,.02]],[128,92,56],MAT.skin);part(BONE.weapon,[[0,0,1.42,.045,.045],[0,0,1.78,.004,.004]],[190,194,194],MAT.steel)}
  else if(kind==='sword'){
    b.lot=BONE.weapon;b.face([T(.03,0,0),T(-.025,0,0),T(-.075,0,.84),T(.01,0,.72)],[196,200,200],MAT.steel);b.face([T(-.025,0,0),T(.03,0,0),T(.01,0,.72),T(-.075,0,.84)],[196,200,200],MAT.steel)
    b.lot=BONE.shield;const p=Array.from({length:6},(_,i)=>T(.09,Math.cos(i*1.0472)*.36,Math.sin(i*1.0472)*.36));for(const o of [[0,1,2,3],[0,3,4,5]]){b.face(o.map(i=>p[i]),[142,48,34],MAT.skin);b.face(o.map(i=>p[i]).reverse(),LEATHER,MAT.skin)}
  }else if(kind==='cross'){b.lot=BONE.weapon;box(b,T,.2,0,-.02,.82,.05,.06,[112,74,46],MAT.skin);box(b,T,.5,0,0,.06,1.1,.05,[64,46,34],MAT.skin)}
  else if(kind==='bow'){b.lot=BONE.shield;for(const s of [-1,1])b.face([T(-.17,.01*s,-.74),T(.05,.01*s,-.2),T(.05,.01*s,.2),T(-.17,.01*s,.74)].sort((p,q)=>s*(p[2]-q[2])),[92,56,34],MAT.skin)}
  return b.done()
}

// Draught ox in the shafts, and the cart behind it.
export function cart(){
  const b=new Builder(),hide=[128,88,54],dark=[92,62,40]
  box(b,T,-.8,0,.72,2.5,1.3,.12,TIMBER,MAT.wood)
  for(const s of [-1,1]){
    box(b,T,-.8,s*.62,.84,2.5,.06,.36,TIMBER,MAT.wood);box(b,T,1.4,s*.45,.78,2.2,.07,.07,TIMBER,MAT.wood)
    const R=.62,W=s*.76,at=(a,r,y)=>T(-.8+Math.cos(a)*r,y,R+Math.sin(a)*r)
    for(let i=0;i<14;i++){const p=i/14*6.2832,q=(i+1)/14*6.2832;for(const e of [-.045,.045])b.face(e>0?[at(q,R,W+e),at(p,R,W+e),at(p,R-.1,W+e),at(q,R-.1,W+e)]:[at(p,R,W+e),at(q,R,W+e),at(q,R-.1,W+e),at(p,R-.1,W+e)],[88,60,40],MAT.wood);b.face([at(p,R,W-.045),at(p,R,W+.045),at(q,R,W+.045),at(q,R,W-.045)],[70,50,36],MAT.wood)}
    for(let i=0;i<7;i++){const a=i/7*3.1416,c=Math.cos(a),q=Math.sin(a),k=.025;b.face([T(-.8+c*R-q*k,W,R+q*R+c*k),T(-.8-c*R-q*k,W,R-q*R+c*k),T(-.8-c*R+q*k,W,R-q*R-c*k),T(-.8+c*R+q*k,W,R+q*R-c*k)],[96,68,46],MAT.wood)}
  }
  // Sacks.
  for(let i=0;i<9;i++){const row=i<6?0:1,x=-1.65+(i%3)*.82+row*.1,y=row?0:(i<3?-.3:.3);loft(b,[[x,y,.84+row*.36,.36,.26],[x,y,1.02+row*.36,.4,.3],[x,y,1.2+row*.36,.3,.2]],7,[205,184,136].map(v=>v*(.9+i%3*.05)),MAT.cloth)}
  const body=(rings,col)=>{ // rings along x: [x,z,ry,rz]
    const n=9,at=rings.map(([x,z,ry,rz])=>Array.from({length:n+1},(_,i)=>{const a=i/n*6.2832;return b.vertex([x,Math.cos(a)*ry,z+Math.sin(a)*rz],[0,0],[0,Math.cos(a),Math.sin(a)],col,MAT.skin)}))
    for(let k=1;k<at.length;k++)for(let i=0;i<n;i++)b.index.push(at[k-1][i],at[k][i+1],at[k-1][i+1],at[k-1][i],at[k][i],at[k][i+1])
  }
  body([[1.52,1.12,.1,.1],[1.6,1.1,.27,.3],[2.1,1.05,.34,.36],[2.7,1.08,.31,.36],[3.05,1.2,.2,.27],[3.3,1.32,.13,.19],[3.42,1.34,.13,.15],[3.62,1.24,.1,.11],[3.78,1.14,.07,.075],[3.8,1.13,.01,.01]],hide)
  for(const s of [-1,1]){for(const [x,z] of [[1.75,.95],[2.8,.92]])loft(b,[[x+.02,s*.19,0,.075,.07],[x+.02,s*.19,.1,.055,.05],[x,s*.19,.45,.065,.06],[x-.02,s*.19,z,.13,.11]],6,k=>k<2?dark:hide,MAT.skin)
    loft(b,[[3.4,s*.13,1.44,.03,.03],[3.42,s*.24,1.5,.024,.024],[3.48,s*.27,1.66,.005,.005]],5,[196,186,160],MAT.skin)}
  box(b,T,2.98,0,1.44,.1,.95,.09,TIMBER,MAT.wood)
  return b.done()
}

// Bends the joints. at: x phase of the stride, y its size, z the act, w its
// clock. Angles turn in the plane of travel: positive swings a limb forward.
export const POSE=`
vec3 swing(vec3 p,vec3 o,float a){float c=cos(a),s=sin(a);vec3 d=p-o;return o+vec3(d.x*c-d.z*s,d.y,d.x*s+d.z*c);}
void pose(inout vec3 p,inout vec3 n,int bone,vec4 at){
 float A=at.y,s=sin(at.x),c=cos(at.x),t=at.w;int act=int(at.z+.5);
 float tl=.46*A*s,tr=-tl,kl=-.06-.95*A*max(0.,c)*.8-.08*A,kr=-.06-.95*A*max(0.,-c)*.8-.08*A;
 float al=-.36*A*s,ar=-al,fl=.22+.12*A,fr=fl,w=0.,g=0.,lean=-.05*A*A,drop=-.028*A*abs(s);
 bool armed=at.z>=0.;
 if(act==${ACT.strike}){
  float k=pow(max(0.,sin(t)),3.);tl=.5+.12*k;kl=-.45;tr=-.42;kr=-.12;drop=-.075;lean=-.12-.2*k;
  ar=-.25+1.35*k;fr=1.75-1.45*k;al=.55;fl=1.2;w=-1.35-.12*k;
 }else if(act==${ACT.shoot}){
  // Shoot, lower the weapon and span it again, take aim.
  float q=fract(t),d=smoothstep(.06,.16,q)*(1.-smoothstep(.72,.86,q));tl=.22+.3*d;kl=-.12-.6*d;tr=-.2;kr=-.1-.2*d;drop=-.02-.09*d;lean=-.02-.55*d;
  ar=mix(1.1,.35,d);fr=mix(.85,.4,d);al=mix(1.38,.75,d);fl=mix(.18,.45,d);w=mix(0.,-1.05,d);g=mix(0.,.35,d);
 }else if(act==${ACT.climb}){
  float k=sin(t);tl=.75+.45*k;tr=.75-.45*k;kl=-1.15-.4*k;kr=-1.15+.4*k;al=2.35-.4*k;ar=2.35+.4*k;fl=.35;fr=.35;lean=-.16;w=.5;
 }else if(act==${ACT.push}){al=1.05;ar=1.05;fl=.35;fr=.35;lean=-.3;}
 else if(act==${ACT.fall}){tl=.25;tr=-.1;kl=-.5;kr=-.15;al=1.6;ar=-.5;fl=.4;fr=.7;w=1.2;}
 else lean+=.014*sin(t*1.3)*max(0.,1.-A);
 if(act!=0){}else if(uArms==1){ar=.32+.05*s*A;fr=1.32;w=.1+.03*s*A;al=.18-.12*s*A;fl=1.1;g=.06;}
 else if(uArms==2){ar=.45;fr=1.5;w=.62;al=-.3*A*s;}
 else if(uArms==3){al=.1-.1*s*A;fl=.35;g=.35;}
 vec3 HL=vec3(0,.105,.86),HR=vec3(0,-.105,.86),KL=vec3(.005,.105,.46),KR=vec3(.005,-.105,.46);
 vec3 SL=vec3(0,.205,1.38),SR=vec3(0,-.205,1.38),EL=vec3(0,.215,1.11),ER=vec3(0,-.215,1.11),O=vec3(0);
 if(bone==${BONE.thighL}||bone==${BONE.calfL}){if(bone==${BONE.calfL}){p=swing(p,KL,kl);n=swing(n,O,kl);}p=swing(p,HL,tl);n=swing(n,O,tl);}
 else if(bone==${BONE.thighR}||bone==${BONE.calfR}){if(bone==${BONE.calfR}){p=swing(p,KR,kr);n=swing(n,O,kr);}p=swing(p,HR,tr);n=swing(n,O,tr);}
 else{
  if(bone==${BONE.foreL}){p=swing(swing(p,EL,fl),SL,al);n=swing(n,O,fl+al);}
  else if(bone==${BONE.armL}){p=swing(p,SL,al);n=swing(n,O,al);}
  else if(bone==${BONE.foreR}){p=swing(swing(p,ER,fr),SR,ar);n=swing(n,O,fr+ar);}
  else if(bone==${BONE.armR}){p=swing(p,SR,ar);n=swing(n,O,ar);}
  else if(bone==${BONE.weapon}){p=swing(p,O,w)+swing(swing(vec3(.02,-.215,.8),ER,fr),SR,ar);n=swing(n,O,w);if(uArms==2&&act==${ACT.shoot}){p.y+=.13;}}
  else if(bone==${BONE.shield}){p=swing(p,O,g)+swing(swing(vec3(.02,.215,.8),EL,fl),SL,al);n=swing(n,O,g);}
  // The skirt of the robe gives way to the stride.
  if(bone==0&&p.z<.86){float f=(.86-p.z)*.8;p.x+=f*(p.y>0.?tl:tr)*.55+f*sign(p.x)*A*.12;}
  p=swing(p,vec3(0,0,.9),lean);n=swing(n,O,lean);
 }
 p.z+=drop;
 if(act==${ACT.fall}){float a=1.5*min(1.,t*t);p=swing(p,O,a);n=swing(n,O,a);p.z+=.13*min(1.,t);}
}`
