// Turns mods on and off in a disposable offline Google Chrome profile. Builds a
// page of its own from the template and a few mods written here, so Aevora.html
// is left alone. Name parts to run only those:
//   template leaks together faults alone legacy
import {chromium} from 'playwright-core'
import {cpSync,mkdirSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

const only=process.argv.slice(2),ROOT='.trial'
rmSync(ROOT,{recursive:true,force:true});mkdirSync(ROOT);mkdirSync('.work',{recursive:true})
const make=(id,code,more={})=>{
  mkdirSync(`${ROOT}/${id}`)
  writeFileSync(`${ROOT}/${id}/mod.json`,JSON.stringify({id,name:{zh:id,en:id},about:{zh:'检查用',en:'For the check'},version:'0.1.0',api:1,authors:['check'],ai:[],history:'fiction',...more}))
  writeFileSync(`${ROOT}/${id}/index.mjs`,code)
}
cpSync('mods/_template',ROOT+'/trial-tea',{recursive:true})
writeFileSync(ROOT+'/trial-tea/mod.json',readFileSync(ROOT+'/trial-tea/mod.json','utf8').replace('"my-mod"','"trial-tea"').replace('我的模组','试用茶场'))
// Two that both put carts and a bare site on the land.
const carts=(k,lng)=>`export default ctx=>{
  const at=ctx.land.world([${lng},34.47]);globalThis.seen??={};seen.${k}={carts:0,site:0}
  ctx.land.travellers((cam,frame)=>{seen.${k}.carts++;const m=frame.metre;return {cart:Array.from({length:12},(_,i)=>[(at[0]-frame.x)*m+i*9,(frame.y-at[1])*m,ctx.land.height(at[0]+i*9/m,at[1])??0,0,.6,.45,.3,1]).flat()}})
  const site={name:'${k}',at,metre:.49,net:[1,2],bent:false,scene:null,revision:0,shown:()=>true,near:()=>true,raised(){},lost(){},keep:()=>false,covers:()=>false,paint(){},prepare(){seen.${k}.site++}}
  ctx.land.attach(site);ctx.land.country(()=>null)
}`
make('trial-carts-a',carts('a',107.551));make('trial-carts-b',carts('b',107.5515))
make('trial-rival-a','export default ctx=>{globalThis.rival="a"}',{provides:['diplomacy']});make('trial-rival-b','export default ctx=>{globalThis.rival="b"}',{provides:['diplomacy']})
for(const [id,code] of Object.entries({
  start:'throw Error("开不了")',
  draw:'ctx.land.travellers(()=>{throw Error("画不了")})',
  scene:'const f=()=>{throw Error("模型坏了")};ctx.land.attach({name:"x",at:ctx.land.world([107.4,34.52]),metre:.49,net:[1,2],bent:false,revision:0,scene:{bind(){},drawMeshes:f,smoke(){}},shown:()=>true,near:()=>true,raised(){},lost(){},keep:()=>false,covers:()=>false,paint(){},prepare(){}})',
  clock:'ctx.clock.watch(()=>{throw Error("时钟里出错")})',
}))make('trial-bad-'+id,`export default ctx=>{ctx.ui.mount(Object.assign(document.createElement('i'),{className:'leftover'}));${code}}`)
execFileSync(process.execPath,['tools/build.mjs','--also',ROOT,'--out','.trial.html'],{stdio:'inherit'})

const url=new URL('../.trial.html',import.meta.url).href,browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=metal','--enable-gpu']})
let failed=false
async function part(name,run,{hash='#fengxiang',before,expected=[]}={}){
  if(only.length&&!only.includes(name))return
  const context=await browser.newContext({viewport:{width:1280,height:800},offline:true}),page=await context.newPage(),errors=[],network=[],begun=Date.now()
  page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text().slice(0,300))})
  page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())});page.setDefaultTimeout(90000)
  // Count what the page asks of the graphics card and gives back.
  await page.addInitScript(()=>{globalThis.gpu={};const p=WebGL2RenderingContext.prototype;for(const k of ['Buffer','Texture','VertexArray']){gpu[k]=0;const a=p['create'+k],b=p['delete'+k];p['create'+k]=function(){gpu[k]++;return a.call(this)};p['delete'+k]=function(v){if(v)gpu[k]--;return b.call(this,v)}}})
  if(before)await page.addInitScript(before)
  const t={page,wait:ms=>page.waitForTimeout(ms),stats:()=>page.evaluate(()=>aevoraLand.host.stats()),
    turn:(id,on)=>page.evaluate(([id,on])=>aevoraLand.host.turn(id,on),[id,on]),
    allow:()=>page.evaluate(()=>aevoraLand.host.allow(true)),
    async ready(){await page.locator('#atlas[data-ready=true]').waitFor();await t.settle()},
    async settle(){await t.wait(500);await page.waitForFunction(()=>aevoraLand.status().waiting===0);await t.wait(500)},
    at:(to,zoom)=>page.evaluate(([center,zoom])=>aevoraLand.map.jumpTo({center,zoom,pitch:50}),[to,zoom]),
    snap:id=>page.screenshot({path:'.work/mods-'+id+'.jpg',type:'jpeg',quality:90}),
    switches:async()=>{await page.locator('#layers').click();await page.locator('#modsBtn').click();await page.locator('#mods').waitFor()}}
  try{
    await page.goto(url+hash);await t.ready();await run(t)
    assert.deepEqual(network,[]);assert.deepEqual(errors.filter(e=>!expected.some(x=>e.includes(x))),[])
    console.log('通过',name,((Date.now()-begun)/1000).toFixed(0)+' 秒')
  }catch(e){failed=true;console.log('失败',name,e.stack.split('\n').slice(0,8).join('\n'),errors.slice(0,4));await t.snap('fail-'+name).catch(()=>{})}
  await context.close()
}
const parts=[
  // The template as it comes: invisible until allowed, then it works and is kept.
  ()=>part('template',async t=>{
    const {page}=t,sign=page.locator('#modSigns button',{hasText:'茶场'}),row=page.locator('#mods [data-turn=trial-tea]')
    await t.at([107.55,34.47],13);assert.equal(await sign.count(),0)
    await t.switches();await t.snap('switches');await page.locator('#mods [data-trials]').check();await row.check();await t.snap('switches-on');await page.keyboard.press('Escape')
    await sign.click();const card=page.locator('.modCard');await card.waitFor();assert.match(await card.innerText(),/第 0 日/)
    await card.locator('[data-tea=run]').click();await page.waitForFunction(()=>/第 ([3-9]|\d\d) 日/.test(document.querySelector('.modCard').innerText));await card.locator('[data-tea=run]').click();await t.snap('template')
    const days=()=>card.innerText().then(s=>+s.match(/第 (\d+) 日/)[1]),n=await days();await page.reload();await t.ready();await t.at([107.55,34.47],13);await sign.click();assert.equal(await days(),n)
    // Off, and on again: its game is still there.
    await t.turn('trial-tea',false);assert.equal(await sign.count(),0);assert.equal(await card.count(),0)
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage['aevora-save']).mods['trial-tea'].data.days),n)
    await t.turn('trial-tea',true);await sign.click();assert.equal(await days(),n)
  },{hash:'#overview'}),
  // On and off twenty times, everything, with the city on screen.
  ()=>part('leaks',async t=>{
    const look=()=>t.page.evaluate(()=>({...aevoraLand.host.stats(),dom:document.querySelectorAll('#atlas *:not(#modSigns *)').length-document.querySelectorAll('#panel *,#mods *,#tours *,#trains *,#cityTags *,#passTags *,#ancients *').length,styles:document.querySelectorAll('style').length,gpu:{...gpu}}))
    await t.allow();for(const id of ['trial-tea','trial-carts-a'])await t.turn(id,true);await t.settle()
    const flip=async on=>{for(const id of ['fengxiang','sanguan','ancient-trees','trial-tea','trial-carts-a'])await t.turn(id,on)}
    await flip(false);await t.settle();const bare=await look();await flip(true);await t.page.waitForFunction(n=>gpu.Buffer>n&&aevoraLand.host.stats().sites===2,bare.gpu.Buffer);await t.settle();const full=await look()
    assert.ok(full.dom>bare.dom,JSON.stringify([bare,full]))
    for(let i=0;i<20;i++){await flip(false);await t.wait(60);await flip(true);await t.wait(i%5?60:900)}
    await t.settle();const again=await look();await flip(false);await t.settle();const last=await look()
    for(const [a,b] of [[full,again],[bare,last]]){const {gpu:g,...x}=a,{gpu:h,...y}=b;assert.deepEqual(y,x);for(const k in g)assert.ok(h[k]<=g[k]+(k==='Texture'?160:12),k+' '+g[k]+' → '+h[k])}
    assert.equal(await t.page.locator('#city,#pass,#road,#trains').count(),0);await t.snap('bare')
    console.log('开关 20 次，显存对象',JSON.stringify(full.gpu),'→',JSON.stringify(again.gpu))
  }),
  ()=>part('together',async t=>{
    await t.allow();await t.turn('trial-carts-a',true);await t.turn('trial-carts-b',true);await t.at([107.5512,34.47],16.5);await t.settle();await t.snap('together')
    const s=await t.page.evaluate(()=>seen);for(const k of ['a','b'])assert.ok(s[k].carts>0&&s[k].site>0,JSON.stringify(s))
    await t.turn('trial-carts-a',false);const was=await t.page.evaluate(()=>({...seen.a}));await t.page.evaluate(()=>aevoraLand.map.triggerRepaint());await t.wait(500)
    const now=await t.page.evaluate(()=>seen);assert.deepEqual(now.a,was);assert.ok(now.b.carts>s.b.carts)
    // Only one may provide the same thing: the one chosen last.
    await t.turn('trial-rival-a',true);await t.turn('trial-rival-b',true);const {running}=await t.stats();assert.ok(running.includes('trial-rival-b')&&!running.includes('trial-rival-a'))
  }),
  // Whatever breaks, only the mod it belongs to stops.
  ()=>part('faults',async t=>{
    await t.allow()
    for(const id of ['start','draw','scene','clock']){
      await t.turn('trial-bad-'+id,true);await t.page.waitForFunction(id=>!aevoraLand.host.stats().running.includes('trial-bad-'+id),id)
      assert.match(await t.page.locator('#hint').innerText(),/出错，已停下/);assert.equal(await t.page.locator('.leftover').count(),0,id)
      assert.equal(await t.page.evaluate(()=>aevoraLand.failed()),false,id);await t.settle()
    }
    assert.deepEqual((await t.stats()).running,['ancient-trees','fengxiang','sanguan','guanzhong']);await t.snap('faults')
    // Tier and switch say nothing about the save: that is untouched.
    assert.ok(await t.page.evaluate(()=>{const s=aevoraLand.supply.state();return s.city.tick>=0&&s.city.pass.trains}))
  },{expected:['模组 trial-bad-']}),
  // Each place by itself, then tied together again.
  ()=>part('alone',async t=>{
    const {page}=t,tick=()=>page.evaluate(()=>{aevoraLand.host.saves.write();return JSON.parse(localStorage['aevora-save']).mods.fengxiang.data.tick})
    await page.locator('#city [data-do=pace][data-value="0"]').click();await t.turn('guanzhong',false);assert.equal(await page.locator('.manage .supply').count(),0);assert.equal(await page.locator('#trains').count(),0)
    await page.locator('#city [data-do=pace][data-value="3"]').click();await t.wait(2500);await page.locator('#city [data-do=pace][data-value="0"]').click()
    await page.locator('.cityUi [data-do=save]').click();const a=await tick();assert.ok(a>30,'城中时间没有走 '+a);assert.doesNotMatch(await page.locator('#city .stats').innerText(),/大散关/);await t.snap('city-alone')
    await page.evaluate(()=>{location.hash='#sanguan'});await page.reload();await page.locator('#pass').waitFor();await t.settle();await page.locator('#pass [data-do=pace][data-value="4"]').click();await page.waitForFunction(()=>aevoraLand.war.battle().tick>420);await page.locator('#pass [data-do=pace][data-value="0"]').click();await t.snap('pass-alone')
    const b=await page.evaluate(()=>aevoraLand.war.battle().tick);await t.turn('guanzhong',true);await page.locator('.manage .supply').waitFor()
    const w=await page.evaluate(()=>{const {city,battle}=aevoraLand.supply.state();return {hour:city.tick%12*120+city.pass.min,tick:city.tick,battle:battle.tick-(battle.part?1:0)}});assert.ok(w.tick>=a&&w.battle>=b-1&&w.hour===w.battle%1440,JSON.stringify([w,a,b]))
    // Without its mod Fengxiang is one more walled town on the map.
    await t.turn('fengxiang',false);await t.at([107.4,34.52],14);await t.settle();assert.deepEqual((await t.stats()).running,['ancient-trees','sanguan']);assert.ok(await page.evaluate(()=>aevoraLand.cam.towns.some(v=>v.place.name==='凤翔府')));await t.snap('town')
  }),
  // A save from before there were mods.
  async()=>part('legacy',async t=>{
    const {page}=t,s=await page.evaluate(()=>({tick:aevoraLand.supply.state().city.tick,men:aevoraLand.war.battle().units[0].men,keys:Object.keys(localStorage)}))
    assert.ok(s.tick>=900&&s.tick<2700,'没有读到旧的城 '+s.tick);assert.equal(Math.round(s.men),123)
    assert.match(await page.locator('#hint').innerText(),/已读回/);await page.reload();await t.ready()
    const all=await page.evaluate(()=>[JSON.parse(localStorage['aevora-save']),localStorage['aevora-city-fengxiang'],aevoraLand.supply.state().city.tick]);assert.ok(all[0].mods.fengxiang&&all[0].mods.sanguan);assert.equal(JSON.parse(all[1]).tick,900);assert.ok(all[2]>=900)
  },{before:`if(!localStorage['aevora-save']){localStorage['aevora-city-fengxiang']=${JSON.stringify(await oldCity())};localStorage['aevora-battle-sanguan']=${JSON.stringify(await oldFight())}}`}),
]
async function oldCity(){const S=await import('../mods/fengxiang/sim.mjs'),c=S.createCity();while(c.tick<900)S.step(c);return S.save(c)}
async function oldFight(){const S=await import('../mods/sanguan/sim.mjs'),b=S.createBattle({seed:4,linked:true});b.units[0].men=123;return S.save(b)}
let next=0;await Promise.all([0,1].map(async()=>{while(next<parts.length)await parts[next++]()}))
await browser.close()
rmSync(ROOT,{recursive:true,force:true});rmSync('.trial.html',{force:true})
process.exitCode=failed?1:0
