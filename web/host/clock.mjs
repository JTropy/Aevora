// The public clock. It counts minutes and calls whoever has signed up, always
// in the same order. No DOM and no real time, so that rules can be tested.
export const WATCH=120,DAY=1440,YEAR=360*DAY,FIRST=1100
// Where a handler falls within a minute. The first group still sees the old
// time; the second is called once the minute has passed.
export const ORDER={before:-1,normal:50}

export function createClock(){
  let handlers=[],own=0,source=null,count=0
  const now=()=>source?source():own
  // `during` runs in the course of a minute, others when `every` minutes are full.
  function every(minutes,run,{order=ORDER.normal,during=false}={}){
    if(!(minutes>=1&&Number.isInteger(minutes)))throw Error('时钟间隔须为正整数分钟')
    const h={minutes,run,order,during,n:count++}
    // A new list each time: one that is being gone through stays as it was.
    handlers=[...handlers,h].sort((a,b)=>b.during-a.during||a.order-b.order||a.n-b.n)
    return ()=>{h.gone=true;handlers=handlers.filter(v=>v!==h)}
  }
  function minute(led=''){
    const t=now()+1
    own=t
    for(const h of handlers)if(!h.gone&&(h.during||t%h.minutes===0))h.run(h.during?t-1:t,led)
    return t
  }
  return {now,every,minute,
    // `stop` may end the run early, after any whole minute.
    advance(minutes,led,stop){for(let i=0;i<minutes;i++){minute(led);if(stop?.())return i+1}return minutes},
    // A game whose save already tells the time stays the one to tell it.
    keep(read){const last=source;source=read;own=read();return ()=>{if(source===read){own=read();source=last}}},
    set(t){own=t},
    get size(){return handlers.length}}
}
// Twelve months of thirty days, as the city counts them.
export function dateOf(t){
  const d=Math.floor(t/DAY)
  return {year:FIRST+Math.floor(d/360),month:Math.floor(d%360/30)+1,day:d%30+1,hour:Math.floor(t%DAY/60),minute:t%60}
}
