// 离线高程包。每片独立压缩，横向差分逐行归零，索引记录字节偏移和长度。
import { mkdir, readFile, writeFile, unlink, rmdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { crc32, gzipSync, inflateSync } from 'node:zlib';

const root = fileURLToPath(new URL('../', import.meta.url));
const scratch = join(root, '.work/dem');
const base = 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/';
const boxes = [
  // z, 西, 东, 南, 北。优先取关中和秦岭的精细数据。
  [12, 107.45, 108.55, 33.8, 34.32],
  [11, 106.3, 109.8, 33.6, 35.3],
  [10, 105.5, 111, 33.1, 35.7],
  [10, 113.5, 115, 34, 35.5],
  [9, 104, 116, 32, 37],
  [8, 103, 118, 31, 38],
  [7, 95, 125, 24, 44],
  [6, 72, 136, 17, 55],
];

export function tileAt(z, lon, lat) {
  const n = 2 ** z;
  return [Math.floor((lon + 180) / 360 * n),
    Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) * n / 2)];
}

export function tiles() {
  const all = new Set();
  for (const [z, w, e, s, n] of boxes) {
    const [left, top] = tileAt(z, w, n);
    const [right, bottom] = tileAt(z, e, s);
    for (let x = left; x <= right; x++) for (let y = top; y <= bottom; y++) all.add([z,x,y].join('/'));
  }
  for (let x = 0; x < 16; x++) for (let y = 0; y < 16; y++) all.add([4,x,y].join('/'));
  return [...all];
}

function paeth(a, b, c) {
  const p = a + b - c;
  const da = Math.abs(p - a), db = Math.abs(p - b), dc = Math.abs(p - c);
  return da <= db && da <= dc ? a : db <= dc ? b : c;
}

// 只接受此源的 256×256、8 位、非交错 RGB PNG。颜色通道保存地形数值，不能校色。
export function decode(png) {
  if (png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw Error('PNG 文件头错误');
  const chunks = [];
  let end = false;
  for (let i = 8; i + 12 <= png.length;) {
    const length = png.readUInt32BE(i);
    const name = png.toString('ascii', i + 4, i + 8);
    const data = png.subarray(i + 8, i + 8 + length);
    if (crc32(png.subarray(i + 4, i + 8 + length)) !== png.readUInt32BE(i + 8 + length)) throw Error('PNG 校验失败');
    if (i === 8 && (name !== 'IHDR' || data.toString('hex') !== '00000100000001000802000000')) {
      throw Error('高程瓦片格式变化');
    }
    if (name === 'IDAT') chunks.push(data);
    if (name === 'IEND') { end = true; break; }
    i += 12 + length;
  }
  if (!end) throw Error('PNG 未传完');
  const stride = 256 * 3 + 1;
  const bytes = inflateSync(Buffer.concat(chunks), { maxOutputLength: stride * 256 });
  if (bytes.length !== stride * 256) throw Error('PNG 尺寸错误');
  const heights = new Float32Array(256 * 256);
  for (let y = 0; y < 256; y++) {
    const start = y * stride, filter = bytes[start];
    if (filter > 4) throw Error('PNG 滤波器无效');
    for (let i = start + 1; i < start + stride; i++) {
      const a = i >= start + 4 ? bytes[i - 3] : 0;
      const b = y ? bytes[i - stride] : 0;
      const c = i >= start + 4 && y ? bytes[i - stride - 3] : 0;
      bytes[i] += filter === 1 ? a : filter === 2 ? b : filter === 3 ? (a + b) >> 1 :
        filter === 4 ? paeth(a, b, c) : 0;
    }
    for (let x = 0; x < 256; x++) {
      const i = start + x * 3 + 1;
      heights[256 * y + x] = bytes[i] * 256 + bytes[i + 1] + bytes[i + 2] / 256 - 32768;
    }
  }
  return heights;
}

// 仅替换与多个相邻像元剧烈失配，且明显偏离局部地形起伏的异常点。
// 同一级别都先量化、截海底再筛，使用原邻域，避免边扫边改。
export function repair(values, z) {
  const threshold = { 4: 4000, 6: 2200, 7: 1250, 8: 950, 9: 650, 10: 450, 11: 300, 12: 210 }[z];
  const fixes = [];
  for (let y = 2; y < 254; y++) for (let i = y * 256 + 2; i < y * 256 + 254; i++) {
    const h = values[i];
    const jumps = +(Math.abs(h - values[i - 1]) > threshold) +
      +(Math.abs(h - values[i + 1]) > threshold) + +(Math.abs(h - values[i - 256]) > threshold) +
      +(Math.abs(h - values[i + 256]) > threshold);
    if (jumps < 2 && h <= 8900) continue;
    const window = [];
    for (let r = i - 512; r <= i + 512; r += 256) {
      for (let k = r - 2; k <= r + 2; k++) window.push(values[k]);
    }
    const mid = window.sort((a, b) => a - b)[12];
    const deviation = window.map(v => Math.abs(v - mid)).sort((a, b) => a - b)[12];
    if (h > 8900 || Math.abs(h - mid) > Math.max(threshold, deviation * 8)) fixes.push([i, mid]);
  }
  for (const [i, h] of fixes) values[i] = h;
  return fixes.length;
}

export function encode(heights, step, z) {
  const values = Int16Array.from(heights, val => Math.max(-10, Math.round(val / step) * step));
  if (z) repair(values, z);
  const deltas = Buffer.alloc(256 * 256 * 2);
  let prev = 0;
  for (let i = 0; i < 256 * 256; i++) {
    const h = values[i];
    deltas.writeInt16LE(i % 256 ? h - prev : h, i * 2);
    prev = h;
  }
  return gzipSync(deltas, { level: 6 });
}

export const steps = { 4: 24, 6: 16, 7: 12, 8: 8, 9: 4, 10: 2, 11: 2, 12: 1 };
const pathFor = id => join(scratch, id.replaceAll('/', '_') + '.png');

async function obtain(ids) {
  await mkdir(scratch, { recursive: true });
  const needed = [];
  for (const id of ids) {
    try { decode(await readFile(pathFor(id))); }
    catch { needed.push(id); }
  }
  if (needed.length) {
    const cfg = join(scratch, 'fetch.cfg');
    const pairs = needed.map(id => 'url = "' + base + id + '.png"\noutput = "' +
      id.replaceAll('/', '_') + '.png"\n');
    await writeFile(cfg, pairs.join(''));
    try {
      await promisify(execFile)('curl', ['-fsSL', '--max-time', '30', '--retry', '2', '--parallel',
        '--parallel-max', '6', '--config', cfg], { cwd: scratch });
    } finally { await unlink(cfg); }
  }
}

async function build() {
  const ids = tiles();
  await obtain(ids);
  const chunks = [], index = {}, totals = {};
  let offset = 0;
  for (const id of ids) {
    const z = id.split('/')[0];
    const heights = decode(await readFile(pathFor(id)));
    const bytes = encode(heights, steps[z], z);
    chunks.push(bytes);
    totals[z] = (totals[z] || 0) + bytes.length;
    index[id] = [offset, bytes.length];
    offset += bytes.length;
  }
  console.log(ids.length, '片，合计', offset, '字节', totals);
  if (offset > 56 * 1024 * 1024) throw Error('高程包超出预算');
  const out = join(root, 'web/data');
  await mkdir(out, { recursive: true });
  await writeFile(join(out, 'heights.bin'), Buffer.concat(chunks));
  await writeFile(join(out, 'heights.json'), JSON.stringify(index) + '\n');
  for (const id of ids) await unlink(pathFor(id));
  try { await rmdir(scratch); } catch (err) { if (err.code !== 'ENOTEMPTY') throw err; }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  await build();
}
