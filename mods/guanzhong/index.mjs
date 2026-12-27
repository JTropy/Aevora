import {createSupply} from './view.mjs'
export default function start(ctx){
  const {services}=ctx
  ctx.expose('supply',createSupply(ctx,{city:services.get('fengxiang'),war:services.get('sanguan')}))
}
