import {test} from 'node:test'
import assert from 'node:assert/strict'
import {townModel,townSize,townStyle,drawTown} from '../web/town.mjs'
import local from '../web/data/guanzhong.json' with {type:'json'}
import places from '../web/data/places.json' with {type:'json'}
import {titles} from '../web/town-style.mjs'

const city=(name,year)=>places.find(p=>p.name===name&&year>=p.from&&year<=p.to)

test('全球城邑和关中城镇按条目的展示年份生效，不覆盖地形与关隘',()=>{
  for(const p of [...places,...local]){
    assert.equal(townSize(p,p.from-1),0)
    assert.equal(townSize(p,p.to+1),0)
    for(const year of [p.from,p.to]){
      const enabled=!p.kind||p.kind==='城邑'
      assert.equal(townSize(p,year)>0,enabled,p.name)
      assert.equal(Boolean(townStyle(p,year)),enabled,p.name)
    }
  }
  assert.equal(townSize(city('东京开封府',1100),1100),1)
  assert.equal(townSize(null,1100),0)
})

test('保持同名、同年代几何可复现，旧的字符串调用也能重建宋式城郭',()=>{
  const model=townModel('凤翔府',true)
  assert.deepEqual(model,townModel(local.find(p=>p.name==='凤翔府'),true,1100))
  assert.notDeepEqual(model,townModel('京兆府',true))
  assert.ok(model.length>1000)
})

test('各建筑系列均可生成，顶点和颜色对近景透视有效',()=>{
  const generated=new Set()
  for(const p of places){
    for(const year of new Set([p.from,p.to,100,1100,1550,1914])){
      const style=townStyle(p,year)
      if(!style || generated.has(style))continue
      generated.add(style)
      for(const major of [false,true]){
        const faces=townModel(p,major,year)
        assert.ok(faces.length>500 && faces.length<5000,style)
        for(const [color,points] of faces){
          assert.match(color,/^#[a-f0-9]{6}([a-f0-9]{2})?$/)
          assert.ok(points.length>=3)
          for(const [x,y,z] of points)assert.ok(Math.abs(x)<215&&Math.abs(y)<180&&z>=0&&z<=95,style)
        }
      }
    }
  }
  assert.deepEqual(generated,new Set(Object.values(titles)))
})

test('同一城市随时代更换造型，不把宋式城郭套用到其他大陆',()=>{
  const pairs=[['罗马',100,'柱廊广场'],['罗马',1100,'石堡市镇'],['罗马',1600,'拱廊街市'],
    ['伦敦',1914,'砖楼街区'],['上海',2012,'现代街区'],['乌鲁克',-3000,'土台城邑'],
    ['廷巴克图',1400,'土筑街坊'],['京都',1300,'楼塔院落'],['大津巴布韦',1400,'石垣聚落'],
    ['特诺奇蒂特兰',1400,'阶台神庙'],['库斯科',1400,'石阶山城'],['库斯科',1600,'拱廊街市'],
    ['南马都尔',1400,'岛礁聚落'],['东京开封府',1100,'坊市城郭']]
  for(const [n,y,style] of pairs)assert.equal(townStyle(city(n,y),y),style,n)
})

test('跨年代来回绘制同一城市不串用缓存，平视和俯视投影有限',()=>{
  const p=city('罗马',100)
  function paint(year,pitch=56){
    let count=0
    const ctx={
      save(){},restore(){},translate(){},beginPath(){},closePath(){},stroke(){},
      lineTo(x,y){assert.ok(Number.isFinite(x)&&Number.isFinite(y))},fill(){count++},
    }
    assert.ok(drawTown(ctx,p,1,0,0,13,pitch,320,1.6,year)>0)
    return count
  }
  const original=paint(100)
  assert.notEqual(original,paint(1100))
  assert.notEqual(original,paint(2012,63))
  assert.equal(original,paint(100,0))
})
