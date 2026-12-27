import biomes from '../data/biomes.bin'
import {UNITS} from './pattern.mjs'
// Coarse forest and sand share of the present-day land cover, 0 to 1.
export function biome(x,y){
  const lat=Math.atan(Math.sinh(Math.PI*(1-2*y/UNITS)))/Math.PI
  const i=Math.min(1023,Math.max(0,Math.floor(x/UNITS*1024))),j=Math.min(511,Math.max(0,Math.floor((.5-lat)*512)))
  const k=(j*1024+i)*2
  return [biomes[k]/255,biomes[k+1]/255]
}
