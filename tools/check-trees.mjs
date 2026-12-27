// Trees on the atlas: kinds, seasons, felling, fire, named trees and the frame
// rate, played in a disposable offline Google Chrome. Name parts to run only
// those: seasons fell burn scorch axe elders world camp rate
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

await mkdir('.work',{recursive:true})
const url=new URL('../Aevora.html',import.meta.url).href,only=process.argv.slice(2)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=metal','--enable-gpu']})
let failed=false
async function part(name,run,hash='#fengxiang'){
  if(only.length&&!only.includes(name))return
  const context=await browser.newContext({viewport:{width:1440,height:900},offline:true}),page=await context.newPage(),errors=[],network=[],begun=Date.now()
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text().slice(0,400))})
  page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())})
  page.setDefaultTimeout(25000)
  const t={page,wait:ms=>page.waitForTimeout(ms),card:page.locator('#hamlet'),
    snap:async id=>{await t.wait(300);await page.screenshot({path:'.work/trees-'+id+'.jpg',type:'jpeg',quality:92})},
    async settle(){await t.wait(500);await page.waitForFunction(()=>aevoraLand.status().waiting===0,null,{timeout:40000});await t.wait(900)},
    made:()=>page.evaluate(()=>aevoraLand.status().made),
    season:s=>page.evaluate(s=>{const e=document.getElementById('season');e.value=s;e.dispatchEvent(new Event('change'))},s),
    async over(at,zoom,bearing=0,pitch=58){await page.evaluate(([at,zoom,bearing,pitch])=>{const {map,supply,degrees}=aevoraLand,C=supply.country,p=typeof at==='number'?supply.place(at):typeof at==='string'?degrees(...(q=>q.at??[q.x,q.y])(C.NARROWS.find(n=>n.id===at)??C.placeOf(at))):at;map.jumpTo({center:p,zoom,bearing,pitch})},[at,zoom,bearing,pitch]);await t.settle()},
    // Change the running world, then let everything take note.
    change:f=>page.evaluate(f=>{const w=aevoraLand.supply.state();new Function('w','C',f)(w,aevoraLand.supply.country);aevoraLand.supply.after('order')},f),
    run:n=>page.evaluate(n=>{const s=aevoraLand.supply;for(let i=0;i<n;i++)s.cityTick();s.after('city')},n),
    wood:id=>page.evaluate(id=>JSON.parse(JSON.stringify(aevoraLand.supply.state().city.pass.land.wood?.[id]??null)),id),
    async pick(id){await page.evaluate(id=>aevoraLand.supply.choose(id),id);await t.card.waitFor()},
    do:k=>t.card.locator(`[data-spot="${k}"]`).click()}
  try{
    await page.goto(url+hash);await page.locator('#atlas[data-ready=true]').waitFor()
    if(hash==='#fengxiang'){await page.locator('#city').waitFor();await page.locator('#city [data-do=pace][data-value="0"]').click()}
    await t.settle();await run(t)
    assert.deepEqual(network,[]);assert.deepEqual(errors,[])
    console.log('通过',name,((Date.now()-begun)/1000).toFixed(0)+' 秒')
  }catch(e){failed=true;console.log('失败',name,e.stack.split('\n').slice(0,6).join('\n'),errors.slice(0,3));await page.screenshot({path:'.work/trees-fail-'+name+'.jpg',type:'jpeg'}).catch(()=>{})}
  await context.close()
}
// A garrison beside the third narrow, by day, with nobody else about.
const GUARD="const p=C.PLACES.find(p=>!p.post&&C.watchOf(p)?.id==='n3');w.city.pass.trains.length=0;w.city.tick+=4-w.city.tick%12+12;C.join(w,p.id,200)"
const sum=(m,...k)=>k.reduce((n,k)=>n+(m[k]??0)+(m[k+'~']??0),0)
const parts=[
  ()=>part('seasons',async t=>{
    await t.over('v36',17.6,20);const seen={}
    for(const s of ['spring','summer','autumn','winter']){await t.season(s);await t.settle();seen[s]=await t.made();await t.snap(s)}
    assert.ok(sum(seen.summer,'oak')>800&&!sum(seen.summer,'bare'));assert.ok(sum(seen.winter,'bare')>800&&!sum(seen.winter,'oak'));assert.ok(sum(seen.winter,'pine')===sum(seen.summer,'pine'))
    assert.ok(seen.summer.oak>0&&seen.summer['oak~']>0,'近处和中处应各用一种树形')
  }),
  ()=>part('fell',async t=>{
    await t.over('n3',16.8,240);await t.pick('n3');assert.match(await t.card.innerText(),/尚存 100%[\s\S]*50 人以上才能动手/);assert.ok(await t.card.locator('[data-spot=fell]').isDisabled())
    await t.change(GUARD);await t.do('fell');assert.match(await t.card.innerText(),/正在伐木/);await t.settle();await t.snap('felling');await t.run(6)
    const v=await t.wood('n3');assert.ok(v.cut>0,JSON.stringify(v));await t.settle();assert.ok(sum(await t.made(),'stump')>30);await t.snap('felled')
    assert.ok(await t.page.evaluate(()=>aevoraLand.supply.state().city.log.some(l=>/滚木/.test(l.text))||aevoraLand.supply.state().city.pass.trains.some(c=>c.kind==='wood')),'没有木料上路')
    await t.page.evaluate(()=>aevoraLand.supply.store());await t.page.reload();await t.page.locator('#atlas[data-ready=true]').waitFor();assert.deepEqual((await t.wood('n3')).cut,v.cut)
  }),
  ()=>part('burn',async t=>{
    await t.over('n3',16.2,240);await t.change(GUARD+";w.city.pass.land.bands.push({id:77,n:120,at:C.NARROWS[2].s,mode:'lie',goal:'n3',s:C.NARROWS[2].s,state:'lie',until:1e9,since:0})")
    await t.pick('n3');await t.do('burn');assert.equal(await t.wood('n3'),null);await t.do('burn');assert.ok((await t.wood('n3')).take>.5)
    await t.page.evaluate(()=>{const s=aevoraLand.supply;for(let i=0;i<100;i++)s.tenth();s.after('road')});await t.settle();await t.snap('fire')
    await t.run(3);await t.settle();await t.snap('burnt');const v=await t.wood('n3');assert.ok(v.ash>.6&&!v.take);assert.ok(sum(await t.made(),'snag')>30);assert.match(await t.card.innerText(),/藏不住人/)
    assert.ok(await t.page.evaluate(()=>{const b=aevoraLand.supply.state().city.pass.land.bands.find(b=>b.id===77);return !b||b.state!=='lie'&&b.n<120}),'伏兵没有被逼出来')
  }),
  ()=>part('scorch',async t=>{
    await t.over('v36',17.6,20);const was=sum(await t.made(),'stump');await t.pick('v36');await t.do('scorch');await t.do('scorch');await t.settle();assert.ok(sum(await t.made(),'stump')>was+10);await t.snap('scorched')
  }),
  // One tree, picked with the pointer. It stays down after a reload.
  ()=>part('axe',async t=>{
    await t.over('v36',18.6,20,50);const q=await t.page.evaluate(()=>{const {cam,trees,project,frame}=aevoraLand;return trees(cam.ux,cam.uy,60/frame().metre).map(t=>[...project(t.x,t.y,t.tall*.5),t.x,t.y]).filter(q=>q[0]>500&&q[0]<1000&&q[1]>250&&q[1]<650)[0]}),box=await t.page.locator('canvas.maplibregl-canvas').boundingBox()
    await t.page.mouse.click(box.x+q[0],box.y+q[1]);await t.card.waitFor();assert.match(await t.card.innerText(),/高约 \d+ 米/);await t.snap('tree');await t.do('axe');await t.settle();assert.match(await t.card.innerText(),/已经砍倒/);await t.snap('axed')
    await t.page.reload();await t.page.locator('#atlas[data-ready=true]').waitFor();assert.equal(await t.page.evaluate(()=>aevoraLand.supply.state().city.pass.land.felled.length),1)
  }),
  ()=>part('elders',async t=>{
    for(const [name,id] of [['将军柏','jiangjun'],['谢尔曼将军树','sherman'],['泰内雷之树','tenere'],['大橡树','majoroak']]){
      if(await t.page.locator('#voyage').isHidden())await t.page.locator('#explore').click();await t.page.locator('#tours [data-of=ancient-trees] button',{hasText:name}).click();await t.page.locator('#elder').waitFor();assert.match(await t.page.locator('#elder').innerText(),new RegExp(name));await t.settle();await t.settle()
      assert.ok(await t.page.locator('#ancients button',{hasText:name}).count(),name+' 没有标牌');await t.snap(id);await t.page.locator('#elder button').click()
    }
  },'#world'),
  // Each climate has trees of its own.
  ()=>part('world',async t=>{
    for(const [id,at,want] of [['amazon',[-60.4,-3.4],'jungle'],['serengeti',[34.9,-2.4],'acacia'],['taiga',[95,61.5],'fir'],['jiangnan',[118.2,30.2],'bamboo'],['blue',[150.35,-33.75],'eucalypt'],['tuscany',[11.3,43.4],'olive']]){await t.over(at,17);const m=await t.made();await t.snap('world-'+id);assert.ok(sum(m,want)>20,id+' '+JSON.stringify(Object.fromEntries(Object.entries(m).filter(e=>e[1]))))}
  },'#world'),
  // Ladders are cut from what grows round the enemy camp.
  ()=>part('camp',async t=>{
    await t.change("w.battle.begun=true;w.battle.tick=500;w.battle.ladders=80")
    await t.page.evaluate(()=>{const s=aevoraLand.supply;aevoraLand.map.jumpTo({center:s.campAt(),zoom:16.4,bearing:30,pitch:56})});await t.settle();assert.ok(sum(await t.made(),'stump')>20,'营地周围没有树桩');await t.snap('camp')
  }),
  ()=>part('rate',async t=>{
    for(const [id,at,zoom,least] of [['河谷',50200,15.2,40],['林间',51300,17.2,45],['村边','v36',18.4,45]]){
      await t.over(at,zoom,200);const fps=await t.page.evaluate(async()=>{let n=0;const from=performance.now();while(performance.now()-from<4000){aevoraLand.map.jumpTo({bearing:200+n*.1});await new Promise(r=>requestAnimationFrame(r));n++}return n/4})
      const trees=Object.entries(await t.made()).filter(([k])=>!['rock','ruin','stack','hut','farm','hall','shed','court','cave'].includes(k)).reduce((n,[,v])=>n+v,0),build=await t.page.evaluate(()=>aevoraLand.status().sown);console.log(id,'转动帧率',fps.toFixed(1),'树',trees,'排布',build+' 毫秒');assert.ok(fps>(only.length===1?least:15))
    }
  }),
]
// The frame rate is measured when nothing else is being drawn.
const rate=parts.pop(),queue=[...parts]
await Promise.all([0,1,2].map(async()=>{while(queue.length)await queue.shift()()}))
await rate()
await browser.close()
process.exitCode=failed?1:0
