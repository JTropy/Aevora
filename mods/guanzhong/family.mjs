// Who lives in a farmhouse. Everything here is invented from the place of the
// house, so the same house always has the same people; stores follow the state
// of the village. No DOM or drawing.
import {hash} from '../../web/land/pattern.mjs'
import {HOME_NAME} from '../../web/land/homes.mjs'
import {placeOf,houses,stateOf} from './country.mjs'
const GIVEN=['大','二','三郎','四郎','五','六','七','八','九郎','十二','阿牛','铁柱','进','旺','顺','安','福','全','成','义'],NUM='零一二三四五六七八九十'
const weigh=h=>({hall:2.6,court:2.2,farm:1.2,shed:1.1,cave:.9,hut:.7})[h.style]??1
export function familyOf(w,id,k){
  const p=placeOf(id),list=houses(id),h=list[k],r=n=>hash(Math.round(h.x)+n*37,Math.round(h.y)-n*53),v=stateOf(w,id)
  const clan=/^[东西南北上下前后大小]?(.)/.exec(p.name)[1],name=(r(1)<.72?clan:'王李张刘赵杨'[Math.floor(r(2)*6)])+GIVEN[Math.floor(r(3)*GIVEN.length)]
  const old=Math.floor(r(4)*2.4),young=Math.floor(r(5)*4),grown=2+(r(6)<.3?1:0)+(weigh(h)>2?2:0),people=old+young+grown
  const share=weigh(h)/list.reduce((n,q)=>n+weigh(q),0),grain=v.g*share
  const beast=[r(7)<.3*weigh(h)?'牛一头':'',r(8)<.12*weigh(h)?'驴一头':'',r(9)<.55?`猪${NUM[1+Math.floor(r(10)*2)]}口`:'',r(11)<.7?'鸡几只':''].filter(Boolean)
  const work=weigh(h)>2?'有田数十亩，雇人耕种':r(12)<.6?'自有薄田':r(12)<.85?'佃种别家的田':'种地之外，农闲时给人赶车'
  return {name,style:HOME_NAME[h.style],people,old,young,grown,grain,beast,work,burnt:v.b.includes(k),at:h}
}
