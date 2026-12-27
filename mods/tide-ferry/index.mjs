// The entrance: two signs, one card and a jump. See docs/模组指南.md.
import {fresh,wait,sail,tideOf,moonDay,dayName,phase,water,VERDICT,WATCHES,LENGTH,GOAL,HALF,FULL} from './sim.mjs'
import css from './style.mjs'

const NORTH=[120.175,30.225],SOUTH=[120.215,30.187],MIDST=[120.205,30.2]
export default function start(ctx){
  const s=ctx.save.open({version:1,fresh}),years=ctx.manifest.years
  ctx.ui.style(css)
  const panel=ctx.ui.panel({title:'浙江渡',draw(el){
    const day=moonDay(s),t=tideOf(day),now=phase(day,s.watch)
    const strip=[...WATCHES].map((w,i)=>i<3||i>9?'':`<span class="p${phase(day,i)}${i===s.watch?' now':''}" title="${w}时　${water(phase(day,i))}">${w}</span>`).join('')
    el.innerHTML=s.over?`<p><b>一旬已满。</b>${VERDICT[s.over]}</p><p>渡过 ${s.carried} 人　溺亡 ${s.lost}　散去 ${s.left}　现钱 ${s.cash} 贯</p><button data-ferry="again">再管一旬</button>`
      :`<p><b>${dayName(day)}　${WATCHES[s.watch]}时</b>　第 ${s.day+1} / ${LENGTH} 日</p>
      <p>潮候图　今日「${t.name}」，${t.watches.map(w=>WATCHES[w]+'时').join('、')}潮到</p>
      <div class="tideStrip">${strip}</div><p>江面　<b>${water(now)}</b></p>
      <p>等船 ${s.waiting} 人　已渡 ${s.carried} / ${GOAL}　溺亡 ${s.lost}<br>现钱 ${s.cash} 贯</p>
      <div class="acts"><button data-ferry="half" ${s.waiting<HALF?'disabled':''}>半载开船<small>${HALF} 人，吃水浅</small></button><button data-ferry="full" ${s.waiting<FULL?'disabled':''}>满载开船<small>${FULL} 人，险</small></button></div>
      <button class="wide" data-ferry="wait">等一个时辰</button>
      <p class="tideLog">${s.log.slice(-3).reverse().join('<br>')}</p>`
  }})
  ctx.on(document,'click',e=>{
    const what=e.target.closest('[data-ferry]')?.dataset.ferry
    if(!what)return
    if(what==='again')Object.assign(s,fresh(s.seed+1))
    else{const r=what==='wait'?wait(s):sail(s,what==='full'?FULL:HALF);if(what!=='wait'||!r.ok)ctx.ui.note(r.text)}
    ctx.save.write();panel.redraw()
  })
  ctx.map.marker({at:NORTH,text:'浙江渡',years,open:'main',minZoom:8})
  ctx.map.marker({at:SOUTH,text:'西兴渡',years,open:'main',minZoom:10})
  ctx.map.tour({title:'渡口',items:[{name:'浙江渡',about:'杭州候潮门外'}],async go(){
    const y=ctx.map.year();await ctx.map.jump({at:MIDST,year:y>=years[0]&&y<=years[1]?y:1100,zoom:12.2});panel.show()
  }})
  ctx.map.changed(()=>{if(!ctx.map.shown())panel.hide()})
}
