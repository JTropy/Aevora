// Preserve Natural Earth's full-resolution shoreline above the overview range.
// Leave holes intact. Restrict drawing to detailed zooms to avoid triangulating
// an ocean and several thousand islands in a single GL segment.
import {readFileSync,writeFileSync} from 'node:fs'
import {gzipSync} from 'node:zlib'
const raw=JSON.parse(readFileSync('.work/ocean.json'))
const features=raw.features.map(({type,geometry})=>({type,geometry,properties:{}}))
writeFileSync('web/data/coast.json.gz',gzipSync(JSON.stringify({type:'FeatureCollection',features}),{level:9}))
