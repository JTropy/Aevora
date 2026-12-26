// Palette weights from the public-domain Natural Earth I raster, 1:50m.
// Optional argument: an existing NE1_50M_SR.zip. No external npm packages.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const url = 'https://naturalearth.s3.amazonaws.com/50m_raster/NE1_50M_SR.zip'
const digest = 'ae930744c0cf3d10e73c292726b74c81a40490a75829f8299dec9069e5d0e934'
const width = 1024, height = 512, srcW = 10800, srcH = 5400

function source(path) {
  const dir = path ? null : mkdtempSync(join(tmpdir(), 'era-ne1-'))
  const file = path || join(dir, 'source.zip')
  try {
    if (dir) execFileSync('curl', ['-fsSL', '--max-filesize', '50000000', '-o', file, url])
    if (createHash('sha256').update(readFileSync(file)).digest('hex') !== digest)
      throw Error('Unexpected Natural Earth archive')
    return execFileSync('unzip', ['-p', file, 'NE1_50M_SR/NE1_50M_SR.tif'], { maxBuffer: 180000000 })
  } finally {
    if (dir) {
      try { unlinkSync(file) } catch (err) { if (err.code !== 'ENOENT') throw err }
      rmdirSync(dir)
    }
  }
}

// This fixed GeoTIFF has one uncompressed row per strip, 8-bit interleaved RGB.
function rows(tif) {
  if (tif.readUInt32LE(0) !== 0x002a4949) throw Error('Expected little-endian TIFF')
  const dir = tif.readUInt32LE(4), fields = new Map()
  for (let i = 0; i < tif.readUInt16LE(dir); ++i) {
    const p = dir + 2 + 12*i
    fields.set(tif.readUInt16LE(p), tif.readUInt32LE(p+8))
  }
  for (const [tag, expected] of [[256,srcW],[257,srcH],[259,1],[262,2],[274,1],[277,3],[278,1],[284,1]])
    if (fields.get(tag) !== expected) throw Error('Unexpected TIFF tag ' + tag)
  return Array.from({ length: srcH }, (_, y) => {
    const offset = tif.readUInt32LE(fields.get(273) + 4*y)
    if (offset + 3*srcW > tif.length) throw Error('Truncated TIFF')
    return tif.subarray(offset, offset + 3*srcW)
  })
}

function smooth(a, b, v) {
  const t = Math.min(1, Math.max(0, (v-a)/(b-a)))
  return t*t*(3-2*t)
}

// Integrate exact overlap with each source pixel along one axis.
function spans(n, src) {
  return Array.from({ length: n }, (_, i) => {
    const left = i*src/n, right = (i+1)*src/n, cells = []
    for (let c = Math.floor(left); c < right; c++)
      cells.push([c, Math.min(right, c+1) - Math.max(left, c)])
    return cells
  })
}

function weights(lines) {
  const xs = spans(width, srcW), ys = spans(height, srcH)
  const out = Buffer.alloc(2*width*height)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let area = 0, green = 0, square = 0, sand = 0
    for (const [sy, wy] of ys[y]) {
      const line = lines[sy]
      for (const [sx, wx] of xs[x]) {
        const r = line[3*sx], g = line[3*sx+1], b = line[3*sx+2]
        if (r >= 235 && r === g && g === b) continue // neutral sea background
        const a = g-r, h = g-b, w = wx*wy
        // Green forests, yellow-green plains, pale sands and red ochres.
        // Differences suppress brightness changes from the source hillshade.
        const forest = smooth(-3,29,a)*smooth(0,19,h)
        const meadow = .61*smooth(20,46,h)*smooth(-13,0,a)
        const v = forest + meadow*(1-forest)
        const pale = smooth(5,-4,a)*smooth(40,20,h)*smooth(130,210,g)
        const dry = Math.max(pale, smooth(1,13,-a))*smooth(5,16,r-b)
        area += w
        green += w*v
        square += w*v*v
        sand += w*dry
      }
    }
    if (area < 1) continue
    green /= area
    sand /= area
    // Retain narrow green valleys inside dry cells without drawing new rivers.
    const contrast = Math.sqrt(Math.max(0, square/area - green*green))
    const valley = smooth(.25,.8,sand)*smooth(.07,.17,contrast)
    green += contrast*(1-green)*(.95 + 1.55*valley)
    sand = Math.max(0, sand - (1.05 + 2.2*valley)*contrast)
    // Do not confuse warm-coloured exposed rock and tundra with sand.
    const latitude = Math.abs(90 - 180*(y+.5)/height)
    green = Math.min(1, green)*(1 - .22*smooth(42,62,latitude))
    sand = Math.min(1-green, sand*(1 - .96*smooth(48,62,latitude)))
    const offset = 2*(x + y*width)
    out[offset] = Math.round(255*green)
    out[offset+1] = Math.min(255-out[offset], Math.round(255*sand))
  }
  return out
}

const data = weights(rows(source(process.argv[2])))
// Check orientation, channel order and broad colour separation before writing.
function cell(lon, lat) {
  const col = Math.floor((lon+180)/360*width)
  const row = Math.floor((90-lat)/180*height)
  return data.subarray(2*(row*width+col), 2*(row*width+col)+2)
}
if (cell(-62,-4)[0] < 210 || cell(12,23)[1] < 200 || cell(134,-25)[1] < 200 ||
    cell(109,34.3)[1] > 50 || cell(30.78,28.2)[0] < cell(28,28.2)[0] + 75 ||
    cell(-39,75)[1] > 10 || cell(14,65)[1] > 10)
  throw Error('Palette control samples failed')
for (let i = 0; i < data.length; i += 2)
  if (data[i] + data[i+1] > 255) throw Error('Invalid palette mixture')
writeFileSync(new URL('../web/data/biomes.bin', import.meta.url), data)
console.log(data.length, 'bytes')
