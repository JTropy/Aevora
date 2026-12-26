// Exercise the packaged distribution with an empty, offline Chrome profile.
import {chromium} from 'playwright-core'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'

await mkdir('.work/atlas',{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage({viewport:{width:1366,height:820},offline:true})
  const errors=[],chunks=new Set()
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))})
  page.on('request',r=>{
    if(/^https?:/.test(r.url()))errors.push(r.url())
    if(r.url().includes('/AtlasData/'))chunks.add(r.url())
  })
  page.on('requestfailed',r=>{if(r.url().includes('/AtlasData/'))errors.push(r.url())})
  await page.goto(new URL('../Aevora.html',import.meta.url).href)
  await page.locator('#atlas[data-ready=true]').waitFor()
  for(const [n,name] of [[4,'valley'],[7,'amazon'],[0,'alps'],[3,'canyon'],[2,'africa'],[5,'nz'],[1,'asia'],[11,'polar']]){
    if(!await page.locator('#voyage').isVisible())await page.click('#explore')
    await page.click('[data-vista="'+n+'"]')
    await page.waitForTimeout(3600)
    const spacing=Number(await page.locator('#resolution').getAttribute('data-spacing'))
    console.log(name,spacing,chunks.size,errors.slice(0,2))
    await page.screenshot({path:'.work/atlas/'+name+'.jpg',type:'jpeg',quality:90})
    assert(spacing>0&&spacing<1300)
    const nominal=await page.locator('[data-vista="'+n+'"] small').textContent()
    if(nominal.endsWith('米级')){
      assert((await page.locator('.survey').first().textContent()).includes(nominal))
      assert([...chunks].some(path=>path.includes('/d'+parseInt(nominal)+'_')))
    }
  }
  await page.click('#explore')
  await page.click('[data-vista="0"]')
  await page.waitForTimeout(2700)
  for(let i=0;i<2;i++){
    await page.click('[data-action="localView"]')
    await page.waitForTimeout(3200)
  }
  assert.match(await page.innerText('#resolution'),/近景建模/)
  await page.screenshot({path:'.work/atlas/close.jpg',type:'jpeg',quality:93})
  for(const kind of ['land','water'])assert([...chunks].some(p=>p.includes('/'+kind+'-')))
  assert.deepEqual(errors,[])
}finally{await browser.close()}
