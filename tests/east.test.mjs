import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { collect, phases, selectLayers } from '../tools/east.mjs';
import { hit } from '../web/core.mjs';

const folder = new URL('../web/data/east/', import.meta.url);
const read = file => readFile(new URL(file, folder));
const periods = JSON.parse(await read('index.json'));
const at = year => periods.find(p => p.from <= year && year <= p.to);
const load = async year => JSON.parse(gunzipSync(await read(at(year).file + '.json.gz')));

test('分期遵循原数据的右端切换规则，保留末年并排除现代', () => {
  const ranges = phases([
    { key: 'one', title: '甲', fromYear: 1900, toYear: 1902,
      phases: [{ until: 1901, snap: 's_one' }, { until: 1902, snap: 's_two' }] },
    { key: 'three', title: '乙', fromYear: 1902, toYear: 1949 },
    { key: 'prc', title: '现代', fromYear: 1949, toYear: 2026 },
  ]);
  assert.deepEqual(ranges.map(r => [r.from, r.to, r.file]), [
    [1900, 1900, 's_one'], [1901, 1901, 's_two'], [1902, 1948, 's_three'],
  ]);
  assert.equal(periods.length, 233);
  assert.equal(periods[0].from, -403);
  assert.equal(periods.at(-1).to, 1948);
  assert.equal(at(1949), undefined);
  for (const [i, item] of periods.entries()) {
    assert.ok(item.from && item.to && item.from <= item.to && item.title);
    if (i) assert.equal(periods[i - 1].to + 1, item.from);
    assert.match(item.file, /^s_[a-z0-9_]+$/);
  }
  assert.equal(at(1100).file, 's_beisong_b1');
  assert.equal(at(1200).file, 's_nansong_a');
  assert.equal(at(1206).file, 's_nansong_b0');
});

test('仅保留政权和一级区划白名单，识别后置编号与跨期引用', async () => {
  const geometry = { type: 'Polygon', coordinates: [[[1,1],[2,1],[2,2],[1,1]]] };
  const rows = JSON.stringify({
    type: 'FeatureCollection',
    snapshot: { prefectures: ['omit'], polities: ['one'], regions: ['two'] },
    features: [
      { type: 'Feature', id: 'omit', properties: { title: '已排除' }, geometry },
      { type: 'Feature', id: 'one', properties: { title: '甲' }, geometry },
      { type: 'Feature', properties: { title: '乙' }, geometry, id: 'two' },
    ],
  }, null, 2).split('\n');
  const { pending } = await selectLayers(rows, 'a');
  assert.equal(pending.get(3), 'a/two');
  const { data } = await selectLayers(rows, 'a', [], pending);
  assert.deepEqual(data.features.map(f => f[0]), ['a/one', 'a/two']);
  assert.ok(!JSON.stringify(data).includes('已排除'));
  const from = regionRef => ({ regions: [], regionRef, polities: ['a/one'], features: [] });
  const db = collect(new Map([['a', data], ['b', from('a')], ['c', from('b')], ['d', from('d')]]));
  assert.deepEqual(db('c').features.map(f => f.properties.NAME), ['乙', '甲']);
  assert.throws(() => db('d'), /引用无效/);
});

test('233 份压缩包逐一解压校验，检查属性、坐标、闭合与图层归属', async () => {
  const manifest = JSON.parse(await read('sources.json'));
  assert.equal(manifest.license, 'GPL-3.0');
  assert.deepEqual(manifest.snapshots.map(s => s.file), periods.map(p => p.file));
  let total = 0;
  for (const row of manifest.snapshots) {
    const bytes = gunzipSync(await read(row.file + '.json.gz'));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), row.geojsonSHA256);
    const data = JSON.parse(bytes);
    assert.equal(data.type, 'FeatureCollection');
    const { features } = data;
    assert.equal(features.length, row.polities + row.regions);
    assert.ok(row.regions > 0 && row.polities > 0);
    for (const [i, f] of features.entries()) {
      assert.equal(f.id, i + 1);
      assert.ok(f.properties.NAME.trim().length);
      assert.equal(f.properties.layer, i < row.regions ? 'region' : 'polity');
      assert.ok(f.properties.anchor.length === 2 && f.properties.anchor.every(Number.isFinite));
      assert.equal(f.geometry.type, 'MultiPolygon');
      assert.ok(f.geometry.coordinates.length);
      for (const poly of f.geometry.coordinates) {
        assert.ok(poly.length);
        for (const ring of poly) {
          assert.ok(ring.length >= 4);
          assert.deepEqual(ring[0], ring.at(-1));
          assert.ok(ring.every(([x, y]) => Math.abs(x) <= 180 && Math.abs(y) <= 90));
        }
      }
    }
    total += features.length;
  }
  assert.equal(total, 11476);
});

test('1100、1200 年开封和杭州的政权变化，金、夏、大理分别可选', async () => {
  const north = await load(1100), south = await load(1200);
  const lookup = (data, x, y) => hit(data, [x, y]).map(f => f.properties.NAME);
  assert.deepEqual(lookup(north, 114.3, 34.8), ['京畿路', '宋']);
  assert.deepEqual(lookup(south, 114.3, 34.8), ['南京（河南）路', '金']);
  assert.deepEqual(lookup(south, 120.16, 30.25), ['两浙路', '南宋']);
  assert.deepEqual(lookup(south, 116.4, 39.9), ['中都路', '金']);
  assert.deepEqual(lookup(south, 106.23, 38.49), ['西夏']);
  assert.deepEqual(lookup(south, 100.25, 25.6), ['大理']);
});
