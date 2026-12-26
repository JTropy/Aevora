import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import {
  atLevel, decodeHeights, groundSpacing, heightStore, lonLatToWorld, patchKeys, probeKeys,
} from '../web/surface.mjs';

const data = name => readFile(new URL('../web/data/' + name, import.meta.url));
const index = JSON.parse(await data('heights.json'));
const terrain = heightStore(index, await data('heights.bin'));
const sample = (patch, x, y) => patch.heights[y * patch.dim + x];

test('经度循环、纬度截断，地面采样间距随缩放和纬度变化', () => {
  assert.deepEqual(lonLatToWorld([0, 0]), [.5, .5]);
  assert.deepEqual(lonLatToWorld([-180, 0]), [0, .5]);
  assert.deepEqual(lonLatToWorld([540, 0]), [0, .5]);
  assert.deepEqual(lonLatToWorld([361, 90]), lonLatToWorld([1, 85.051129]));
  for (const lat of [-90, 90]) {
    const [, y] = lonLatToWorld([0, lat]);
    assert.ok(y >= 0 && y < 1);
    assert.equal(Math.floor(y * 16), lat > 0 ? 0 : 15);
  }
  const equator = groundSpacing(4, .5);
  assert.equal(Math.round(equator), 9784);
  assert.equal(groundSpacing(5, .5), equator / 2);
  for (const lat of [-60, 60]) {
    const [, y] = lonLatToWorld([0, lat]);
    assert.ok(Math.abs(groundSpacing(4, y) * 2 - equator) < 1e-6);
  }
});

test('横向差分每行归零，保留负值，拒绝长度错误的瓦片', async () => {
  const deltas = new Int16Array(256 * 256);
  deltas.set([-10, 80, -15]);
  deltas.set([2000, -30], 256);
  const h = await decodeHeights(gzipSync(deltas));
  assert.deepEqual([...h.slice(0, 3)], [-10, 70, 55]);
  assert.deepEqual([...h.slice(255, 258)], [55, 2000, 1970]);
  assert.equal(h[512], 0);
  await assert.rejects(decodeHeights(gzipSync(deltas.subarray(1))), /尺寸/);
});

// Compare every shared sample, including the corners used by slope and shading.
function sameRect(a, ax, ay, b, bx, by, w, h) {
  for (const field of ['heights', 'detail']) {
    for (let row = 0; row < h; row++) {
      const i = ax + (ay + row) * a.dim, j = bx + (by + row) * b.dim;
      assert.deepEqual(a[field].subarray(i, i+w), b[field].subarray(j, j+w), field + ' 第 ' + row + ' 行');
    }
  }
}

test('相邻瓦片两侧补边逐样本一致，覆盖精细区、混合档边缘和高倍放大', async () => {
  for (const [z, x, y, n, pad] of [
    [6, 55, 20, 512, 32], [10, 837, 406, 256, 16], [12, 3274, 1636, 256, 16],
    [12, 3283, 1638, 512, 32], [14, 13079, 6530, 512, 32],
  ]) {
    const load = (x, y) => terrain.patch(z, x, y, n, pad);
    const [a, east, south] = await Promise.all([load(x, y), load(x+1, y), load(x, y+1)]);
    assert.equal(a.dim, n + 2 * pad);
    assert.equal(a.heights.length, a.dim ** 2);
    assert.ok(a.heights.every(Number.isFinite));
    assert.ok(a.detail.every(v => v >= 4 && v <= 12));
    sameRect(a, n, 0, east, 0, 0, pad * 2, a.dim);
    sameRect(a, 0, n, south, 0, 0, a.dim, pad * 2);
  }
});

test('单片 512 与下一层四片 256 对齐，共用像素中心且没有半格偏移', async () => {
  const big = await terrain.patch(11, 1637, 818, 512, 32);
  for (const dx of [0,1]) for (const dy of [0,1]) {
    const small = await terrain.patch(12, 3274+dx, 1636+dy, 256, 16);
    sameRect(big, 16+dx*256, 16+dy*256, small, 0, 0, small.dim, small.dim);
  }
});

test('日期变更线两侧的非平坦地形连续，极区补边延用最近一行', async () => {
  const west = await terrain.patch(4, 15, 3, 256, 16);
  const east = await terrain.patch(4, 0, 3, 256, 16);
  assert.ok(east.heights.some(v => v > 100));
  sameRect(west, 256, 0, east, 0, 0, 32, west.dim);
  for (const y of [0, 15]) {
    const p = await terrain.patch(4, 8, y, 256, 16);
    for (let i = 0; i < 16; i++) {
      sameRect(p, 0, y === 0 ? i : 272+i, p, 0, y === 0 ? 16 : 271, p.dim, 1);
    }
    const value = await terrain.measure([0, y === 0 ? 90 : -90]);
    assert.equal(value.level, 4);
    assert.ok(Number.isFinite(value.altitude) && value.slope >= 0 && value.slope < 90);
  }
});

test('孤立的精细瓦片在四侧渐入低档，过渡区高程和采样等级使用相同权重', async () => {
  function flat(h) {
    const deltas = new Int16Array(256 * 256);
    for (let i = 0; i < deltas.length; i += 256) deltas[i] = h;
    return gzipSync(deltas);
  }
  const low = flat(100), high = flat(500);
  const store = heightStore({
    '4/8/8': [0, low.length], '6/33/33': [low.length, high.length],
  }, Buffer.concat([low, high]));
  const p = await store.patch(6, 33, 33, 256, 16);
  for (const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
    let prev = 100;
    for (let i = -8; i <= 32; i++) {
      const x = 16 + (dx === 0 ? 128 : dx > 0 ? i : 255 - i);
      const y = 16 + (dy === 0 ? 128 : dy > 0 ? i : 255 - i);
      const h = sample(p, x, y);
      assert.ok(h >= prev && h <= 500);
      if (i < 0) assert.equal(h, 100);
      if (i === 13) assert.equal(h, 300);
      if (i >= 25) assert.equal(h, 500);
      assert.ok(Math.abs(p.detail[y * p.dim + x] - (4 + (h-100)/200)) < 1e-5);
      prev = h;
    }
  }
  assert.equal(await store.measure([-77, 41]), null);
});

test('关中山地和府城读数存在明显高差，远区放大仍使用真实的低档间距', async () => {
  const peak = JSON.parse(await data('guanzhong.json')).find(p => p.name === '太白山');
  const city = JSON.parse(await data('point-history.json')).find(p => p.year === 1100 && p.label === '京兆府');
  const mountain = await terrain.measure(peak.at), basin = await terrain.measure(city.at);
  assert.ok(mountain.altitude > 3200 && mountain.altitude < 3800);
  assert.ok(basin.altitude > 300 && basin.altitude < 550);
  assert.ok(mountain.slope > basin.slope);
  assert.deepEqual([mountain.level, basin.level], [12, 11]);
  assert.deepEqual([mountain.spacing, basin.spacing], [32, 63]);
  assert.equal(atLevel(index, ...lonLatToWorld(peak.at), 10), 10);
  const far = [-77, 41];
  const { level, spacing } = await terrain.measure(far);
  assert.equal(level, 4);
  assert.ok(spacing > 7000 && spacing < 8000);
  const [x,y] = lonLatToWorld(far).map(v => Math.floor(v * 2**14));
  const enlarged = await terrain.patch(14, x, y, 256, 16);
  assert.ok(enlarged.detail.every(v => v === 4));
});

test('联网只取视野和必要补边，第 13 级跨日期线与极地停在有效地址', () => {
  assert.deepEqual(patchKeys(5, 2, 3), []);
  assert.equal(patchKeys(13, 11, 11).length, 9);
  assert.equal(patchKeys(14, 22, 22).length, 4);
  assert.equal(patchKeys(12, 1, 1, 11)[0], '11/0/0');
  assert.deepEqual(probeKeys([180, 90], 14), ['13/0/0', '13/8191/0']);
  assert.deepEqual(probeKeys([-180, -90], 13), ['13/0/8191', '13/8191/8191']);
  assert.equal(Math.round(groundSpacing(13, .5)), 19);
});

test('失去单片只回退该处，补齐后测点和着色恢复到第 13 级', async () => {
  const point = [138.73, 35.36];
  const [center] = probeKeys(point, 13);
  const [,x,y] = center.split('/').map(Number);
  const remote = new Map();
  const model = heightStore(index, await data('heights.bin'), remote);
  const offline = await terrain.measure(point);
  assert.deepEqual(await model.measure(point, 13), offline);
  const high = new Int16Array(65536).fill(3000);
  for (const key of patchKeys(13, x, y)) if (key !== center) remote.set(key, high);
  const patch = await model.patch(13, x, y, 512, 16);
  const east = await model.patch(13, x+1, y, 512, 16);
  sameRect(patch, 512, 0, east, 0, 0, 32, patch.dim);
  assert.equal(sample(east, 256, 256), 3000);
  assert.deepEqual(await model.measure(point, 13), offline);
  remote.set(center, high);
  const reading = await model.measure(point, 13);
  assert.deepEqual(reading, {level:13, spacing:16, altitude:3000, slope:0});
  const filled = await model.patch(14, 2*x, 2*y, 512, 16);
  assert.ok(filled.heights.every(h => h === 3000));
  assert.ok(filled.detail.every(z => z === 13));
});

test('近景与相差三级的远景立体网格共用 DEM，稀疏采样保持连续', async () => {
  const tile = new Int16Array(65536);
  for (let i=0; i<tile.length; i++) tile[i] = 1000 + (i%256) + (i>>8);
  const remote = new Map(patchKeys(10, 500, 400, 13).map(k => [k,tile]));
  const model = heightStore({}, null, remote);
  for (const [z,x,y] of [[10,500,400], [11,1000,800], [12,2000,1600]]) {
    const level = 13;
    const p = await model.patch(z, x, y, 256, 0, level);
    const step = 2**(level-z);
    assert.ok(p.detail.every(v => v === level));
    const samples = step === 2 ? [1,15,38,254] : [0,15,38,255];
    for (const j of samples) for (const i of samples) {
      const within = k => ((k+.5)*step)%256-.5;
      assert.equal(sample(p,i,j), 1000+within(i)+within(j));
    }
  }
  const large = await model.patch(10,500,400,512,16,13);
  const small = await model.patch(11,1001,801,256,8,13);
  sameRect(large,264,264,small,0,0,272,272);
});
