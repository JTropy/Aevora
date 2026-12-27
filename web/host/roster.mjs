// Who may run. Pure rules over the manifests: tiers, needs and rivals.
export const API=1,TIERS=['核心','正式','实验','停用'],HISTORY={sourced:'有出处',mixed:'史实加虚构',fiction:'架空'}
export const isOn=tier=>tier==='核心'||tier==='正式'

// What is wrong with one manifest, in words its author can act on.
export function faults(m,folder){
  const out=[],text=v=>typeof v==='string'&&v.trim()!==''
  if(!m||typeof m!=='object')return ['mod.json 不是一个对象']
  if(!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(m.id??''))out.push('id 只能用小写字母、数字和连字符')
  else if(folder&&m.id!==folder)out.push(`id「${m.id}」与文件夹「${folder}」不同名`)
  if(!text(m.name?.zh)||!text(m.name?.en))out.push('name 要有 zh 和 en')
  if(!text(m.about?.zh)||!text(m.about?.en))out.push('about 要有 zh 和 en，各一句话')
  if(!/^\d+\.\d+\.\d+$/.test(m.version??''))out.push('version 要写成 0.1.0 的形式')
  if(m.api!==API)out.push('api 目前只能是 '+API)
  if(!Array.isArray(m.authors)||!m.authors.length||!m.authors.every(text))out.push('authors 至少写一人')
  if(!Array.isArray(m.ai)||!m.ai.every(text))out.push('ai 要列出所用模型，纯手写填 []')
  if(!Object.hasOwn(HISTORY,m.history??''))out.push('history 只能是 sourced、mixed 或 fiction')
  if(m.years!==undefined&&!(Array.isArray(m.years)&&m.years.length===2&&m.years.every(y=>Number.isInteger(y)&&y!==0)&&m.years[0]<=m.years[1]))out.push('years 要写成 [起, 止]，没有公元 0 年')
  for(const k of ['requires','provides'])if(!Array.isArray(m[k]??[])||!(m[k]??[]).every(text))out.push(k+' 要是名称列表')
  return out
}
// The tier of each mod. One that nobody has ruled on is an experiment.
export const tierOf=(status,id)=>Object.hasOwn(status,id)?status[id]:'实验'
// Troubles between mods: missing or lower ones they lean on, and circles.
export function relations(list,status){
  const out=[],by=new Map(list.map(m=>[m.id,m])),rank=id=>TIERS.indexOf(tierOf(status,id))
  for(const id of Object.keys(status)){
    if(!TIERS.includes(status[id]))out.push(`status.json　${id} 的级别「${status[id]}」不认识`)
    else if(!by.has(id)&&status[id]!=='停用')out.push(`status.json　${id} 没有对应的文件夹`)
  }
  for(const m of list){
    if(tierOf(status,m.id)==='停用')continue
    for(const need of m.requires??[]){
      if(!by.has(need))out.push(`${m.id} 依赖的 ${need} 不存在`)
      else if(rank(need)===3)out.push(`${m.id} 依赖已停用的 ${need}`)
      else if(isOn(tierOf(status,m.id))&&rank(need)===2)out.push(`${m.id} 是${tierOf(status,m.id)}模组，不能依赖实验模组 ${need}`)
    }
  }
  const seen=new Map(),walk=(id,path)=>{
    if(seen.get(id)===2||!by.has(id))return
    if(seen.get(id)===1){out.push('循环依赖　'+[...path.slice(path.indexOf(id)),id].join(' → '));return}
    seen.set(id,1);for(const n of by.get(id).requires??[])walk(n,[...path,id]);seen.set(id,2)
  }
  for(const m of list)walk(m.id,[])
  return out
}
// Those that others lean on come first, then the higher tier, then the name.
export function inOrder(list,status={}){
  const by=new Map(list.map(m=>[m.id,m])),done=new Set(),out=[]
  const visit=m=>{if(done.has(m.id))return;done.add(m.id);for(const n of m.requires??[])if(by.has(n))visit(by.get(n));out.push(m)}
  for(const m of [...list].sort((a,b)=>TIERS.indexOf(tierOf(status,a.id))-TIERS.indexOf(tierOf(status,b.id))||(a.id<b.id?-1:1)))visit(m)
  return out
}
// Which mods should run, given the player's choices. `why` tells of the rest.
export function resolve(list,status,{on={},experiments=false,broken=new Set()}={}){
  const run=[],why=new Map(),taken=new Map()
  // A thing only one may provide goes to the one the player asked for by hand.
  const wants=m=>on[m.id]??isOn(tierOf(status,m.id)),asked=m=>on[m.id]===true?0:1
  const ordered=inOrder(list,status),claims=[...ordered].sort((a,b)=>asked(a)-asked(b))
  for(const m of claims){
    if(!wants(m)||tierOf(status,m.id)==='停用'||tierOf(status,m.id)==='实验'&&!experiments||broken.has(m.id))continue
    for(const p of m.provides??[])if(!taken.has(p))taken.set(p,m.id)
  }
  for(const m of ordered){
    const tier=tierOf(status,m.id),need=(m.requires??[]).find(n=>!run.includes(n)),rival=(m.provides??[]).map(p=>taken.get(p)).find(id=>id&&id!==m.id)
    if(tier==='停用')why.set(m.id,'已停用')
    else if(broken.has(m.id))why.set(m.id,'出错，已停下')
    else if(!wants(m))why.set(m.id,'已关闭')
    else if(tier==='实验'&&!experiments)why.set(m.id,'实验区未开放')
    else if(rival)why.set(m.id,'与「'+(list.find(v=>v.id===rival)?.name.zh??rival)+'」只能开一个')
    else if(need)why.set(m.id,'需要先开启「'+(list.find(v=>v.id===need)?.name.zh??need)+'」')
    else run.push(m.id)
  }
  return {run,why}
}
