import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { group } from '../tools/cliopatria.mjs';
import { lines, sheets } from '../tools/awmc.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const open = name => file => readFile(new URL(`../web/data/${name}/${file}`, import.meta.url));

function inRange(value) {
  if (Array.isArray(value[0])) return value.every(inRange);
  return value.length === 2 && Math.abs(value[0]) <= 180 && Math.abs(value[1]) <= 90;
}

async function packs(name, check) {
  const read = open(name), index = JSON.parse(await read('index.json')), { snapshots } = JSON.parse(await read('sources.json'));
  assert.deepEqual(index.map(r => r.file), snapshots.map(s => s.file));
  const stored = (await readdir(new URL(`../web/data/${name}/`, import.meta.url))).filter(f => f.endsWith('.gz'));
  assert.equal(stored.length, index.length);
  for (const [i, row] of index.entries()) {
    const bytes = gunzipSync(await read(row.file + '.json.gz'));
    assert.equal(sha(bytes), snapshots[i].geojsonSHA256, row.file);
    const { features } = JSON.parse(bytes);
    assert.equal(features.length, snapshots[i].features);
    for (const f of features) assert.ok(inRange(f.geometry.coordinates), row.file);
    check(row, features);
  }
  return index;
}

test('Cliopatria 每个政权的分段与索引一致，无公元 0 年', async () => {
  let count = 0;
  const index = await packs('cliopatria', (row, features) => {
    assert.ok(['POLITY', 'RELATION'].includes(row.type));
    assert.deepEqual(features.map(f => [f.properties.FROM, f.properties.TO]), row.spans);
    for (const [from, to] of row.spans) assert.ok(Number.isInteger(from) && Number.isInteger(to) && from && to && from <= to, row.name);
    assert.ok(features.every(f => f.properties.NAME === row.name && f.geometry.type === 'MultiPolygon'));
    count += features.length;
  });
  assert.equal(index.length, 1644);
  assert.equal(count, 13246);
  const rome = index.find(r => r.name === 'Roman Empire' && r.type === 'POLITY');
  assert.ok(rome.spans.some(([a, b]) => a <= 117 && 117 <= b));
});

test('AWMC 的面与线分开登记，年份只取原文件写明的', async () => {
  const index = await packs('awmc', (row, features) => {
    assert.ok(features.every(f => f.geometry.type === (row.kind === 'line' ? 'MultiLineString' : 'MultiPolygon')), row.file);
  });
  assert.equal(index.length, sheets.length);
  assert.deepEqual(index.filter(r => r.year !== null).map(r => r.year), [-60, 117, 200, 200]);
});

test('同名的政权与同盟分开，退化的线剔除', () => {
  const geometry = { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] };
  const one = (Type, FromYear) => ({ type: 'Feature', geometry, properties: { Name: '甲', Type, FromYear, ToYear: FromYear + 1 } });
  assert.deepEqual(group([one('POLITY', 5), one('RELATION', 3), one('POLITY', 1)]).map(p => [p.type, p.features.map(f => f.properties.FROM)]), [['POLITY', [1, 5]], ['RELATION', [3]]]);
  const { features } = lines({ features: [{ properties: {}, geometry: { type: 'LineString', coordinates: [[1, 1], [1, 1]] } }, { properties: {}, geometry: { type: 'LineString', coordinates: [[1, 1, 0], [2, 2, 0]] } }] });
  assert.deepEqual(features.map(f => [f.id, f.geometry.coordinates]), [[2, [[[1, 1], [2, 2]]]]]);
});
