import test from 'node:test'
import assert from 'node:assert/strict'
import {createScope} from '../web/host/scope.mjs'
import {createSaves,openEntry,KEY,LEGACY} from '../web/host/saves.mjs'
import {createClock,dateOf} from '../web/host/clock.mjs'
import {faults,relations,resolve,inOrder} from '../web/host/roster.mjs'
import {fixVillages,village,layVillage} from '../web/land/pattern.mjs'
import {readMods} from '../tools/mods.mjs'
import {lintMod,outside} from '../tools/lint-mods.mjs'
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const store=(init={})=>{const m=new Map(Object.entries(init));return {m,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}}
const mod=(id,more={})=>({id,name:{zh:id,en:id},about:{zh:'x',en:'x'},version:'0.1.0',api:1,authors:['a'],ai:[],history:'fiction',...more})

test('关闭时倒序撤销，之后的回调不再起作用',()=>{
  const out=[],s=createScope(e=>out.push(e.message)),target=new EventTarget()
  s.add(()=>out.push(1));s.add(()=>out.push(2));let n=0
  s.on(target,'x',()=>n++);const late=s.guard(()=>n++,'off'),bad=s.guard(()=>{throw Error('坏')},null)
  target.dispatchEvent(new Event('x'));assert.equal(n,1);assert.equal(bad(),null);assert.deepEqual(out,['坏'])
  const off=s.add(()=>out.push('早'));off();off()
  s.close();target.dispatchEvent(new Event('x'));assert.equal(late(),'off');assert.equal(n,1);assert.deepEqual(out,['坏','早',2,1])
  let after=0;s.add(()=>after++);assert.equal(after,1)
})
test('一处撤销出错不妨碍其余',()=>{let n=0;const s=createScope();s.add(()=>n++);s.add(()=>{throw Error('x')});assert.equal(s.close().length,1);assert.equal(n,1)})

test('旧存档转入总存档，旧键原样保留',()=>{
  const d=store({[LEGACY.fengxiang]:'{"v":1,"a":2}',[LEGACY.sanguan]:'坏的'}),s=createSaves(d)
  assert.deepEqual(s.get('fengxiang'),{version:1,data:{v:1,a:2}});assert.equal(s.get('sanguan'),null)
  s.put('tea',1,'{"n":1}');const all=JSON.parse(d.m.get(KEY));assert.equal(all.format,1);assert.deepEqual(all.mods.fengxiang.data,{v:1,a:2});assert.equal(all.unread.sanguan.data,'坏的')
  assert.equal(d.m.get(LEGACY.fengxiang),'{"v":1,"a":2}')
  // Once moved over, the old key is not read again.
  s.put('fengxiang',1,'{"a":3}');assert.equal(createSaves(d).get('fengxiang').data.a,3)
})
test('没装的模组和不认识的字段原样写回',()=>{
  const d=store({[KEY]:'{"format":1,"mods":{"gone":{"version":4,"data":[1,{"x":2}]}},"note":"留"}'}),s=createSaves(d);s.put('b',1,'{}')
  const all=JSON.parse(d.m.get(KEY));assert.deepEqual(all.mods.gone,{version:4,data:[1,{x:2}]});assert.equal(all.note,'留')
})
test('更新版本的总存档不覆盖，坏掉的另存',()=>{
  const newer='{"format":2,"mods":{}}',d=store({[KEY]:newer}),seen=[],s=createSaves(d,{onError:e=>seen.push(e)});assert.equal(s.put('a',1,'{}'),false);assert.equal(d.m.get(KEY),newer);assert.equal(seen.length,1)
  const b=store({[KEY]:'{{'});createSaves(b).put('a',1,'{}');assert.equal(b.m.get(KEY+'-unread'),'{{')
})
test('逐级迁移；迁移失败或版本太新都另存后重来',()=>{
  const d=store({[KEY]:'{"format":1,"mods":{"a":{"version":1,"data":{"n":1}}}}'}),s=createSaves(d),fresh=()=>({n:0})
  assert.deepEqual(openEntry(s,'a',{version:3,fresh,migrate:{1:v=>({n:v.n+1}),2:v=>({n:v.n*10})}}),{state:{n:20},from:'save'})
  const r=openEntry(s,'a',{version:2,fresh,migrate:{1(){throw Error('x')}}});assert.equal(r.from,'unread');assert.deepEqual(r.state,{n:0});assert.deepEqual(s.asideOf('a').data,{n:1})
  s.put('a',9,'{}');assert.equal(openEntry(s,'a',{version:2,fresh}).from,'unread')
})
test('几份一起写只写一次，写不进时报一次',()=>{
  const d=store();let n=0;d.setItem=()=>{n++};const s=createSaves(d);s.together(()=>{s.put('a',1,'1');s.put('b',1,'2')});assert.equal(n,1)
  const e=[],f=createSaves({getItem:()=>null,setItem(){throw Error('满')}},{onError:x=>e.push(x)});assert.equal(f.put('a',1,'1'),false);f.put('a',1,'1');assert.equal(e.length,1)
})

test('公共时钟按次序，整时辰和整日才叫',()=>{
  const c=createClock(),out=[];c.every(1440,()=>out.push('日'),{order:20});c.every(120,t=>out.push('辰'+t),{order:10});const off=c.every(1,()=>{},{during:true})
  c.advance(1440);assert.equal(out.length,13);assert.deepEqual(out.slice(-2),['辰1440','日']);assert.equal(c.now(),1440);off();assert.equal(c.size,2)
  assert.deepEqual(dateOf(1440*31+125),{year:1100,month:2,day:2,hour:2,minute:5})
})
test('时间可以交给别人记，交回后接着走',()=>{
  const c=createClock();let t=500;const back=c.keep(()=>t);c.every(1,v=>{t=v});c.advance(20);assert.equal(t,520);back();c.minute();assert.equal(c.now(),521)
})
test('回调里撤销别的回调，当轮就不再叫',()=>{const c=createClock();let n=0,off;c.every(1,()=>off(),{order:1});off=c.every(1,()=>n++,{order:2});c.minute();assert.equal(n,0)})

test('名册指出 mod.json 的错处',()=>{
  assert.deepEqual(faults(mod('tea-road'),'tea-road'),[]);assert.equal(faults(mod('Tea'),'Tea').length,1);assert.equal(faults(mod('a'),'b').length,1)
  assert.equal(faults({...mod('a'),ai:undefined},'a').length,1);assert.equal(faults(mod('a',{years:[0,5]}),'a').length,1);assert.equal(faults(null).length,1)
})
test('依赖关系的错处都说得清',()=>{
  const list=[mod('a',{requires:['b']}),mod('b',{requires:['a']}),mod('c',{requires:['x']}),mod('d',{requires:['e']}),mod('e')],r=relations(list,{d:'核心',f:'正式'}).join('\n')
  assert.match(r,/循环依赖/);assert.match(r,/x 不存在/);assert.match(r,/不能依赖实验模组 e/);assert.match(r,/f 没有对应/)
  assert.deepEqual(relations([mod('e')],{f:'停用'}),[]);assert.match(relations([mod('a',{requires:['e']}),mod('e')],{e:'停用'}).join(),/已停用/)
})
test('实验区默认不开，依赖关了就跟着停，抢同一样只留一个',()=>{
  const list=[mod('a'),mod('b',{requires:['a']}),mod('c'),mod('d',{provides:['外交']}),mod('e',{provides:['外交']})],st={a:'核心',b:'核心'}
  assert.deepEqual(resolve(list,st).run,['a','b']);assert.deepEqual(resolve(list,st,{on:{a:false}}).run,[])
  assert.deepEqual(resolve(list,st,{on:{c:true}}).run,['a','b']);assert.deepEqual(resolve(list,st,{on:{c:true},experiments:true}).run,['a','b','c'])
  const both=resolve(list,st,{on:{d:true,e:true},experiments:true});assert.deepEqual(both.run,['a','b','d']);assert.match(both.why.get('e'),/只能开一个/)
  assert.deepEqual(resolve(list,st,{broken:new Set(['a'])}).run,[])
  assert.deepEqual(inOrder([mod('b',{requires:['z']}),mod('z')]).map(m=>m.id),['z','b'])
})
test('几个模组各定各的村子，撤掉一家不影响别家',()=>{
  const row=[3,4,3*2048+900,4*2048+900,false],no=()=>false
  fixVillages([row],[],'a');fixVillages([],['9,9'],'b');assert.equal(village(3,4,no).key,'3,4')
  fixVillages(null,[],'b');assert.equal(village(3,4,no).key,'3,4');fixVillages(null,[],'a');assert.equal(village(3,4,no),null)
})
test('仓库里的模组名册没有问题',()=>{const {list,faults}=readMods();assert.deepEqual(faults,[]);assert.ok(list.length>=4)})
test('检查器拦下越界的写法，注释和文字里提到不算',()=>{
  const root=mkdtempSync(join(tmpdir(),'mods-')),dir=join(root,'mods/x');mkdirSync(dir,{recursive:true})
  try{
    const put=(name,text)=>writeFileSync(join(dir,name),text),look=(m={requires:[]})=>lintMod(m,dir).join('\n')
    put('README.md','x');put('index.mjs',"// localStorage\nimport {a} from '../../web/kit/random.mjs'\nconst t='fetch(1)'\nexport default ctx=>{ctx.on(document,'click',()=>{})}");assert.equal(look(),'')
    put('index.mjs',"import {a} from '../y/sim.mjs'\nimport {b} from '../y/api.mjs'\nimport c from 'node:fs'\nimport '../../web/app.mjs'\nlocalStorage.x=1;fetch('a');eval('1')\nwindow.addEventListener('x',b)")
    const out=look();for(const w of ['api.mjs','写进 requires','node:fs','要走 ctx','ctx.save','不能联网','不能在运行时','ctx.on'])assert.ok(out.includes(w),w+'\n'+out)
    put('index.mjs','export default ()=>{}');put('sim.mjs','export const a=()=>Math.random()+Date.now()');assert.match(look(),/带种子/);assert.match(look(),/真实时间/);assert.match(look(),/没有测试/)
  }finally{rmSync(root,{recursive:true})}
})
test('模组 PR 只动一个文件夹，级别不能自己改',()=>{
  assert.deepEqual(outside(['mods/a/index.mjs','mods/a/data/x.json']),[]);assert.deepEqual(outside(['web/app.mjs','mods/_template/sim.mjs']),[])
  assert.equal(outside(['mods/a/x.mjs','web/app.mjs']).length,1);assert.equal(outside(['mods/a/x.mjs','mods/b/x.mjs']).length,1);assert.equal(outside(['mods/status.json']).length,1)
})
