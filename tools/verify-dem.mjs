import {readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'

if(process.argv.includes('--transfer')){
  const rows=readFileSync('.work/detail/copied.sha256','utf8').trim().split(/\r?\n/)
  for(const row of rows){
    const [digest,name]=row.split('  ')
    assert.match(name,/^AtlasData\/[\w-]+\.js$/)
    assert.equal(createHash('sha256').update(readFileSync(name)).digest('hex'),digest,name)
  }
  console.log('SHA256 OK',rows.length)
}
const root='AtlasData/',map=JSON.parse(readFileSync(root+'coverage.js','utf8').slice('window.AevoraHeights='.length))
let files=0,used=0,high=0
for(const [key,[width,size]] of Object.entries(map.tiles)){
  const m=key.startsWith('d30_')?3:1
  if(m===3)high++
  let bytes=0
  for(let i=0;i<m;i++)for(let j=0;j<m;j++){
    const id=key+'_'+i+'_'+j
    const js=readFileSync(root+id+'.js','utf8')
    const prefix='window.AevoraData("'+id+'","'
    assert(js.startsWith(prefix)&&js.endsWith('")\n'),id)
    const stream=gunzipSync(Buffer.from(js.slice(prefix.length,-3),'base64'))
    let samples=0
    for(const b of stream)if(b<128)samples++
    assert.equal(samples,1200*width/m,id)
    files++
    bytes+=js.length
  }
  assert.equal(bytes,size,key)
  used+=size
}
assert.equal(used,map.used)
const count=Object.keys(map.tiles).length
console.log('verified',JSON.stringify({files,used,high,standard:count-high,count,target:map.total,missing:map.total-count,focusMissing:map.focus.filter(k=>!map.tiles[k])}))
if(process.argv.includes('--full'))assert.equal(count,map.total)
