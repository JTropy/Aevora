// Bake the ground the battle at Dasanguan is fought on: a 25 m net sampled from
// the offline 30 m elevation sheets, so rules never depend on what is drawn.
// Run from the project root with AtlasData in place.
import fs from 'node:fs'
import {nativeGrid} from '../web/native-dem.mjs'
import {AT,REACH,STEP} from '../mods/sanguan/origin.mjs'
const dir='AtlasData/',scope={}
new Function('globalThis','window',fs.readFileSync(dir+'coverage.js','utf8'))(scope,scope)
const tiles=(scope.AevoraHeights||globalThis.AevoraHeights).tiles
const read=async n=>{let out;new Function('AevoraData','window',fs.readFileSync(dir+n+'.js','utf8'))((i,b)=>out=b,{AevoraData:(i,b)=>out=b});return Buffer.from(typeof out==='string'?out:out[n]||Object.values(out)[0],'base64')}
const grid=nativeGrid(tiles,read),mx=40075016.686/360*Math.cos(AT[1]*Math.PI/180),my=mx/Math.cos(AT[1]*Math.PI/180)
const n=2*REACH/STEP+1,data=new Int16Array(n*n)
for(let j=0;j<n;j++)for(let i=0;i<n;i++)data[j*n+i]=Math.round((await grid.measure([AT[0]+(i*STEP-REACH)/mx,AT[1]+(j*STEP-REACH)/my])).altitude*10)
fs.writeFileSync('mods/sanguan/data/pass.json',JSON.stringify({unit:.1,n,rows:'south to north',heights:Buffer.from(data.buffer).toString('base64')}))
console.log(n+'²',Math.min(...data)/10,Math.max(...data)/10)
