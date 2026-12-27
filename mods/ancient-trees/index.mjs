import {createAncients,ANCIENTS,bestYear} from './view.mjs'
import css from './style.mjs'
export default function start(ctx){
  ctx.ui.style(css)
  const trees=createAncients(ctx)
  ctx.map.changed(trees.refresh)
  ctx.map.tour({title:'名木',items:ANCIENTS.map(t=>({...t,about:t.place.split('，')[0]})),
    async go(t){await ctx.map.jump({at:t.at,year:bestYear(t,ctx.map.year()),zoom:t.tall>40?17:18.2});trees.pick(t.id)}})
  trees.refresh()
}
