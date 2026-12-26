import {readFileSync,statSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'
import {chunkName} from '../web/offline.mjs'
const index=readFileSync('AtlasData/index.js','utf8')
const sheets=JSON.parse(index.slice('window.AevoraSheets='.length))
let total=Buffer.byteLength(index)
for(const kind of ['land','water']){
  const path='AtlasData/'+kind+'.json'
  const sheet=JSON.parse(readFileSync(path))
  assert.deepEqual(sheets[kind],sheet)
  let bytes=0
  const keys=new Set()
  for(const [id,size] of Object.entries(sheet.manifest)){
    const raw=readFileSync('AtlasData/'+id+'.js','utf8')
    assert.equal(raw.length,size)
    const prefix='window.AevoraData("'+id+'",'
    assert(raw.startsWith(prefix)&&raw.endsWith(')\n'))
    bytes+=size
    for(const [key,b64] of Object.entries(JSON.parse(raw.slice(prefix.length,-2)))){
      assert.equal(chunkName(kind,key),id)
      assert(!keys.has(key))
      keys.add(key)
      const block=gunzipSync(Buffer.from(b64,'base64'))
      if(kind==='land')assert.equal(block.length,131072)
      else assert.equal(block[0],26)
    }
  }
  if(kind==='land')assert.deepEqual(keys,new Set(sheet.keys))
  assert.equal(keys.size,sheet.count)
  assert.equal(bytes,sheet.bytes)
  total+=bytes+statSync(path).size
  console.log(kind,keys.size,bytes)
}
console.log('AtlasData',total,'with HTML',total+statSync('Aevora.html').size)
