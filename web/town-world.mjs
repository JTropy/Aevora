// A piece is built from districts on a tangent plane. Facing palettes run
// dark, south wall, west wall, roof. All dimensions are local model units.
const ivory=['#645043','#ffe1af','#c29268','#fff3ce']
const ash=['#443c38','#b4a389','#8f7863','#d3bea0']
const sand=['#64381d','#d39559','#a86236','#f4c480']
const clay=['#622e25','#b45034','#d57948','#efa75f']
const cedar=['#3b2420','#82402f','#5c3023','#d78645']
const bronze=['#122d32','#226768','#479589','#86bfaa']
const slate=['#1c2738','#395067','#697e8c','#94a39e']
const thatch=['#573a1b','#a06f36','#d4a457','#e7c978']
const onyx=['#192027','#373636','#534936','#887150']
const red=['#581a1a','#a73122','#7f261c','#ef6343']
const gilded=['#723817','#c28125','#e5aa3a','#ffe393']
const glass=['#10273c','#37657c','#274659','#a2c6ce']
const steel=['#183447','#89a8ac','#566d79','#d4d5ca']
const signed=[-1,1]
const palm=['#284c33','#537140','#84a04a','#a1b562']

export function worldTown(style,major,{quad,group,box,tree,shadow,hip,poly,rand,floor}){
  const has=(...styles)=>styles.includes(style)
  const modern=has('brick','skyline')
  const dry=has('river','nile','pyramid','oasis','dome','savanna','indus')
  const outer=has('village','mound','enclosure','steppe','island')
  const round=outer||has('castle','dome','cupola','savanna')
  const basin=has('indus','spires','temple','island','port')
  const grid=modern||has('classical','court','indus','terrace','plaza','temple')
  const walls=has('castle','classical','oasis','river','cupola','terrace','dome','plateau','court')
  const street=modern?'#6c7575':dry?'#efc78f':has('highland','plateau')?'#ccc7ac':'#e5c592'
  const pick=arr=>arr[Math.floor(rand()*arr.length)]
  const roofColor=()=>{
    if(has('village','steppe','enclosure','mound','temple','island','highland'))return thatch
    if(has('terrace'))return pick([cedar,thatch])
    if(has('court'))return pick([slate,onyx])
    if(has('spires','stupa','port'))return pick([red,clay,thatch])
    if(has('classical','plaza'))return pick([clay,clay,cedar])
    return pick([slate,slate,cedar,clay])
  }

  // Parallel loops of vertices make pyramids, drums, dome shells and terraces.
  function ring(x,y,z,w,d,n=12,phase=0){
    return Array.from({length:n},(_,i)=>{
      const a=phase+2*Math.PI*i/n
      return [x+w*Math.cos(a),y+d*Math.sin(a),z]
    })
  }
  function skirt(x,y,z,r,top,h,pal,count=10,aspect=1){
    const phase=count===4?Math.PI/4:0
    const a=ring(x,y,z,r,r*aspect,count,phase)
    const b=ring(x,y,z+h,top,top*aspect,count,phase)
    for(let i=0;i<count;i++){
      const j=(i+1)%count
      const light=Math.cos(2*Math.PI*(i+.5)/count+phase)
      const color=light>.52?pal[0]:light<-.65?pal[3]:light<0?pal[2]:pal[1]
      if(top)poly(color,a[i],a[j],b[j],b[i])
      else poly(color,a[i],a[j],b[j])
    }
    if(top)poly(pal[3],...b)
  }
  function dome(x,y,z,r,pal){
    skirt(x,y,z,r*.9,r*.9,r*.32,ivory)
    skirt(x,y,z+r*.32,r,r*.86,r*.46,pal)
    skirt(x,y,z+r*.78,r*.86,r*.58,r*.35,pal)
    skirt(x,y,z+r*1.13,r*.58,0,r*.26,pal)
    box(x,y,z+r*1.35,1,1,r*.33,gilded)
  }
  function gable(x,y,z,w,d,h,pal){
    const a=x-w/2,b=x+w/2,c=y-d/2,f=y+d/2
    poly(pal[0],[a,c,z],[a,f,z],[a,y,z+h])
    poly(pal[2],[a,c,z],[b,c,z],[b,y,z+h],[a,y,z+h])
    poly(pal[1],[a,y,z+h],[b,y,z+h],[b,f,z],[a,f,z])
    quad(x,y,z+h,w*.5,.5,pal[3])
  }
  function windowPane(x,y,z,w,h,fill='#382027'){
    poly(fill,[x-w/2,y,z],[x+w/2,y,z],[x+w/2,y,z+h],[x-w/2,y,z+h])
  }
  function door(x,y,z,w,h){
    windowPane(x,y,z,w,h-w/3)
    poly('#382027',[x-w/2,y,z+h-w/3],[x-w*.3,y,z+h],[x+w*.3,y,z+h],[x+w/2,y,z+h-w/3])
  }
  function steps(x,y,z,w,h,n=5){
    for(let i=0;i<n;i++)box(x,y+i*2,z,w,2,h*(1-i/n),ivory)
  }
  function landmark(x,y,w,d,h){
    group(x,y)
    shadow(x,y,w,d,h)
  }
  function grove(x,y){
    if(!dry&&!basin){tree(x,y,3+rand()*3);return}
    landmark(x,y,4,4,10)
    const h=8+rand()*7
    box(x,y,0,1.6,1.6,h,cedar)
    const fan=ring(x,y,h-1,7,7,7)
    for(let i=0;i<fan.length;i++){
      const [a,b]=fan[i],[c,d]=fan[(i+1)%fan.length]
      poly(palm[i%3],[x,y,h],[a,b,h-1],[(x+c)*.5,(y+d)*.5,h+2])
    }
  }
  function spire(x,y,z,w,h,pal=slate){
    box(x,y,z,w,w,h*.65,ivory)
    door(x,y+w/2,z+h*.4,w*.38,h*.2)
    box(x,y,z+h*.65,w+2,w+2,1.4,ash)
    skirt(x,y,z+h*.65+1.4,w*.85,0,h*.35,pal,4)
  }
  function tower(x,y,z,r,h,pal=bronze){
    skirt(x,y,z,r,r*.76,h,ivory,8)
    skirt(x,y,z+h-3,r*1.24,r*1.24,2,pal,8)
    skirt(x,y,z+h,r*.91,0,r*2.3,pal,8)
  }
  function highrise(x,y,w,d,h,pal){
    box(x,y,0,w,d,h,pal)
    for(let j=4;j<h-1;j+=4.5){
      windowPane(x,y+d/2,j,w-2,1.65,pal===glass?'#73afc1':'#314753')
      poly('#233b49',[x-w/2,y-d/2+1,j],[x-w/2,y+d/2-1,j],[x-w/2,y+d/2-1,j+1.6],[x-w/2,y-d/2+1,j+1.6])
    }
    box(x,y,h,w*.84,d*.84,1,ash)
    box(x-1,y,h+1,w*.42,d*.52,2,steel)
    if(h>52)box(x-1,y,h+3,1,1,7,onyx)
  }
  function home(x,y){
    const w=13+rand()*6,d=10+rand()*4,h=4+rand()*4
    const open=outer||has('savanna')&&rand()<.45
    if(open){
      const tent=has('steppe')
      landmark(x,y,w,d,h+6)
      skirt(x,y,0,w*.48,w*.48,h,tent?ivory:sand,8,.84)
      windowPane(x,y+d*.5,0,2.8,4)
      skirt(x,y,h,w*.59,w*.13,tent?3:6,tent?ivory:thatch,8,.84)
      return
    }
    if(has('skyline')){
      const height=10+rand()*(y>20?14:36)
      landmark(x,y,w,d,height)
      highrise(x,y,w,d,height,pick([steel,glass,ash,ivory]))
      return
    }
    const flat=dry||has('plateau')
    const tall=modern||has('castle','plaza','cupola','port')
    const ht=tall?h+5:flat?h+2:h
    const wall=has('plateau')?ivory:has('brick')?pick([cedar,clay,ash]):flat?pick([sand,sand,ivory]):pick([ash,ivory,ivory])
    landmark(x,y,w,d,ht+4)
    box(x,y,0,w,d,ht,wall)
    windowPane(x,y+d/2,0,2.6,ht*.62)
    if(tall||flat){
      for(const sign of signed)windowPane(x+sign*w*.29,y+d/2,ht*.54,2,2.4)
    }
    if(flat){
      box(x,y,ht-.5,w+.7,d+.7,1.1,has('plateau')?red:wall)
      quad(x,y,ht+.65,w*.42,d*.41,wall[1])
      if(rand()<.7)box(x-2,y-1,ht+.65,w*.36,d*.46,2.6,wall)
    }else if(has('court','spires','terrace','stupa'))hip(x,y,ht,w+3,d+3,5,roofColor())
    else{
      gable(x,y,ht,w+1,d+1,tall?6:4,roofColor())
      if(tall && rand()<.5)box(x-3,y+2,ht+2,2,2,5,cedar)
    }
  }

  // Outline, waterways, paved spine and blocks. Road width is exaggerated so
  // the street pattern remains legible when a whole city is only 120 px wide.
  function slab(dx,dy,dz,tint,pad){
    if(round)poly(tint,...ring(dx,dy,dz,149+pad,109+pad,28))
    else quad(dx,dy,dz,145+pad,107+pad,tint)
  }
  slab(4,5,0,'#1c1b184e',10)
  slab(0,0,0,basin?'#37665f':dry?'#9b6239':modern?'#495857':'#685f3b',8)
  slab(0,0,0,basin?'#599a94':dry?'#d6a567':modern?'#9ea5a0':'#939449',5)
  slab(0,0,0,modern?'#717978':dry?'#d0a265':outer?'#9c9c56':'#b69a67',0)
  if(!outer){
    for(const side of signed){
      if(grid){
        quad(side*48,0,0,2,104,street)
        quad(0,side*52,0,142,2,street)
        quad(side*93,0,0,1.7,104,street)
      }
      if(modern){
        quad(0,side*4,0,148,.65,'#ceb989')
        quad(side*4,0,0,.65,107,'#ceb989')
      }
    }
  }
  quad(0,0,0,5,has('island','port')?96:117,street)
  quad(0,0,0,160,4,street)
  if(modern){
    for(let i=-11;i<=11;i++){
      quad(i*13,0,.1,3,.5,'#eddfb3')
      if(Math.abs(i)<9)quad(0,i*13,.1,.5,3,'#eddfb3')
      if(i%3===0){
        quad(i*13+5,2,.1,3,1.4,pick(['#c23b21','#d8bc50','#f3ddba']))
        quad(2,i*9,.1,1.4,3,'#303945')
      }
    }
  }
  if(basin){
    const y=has('port','island')?75:55
    if(y===75){
      if(round)poly('#347171',[-100,75,.1],[100,75,.1],[78,93,.1],[35,105,.1],[-35,105,.1],[-78,93,.1])
      else quad(0,91,.1,143,16,'#347171')
      for(const s of signed){
        quad(72*s,80,.15,4,10,'#b28151')
        for(let i=0;i<2;i++){
          const x=s*(30+i*26)
          const row=84+rand()*9
          landmark(x,row,16,5,5)
          skirt(x,row,0,8,11,3,cedar,6,.36)
          box(x,row,3,1,1,13,cedar)
          poly('#ffefd3',[x,row,16],[x,row,5],[x+8,row,5])
        }
        floor()
      }
    }
    const width=round?100:143
    quad(0,y,.1,width,5,'#337373')
    quad(0,y,.1,width,3,'#68a5a2')
    for(const x of [-95,0,95])quad(x,y,.2,5,6,'#d8af77')
  }

  for(let i=-5;i<=5;i++)for(let j=-4;j<=4;j++){
    if(!i||!j||Math.abs(i)<=2&&Math.abs(j)<=2)continue
    if(!major && (Math.abs(i)===5 || Math.abs(j)===4) && rand()<.48)continue
    const x=i*23+(rand()-.5)*(grid?2:6),y=j*21+(rand()-.5)*(grid?2:5)
    if(round&&Math.hypot(x/136,y/99)>.95)continue
    if(has('port','island')&&j===4)continue
    if(has('island')&&i%2===0)continue
    floor()
    if(!outer)quad(x,y,0,10.6,9.6,modern?'#b9b6a8':dry?'#bc844d':'#a88254')
    if(rand()<(outer?.34:.14)){
      floor()
      quad(x,y,.1,9,8,modern?'#55745a':'#858544')
      grove(x-4,y-3)
      grove(x+4,y+2)
    }else home(x,y)
  }
  // The main building sits on a prominent raised court. Keep the foreground
  // open to preserve its outline at low viewing angles.
  floor()
  quad(0,0,.15,50,44,dry?'#a86538':modern?'#505c58':'#866546')
  quad(0,0,.2,48,42,modern?'#6a895d':'#e5be80')
  quad(0,0,.3,6,42,street)
  for(const side of signed){
    for(let i=-2;i<=2;i++)grove(side*44,i*17)
    for(let j=-3;j<=3;j++){
      if(round&&Math.abs(j)===3 || has('island')&&side===1)continue
      if(j)grove(j*34,side*(round?93:116)+rand()*4)
    }
  }
  function forum(){
    landmark(0,-7,62,42,33)
    box(0,-7,0,64,40,4,ash)
    steps(0,14,0,46,4,5)
    box(0,-13,4,37,21,16,ivory)
    for(let i=-3;i<=3;i++){
      const x=i*8
      box(x,6,4,4.5,4.5,2,ivory)
      box(x,6,6,3.1,3.1,15,ivory)
      box(x,6,20,4.5,4.5,1.6,ivory)
    }
    box(0,-8,21,58,35,3,ivory)
    gable(0,-8,24,61,38,10,clay)
    poly(ivory[1],[-30,10,24],[0,10,35],[30,10,24])
    poly(ash[2],[-22,10,25],[0,10,32],[22,10,25])
    box(0,10,23,62,2,2,ivory)
    for(const s of signed){
      landmark(s*29,30,9,9,11)
      box(s*29,30,0,7,7,2,ivory)
      box(s*29,30,2,4,4,12,ivory)
      box(s*29,30,14,6,6,1.8,gilded)
    }
  }
  function temple(){
    const mountain=has('highland'), mound=has('mound')
    const pal=mound?thatch:mountain?ash:has('temple')?ivory:sand
    const count=mountain?4:has('river')?3:6
    const h=has('river')?10:mound?3.5:5.8
    landmark(0,-6,70,57,count*h+12)
    for(let i=0;i<count;i++){
      const w=70-i*(40/count)
      box(0,-6,1+i*h,w,w*.83,h,pal)
      if(!mound)box(0,-6,h+i*h,w+1,w*.83+1,1,has('river','temple')?clay:ash)
    }
    for(let i=0;i<14;i++)box(0,31-i*1.95,1,11,2.1,(i+1)*count*h/14,ivory)
    const top=count*h+1
    if(has('river')){
      box(0,-6,top,22,15,10,bronze)
      box(0,-6,top+10,24,17,2,gilded)
    }else{
      box(0,-6,top,25,15,9,mountain?ash:ivory)
      gable(0,-6,top+9,28,17,6,mountain||mound?thatch:red)
    }
    windowPane(0,1.5,top,6,8)
    if(mountain){
      for(const s of signed){
        for(let i=0;i<3;i++){
          floor()
          quad(s*34,19+i*6,0,10,2.6,i%2?'#91a64c':'#a2ac5b')
        }
      }
    }
  }
  function courtyard(){
    landmark(0,-12,48,30,45)
    const pagoda=has('court','spires'), steppe=has('steppe')
    if(steppe){
      skirt(0,-8,0,30,30,13,ivory)
      skirt(0,-8,10,30.5,30.5,2,red)
      skirt(0,-8,13,32,9,15,ivory)
      skirt(0,-8,28,9,9,3,bronze)
      windowPane(0,22,0,7,10,cedar[1])
    }else{
      box(0,-12,0,52,35,4,ash)
      steps(0,6,0,19,4)
      const levels=pagoda?(major?5:3):has('village','island')?1:2
      for(let i=0;i<levels;i++){
        const w=(pagoda?32:42)-i*4,d=w*.55,z=4+i*8
        box(0,-12,z,w,d,6,has('court')?ivory:cedar)
        for(let j=-2;j<=2;j++)box(j*w*.196,-12+d/2,z,1.8,1.4,6,red)
        if(has('village','island'))gable(0,-12,z+6,w+8,d+8,12,thatch)
        else hip(0,-12,z+6,w+8,d+8,has('terrace')?7:5,has('spires')?gilded:pagoda?slate:thatch)
      }
      if(pagoda)box(0,-12,levels*8+6,1.6,1.6,13,gilded)
    }
    for(const s of signed){
      landmark(s*25,22,22,13,14)
      box(s*25,22,0,18,12,7,cedar)
      hip(s*25,22,7,24,16,6,has('court')?slate:thatch)
    }
  }
  function market(){
    landmark(0,-10,48,38,48)
    box(0,-10,0,52,36,3,ash)
    box(0,-10,3,48,33,16,ivory)
    const roof=has('plaza')?clay:has('cupola')?gilded:bronze
    for(let i=-2;i<=2;i++)door(i*8.7,7,3,6,12)
    box(0,-10,19,50,35,2,ash)
    dome(0,-10,21,16,roof)
    for(const s of signed){
      if(has('cupola')){
        for(const v of signed){
          landmark(s*20,-9+v*13,9,9,32)
          box(s*20,-9+v*13,0,11,11,24,ivory)
          dome(s*20,-9+v*13,24,6,bronze)
        }
      }else if(has('plaza')){
        landmark(s*31,3,10,10,35)
        spire(s*31,3,0,10,38,clay)
      }else{
        landmark(s*31,-14,9,9,47)
        tower(s*31,-14,0,4.5,35)
      }
      for(let i=0;i<3;i++){
        const x=s*(12+i*10)
        landmark(x,27,8,8,8)
        box(x,27,0,8,6,5,sand)
        gable(x,27,5,10,9,3,[clay,bronze,gilded][i])
      }
    }
  }
  function palace(){
    const high=has('plateau')
    landmark(0,-8,60,38,41)
    for(let j=0;j<3;j++){
      const width=65-j*14
      const pal=high&&j===2?red:high?ivory:has('savanna')?sand:ash
      box(0,-8,j*11,width,42-j*9,12,pal)
      for(let i=-3;i<=3;i++)windowPane(i*width*.13,13-j*4.5,5+j*11,2.3,4)
      box(0,-8,12+j*11,width+2,43-j*9,1.5,high?cedar:pal)
    }
    if(high)hip(0,-8,36,23,13,6,gilded)
    if(has('savanna')){
      for(let i=-2;i<=2;i++){
        skirt(i*8,6,0,7,3,41-Math.abs(i)*5,sand,4)
        for(let k=0;k<4;k++)box(i*8,11,12+k*5,1,6,1.4,cedar)
      }
    }
    if(has('enclosure'))skirt(-27,15,0,12,3,30,ash)
    steps(0,14,0,18,9,7)
  }
  function keep(){
    landmark(0,-8,53,37,43)
    box(0,-8,0,56,37,18,ash)
    box(0,-8,18,32,22,14,ivory)
    gable(0,-8,32,37,26,13,clay)
    for(const s of signed){
      for(let j=1;j<=2;j++)windowPane(s*j*6,3,22,2,7)
      landmark(s*25,5,13,13,44)
      tower(s*25,5,0,8,29,slate)
    }
    door(0,11,0,11,14)
    steps(0,11,0,16,3)
    landmark(0,30,12,12,8)
    skirt(0,30,0,8,8,1.7,ivory)
    skirt(0,30,1.7,6,6,.2,bronze)
    box(0,30,2,2,2,5,ash)
  }
  if(has('classical'))forum()
  else if(has('temple','river','mound','highland'))temple()
  else if(has('castle'))keep()
  else if(has('village','terrace','steppe','court','spires','island'))courtyard()
  else if(has('dome','plaza','cupola'))market()
  else if(has('plateau','savanna','enclosure'))palace()
  else if(has('nile','pyramid')){
    landmark(0,-8,54,54,42)
    if(has('pyramid'))skirt(0,-8,0,43,0,44,ivory,4)
    else{
      box(0,-9,0,55,34,16,sand)
      for(const s of signed){
        skirt(s*16,4,0,18,13,26,sand,4,.74)
        box(s*16,4,26,20,15,2,ivory)
      }
      box(0,8,10,13,6,3,gilded)
      windowPane(0,9,0,7,10)
    }
    for(const s of signed){
      landmark(s*23,30,7,7,38)
      skirt(s*23,30,0,6,3,32,ivory,4)
      skirt(s*23,30,32,3,0,6,gilded,4)
    }
  }else if(has('stupa')){
    landmark(0,-7,52,52,46)
    for(let i=0;i<4;i++)skirt(0,-7,i*3,30-i*2,30-i*2,3,sand)
    dome(0,-7,12,19,ivory)
    box(0,-7,38,9,9,4,gilded)
    for(let i=0;i<4;i++)skirt(0,-7,42+i*2,6-i,0,4,gilded)
    for(const s of signed)box(s*9,26,0,3,3,17,cedar)
    for(let i=0;i<3;i++)box(0,26,14+i*3,27,2,2,cedar)
  }else if(has('oasis','indus')){
    floor()
    for(let i=0;i<4;i++)quad(0,6,.5,29-i*2.5,27-i*2.5,i%2?'#dd935a':'#a0592e')
    quad(0,6,.6,19,17,'#3d8b86')
    quad(-2,4,.7,16,14,'#5fa7a0')
    landmark(0,-28,54,16,28)
    box(0,-28,0,55,16,19,sand)
    for(let j=-3;j<=3;j++)windowPane(j*7,-20,0,4,12)
    box(0,-28,19,57,18,2,sand)
    for(const s of signed){
      landmark(s*33,-22,14,14,30)
      box(s*33,-22,0,13,14,27,sand)
      box(s*33,-22,27,15,16,2,ivory)
      if(has('oasis'))skirt(s*33,-22,29,8,0,7,thatch,4)
    }
  }else if(has('port')){
    for(const s of signed){
      landmark(0,s*19,66,24,23)
      box(0,s*19,0,65,22,14,ivory)
      for(let j=-4;j<=4;j++)door(j*7,s*19+11,0,4.5,9)
      hip(0,s*19,14,70,26,9,clay)
    }
  }else if(has('brick')){
    for(const s of signed){
      landmark(s*20,-6,32,38,24)
      box(s*20,-6,0,33,38,20,cedar)
      for(let i=-1;i<=1;i++)gable(s*20,-6+i*12,20,35,13,6,slate)
      for(let j=0;j<3;j++)for(let i=-2;i<=2;i++)windowPane(s*20+i*6,13,3+j*5,3,3,'#f6cc80')
      for(const i of [0,1]){
        landmark(s*(15+10*i),3,7,7,47)
        skirt(s*(15+10*i),3,0,4,2.8,52-i*10,clay,8)
        skirt(s*(15+10*i),3,50-i*10,3.5,3.5,3,onyx,8)
      }
    }
    floor()
    for(let i=-11;i<=11;i++)quad(i*4,29,.6,1,3.5,cedar[2])
    for(const s of signed)quad(0,29+s*2,.7,45,.42,onyx[1])
    landmark(0,29,73,5,5)
    for(let i=0;i<8;i++){
      const x=i*9-32
      box(x,29,0,8,5,1.5,onyx)
      box(x,29,1.5,8,5,4,i?red:slate)
      if(!i)box(x-1,29,5.5,1.8,1.8,4,onyx)
      else windowPane(x,31.5,3,5,1.5,gilded[3])
    }
  }else{
    for(let i=-1;i<=1;i++){
      for(const j of signed){
        const x=i*26,y=j*15,h=22+rand()*14+(i?5:30)+(j<0?13:0)
        landmark(x,y,21,20,h)
        highrise(x,y,20,19,h,pick([steel,glass,glass]))
      }
    }
  }

  // Defenses are segmented so gates, buildings and flanking towers overlap
  // in painter order. Open districts use planted margins instead.
  if(walls){
    const pal=dry?sand:ash
    const watch=has('castle','cupola')
    const n=round?36:40
    const border=ring(0,0,0,146,106,n)
    for(let i=0;i<n;i++){
      const [x,y]=border[i],[a,b]=border[(i+1)%n]
      const p=round?[x,y]:square(x,y),q=round?[a,b]:square(a,b)
      const [u,v]=p,[w,t]=q
      const h=7.5
      group((u+w)/2,(v+t)/2)
      poly(pal[2],[u,v,0],[w,t,0],[w,t,h],[u,v,h])
      poly(pal[3],[u,v,h],[u*.96,v*.96,h],[w*.96,t*.96,h],[w,t,h])
      for(let k=0;k<3;k++)box(u+(w-u)*k/3,v+(t-v)*k/3,h,3,3,2,pal)
      if(i%(round?6:5)===0){
        landmark(u,v,13,13,19)
        if(watch)tower(u,v,0,7,14,slate)
        else{
          box(u,v,0,14,14,14,pal)
          box(u,v,14,16,16,2,ivory)
        }
      }
    }
    for(const s of signed){
      const y=s*106
      group(0,y,7)
      shadow(0,y,24,13,22)
      box(0,y,0,24,14,17,pal)
      door(0,y+7,0,9,12)
      if(watch)gable(0,y,17,26,16,8,clay)
      else box(0,y,17,25,15,2,ivory)
    }
  }
  function square(x,y){
    const k=Math.max(Math.abs(x)/146,Math.abs(y)/106)
    return [x/k,y/k]
  }
}
