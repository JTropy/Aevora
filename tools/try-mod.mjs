// Tries one mod in a disposable offline Google Chrome profile, with the page
// that npm run build made:  npm run try <id>
// It switches the mod on, opens its cards, turns it off and on twenty times,
// reloads, and saves pictures to .work/. It cannot tell whether the mod is any
// good, so look at the pictures and play it.
import {chromium} from 'playwright-core'
import {mkdirSync,existsSync,statSync,readdirSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const id=process.argv[2],dir='mods/'+id
if(!id||id.startsWith('_')||!existsSync(dir+'/mod.json')){console.error('用法：npm run try <模组 id>');process.exit(2)}
if(!existsSync('Aevora.html')||readdirSync(dir,{recursive:true}).some(f=>statSync(dir+'/'+f).mtimeMs>statSync('Aevora.html').mtimeMs)){console.error('先运行 npm run build，页面比模组旧');process.exit(2)}
mkdirSync('.work',{recursive:true})
const manifest=JSON.parse(readFileSync(dir+'/mod.json','utf8')),browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=metal','--enable-gpu']}),errors=[],network=[]
const page=await (await browser.newContext({viewport:{width:1280,height:800},offline:true})).newPage();page.setDefaultTimeout(60000)
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text().slice(0,300))})
page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())})
const settle=async()=>{await page.waitForTimeout(600);await page.waitForFunction(()=>aevoraLand.status().waiting===0);await page.waitForTimeout(400)}
const ready=async()=>{await page.locator('#atlas[data-ready=true]').waitFor();await settle()}
const turn=on=>page.evaluate(([id,on])=>aevoraLand.host.turn(id,on),[id,on])
const stats=()=>page.evaluate(()=>{const {undo,...rest}=aevoraLand.host.stats();return rest})
const mine=()=>page.evaluate(id=>aevoraLand.host.list().find(m=>m.id===id),id)
const snap=async name=>{const path=`.work/try-${id}-${name}.jpg`;await page.screenshot({path,type:'jpeg',quality:90});console.log('截图',path)}
try{
  await page.goto(new URL('../Aevora.html',import.meta.url).href);await ready()
  await page.evaluate(()=>aevoraLand.host.allow(true));for(const on of [false,true])await turn(on)
  let m=await mine();assert.ok(m?.running,'没有开起来：'+(m?.why||'页面里没有这个模组'))
  // Go where the mod says, if it has a jump of its own.
  const jump=page.locator(`#tours .tour[data-of="${id}"] button`).first()
  if(await jump.count()){await jump.evaluate(b=>b.click());await page.waitForTimeout(3000);await settle();await snap('place')}
  for(const [i,p] of m.panels.entries()){await page.evaluate(k=>aevoraLand.host.open(k),p.key);await page.locator(`.modCard[data-mod="${id}"]:not([hidden])`).waitFor();await snap('card-'+(i+1))}
  await turn(false);const off=await stats();await turn(true);const on=await stats()
  for(let i=0;i<20;i++){await turn(false);await turn(true)}
  assert.deepEqual(await stats(),on,'反复开关后有残留');await turn(false);assert.deepEqual(await stats(),off,'关闭后有残留');await turn(true)
  await page.setViewportSize({width:390,height:844});await settle();await snap('phone')
  await page.reload();await ready();m=await mine();assert.ok(m.running,'刷新后没有开起来：'+m.why)
  assert.deepEqual(network,[],'有联网请求');assert.deepEqual(errors,[],'控制台有错误')
  console.log(`通过：${manifest.name.zh}能打开，开关 20 次无残留，刷新后仍在。玩法对不对要自己玩。`)
}catch(e){process.exitCode=1;console.error('失败',e.message,errors.slice(0,5));await snap('fail').catch(()=>{})}
await browser.close()
