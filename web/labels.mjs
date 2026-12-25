import places from './data/places.json' with {type:'json'}
import tech from './data/tech.json' with {type:'json'}
import {clamp,containsYear,lonWrap,distance} from './core.mjs'
export {places,tech}

const seas=[
 ['东 海',126.3,29.7],['南 海',115,16],['黄 海',123.7,35.5],['渤 海',119.4,38.55,5.8],['日本海',134.6,40.0],
 ['鄂霍次克海',149,54],['太 平 洋',157,24],['孟加拉湾',88,14],['阿拉伯海',65,15],['里 海',51,42],['黑 海',34,43.4],
 ['地 中 海',18,35],['波罗的海',19,57],['大 西 洋',-38,30],['印 度 洋',76,-18],['加 勒 比 海',-76,15],['墨西哥湾',-90,25],['太 平 洋',-138,-12],
 ['青藏高原',88,32,5.5,true],['天山山脉',83.5,42.9,4.7,true],['戈 壁',104,44,4.8,true],['塔里木盆地',82,39,4.5,true],['喜马拉雅山脉',85,28.4,4.4,true],
 ['撒哈拉沙漠',9,23,2.6,true],['阿尔卑斯山脉',10,46.5,5,true],['亚马孙平原',-64,-4,3.5,true]
]
const fontSerif='"Songti SC","STSong","Noto Serif CJK SC",serif',sans='"PingFang SC",sans-serif'
export function labelRenderer(map,canvas,s) {
  const ctx=canvas.getContext('2d')
  let hits=[],W,H,cx,boxes
  const toScreen=([x,y])=>map.project([cx+lonWrap(x-cx),y])
  function fit(x,y,w,h,force=false){
    if(x-w<2||x+w>W-2||y-h<0||y+h>H)return false
    if(!force && boxes.some(q=>Math.abs(q[0]-x)<w+q[2]&&Math.abs(q[1]-y)<h+q[3]))return false
    boxes.push([x,y,w,h]);return true
  }
  function caption(text,x,y,font,color,halo,weight=3) {
    ctx.font=font;ctx.lineJoin='round';ctx.lineWidth=weight;ctx.strokeStyle=halo
    ctx.strokeText(text,x,y);ctx.fillStyle=color;ctx.fillText(text,x,y)
  }
  function dot(x,y,r,fill,edge,width=1.2) {
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2)
    if(fill){ctx.fillStyle=fill;ctx.fill()}
    if(edge){ctx.strokeStyle=edge;ctx.lineWidth=width;ctx.stroke()}
  }
  function marker(pt) {
    const {x,y}=toScreen(pt)
    dot(x,y,12,'#ffe3a42a','#fff3b9',1.6)
    dot(x,y,8,'#582b1e','#bca064',1.4)
    dot(x,y,4,'#ffe197','#fff3c7')
    for(let j=0;j<4;j++) {
      const a=Math.PI/2*j,x1=Math.cos(a),y1=Math.sin(a)
      ctx.beginPath();ctx.moveTo(x+x1*11,y+y1*11);ctx.lineTo(x+x1*17,y+y1*17);ctx.stroke()
    }
  }
  function city(p,star=false) {
    const {x,y}=toScreen(p.at), r=p.rank===1?5:3
    const size=star?15:p.rank===1?14:p.rank===2?12.5:12
    const font='600 '+size+'px '+sans
    ctx.font=font
    const w=ctx.measureText(p.name).width/2,h=size*.66
    let q
    if(!star&&boxes.some(b=>Math.abs(b[0]-x)<r+b[2]&&Math.abs(b[1]-y)<r+b[3]))return
    const offset=w+(star?21:r+5)
    for(const [a,b] of [[x+offset,y],[x-offset,y],[x,y-20],[x,y+20]]) if(fit(a,b,w+3,h+2,star)){
      q=[a,b];break
    }
    if(!q)return
    boxes.push([x,y,7,7])
    if(star)marker(p.at)
    else {
      if(p.rank===1){
        ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4)
        ctx.fillStyle='#392719';ctx.fillRect(-5,-5,10,10)
        ctx.strokeStyle='#ffe7b5';ctx.lineWidth=1.3;ctx.strokeRect(-5,-5,10,10);ctx.restore()
      }
      dot(x,y,r-0.6,'#fff4ce','#493627',1.5)
    }
    caption(p.name,q[0],q[1],font,star?'#ffedaa':'#fff7e3','#2e261fcf',star?4:3.3)
    hits.push({type:'city',data:p,x:q[0],y:q[1],w:w+3,h:h+3})
    hits.push({type:'city',data:p,x,y,w:8,h:8})
  }
  function symbol(t,hot) {
    const {x,y}=toScreen(t.at)
    if(!fit(x,y,14,14,hot))return
    dot(x,y,12,hot?'#c96032':'#19393c','#ffe8ad',1.8)
    dot(x,y,8.6,null,'#eacd80',1)
    ctx.fillStyle='#fff2cc';ctx.font='bold 11px '+sans;ctx.fillText(t.category[0],x,y+.25)
    hits.push({type:'tech',data:t,x,y,w:13,h:13})
    const width=ctx.measureText(t.name).width/2+6
    if((hot||map.getZoom()>3.1)&&fit(x,y-24,width,10))
      caption(t.name,x,y-24,'600 13px '+sans,'#fff2cd','#1b2728ed',4)
  }
  function draw() {
    if(!s.snap)return
    const z=map.getZoom(),px=512*2**z/360, dpr=Math.min(2,devicePixelRatio||1)
    W=canvas.clientWidth;H=canvas.clientHeight
    if(canvas.width!==Math.round(W*dpr)||canvas.height!==Math.round(H*dpr)){
      canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr)
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H)
    cx=map.getCenter().lng; hits=[];boxes=[]
    for(const el of document.querySelectorAll('header, footer, aside:not([hidden]), #compareBar:not([hidden]), #restore:not([hidden]), #compass, .rail, #credit, #measure')){
      const {x,y,width:w,height:h}=el.getBoundingClientRect()
      boxes.push([x+w/2,y+h/2,w/2+4,h/2+3])
    }
    ctx.textAlign='center';ctx.textBaseline='middle'
    const techMode=s.mode==='tech'
    const activeCity=s.city&&containsYear(s.city,s.year)&&s.opts.cities
    if(s.opts.tech||techMode){
      if(s.tech)symbol(s.tech,true)
      for(let i=tech.length-1;i>=0;i--) if(tech[i].year<=s.year&&s.tech!==tech[i]&&(!techMode||s.category==='全部'||s.category===tech[i].category))symbol(tech[i],false)
    }
    if(activeCity&&!techMode)city(s.city,true)
    if(!activeCity&&!s.tech&&s.mode!=='grid')marker(s.point)
    if(s.opts.regions&&s.mode!=='terrain'&&s.mode!=='grid'){
      const used=new Set()
      for(const item of s.snap.labels) {
        const {label,area,center}=item
        if(used.has(label))continue
        const {x,y}=toScreen(center)
        if(y<15||y>H-12||x<0||x>W)continue
        const length=label.length, extent=Math.sqrt(area)*px
        if(extent<Math.max(32,length*9)||length>14&&z<5.7)continue
        const size=clamp(Math.sqrt(extent)*1.55,14,techMode?20:34)
        const font='900 '+size+'px '+fontSerif
        ctx.font=font
        const spacing=length<=4?Math.min(size*.5,extent*.035):1
        ctx.letterSpacing=spacing+'px'
        const h=ctx.measureText(label).width/2
        const nudge=Math.min(extent*.2,size*2)
        const dx=[0,nudge,-nudge].find(d=>fit(x+d,y,h+6,size*.7))
        if(dx!==undefined){
          used.add(label)
          ctx.save()
          ctx.shadowColor='#22140877';ctx.shadowOffsetY=2;ctx.shadowBlur=4
          caption(label,x+dx+spacing*.5,y,font,'#fff2cb','#3a271fba',Math.max(2.3,size*.1))
          ctx.restore()
        }
        ctx.letterSpacing='0px'
      }
    }
    if(s.opts.district&&s.east&&s.mode==='country'&&z>=4.8){
      for(const {label,center,area} of s.snap.districtLabels){
        if(Math.sqrt(area)*px<label.length*13)continue
        const {x,y}=toScreen(center)
        ctx.letterSpacing='2px'
        const font='bold '+clamp(12+(z-4.8)*1.2,12,17)+'px '+fontSerif
        ctx.font=font
        if(fit(x,y,ctx.measureText(label).width/2+4,10))caption(label,x,y,font,'#402b1e','#fff0c596',3)
        ctx.letterSpacing='0px'
      }
    }
    if(s.opts.cities){
      const rank=z<2.65?0:z<3.3?1:z<4.65?2:3
      for(let i=1;i<=rank;i++)for(const p of places) {
        if(p.rank!==i||!containsYear(p,s.year)||techMode&&z<5.1||activeCity&&distance(p.at,s.city.at)<1.2)continue
        city(p)
      }
    }
    if(s.opts.sea)for(const [name,lon,lat,zm=2.8,dry] of seas){
      if(z<zm||dry&&s.mode!=='terrain'&&z<4.4)continue
      const {x,y}=toScreen([lon,lat])
      if(fit(x,y,10*name.length,12)){
        ctx.letterSpacing='3px'
        caption(name,x,y,'bold 15px '+fontSerif,dry?'#f0deb3dd':'#d8eceadb',dry?'#564834aa':'#18374666',2)
        ctx.letterSpacing='0px'
      }
    }
  }
  return {draw,pick:({x,y})=>hits.find(h=>Math.abs(h.x-x)<=h.w&&Math.abs(h.y-y)<=h.h)}
}
