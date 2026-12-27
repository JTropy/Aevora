// Finds the mods, for the build and for the checks. A mod is a folder in mods/
// with a mod.json; there is no list to edit by hand.
import {existsSync,readFileSync,readdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {faults as faultsOf,relations,tierOf,inOrder} from '../web/host/roster.mjs'

// Folders whose name starts with _ are samples and are left out.
export function readMods(roots=['mods']){
  const list=[],faults=[]
  const parse=path=>{try{return JSON.parse(readFileSync(path,'utf8'))}catch(e){faults.push(path+'　'+(e.code==='ENOENT'?'没有这个文件':e.message));return null}}
  const status=parse(join(roots[0],'status.json'))??{}
  for(const root of roots)for(const d of readdirSync(root,{withFileTypes:true}).filter(d=>d.isDirectory()&&!/^[._]/.test(d.name)).sort((a,b)=>a.name<b.name?-1:1)){
    const m=parse(join(root,d.name,'mod.json'));if(!m)continue
    const bad=faultsOf(m,d.name)
    if(!existsSync(join(root,d.name,'index.mjs')))bad.push('没有 index.mjs')
    faults.push(...bad.map(b=>join(root,d.name)+'　'+b))
    if(!bad.length)list.push({...m,folder:resolve(root,d.name)})
  }
  faults.push(...relations(list,status))
  return {list,status,faults}
}
// Answers `import {mods,status} from 'aevora:mods'` with what was found.
export const bundleMods=(list,status)=>({name:'mods',setup(b){
  b.onResolve({filter:/^aevora:mods$/},()=>({path:'mods',namespace:'aevora'}))
  b.onLoad({filter:/.*/,namespace:'aevora'},()=>{
    const live=inOrder(list,status).filter(m=>tierOf(status,m.id)!=='停用')
    return {resolveDir:process.cwd(),loader:'js',contents:live.map((m,i)=>`import start${i} from ${JSON.stringify(join(m.folder,'index.mjs'))}`).join('\n')+
      `\nexport const status=${JSON.stringify(status)}\nexport const mods=[${live.map(({folder,...m},i)=>`{manifest:${JSON.stringify(m)},start:start${i}}`).join()}]`}
  })
}})
