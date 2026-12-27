// Reads the source of every mod for what the guide forbids. It finds slips, not
// malice: a person still reads each new mod. Run by `npm run mods`.
//   node tools/lint-mods.mjs [--changed <git ref>]
import {execFileSync} from 'node:child_process'
import {readFileSync,readdirSync,statSync} from 'node:fs'
import {join,relative,resolve,sep} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readMods} from './mods.mjs'
import {tierOf} from '../web/host/roster.mjs'

const MOST=2*1048576
const files=dir=>readdirSync(dir,{withFileTypes:true}).flatMap(d=>d.isDirectory()?files(join(dir,d.name)):[join(dir,d.name)])
// Comments and the text of strings may mention anything.
const bare=s=>s.replace(/\/\*[\s\S]*?\*\/|(?<![:\\'"`])\/\/.*$|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/gm,m=>/^['"]/.test(m)?"''":'')
const NEVER=[
  [/\b(localStorage|sessionStorage|indexedDB)\b/,'存档要走 ctx.save'],
  [/\b(fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts)\b/,'游戏离线运行，不能联网'],
  [/\beval\s*\(|\bnew\s+Function\b|\bimport\s*\(/,'不能在运行时载入代码'],
  [/\b(window|document|globalThis)\s*\.\s*addEventListener\b/,'监听要用 ctx.on，关闭时才会撤掉'],
  [/\bdocument\s*\.\s*(cookie|write)\b/,'不能用 document.cookie 或 document.write'],
]
// Rules are the files that tests can run: whatever never touches the page.
const RULES=[[/\bMath\s*\.\s*random\b/,'规则里的随机数要用带种子的 stream'],[/\bDate\s*\.\s*now\b|\bnew\s+Date\b|\bperformance\s*\.\s*now\b/,'规则里不能看真实时间']]
const isRule=(name,text)=>/(^|\/)(sim|rules?|ai)\.mjs$/.test(name)||!/\b(document|window|ctx|performance|requestAnimationFrame|gl)\b/.test(text)

export function lintMod(m,folder,{tier='实验'}={}){
  const out=[],all=files(folder)
  const size=all.reduce((n,f)=>n+statSync(f).size,0)
  if(size>MOST)out.push(`共 ${(size/1048576).toFixed(1)} MB，超过 2 MB，要单独说明`)
  if(!all.some(f=>f===join(folder,'README.md')))out.push('没有 README.md')
  for(const f of all.filter(f=>/\.m?js$/.test(f))){
    const name=relative(folder,f).split(sep).join('/'),source=readFileSync(f,'utf8'),text=bare(source),test=name.endsWith('.test.mjs')
    const at=(re,why)=>{text.split('\n').forEach((l,i)=>{if(re.test(l))out.push(`${name}:${i+1}　${why}`)})}
    if(!test){for(const [re,why] of NEVER)at(re,why);if(isRule(name,text))for(const [re,why] of RULES)at(re,why)}
    for(const [,from] of source.matchAll(/^\s*(?:import\s*(?:[\w*\s{},$]*?\bfrom\s*)?|export\s*(?:\*(?:\s*as\s+\w+)?|\{[^}]*\})\s*from\s*)['"]([^'"\n]+)['"]/gm)){
      if(test&&from.startsWith('node:'))continue
      if(!from.startsWith('.')){out.push(`${name}　不能导入「${from}」，只能用仓库里的文件`);continue}
      const path=resolve(f,'..',from),inside=relative(folder,path)
      if(!inside.startsWith('..'))continue
      const base=relative(resolve(folder,'../..'),path).split(sep),other=base[0]==='mods'?base[1]:null
      if(other){
        if(base[2]!=='api.mjs'||base.length!==3)out.push(`${name}　只能导入别的模组的 api.mjs，不能用 ${base.join('/')}`)
        else if(!(m.requires??[]).includes(other))out.push(`${name}　用到 ${other}，要写进 requires`)
      }else if(base[0]!=='web')out.push(`${name}　不能导入 ${base.join('/')}`)
      else if(/^(app|map)\.mjs$|^host$/.test(base[1])&&!(base[2]==='clock.mjs'))out.push(`${name}　不能直接用 ${base.join('/')}，要走 ctx`)
    }
  }
  const tests=all.some(f=>f.endsWith('.test.mjs'))
  if(!tests&&all.some(f=>/(^|[\\/])sim\.mjs$/.test(f))&&tier==='实验')out.push('有 sim.mjs 却没有测试')
  return out
}
// A pull request for a mod keeps to one folder.
export function outside(paths){
  const mods=new Set(paths.filter(p=>/^mods\/[^_][^/]*\//.test(p)).map(p=>p.split('/')[1]))
  if(paths.includes('mods/status.json'))return ['级别只由维护者改，请撤回 mods/status.json']
  if(!mods.size)return []
  const out=[],other=paths.filter(p=>!/^mods\/[^_][^/]*\//.test(p))
  if(mods.size>1)out.push('一次改了几个模组　'+[...mods].join('、'))
  if(other.length)out.push('改模组的同时改了别处，请拆成两个 PR　'+other.slice(0,8).join('、')+(other.length>8?` 等 ${other.length} 个文件`:''))
  return out
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {list,status,faults}=readMods(),out=[...faults],i=process.argv.indexOf('--changed')
  for(const m of list)out.push(...lintMod(m,m.folder,{tier:tierOf(status,m.id)}).map(l=>m.id+'　'+l))
  out.push(...lintMod({requires:[]},resolve('mods/_template')).map(l=>'_template　'+l))
  if(i>0)out.push(...outside(execFileSync('git',['diff','--name-only','-z',process.argv[i+1]+'...HEAD'],{encoding:'utf8'}).split('\0').filter(Boolean)))
  if(out.length){console.log(out.map(l=>'✖ '+l).join('\n'));process.exitCode=1}
  else console.log(list.length+' 个模组检查通过')
}
