// The entrance. Everything goes through ctx, which takes it all back when the
// player turns the mod off. See docs/模组指南.md.
import {fresh,day,sell} from './sim.mjs'

export default function start(ctx){
  const state=ctx.save.open({version:1,fresh})
  const panel=ctx.ui.panel({title:'茶场',draw(el){
    el.innerHTML=`<p>第 ${state.days} 日　存茶 ${state.tea} 驮　现钱 ${state.cash} 贯</p><button data-tea="sell">卖出 10 驮</button> <button data-tea="run">让时间走</button>`
  }})
  ctx.clock.daily(()=>{day(state);panel.redraw()})
  let running=false
  ctx.on(document,'click',e=>{
    const what=e.target.closest('[data-tea]')?.dataset.tea
    if(what==='sell'){ctx.ui.note(sell(state).text);ctx.save.write();panel.redraw()}
    // One day of the game each second.
    if(what==='run'){running=!running;ctx.clock.play(running?1440:0)}
  })
  ctx.map.marker({at:[107.55,34.47],text:'茶场',years:ctx.manifest.years,open:'main'})
}
