// Play the city on the atlas in a disposable offline Google Chrome profile.
// Parts use separate browser contexts, so they cannot share a save. Name parts
// on the command line to run only those: look build famine fire zoom edge country phone
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

await mkdir('.work',{recursive:true})
const url=new URL('../Aevora.html',import.meta.url).href
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=metal','--enable-gpu']})

async function part(name,run,viewport={width:1440,height:900},hash='#fengxiang'){
  const context=await browser.newContext({viewport,offline:true}),page=await context.newPage()
  const errors=[],network=[],begun=Date.now()
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(['error','warning'].includes(m.type()))errors.push(m.text().slice(0,400))})
  page.on('request',r=>{if(/^https?:/.test(r.url()))network.push(r.url())})
  page.setDefaultTimeout(30000)
  const t={page,wait:ms=>page.waitForTimeout(ms),
    async snap(id,ms=350){await t.wait(ms);await page.screenshot({path:'.work/city-'+id+'.jpg',type:'jpeg',quality:92})},
    act:(key,value)=>page.locator(`.cityUi [data-do="${key}"]${value===undefined?'':`[data-value="${value}"]`}`).first().click(),
    async saved(){await t.act('save');return page.evaluate(()=>JSON.parse(localStorage.getItem('aevora-save')).mods.fengxiang.data)},
    async number(key){return Number((await page.locator('#city .stats div',{hasText:key}).locator('b').innerText()).replace(/[^\d.]/g,''))},
    async wheel(dy,n){for(let i=0;i<n;i++){await page.mouse.wheel(0,dy);await t.wait(30)}},
    // Run the clock until a condition holds in the page, then pause.
    async until(speed,test,arg){await t.act('pace',speed);await page.waitForFunction(test,arg,{polling:60});await t.act('pace',0)},
    async pickHouse(points=[[640,560],[580,520],[700,600],[560,600],[760,560]]){
      for(const [x,y] of points){
        await page.mouse.click(x,y)
        if(await page.locator('#city .lot').isVisible()&&/住户/.test(await page.locator('#city .lot').innerText()))return
      }
      throw Error('没有点中民居')
    },
    async ready(){await page.locator('#atlas[data-ready=true]').waitFor();if(hash==='#fengxiang')await page.locator('#city').waitFor()}}
  try{
    await page.goto(url+hash);await t.ready()
    // These parts are about the city alone. The war has a check of its own.
    await page.evaluate(()=>{aevoraLand.supply.state().city.pass.due+=12*3600})
    if(hash==='#fengxiang'){await t.act('pace',0);await t.wait(2200)}
    await run(t)
    assert.deepEqual(network,[]);assert.deepEqual(errors,[])
    console.log('通过',name,((Date.now()-begun)/1000).toFixed(0)+' 秒')
  }catch(e){
    await page.screenshot({path:'.work/city-failed-'+name+'.jpg',type:'jpeg'}).catch(()=>{})
    throw Error(name+'　'+e.message+(errors.length?'\n页面报错 '+errors.join('\n'):''))
  }finally{await context.close()}
}

const parts={
  look:()=>part('look',async t=>{
    await t.snap('arrive')
    const fps=await t.page.evaluate(()=>new Promise(done=>{
      let n=0;const start=performance.now()
      const tick=now=>{n++;if(now-start<2000)requestAnimationFrame(tick);else done(n*1000/(now-start))}
      requestAnimationFrame(tick)
    }))
    console.log('帧率',fps.toFixed(0),await t.page.evaluate(()=>{const g=document.createElement('canvas').getContext('webgl2'),e=g.getExtension('WEBGL_debug_renderer_info');return g.getParameter(e?e.UNMASKED_RENDERER_WEBGL:g.RENDERER)}))
    await t.page.mouse.move(760,430)
    await t.wheel(-120,6);await t.snap('street');await t.wheel(-120,7);await t.snap('house')
    await t.page.reload();await t.ready();await t.act('pace',0);await t.wait(2200)
    await t.page.mouse.move(720,470);await t.wheel(120,4);await t.snap('whole')
    for(let i=0;i<5;i++)await t.page.keyboard.press('ArrowDown')
    await t.wheel(-120,7);await t.snap('wall')
  }),
  build:()=>part('build',async t=>{
    await t.page.mouse.move(640,560);await t.wheel(-120,5)
    await t.pickHouse();await t.snap('selected')
    await t.act('build','granary')
    assert.equal(Object.values((await t.saved()).lots).find(l=>l.k==='granary').s,3)
    await t.until(3,()=>/存粮\s*0 \/ 1,500/.test(document.querySelector('#city .lot').innerText))
    await t.snap('granary')
  }),
  famine:()=>part('famine',async t=>{
    const start=await t.number('人口')
    for(const gate of ['e','s','w'])await t.act('road',gate)
    await t.until(3,n=>{const v=[...document.querySelectorAll('#city .stats div')].find(d=>/人口/.test(d.innerText)).querySelector('b').innerText;return Number(v.replace(/,/g,''))<n*.75},start)
    const price=await t.number('斗米'),left=await t.number('人口')
    console.log('断三路　米价',price,'人口',start,'→',left)
    assert.ok(price>105)
    await t.act('lens','empty');await t.snap('empty');await t.act('lens','food');await t.snap('food')
  }),
  fire:()=>part('fire',async t=>{
    // Far from the watchtower. A small fire can still die out, so light another.
    let spread=false
    for(const at of [[520,560],[455,655],[600,665],[500,600],[560,520]]){
      await t.pickHouse([at,[at[0]+25,at[1]+12],[at[0]-25,at[1]-12]]);await t.act('ignite')
      await t.until(3,()=>{const n=Number(document.querySelector('.manage .left').innerText.match(/火情\s+(\d+)/)?.[1]||0);return !n||n>=12})
      if(spread=await t.page.locator('.cityUi [data-do=brigade]').count()>0)break
    }
    assert.ok(spread,'五次放火都没有蔓延')
    await t.snap('fire')
    await t.page.locator('.manage .log li.bad button').first().click();await t.snap('blaze',1300)
    await t.act('brigade')
    await t.until(3,()=>!document.querySelector('.cityUi [data-do=brigade]'))
    await t.snap('ruins')
    const before=await t.saved(),ruins=d=>Object.entries(d.lots).filter(([,l])=>l.s===2).map(([id])=>id)
    console.log('焚毁',ruins(before).length,'处　存档',JSON.stringify(before).length,'字节')
    assert.ok(ruins(before).length>0)
    await t.page.reload();await t.ready();await t.act('pace',0)
    const after=await t.saved()
    assert.ok(after.tick-before.tick<15)
    assert.deepEqual(ruins(after),ruins(before))
  }),
  // One continuous map: the wheel alone leads from the plain to a courtyard and
  // back, and the atlas' own controls stay in place all the way.
  zoom:()=>part('zoom',async t=>{
    const frame=()=>t.page.evaluate(()=>['header','footer','#panel','.rail','#map canvas'].map(q=>{const e=document.querySelector(q);return e.checkVisibility()?Object.values(e.getBoundingClientRect().toJSON()).slice(0,3).map(Math.round).join():'hidden'}).join('|'))
    const before=await frame(),centre=()=>t.page.locator('[data-action=locate]').innerText()
    await t.page.locator('[data-action=locate]').click();await t.wait(900)
    const [x,y]=[865,450];await t.page.mouse.move(x,y)
    for(let i=0;i<45&&!await t.page.locator('#city').isVisible();i++)await t.wheel(-120,1)
    assert.ok(await t.page.locator('#city').isVisible(),'滚轮放大没有到达城池');await t.wait(500);await t.act('pace',0)
    assert.equal(await t.page.locator('[data-tab=city]').getAttribute('aria-selected'),'true')
    await t.snap('zoom-near',300);await t.page.mouse.move(x,y);await t.wheel(-120,6);await t.wait(1300)
    assert.equal(await t.page.locator('#perspective').getAttribute('aria-pressed'),'true')
    await t.wheel(-120,14);await t.snap('zoom-close',900)
    assert.match(await t.page.locator('#scale').innerText(),/^(5|10|20) 米$/)
    assert.equal((await frame()).split('|').filter((_,i)=>i!==2).join(),before.split('|').filter((_,i)=>i!==2).join())
    // Turn the view, then leave: north comes back up.
    await t.page.mouse.down({button:'right'});await t.page.mouse.move(x+180,y,{steps:6});await t.page.mouse.up({button:'right'})
    assert.notEqual(await t.page.locator('#compass').evaluate(e=>e.style.transform),'')
    await t.snap('zoom-turned',500)
    for(let i=0;i<70&&await t.page.locator('#city').isVisible();i++)await t.wheel(120,1)
    assert.ok(!await t.page.locator('#city').isVisible());await t.wheel(120,18);await t.snap('zoom-far',1300)
    assert.match(await t.page.locator('#compass').evaluate(e=>e.style.transform),/rotate\(-?0(\.0\d*)?deg\)/)
    assert.equal(await t.page.locator('[data-tab=main]').getAttribute('aria-selected'),'true')
    // The city can also be run from afar.
    await t.page.locator('[data-tab=city]').click();await t.act('tax','low')
    assert.equal((await t.saved()).tax,'low')
  },undefined,'#offline'),
  edge:()=>part('edge',async t=>{
    const metres=async()=>{const m=(await t.page.locator('#scale').innerText()).match(/([\d.]+) (千?)米/);return m[1]*(m[2]?1000:1)}
    await t.page.mouse.move(865,450);await t.wheel(-120,9);await t.wait(700)
    const deep=await metres()
    for(let i=0;i<14;i++){await t.page.mouse.move(400,500);await t.page.mouse.down();await t.page.mouse.move(1300,500,{steps:5});await t.page.mouse.up();await t.wait(60)}
    await t.snap('edge',900)
    // The country outside is the same ground: no zoom is forced on the way out.
    assert.equal(await metres(),deep,'拖出城外时比例变了')
    await t.page.locator('#city').waitFor({state:'hidden'})
    await t.page.reload();await t.ready();await t.wait(500);await t.page.mouse.move(865,450);await t.wheel(-120,5);await t.wait(400)
    // The city belongs to its own years.
    await t.page.locator('#date').click();await t.page.locator('#yearValue').fill('1200');await t.page.keyboard.press('Enter')
    await t.page.locator('#city').waitFor({state:'hidden'});await t.snap('later',1200)
    assert.equal(await t.page.locator('[data-tab=city]').count(),0)
    await t.page.locator('#date').click();await t.page.locator('#yearValue').fill('1100');await t.page.keyboard.press('Enter')
    await t.page.locator('#city').waitFor()
    await t.page.locator('#layers').click();await t.page.locator('[data-layer=towns]').click();await t.page.locator('#city').waitFor({state:'hidden'})
    await t.page.locator('[data-layer=towns]').click();await t.page.locator('#city').waitFor()
  }),
  // Neighbouring towns and the open country stand on that ground too.
  country:()=>part('country',async t=>{
    const at=async(lng,lat,zoom)=>{
      await t.page.evaluate(([center,z])=>aevoraLand.map.jumpTo({center,zoom:z,pitch:50}),[[lng,lat],zoom])
      await t.page.waitForFunction(()=>{const v=aevoraLand.status();return v.tiles>0&&v.waiting===0},null,{timeout:20000});await t.wait(900)
      return t.page.evaluate(()=>({...aevoraLand.status(),cam:aevoraLand.cam.towns.map(v=>v.place.name),failed:aevoraLand.failed()}))
    }
    const a=await at(107.89,34.37,15.4);assert.ok(a.cam.includes('扶风县'));assert.ok(!a.failed);await t.snap('fufeng')
    const b=await at(107.65,34.16,14.6);assert.ok(b.plants.reduce((x,y)=>x+y)>2000);assert.ok(b.tiles<=120);await t.snap('xiegu')
    const c=await at(12.49,41.89,13);assert.ok(!c.failed);assert.ok(!c.cam.length)
  },undefined,'#offline'),
  phone:()=>part('phone',t=>t.snap('phone'),{width:390,height:844}),
}
const chosen=process.argv.slice(2).length?process.argv.slice(2):Object.keys(parts)
try{
  // Measure the frame rate alone, then run the rest two at a time.
  if(chosen.includes('look'))await parts.look()
  const queue=chosen.filter(k=>k!=='look'),failed=[]
  await Promise.all([0,1].map(async()=>{while(queue.length){const k=queue.shift();await parts[k]().catch(e=>failed.push(e.message))}}))
  if(failed.length)throw Error(failed.join('\n\n'))
  console.log('通过凤翔府城实玩检查。未请求网络资源。')
}catch(e){console.error(e.message);process.exitCode=1}
finally{await browser.close();console.log('已关闭临时 Chrome 实例。')}
