import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { hit } from '../web/core.mjs';

const data = name => readFile(new URL('../web/data/' + name, import.meta.url));
const points = JSON.parse(await data('guanzhong.json'));
const places = JSON.parse(await data('places.json'));
const at = year => points.filter(p => p.from <= year && year <= p.to);

test('关中近景标注坐标、来源和缩放级别有效，同期不与城邑图层重复', () => {
  for (const [index, point] of points.entries()) {
    const { name, at: pos, from, to, kind, rank, minZoom, note, source, url } = point;
    assert.ok(name.trim() && note.trim() && source.trim());
    assert.equal(new URL(url).protocol, 'https:');
    assert.ok(['城邑', '关隘', '山峰', '地名'].includes(kind), name);
    assert.equal(rank, 3);
    assert.ok(Number.isInteger(minZoom) && 6 <= minZoom && minZoom <= 10, name);
    assert.ok([from, to].every(y => Number.isInteger(y) && y !== 0) && from <= to, name);
    assert.ok(pos.length === 2 && pos.every(Number.isFinite));
    const [x,y] = pos;
    assert.ok(105 <= x && x <= 111 && 32 <= y && y <= 36.6, name);
    for (const other of [...places, ...points.slice(0, index)]) {
      if (other.to < from || to < other.from) continue;
      assert.notDeepEqual(other.at, pos, name);
      assert.ok(other.name !== name || Math.hypot(x-other.at[0],y-other.at[1]) > 0.5, name);
    }
  }
});

test('1100 年展示关隘、城邑、山峰和地名，北宋建置不跨到唐或金', () => {
  assert.deepEqual(new Set(at(1100).map(p => p.kind)), new Set(['城邑','关隘','山峰','地名']));
  const center = at(1100).filter(({ at: [x,y] }) => Math.abs(x-107.8)<0.6 && Math.abs(y-34.55)<0.4);
  assert.ok(center.length >= 10);
  for (const name of ['凤翔府','武功县','扶风县','清平镇','横渠镇','郿县','斜谷关']) {
    assert.ok(at(1100).some(p => p.name === name), name);
    for (const year of [700, 1200, 1914]) assert.ok(!at(year).some(p => p.name === name), name);
  }
  for (const year of [-3000, 1100, 2012]) assert.ok(at(year).some(p => p.name === '太白山'));
});

test('关中图点能命中 1100 年的宋，凤翔与京兆两侧的府县分属不同路', async () => {
  const index = JSON.parse(await data('east/index.json'));
  const { file } = index.find(p => p.from <= 1100 && 1100 <= p.to);
  const map = JSON.parse(gunzipSync(await data('east/' + file + '.json.gz')));
  const names = pos => hit(map, pos).map(f => f.properties.NAME);
  for (const p of at(1100)) assert.ok(names(p.at).includes('宋'), p.name);
  for (const [county, region] of [['凤翔府','秦凤路'],['扶风县','秦凤路'],['武功县','永兴军路'],['奉天县','永兴军路']]) {
    assert.ok(names(at(1100).find(p => p.name === county).at).includes(region), county);
  }
});
