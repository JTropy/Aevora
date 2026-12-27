// Fight for the pass on the atlas in a disposable offline Google Chrome
// profile. Parts use separate browser contexts and run two at a time. Name
// parts on the command line to run only those: orders siege assault finish zoom phone rate
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

await mkdir('.work',{recursive:true})
const url=new URL('../Aevora.html',import.meta.url).href,only=process.argv.slice(2)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=metal','--enable-gpu']})
let failed=false
async function part(name,run,{viewport={width:1440,height:900},hash='#sanguan'}={}){
  if(only.length&&!only.includes(name))return
  const context=await browser.newContext({viewport,offline:true}),page=await context.newPage(),errors=[],network=[],begun=Date.now()
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text().slice(0,400))})
  page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())})
  page.setDefaultTimeout(20000)
  const t={page,wait:ms=>page.waitForTimeout(ms),
    snap:async id=>{await t.wait(300);await page.screenshot({path:'.work/pass-'+id+'.jpg',type:'jpeg',quality:92})},
    act:(key,value)=>page.locator(`#pass [data-do="${key}"]${value===undefined?'':`[data-value="${value}"]`}`).first().click(),
    side:(key,value)=>page.locator(`.manage.passUi [data-do="${key}"]${value===undefined?'':`[data-value="${value}"]`}`).first().click(),
    state:()=>page.evaluate(()=>JSON.parse(JSON.stringify(aevoraLand.war.battle()))),
    // Click the ground, or a height above it, at a place in the valley.
    async at(x,y,z=0){const q=await page.evaluate(([x,y,z])=>aevoraLand.war.project(x,y,z),[x,y,z]);await page.mouse.move(...q);await page.mouse.click(...q)},
    async look(x,y,zoom,bearing=62,pitch=55){
      await page.evaluate(([x,y,zoom,bearing,pitch])=>aevoraLand.map.jumpTo({center:aevoraLand.war.lnglat(x,y),zoom,bearing,pitch}),[x,y,zoom,bearing,pitch])
      await t.settle()
    },
    async settle(){await t.wait(350);await page.waitForFunction(()=>aevoraLand.status().waiting===0,null,{timeout:60000});await t.wait(350)},
    flag:(id,options)=>page.locator(`#passTags .flag[data-unit="${id}"]`).click(options),
    async ready(){await page.locator('#atlas[data-ready=true]').waitFor();if(hash==='#sanguan'){await page.locator('#pass').waitFor();await t.settle()}},
    // Continue from a prepared state through the ordinary save.
    async put(change){await page.evaluate(f=>{const s=JSON.parse(JSON.stringify(aevoraLand.war.battle()));new Function('s',f)(s);addEventListener('pagehide',()=>{const all=JSON.parse(localStorage.getItem('aevora-save'));all.mods.sanguan={version:1,data:s};localStorage.setItem('aevora-save',JSON.stringify(all))})},change);await page.reload();await t.ready()}}
  try{
    await page.goto(url+hash);await t.ready();await run(t)
    assert.deepEqual(network,[]);assert.deepEqual(errors,[])
    console.log('通过',name,((Date.now()-begun)/1000).toFixed(0)+' 秒')
  }catch(e){failed=true;console.log('失败',name,e.stack.split('\n').slice(0,6).join('\n'),errors.slice(0,3));await page.screenshot({path:'.work/pass-fail-'+name+'.jpg',type:'jpeg'}).catch(()=>{})}
  await context.close()
}

const parts=[
  ()=>part('orders',async t=>{
    assert.equal((await t.state()).tick,360,'应当暂停开局')
    await t.look(-250,-215,16.7);await t.snap('fort')
    // Send the reserve to the south wall, then out of the gate, by plain clicks.
    await t.flag(5);await t.at(-165,-226.7,6)
    let u=(await t.state()).units[5];assert.equal(u.order.type,'man');assert.equal(u.order.wall,5)
    await t.act('pace',4);await t.page.waitForFunction(()=>aevoraLand.war.battle().units[5].on===5);await t.page.keyboard.press('Space')
    const tick=(await t.state()).tick;await t.wait(400);assert.equal((await t.state()).tick,tick,'空格没有暂停')
    await t.look(-420,-285,16.4);await t.page.keyboard.press('Escape')
    await t.flag(4);await t.at(-480,-306)
    u=(await t.state()).units[4];assert.equal(u.order.type,'move');assert.ok(Math.hypot(u.order.x+480,u.order.y+306)<6,'落点偏了 '+[u.order.x,u.order.y])
    // In real time men walk at a man's pace, and are where the clock says.
    await t.act('pace',2);await t.wait(3000);await t.act('pace',1);await t.wait(500);await t.snap('march')
    const walk=await t.page.evaluate(async()=>{const look=()=>aevoraLand.war.scene().sample(4),a=look(),from=performance.now();await new Promise(r=>setTimeout(r,2000));const b=look(),s=(performance.now()-from)/1000;return b.map((q,i)=>a[i]?Math.hypot(q[0]-a[i][0],q[1]-a[i][1])/s:0).sort((p,q)=>q-p)})
    console.log('实时步速 最快',walk[0].toFixed(2),'米/秒，在走的',walk.filter(v=>v>.3).length,'人');assert.ok(walk[0]>.8&&walk[0]<3,'步速 '+walk[0]);assert.ok(walk.filter(v=>v>.3).length>20)
    await t.act('pace',4)
    await t.page.waitForFunction(()=>{const u=aevoraLand.war.battle().units[4];return Math.hypot(u.x+480,u.y+306)<6});await t.act('pace',0)
    await t.page.keyboard.press('Escape')
    // Several units at once, a hold order from the keyboard, and the save.
    await t.look(-250,-215,16.7)
    await t.flag(6);await t.flag(7,{modifiers:['Shift']});assert.match(await t.page.locator('#pass .lot').innerText(),/已选 2 队/)
    await t.at(-300,-228);assert.ok((await t.state()).units.slice(6,8).every(u=>u.order.type==='move'))
    await t.page.keyboard.press('h');assert.ok((await t.state()).units.slice(6,8).every(u=>u.order.type==='hold'))
    const kept=await t.state();await t.page.reload();await t.ready()
    const back=await t.state();assert.equal(back.tick,kept.tick);assert.deepEqual(back.units.map(u=>[u.x,u.men]),kept.units.map(u=>[u.x,u.men]))
  }),
  ()=>part('siege',async t=>{
    // The enemy, led by the computer, comes to the walls. Oil is poured by hand.
    await t.put('s.ladders=99;s.plan.wait=0');await t.look(-400,-285,17.4,75,60);await t.act('pace',4)
    await t.page.waitForFunction(()=>{const b=aevoraLand.war.battle();if(b.units.some(u=>u.kind==='ram'&&Math.hypot(u.x+391,u.y+287)<30))return true;const k=document.querySelector('#pass [data-do=pace][data-value="4"]');if(k.getAttribute('aria-pressed')!=='true')k.click();return false},null,{polling:50,timeout:45000})
    await t.act('pace',1);await t.wait(2500);await t.snap('siege')
    await t.act('pace',0);const was=await t.state();assert.ok(was.units.some(u=>u.side==='a'&&u.order.type==='storm'))
    await t.flag(was.units.find(u=>u.on===2).id);await t.act('oil')
    const now=await t.state();assert.equal(now.oil,was.oil-1);await t.act('pace',1);await t.wait(1200);await t.snap('oil')
    const n=await t.page.evaluate(()=>aevoraLand.war.scene().counts());assert.ok(n.foot>6000&&n.bow>3000&&n.ladder>0&&n.ram>0&&n.arrow>0,JSON.stringify(n))
  }),
  ()=>part('assault',async t=>{
    // Lead the other side: change over, build ladders, storm a wall by a click.
    await t.side('side','a');assert.equal((await t.state()).player,'a')
    await t.put("s.ladders=100;const u=s.units[8];u.x=-560;u.y=-330")
    await t.look(-430,-300,16.8,75,55);await t.flag(8);await t.at(-389,-240.5,6)
    let u=(await t.state()).units[8];assert.equal(u.order.type,'storm');assert.equal(u.order.wall,1)
    await t.act('pace',3);await t.page.waitForFunction(()=>aevoraLand.war.battle().units[8].lost>5);await t.act('pace',0);await t.snap('assault')
    await t.page.keyboard.press('Escape');await t.flag(8);await t.flag(1).catch(()=>{});u=(await t.state()).units[8]
    assert.equal(u.order.type,'attack');assert.equal(u.order.target,1)
  }),
  ()=>part('finish',async t=>{
    await t.put("s.tick=360+3*1440-40");await t.act('pace',4)
    await t.page.locator('#pass .end').waitFor();assert.match(await t.page.locator('#pass .end').innerText(),/胜.*退走/s);await t.snap('victory')
    await t.act('again');const s=await t.state();assert.equal(s.tick,360);assert.ok(!s.over)
    await t.put("s.tick=22*60;s.food.d=0;const u=s.units[8];u.x=-225;u.y=-198;s.units.forEach(v=>{if(v.side==='d'){v.x=1300;v.y=1010;v.on=-1;v.morale=80;v.order={type:'hold'};v.path=[]}})")
    await t.look(-250,-215,16.6);await t.act('pace',1);await t.wait(900);await t.snap('night');await t.act('pace',4)
    await t.page.locator('#pass .end').waitFor();assert.match(await t.page.locator('#pass .end').innerText(),/败.*失守/s)
  }),
  ()=>part('zoom',async t=>{
    // From the whole of Guanzhong down to the fort with the wheel alone.
    await t.page.evaluate(()=>aevoraLand.map.jumpTo({center:aevoraLand.war.lnglat(-240,-200),zoom:10.6,pitch:0,bearing:0}));await t.settle()
    assert.equal(await t.page.locator('#pass').isVisible(),false);await t.snap('far')
    await t.page.mouse.move(720,430)
    const wheel=async(d,n)=>{for(let i=0;i<n;i++){await t.page.mouse.wheel(0,d);await t.wait(40)}await t.settle()}
    await wheel(-120,22);await t.snap('middle');await wheel(-120,14)
    await t.page.locator('#pass').waitFor();assert.ok((await t.page.evaluate(()=>aevoraLand.map.getPitch()))>25,'靠近后没有倾斜')
    await t.snap('near');await wheel(240,30);assert.equal(await t.page.locator('#pass').isVisible(),false)
    // Another year has no such fort, and the city still stands where it was.
    await t.page.goto('about:blank');await t.page.goto(url+'#fengxiang');await t.page.locator('#city').waitFor();await t.settle();await t.snap('city')
  },{hash:''}),
  ()=>part('phone',async t=>{
    await t.snap('phone');const box=await t.page.locator('#pass .strip').boundingBox();assert.ok(box.x>=0&&box.x+box.width<=390)
    await t.act('spot','fort');await t.wait(1400);await t.settle();await t.flag(6);await t.snap('phone-unit')
    assert.ok(await t.page.locator('#pass .lot').isVisible());await t.act('hold')
  },{viewport:{width:390,height:844}}),
]
// Two at a time: enough to save time, few enough to leave each its frames.
const queue=[...parts]
await Promise.all([0,1].map(async()=>{while(queue.length)await queue.shift()()}))
// Speed is measured alone.
await part('rate',async t=>{
  for(const [name,zoom,pace,near] of [['营中贴近',21.2,1,100],['全场实时',17,1],['全场 60 倍',17,3],['近看实时',20.4,1]]){
    if(name==='全场实时')await t.put("s.auto=true;s.tick=600;s.ladders=100;s.plan.ready=600;s.plan.go=true;s.units.slice(8).forEach((u,i)=>{u.x=-520-(i%4)*45;u.y=-300-(i>>2)*24})")
    // Close by means beside the unit with most men about it.
    const at=near?[-1259,-190]:zoom<18?[-400,-285]:await t.page.evaluate(()=>{const u=aevoraLand.war.battle().units.filter(u=>u.state==='ok'&&u.on<0),near=a=>u.reduce((n,b)=>n+(Math.hypot(a.x-b.x,a.y-b.y)<50?b.men:0),0),q=u.sort((a,b)=>near(b)-near(a))[0];return [q.x,q.y]})
    await t.look(...at,zoom,75,55);await t.act('pace',pace);await t.wait(1200)
    const r=await t.page.evaluate(async()=>{const S=aevoraLand.war.scene(),old=S.prepare;let cost=0,times=0;S.prepare=v=>{const a=performance.now();old(v);cost+=performance.now()-a;times++};setTimeout(()=>{S.prepare=old;globalThis.cost=cost/times},3500);let n=0,slow=0,l=performance.now();const from=l;while(performance.now()-from<4000){await new Promise(r=>requestAnimationFrame(r));const q=performance.now();if(q-l>25)slow++;l=q;n++}return {fps:n/4,slow,cost:globalThis.cost,...aevoraLand.war.scene().counts()}})
    console.log(name,'帧率',r.fps.toFixed(1),'慢帧',r.slow,'排兵毫秒',r.cost.toFixed(2),'人',r.foot+r.bow,'画出',r.near+r.far,'其中近景',r.near);await t.snap('rate-'+zoom+'-'+pace);assert.ok(r.fps>50);if(zoom>18)assert.ok(r.near>=(near??5)&&r.near+r.far>300)
  }
})
await browser.close()
process.exitCode=failed?1:0
