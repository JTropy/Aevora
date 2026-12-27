import {createCityLayer} from './view.mjs'
export default function start(ctx){
  const city=createCityLayer(ctx,ctx.map.place('凤翔府'))
  // The live city: get() and link(), see view.mjs.
  ctx.services.offer({link:city.link,enter:city.enter,near:city.near})
}
