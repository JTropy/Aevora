import {createPassLayer} from './view.mjs'
export default function start(ctx){
  const war=createPassLayer(ctx,ctx.map.place('大散关'))
  ctx.services.offer({link:war.link,enter:war.enter,near:war.near,lnglat:war.lnglat})
  ctx.expose('war',war)
}
