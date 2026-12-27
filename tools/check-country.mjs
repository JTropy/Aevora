// Villages, the river and raiders along the road, played on the atlas in a
// disposable offline Google Chrome profile. Name parts to run only those:
// village river raid valley shire home house far phone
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
    snap:async id=>{await t.wait(300);await page.screenshot({path:'.work/country-'+id+'.jpg',type:'jpeg',quality:92})},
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
  }catch(e){failed=true;console.log('失败',name,e.stack.split('\n').slice(0,6).join('\n'),errors.slice(0,3));await page.screenshot({path:'.work/country-fail-'+name+'.jpg',type:'jpeg'}).catch(()=>{})}
  await context.close()
}
// Put the camera over a place and wait until the ground is there.
const over=async(t,id,zoom,bearing=0,pitch=56)=>{await t.page.evaluate(([id,zoom,bearing,pitch])=>{const {map,supply,degrees}=aevoraLand,p=typeof id==='number'?supply.place(id):degrees(...(q=>[q.x,q.y])(supply.country.placeOf(id)));map.jumpTo({center:p,zoom,bearing,pitch})},[id,zoom,bearing,pitch]);await t.settle()}
const land=t=>t.page.evaluate(()=>JSON.parse(JSON.stringify(aevoraLand.supply.state().city.pass)))
const parts=[
  // Pick a village on the ground, take its grain, station men, stand beside it.
  ()=>part('village',async t=>{
    await over(t,'v36',15.6);await t.page.locator('#trains [data-spot="pick:v36"]').click();const card=t.page.locator('#hamlet');await card.waitFor()
    assert.match(await card.innerText(),/巨家沟[\s\S]*11 户/);await t.snap('card')
    await card.locator('[data-spot="levy:.5"]').click();await card.locator('[data-spot="station:100"]').click()
    let p=await land(t);assert.equal(p.trains.length,2);assert.equal(p.trains[0].n,22);assert.equal(p.trains[1].to,'v36')
    await t.page.reload();await t.ready();p=await land(t);assert.equal(p.trains.length,2);assert.ok(p.v===undefined&&p.land.v.v36.g===22)
    await t.put("const v=w.city.pass.land.v.v36;v.n=100;w.city.pass.trains.length=0;w.city.tick+=4-w.city.tick%12+12")
    await over(t,'v36',16);await t.page.locator('#trains [data-spot="pick:v36"]').click();await card.locator('[data-spot=stay]').click();await t.page.locator('#road').waitFor();await t.wait(3000);await t.settle();await t.wait(1200);await t.snap('stay')
    const clock=()=>t.page.evaluate(()=>{const c=aevoraLand.supply.state().city;return c.tick*120+c.pass.min}),was=await clock();await t.page.locator('#road [data-ride="3"]').click();await t.wait(2500);assert.ok(await clock()>was+1,'村边时间没有走')
    await t.page.locator('#road [data-ride=leave]').click()
    await card.locator('[data-spot=scorch]').click();assert.match(await card.innerText(),/确定烧毁/);assert.ok(!(await land(t)).land.v.v36.b.length)
    await card.locator('[data-spot=scorch]').click();assert.equal((await land(t)).land.v.v36.b.length,11);await card.locator('[data-spot=close]').click();assert.equal(await card.isVisible(),false)
  }),
  // The ferry, then a bridge of boats in its place.
  ()=>part('river',async t=>{
    await over(t,41951,16.6,100);await t.page.evaluate(()=>{const s=aevoraLand.supply.state();s.city.pass.trains.push({id:70,kind:'grain',n:90,cost:0,at:41990,dir:1,escort:50});aevoraLand.supply.after('order')});await t.wait(500);await t.snap('ferry')
    await t.page.locator('#trains [data-spot="pick:river"]').click();await t.page.locator('#hamlet [data-spot=span]').click();assert.ok((await land(t)).land.bridge>1)
    await t.page.evaluate(()=>{const w=aevoraLand.supply.state();w.city.pass.land.bridge=1;aevoraLand.supply.after('order')});await t.settle();await t.snap('bridge');assert.match(await t.page.locator('#hamlet').innerText(),/浮桥已成/)
  }),
  // Raiders burn a village by night, house by house.
  ()=>part('raid',async t=>{
    await t.page.evaluate(()=>{const w=aevoraLand.supply.state(),C=aevoraLand.supply.country,p=C.placeOf('v37');w.city.tick+=11-w.city.tick%12;w.city.pass.min=0;w.city.pass.land.bands.push({id:9,n:120,at:p.s,mode:'burn',goal:'v37',s:p.s,state:'go',until:0});aevoraLand.supply.after('order');aevoraLand.supply.stay('v37')})
    await t.page.locator('#road').waitFor();await t.wait(3000);await t.settle();await t.page.locator('#road [data-ride="4"]').click()
    await t.page.waitForFunction(()=>aevoraLand.supply.state().city.pass.land.v.v37?.b.length>=3);await t.page.locator('#road [data-ride="1"]').click();await t.wait(1500);await t.snap('raid')
    const n=await t.page.evaluate(()=>aevoraLand.status().made.ruin);assert.ok(n>=3,'没有画出烧毁的房屋 '+n)
    await t.page.locator('#road [data-ride="4"]').click();await t.page.waitForFunction(()=>!aevoraLand.supply.state().city.pass.land.bands.some(b=>b.state==='burn'));await t.wait(500);await t.snap('after')
  }),
  // Cliffs and narrows, and how fast the busiest view of them is drawn.
  ()=>part('valley',async t=>{
    await over(t,51300,17.2,240,60);await t.snap('cliff');await over(t,50200,15.6,200,60);await t.snap('valley')
    assert.ok(await t.page.locator('#trains .narrow').count()>0);const crags=await t.page.evaluate(()=>aevoraLand.status().made.rock);assert.ok(crags>300,'落石 '+crags)
    const fps=await t.page.evaluate(async()=>{let n=0;const from=performance.now();while(performance.now()-from<4000){aevoraLand.map.jumpTo({bearing:200+n*.1});await new Promise(r=>requestAnimationFrame(r));n++}return n/4});console.log('河谷转动帧率',fps.toFixed(1),'落石',crags);assert.ok(fps>(only.length===1?45:20))
  }),
  // A county opens its granary: the card, the party and its own road home.
  ()=>part('shire',async t=>{
    await t.page.locator('[data-tab=city]').first().click().catch(()=>{});await t.page.evaluate(()=>{const d=document.querySelector('.supply .shires');d.open=true});await t.wait(300)
    const row=t.page.locator('.supply .shires [data-spot="pick:c岐山县"]').first();assert.match(await row.innerText(),/岐山县[\s\S]*900 石[\s\S]*120 兵/);await row.click()
    const card=t.page.locator('#hamlet');await card.waitFor();assert.match(await card.innerText(),/县仓存粮 900 石/);await t.snap('shire')
    const was=await t.state();for(const k of ['levy:1','muster','assess'])await card.locator(`[data-spot="${k}"]`).click()
    let p=await land(t);assert.equal(p.trains.length,3);assert.ok(p.trains.every(c=>c.way==='c岐山县'&&c.dir===-1))
    await t.page.evaluate(()=>{const w=aevoraLand.supply.state();w.city.tick+=4-w.city.tick%12+12;aevoraLand.supply.after('order');for(let i=0;i<20;i++)aevoraLand.supply.cityTick();aevoraLand.supply.after('city');aevoraLand.supply.store()})
    const now=await t.state();assert.ok(now.guard>=was.guard+120,'县兵没有到');assert.ok(now.grain>was.grain+500,'县粮没有入仓 '+was.grain+' '+now.grain)
    await t.page.reload();await t.ready();assert.ok((await land(t)).land.v['c岐山县'].g<100)
  }),
  // Men lent by the counties go home by the road they came.
  ()=>part('home',async t=>{
    await t.page.evaluate(()=>{const s=aevoraLand.supply,w=s.state(),C=s.country;w.city.cash+=2000;for(const n of ['c岐山县','c汧阳县','c宝鸡县'])C.muster(w,n);w.city.pass.trains.length=0;w.city.guard+=360;w.city.tick+=4-w.city.tick%12+12;s.after('order');s.store()})
    await t.page.reload();await t.ready();await t.page.evaluate(()=>{document.querySelector('.supply .shires').open=true});await t.wait(300)
    const all=t.page.locator('.manage .supply .sendoff').first();assert.match(await all.innerText(),/还乡　360 人/);assert.match(await t.page.locator('.manage .supply .shires summary').first().innerText(),/听用 360 人/)
    await t.page.locator('.supply .shires [data-spot="pick:c岐山县"]').first().click();const card=t.page.locator('#hamlet');await card.waitFor();assert.match(await card.innerText(),/120 人在凤翔听用/);await t.snap('home')
    const guard=(await t.state()).guard;await card.locator('[data-spot^="dismiss:"]').click();await t.wait(300)
    let p=await land(t);assert.equal(p.trains.length,1);assert.ok(p.trains[0].back&&p.trains[0].way==='c岐山县');assert.equal((await t.state()).guard,guard-120);assert.equal(await card.locator('[data-spot^="dismiss:"]').count(),0)
    await all.click();await t.wait(300);assert.equal((await land(t)).trains.length,3);assert.ok(await all.isHidden())
    assert.match(await t.page.locator('.manage .supply .way').first().innerText(),/还乡兵 120 人[\s\S]*还岐山县/)
    await t.page.evaluate(()=>{const s=aevoraLand.supply,c=s.state().city.pass.trains[0];c.at+=6000;s.after('order');s.store()})
    await t.page.reload();await t.ready();await t.page.locator('.manage .supply .way button').first().click();await t.page.locator('#road').waitFor();await t.wait(3500);await t.settle()
    const at=()=>t.page.evaluate(()=>aevoraLand.supply.state().city.pass.trains[0].at),was=await at();assert.match(await t.page.locator('#road .way').innerText(),/后到家/);await t.page.locator('#road [data-ride="3"]').click();await t.wait(2000);assert.ok(await at()>was+20,'还乡的兵没有走远');await t.page.locator('#road [data-ride="1"]').click();await t.wait(900);await t.snap('homeward')
  }),
  // Any farmhouse can be picked and its roof taken off.
  ()=>part('house',async t=>{
    const pick=await t.page.evaluate(()=>{const {map,supply,degrees}=aevoraLand,C=supply.country,v=C.VILLAGES.find(v=>v.of==='扶风县'&&C.houses(v.id).some(h=>h.style==='court')),k=C.houses(v.id).findIndex(h=>h.style==='court'),h=C.houses(v.id)[k];map.jumpTo({center:degrees(h.x,h.y),zoom:19.4,pitch:50,bearing:0});return {id:v.id,k}})
    await t.settle();const box=await t.page.locator('canvas.maplibregl-canvas').boundingBox();await t.page.mouse.click(box.x+box.width/2,box.y+box.height/2)
    const card=t.page.locator('#hamlet');await card.waitFor();assert.match(await card.innerText(),/的合院，\d+ 口人/);assert.equal(await t.page.evaluate(()=>aevoraLand.status().made.courtOpen),0)
    await card.locator('[data-spot=roof]').click();await t.wait(2600);await t.settle();assert.equal(await t.page.evaluate(()=>aevoraLand.status().made.courtOpen),1);await t.snap('house')
    await card.locator('[data-spot=roof]').click();await t.wait(500);assert.equal(await t.page.evaluate(()=>aevoraLand.status().made.courtOpen),0)
    await card.locator('[data-spot^="pick:"]').click();assert.match(await card.innerText(),/归扶风县/)
  }),
  // A party far from the road to the pass, seen from beside it; and the rate of a full view.
  ()=>part('far',async t=>{
    await t.page.evaluate(()=>{const s=aevoraLand.supply,w=s.state(),C=s.country;w.city.tick+=4-w.city.tick%12+12;C.levy(w,'c扶风县',.5);const c=w.city.pass.trains.at(-1);c.at-=5000;s.after('order')})
    await t.page.waitForTimeout(400);await over(t,'c扶风县',13);await t.page.locator('#trains [data-supply^=see]').first().click({timeout:9000}).catch(async()=>{const at=await t.page.evaluate(()=>{const s=aevoraLand.supply,c=s.state().city.pass.trains.at(-1),q=s.country.wayOf(c.way).at(c.at).at;aevoraLand.map.jumpTo({center:aevoraLand.degrees(...q),zoom:14});return q});await t.settle();await t.page.locator('#trains [data-supply^=see]').first().click()})
    await t.page.locator('#road').waitFor();await t.wait(3200);await t.settle();const at=()=>t.page.evaluate(()=>aevoraLand.supply.state().city.pass.trains.at(-1).at),was=await at()
    assert.match(await t.page.locator('#road .way').innerText(),/离凤翔 \d+ 公里/);await t.page.locator('#road [data-ride="3"]').click();await t.wait(2500);assert.ok(await at()<was-20,'粮队没有走');await t.page.locator('#road [data-ride="1"]').click();await t.wait(900);await t.snap('far')
    await t.page.locator('#road [data-ride=leave]').click();await over(t,'c武功县',14.2,0,50)
    const fps=await t.page.evaluate(async()=>{let n=0;const from=performance.now();while(performance.now()-from<4000){aevoraLand.map.jumpTo({bearing:n*.1});await new Promise(r=>requestAnimationFrame(r));n++}return n/4});console.log('平原村落转动帧率',fps.toFixed(1));assert.ok(fps>(only.length===1?45:20));await t.snap('plain')
  }),
  ()=>part('phone',async t=>{
    await t.page.evaluate(()=>{aevoraLand.supply.choose('v36')});await over(t,'v36',15.4);const box=await t.page.locator('#hamlet').boundingBox();await t.snap('phone');assert.ok(box&&box.x>=0&&box.x+box.width<=390&&box.y>200&&box.y+box.height<=744,JSON.stringify(box))
  },{viewport:{width:390,height:844}}),
]
const queue=[...parts]
await Promise.all([0,1].map(async()=>{while(queue.length)await queue.shift()()}))
await browser.close()
process.exitCode=failed?1:0
