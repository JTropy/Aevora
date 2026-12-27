// The road between Fengxiang and the pass, played on the atlas in a disposable
// offline Google Chrome profile. Name parts to run only those: send road war lost phone
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

await mkdir('.work',{recursive:true})
const url=new URL('../Aevora.html',import.meta.url).href,only=process.argv.slice(2)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=metal','--enable-gpu']})
let failed=false
async function part(name,run,{viewport={width:1440,height:900},hash='#fengxiang'}={}){
  if(only.length&&!only.includes(name))return
  const context=await browser.newContext({viewport,offline:true}),page=await context.newPage(),errors=[],network=[],begun=Date.now()
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text().slice(0,400))})
  page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())})
  page.setDefaultTimeout(25000)
  const t={page,wait:ms=>page.waitForTimeout(ms),
    snap:async id=>{await t.wait(300);await page.screenshot({path:'.work/supply-'+id+'.jpg',type:'jpeg',quality:92})},
    supply:(key)=>page.locator(`.manage .supply [data-supply="${key}"]`).first().click(),
    pace:(where,v)=>page.locator(`#${where} [data-do=pace][data-value="${v}"]`).click(),
    // The live state of both places, in brief.
    state:()=>page.evaluate(()=>{const {city,battle}=aevoraLand.supply.state();return {tick:city.tick,min:city.pass.min,guard:city.guard,cash:city.cash,south:city.roads.s,grain:city.lots.reduce((n,l)=>n+(l.k==='granary'?l.g:0),0),pass:JSON.parse(JSON.stringify(city.pass)),b:{tick:battle.tick-(battle.part?1:0),food:battle.food.d,units:battle.units.length,over:battle.over,begun:!!battle.begun,linked:battle.linked,auto:!!battle.auto}}}),
    async settle(){await t.wait(400);await page.waitForFunction(()=>aevoraLand.status().waiting===0,null,{timeout:60000});await t.wait(400)},
    async ready(){await page.locator('#atlas[data-ready=true]').waitFor();await page.locator(hash==='#sanguan'?'#pass':'#city').waitFor();if(hash==='#fengxiang')await t.pace('city',0);await t.settle()},
    // Change the running world, then come back to it through the ordinary saves.
    async put(change){await page.evaluate(f=>{const w=aevoraLand.supply.state();new Function('w',f)(w);aevoraLand.supply.store()},change);await page.reload();await t.ready()}}
  try{
    await page.goto(url+hash);await t.ready();await run(t)
    assert.deepEqual(network,[]);assert.deepEqual(errors,[])
    console.log('通过',name,((Date.now()-begun)/1000).toFixed(0)+' 秒')
  }catch(e){failed=true;console.log('失败',name,e.stack.split('\n').slice(0,6).join('\n'),errors.slice(0,3));await page.screenshot({path:'.work/supply-fail-'+name+'.jpg',type:'jpeg'}).catch(()=>{})}
  await context.close()
}
const parts=[
  // Goods leave the granary, are seen by the gate, and survive a reload.
  ()=>part('send',async t=>{
    const a=await t.state();await t.supply('grain:300');await t.supply('men:400')
    const b=await t.state();assert.ok(Math.abs(a.grain-b.grain-300)<1e-6);assert.equal(b.guard,a.guard-400);assert.equal(b.pass.trains.length,2);assert.ok(b.cash<a.cash)
    await t.snap('panel');await t.page.reload();await t.ready();const c=await t.state();assert.equal(c.pass.trains.length,2);assert.equal(c.guard,b.guard)
    await t.pace('city',1);await t.page.waitForFunction(()=>!aevoraLand.supply.state().city.pass.trains.length);await t.pace('city',0)
    const d=await t.state();assert.equal(d.b.units,22);assert.ok(d.b.food>b.b.food+14000);assert.equal(d.b.begun,false)
    await t.supply('go:war');await t.page.locator('#pass').waitFor();await t.wait(2800);await t.settle();await t.snap('arrived')
    assert.equal(await t.page.locator('#passTags .flag[data-unit="21"]').count(),1)
  }),
  // Ride with the carts across the plain. The clock runs from the roadside.
  ()=>part('road',async t=>{
    await t.supply('grain:300');await t.supply('men:200')
    await t.put("w.city.pass.trains[0].at=9000;w.city.pass.trains[1].at=9400;w.city.tick+=5-w.city.tick%12;w.city.pass.min=0")
    await t.supply('see:1');await t.page.locator('#road').waitFor();await t.wait(3200);await t.settle()
    // In real time a cart covers less than a metre each second.
    const at=()=>t.page.evaluate(()=>{const c=aevoraLand.map.getCenter();return [c.lng*Math.cos(34.4*Math.PI/180)*111195,c.lat*111195,performance.now()/1000]}),speed=async()=>{const a=await at();await t.wait(3000);const b=await at();return Math.hypot(b[0]-a[0],b[1]-a[1])/(b[2]-a[2])}
    const v=await speed();console.log('粮车实时',v.toFixed(2),'米/秒');assert.ok(v>.5&&v<.95,'粮车速度 '+v)
    await t.page.locator('#road [data-ride="2"]').click();await t.wait(300);const ten=await speed();assert.ok(ten>5&&ten<9.5,'十倍速 '+ten);await t.page.locator('#road [data-ride="1"]').click();await t.wait(600);await t.snap('ride')
    const seen=await t.page.evaluate(()=>{const b=document.querySelector('#trains .on').getBoundingClientRect();return [b.x+b.width/2,b.bottom]});assert.ok(Math.abs(seen[0]-720)<120&&Math.abs(seen[1]-430)<150,'镜头没有跟上 '+seen)
    const fps=await t.page.evaluate(async()=>{let n=0;const from=performance.now();while(performance.now()-from<3000){await new Promise(r=>requestAnimationFrame(r));n++}return n/3});console.log('随队帧率',fps.toFixed(1));assert.ok(fps>(only.length===1?52:30))
    await t.page.keyboard.press('Space');assert.equal(await speed(),0,'空格没有暂停')
    await t.page.mouse.move(720,500);for(let i=0;i<8;i++){await t.page.mouse.wheel(0,-120);await t.wait(40)}await t.settle();await t.snap('close')
    await t.page.locator('#road [data-ride=leave]').click();assert.equal(await t.page.locator('#road').isVisible(),false)
    await t.page.evaluate(()=>aevoraLand.map.jumpTo({center:[107.2,34.4],zoom:10.3,pitch:0,bearing:0}));await t.settle();await t.snap('route')
    assert.equal(await t.page.locator('#trains [data-supply^=see]:visible').count(),2)
    // A flag on the wide map leads down to its party.
    await t.page.locator('#trains [data-supply^=see]').first().click();await t.page.locator('#road').waitFor()
  }),
  // The fight goes on while the player is in the city, under a deputy.
  ()=>part('war',async t=>{
    // A third of the enemy: one battle in four is otherwise lost on the first day, and its clock stops.
    await t.put("w.city.pass.due=w.city.tick+15;w.battle.units.forEach(u=>{if(u.side==='a')u.men*=.3})");await t.pace('city',3)
    await t.page.waitForFunction(()=>aevoraLand.supply.fighting());await t.pace('city',0)
    let s=await t.state();assert.ok(s.b.auto||s.b.tick===360);assert.ok(s.pass.trains.length>=1,'每日粮队没有出发')
    await t.supply('men:400');await t.snap('alarm')
    await t.pace('city',2);await t.page.waitForFunction(()=>aevoraLand.supply.state().battle.tick>1200);await t.pace('city',0)
    s=await t.state();assert.equal((s.tick%12)*120+s.min,s.b.tick%1440)
    await t.supply('go:war');await t.page.locator('#pass').waitFor();await t.wait(2800);await t.settle()
    const was=(await t.state()).b.tick;for(let i=0;i<12&&(await t.state()).b.tick<=was+60;i++){await t.pace('pass',4);await t.wait(1000)}assert.ok((await t.state()).b.tick>was+60,'关上的时间没有走'); // bad news slows the clock
    await t.pace('pass',0)
    s=await t.state();assert.equal(s.b.auto,false);assert.equal((s.tick%12)*120+s.min,s.b.tick%1440);await t.snap('pass')
  }),
  // Losing the pass shuts the south road and sends the living home.
  ()=>part('lost',async t=>{
    await t.pace('pass',4);await t.page.waitForFunction(()=>aevoraLand.war.battle().tick>365)
    await t.page.evaluate(()=>{const b=aevoraLand.war.battle();b.units.forEach(u=>{if(u.side==='d'){u.men=u.full*.1}});b.units[0].city=true;b.units[1].city=true;b.units[1].men=399;b.units[1].state='rout';b.units[1].morale=0})
    await t.page.locator('#pass .end').waitFor();await t.snap('lost')
    const s=await t.state();assert.equal(s.b.over.winner,'a');assert.equal(s.south,false);assert.ok(s.pass.trains.some(c=>c.kind==='men'&&c.dir<0&&c.n===239),JSON.stringify(s.pass.trains))
    await t.page.locator('#pass [data-do=again]').click();const n=await t.state();assert.equal(n.south,true);assert.equal(n.b.over,null);assert.equal(n.b.tick,360)
    // The other side is a drill of its own and leaves the city alone.
    await t.page.locator('.manage.passUi [data-do=side][data-value=a]').click();const d=await t.state();assert.equal(d.b.linked,false)
    await t.pace('pass',4);await t.page.waitForFunction(()=>aevoraLand.war.battle().tick>560);await t.pace('pass',0);assert.equal((await t.state()).tick,d.tick)
  },{hash:'#sanguan'}),
  ()=>part('phone',async t=>{
    await t.page.evaluate(()=>{const w=aevoraLand.supply.state();w.city.pass.trains.push({id:77,kind:'grain',n:100,cost:15,at:25000,dir:1})})
    await t.page.locator('#restore').click();await t.page.locator('.manage .supply').scrollIntoViewIfNeeded();await t.snap('phone-panel')
    await t.supply('see:77').catch(async()=>{await t.supply('daily:100');await t.supply('see:77')});await t.page.locator('#road').waitFor();await t.wait(3000);await t.settle();await t.snap('phone')
    const box=await t.page.locator('#road .strip').boundingBox();assert.ok(box.x>=0&&box.x+box.width<=390&&box.width>330&&box.height<130,JSON.stringify(box))
  },{viewport:{width:390,height:844}}),
]
const queue=[...parts]
await Promise.all([0,1].map(async()=>{while(queue.length)await queue.shift()()}))
await browser.close()
process.exitCode=failed?1:0
