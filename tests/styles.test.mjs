import {test} from 'node:test'
import assert from 'node:assert/strict'
import {defaultStyle,getMapStyle,mapStyles,shadeForStyle} from '../web/styles.mjs'

test('五套地图美术样式配置完整且索引唯一',()=>{
  assert.equal(mapStyles.length,5)
  assert.equal(getMapStyle('missing').id,defaultStyle)
  const ids=new Set(), shaders=new Set()
  for(const style of mapStyles){
    assert.ok(!ids.has(style.id))
    assert.ok(!shaders.has(style.shader))
    ids.add(style.id)
    shaders.add(style.shader)
    assert.equal(style.swatches.length,4)
    assert.ok(style.palette.length>=10)
    assert.equal(style.map.streams.length,4)
    assert.match(style.sea,/^#[0-9a-f]{6}$/i)
    assert.ok(style.labels.regionFill&&style.labels.regionHalo)
  }
})

test('不同样式返回对应政权色板且未知政权稳定哈希',()=>{
  const songClassic=shadeForStyle('北宋','classic')
  const songObsidian=shadeForStyle('北宋','obsidian')
  assert.notEqual(songClassic,songObsidian)
  assert.equal(shadeForStyle('未收录邦国','parchment'),shadeForStyle('未收录邦国','parchment'))
  assert.match(shadeForStyle('未收录邦国','celadon'),/^#[0-9a-f]{6}$/i)
})
