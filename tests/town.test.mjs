import {test} from 'node:test'
import assert from 'node:assert/strict'
import {townModel,townSize} from '../web/town.mjs'
import local from '../web/data/guanzhong.json' with {type:'json'}
import places from '../web/data/places.json' with {type:'json'}

test('城郭示意只用于示范期的府州县，不覆盖山峰、关口和小镇',()=>{
  const all=local.concat(places)
  const active=all.filter(p=>townSize(p,1100))
  assert.ok(active.length>40)
  for(const p of active){
    assert.match(p.name,/[府州县]$/)
    assert.equal(townSize(p,1084),0)
    assert.equal(townSize(p,1104),0)
    assert.equal(townSize(p,1085),townSize(p,1103))
  }
  assert.ok(!local.some(p=>p.kind!=='城邑'&&townSize(p,1100)))
})

test('同一城郭能重建相同的立体几何，城镇之间的街坊组合不同',()=>{
  const model=townModel('凤翔府',true)
  assert.deepEqual(model,townModel('凤翔府',true))
  assert.notDeepEqual(model,townModel('京兆府',true))
  for(const faces of [model,townModel('武功县',false)]){
    assert.ok(faces.length>1000)
    for(const [color,points] of faces){
      assert.match(color,/^#[a-f0-9]{6}([a-f0-9]{2})?$/)
      assert.ok(points.length>=3)
      for(const [x,y,z] of points)assert.ok(Math.abs(x)<215&&Math.abs(y)<180&&z>=0&&z<=50)
    }
  }
})
