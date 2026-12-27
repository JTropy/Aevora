// The rules, free of page and drawing so that they can be tested. All chance
// comes from a seed: the same seed and the same orders give the same game.
import {stream} from '../../web/kit/random.mjs'

export const PRICE=30
export const fresh=()=>({seed:7,days:0,tea:0,cash:100})

// One day at the garden. The harvest is invented.
export function day(s){
  s.days++
  s.tea+=1+Math.floor(stream(s.seed*1000+s.days)()*3)
}
export function sell(s){
  if(s.tea<10)return {ok:false,text:'不足 10 驮'}
  s.tea-=10;s.cash+=PRICE
  return {ok:true,text:`卖茶 10 驮，得 ${PRICE} 贯`}
}
