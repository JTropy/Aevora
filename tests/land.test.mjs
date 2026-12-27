import test from 'node:test'
import assert from 'node:assert/strict'
import {hash,village,forgetVillages,lane} from '../web/land/pattern.mjs'
import {world,degrees} from '../web/land/features.mjs'
import {createTown,meshOf} from '../web/land/towns.mjs'
import {DIM,HALO,FIELD} from '../web/land/sheet.mjs'
import roads from '../web/data/roads.json' with {type:'json'}

const fufeng={name:'扶风县',at:[107.89,34.37]}
test('散列落在零到一之间，村落只由位置决定，与读取先后无关',()=>{
  for(let i=0;i<2000;i++){const h=hash(i*7919,-i*31);assert.ok(h>=0&&h<=1)}
  const all=()=>{const r=[];for(let i=0;i<12;i++)for(let j=0;j<12;j++)r.push(village(52400+i,26000+j,()=>true));return JSON.stringify(r)}
  const first=all();forgetVillages();assert.equal(all(),first);assert.match(first,/houses/)
  forgetVillages();assert.equal(village(52400,26000,()=>null),null)
  assert.ok(lane(5e7,2.6e7)>=0);forgetVillages()
})
test('经纬度与引擎坐标往返一致，南北半球都成立',()=>{
  for(const p of [[107.4,34.52],[-72.5,-13.2],[179.9,70],[-179.9,-60]]){const q=degrees(...world(p));assert.ok(Math.abs(q[0]-p[0])<1e-7&&Math.abs(q[1]-p[1])<1e-7)}
})
test('州县城基贴合周边坡度，城内成平面，远处高程一点不动',()=>{
  const town=createTown(fufeng,.6),z=11,s=2**(26-z),x=Math.floor(town.at[0]/s),y=Math.floor(town.at[1]/s)
  const data=new Float32Array(DIM*DIM)
  for(let j=0;j<DIM;j++)for(let i=0;i<DIM;i++)data[j*DIM+i]=500+i*.2-j*.1+4*Math.sin(i*1.7+j)
  const raw=data.slice();town.fit(data,z,x,y);assert.ok(town.plane.every(Number.isFinite));town.level(data,z,x,y)
  const i=(town.at[0]/s-x)*FIELD+HALO-.5,j=(town.at[1]/s-y)*FIELD+HALO-.5
  assert.ok(Math.abs(data[Math.round(j)*DIM+Math.round(i)]-town.plane[0])<1)
  assert.equal(data[0],raw[0]);assert.equal(data.at(-1),raw.at(-1))
  assert.ok(town.keep(...town.at,1));assert.ok(!town.keep(town.at[0]+6000,town.at[1],1))
})
test('四种城型都能生成有限顶点，官道从城门接入',()=>{
  for(const kind of ['market','county','prefecture','capital'])for(const m of meshOf(kind)){
    assert.ok(m&&Object.keys(m).length)
    for(const v of Object.values(m))if(ArrayBuffer.isView(v)){assert.ok(v.length>0);assert.ok(v.every(Number.isFinite))}
  }
  const town=createTown(fufeng,.6),line=[world(fufeng.at),world([107.9,34.37]),world([108.2,34.3])],out=town.enter(line)
  assert.deepEqual(out.at(-1),line.at(-1));assert.ok(Math.hypot(out[0][0]-town.at[0],out[0][1]-town.at[1])>100)
})
test('推定道路两端有名、折线有限，且全在关中一带',()=>{
  assert.ok(roads.length>40)
  for(const r of roads){assert.ok(r.from&&r.to&&r.line.length>1);for(const [x,y] of r.line)assert.ok(x>105&&x<112&&y>32&&y<37)}
})
