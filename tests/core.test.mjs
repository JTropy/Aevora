import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  at, bounds, compact, containsYear, covers, distance, fc, fmt, hit, identity,
  indexAt, inside, lonWrap, period, regions, representative, short, unzip, yearValue, years,
} from '../web/core.mjs';
import { cell, hex, tier, viewport } from '../web/grid.mjs';

const read = (name, encoding) => readFile(new URL('../web/data/' + name, import.meta.url), encoding);
const snapshot = async year => unzip(await read('history/' + year + '.json.gz', 'base64'));
const kaifeng = [114.35, 34.8];

test('公元前后纪年可往返，不接受零年、范围外或非整数年份', () => {
  for (const input of ['公元前 221 年', '前221', '-221']) assert.equal(yearValue(input), -221);
  assert.equal(yearValue('公元 1 年'), 1);
  for (const input of ['0', '前0', '-0', '公元0年', '', '前3001', '2013', '900.5',
    '1年2', '1年2年', '99年年', '年111', '公元前-1', '春秋']) {
    assert.equal(yearValue(input), null, input);
  }
  assert.ok(!years.includes(0));
  for (const y of [-3000, -1, 1, 1100, 2012]) {
    assert.equal(yearValue(fmt(y)), y);
    assert.equal(yearValue(short(y)), y);
  }
});

test('范围内任意一年使用不晚于当年的最新疆域快照', () => {
  assert.equal(period(-221), -300);
  assert.equal(period(1), -1);
  assert.equal(period(868), 800);
  assert.equal(period(1872), 1872);
  for (let year = -3000; year <= 2012; year++) {
    if (year === 0) continue;
    const i = indexAt(year);
    assert.ok(i >= 0 && years[i] <= year, String(year));
    assert.ok(i === years.length - 1 || year < years[i + 1], String(year));
    assert.equal(period(year), years[i]);
  }
});

test('飞地可以命中，内洞与无名面不会遮挡，代表点避开内洞', () => {
  const ring = (l, b, r, t) => [[l,b],[r,b],[r,t],[l,t],[l,b]];
  const mainland = [ring(0,0,10,10), ring(1,1,9,9).reverse()];
  const island = [ring(13,2,15,4)];
  const territory = { type: 'MultiPolygon', coordinates: [island, mainland] };
  const feature = (NAME, geometry) => ({ type: 'Feature', properties: { NAME }, geometry });
  const data = fc([
    feature('甲', territory),
    feature('乙', { type: 'Polygon', coordinates: [ring(13,3,16,6)] }),
    feature('', { type: 'Polygon', coordinates: [ring(-1,-1,17,17)] }),
  ]);
  assert.ok(covers(bounds(mainland[0]), [5,5]));
  assert.equal(at(data, [5,5]), undefined);
  assert.equal(at(data, [12,2]), undefined);
  assert.equal(at(data, [14,2.5]).properties.NAME, '甲');
  assert.deepEqual(hit(data, [14,3.5]).map(f => f.properties.NAME), ['甲', '乙']);
  assert.equal(at(data, [14,3.5]).properties.NAME, '乙');
  const anchor = representative(territory);
  assert.deepEqual(anchor.box, [0,0,10,10]);
  assert.ok(inside(anchor.center, mainland));
});

test('1100 年默认地点在北宋疆域内，地名有效且与都城资料一致', async () => {
  const map = await snapshot(1100);
  const target = at(map, kaifeng);
  const info = identity(target.properties, 1100);
  assert.equal(info.label, '北宋');
  const label = regions(map, 1100).find(item => item.id === target.id);
  assert.equal(label.label, info.label);
  assert.ok(hit(map, label.center).includes(target));
  const courts = JSON.parse(await read('courts.json', 'utf8'));
  const places = JSON.parse(await read('places.json', 'utf8'));
  assert.equal(courts[info.label].capital, '东京开封府');
  const city = places.find(p => p.name === courts[info.label].capital && containsYear(p, 1100));
  assert.deepEqual(city.at, kaifeng);
  assert.ok(containsYear(city, city.from) && containsYear(city, city.to));
  assert.ok(!containsYear(city, city.from - 1) && !containsYear(city, city.to + 1));
});

test('同一地点跨快照查询，合并连续同名记录并保留年代冲突', async () => {
  const rows = [];
  for (const year of [800, 900, 1000, 1100, 1200, 1279, 1300]) {
    const map = await snapshot(year);
    const f = at(map, kaifeng);
    const info = identity(f.properties, year);
    if (year === 1200) {
      assert.ok(info.warning);
      assert.equal(info.code, '');
      assert.ok(!regions(map, year).some(item => item.id === f.id));
    }
    rows.push({ year, name: info.label });
  }
  assert.deepEqual(compact(rows), [
    { year: 800, last: 900, name: '唐朝' },
    { year: 1000, last: 1100, name: '北宋' },
    { year: 1200, last: 1200, name: '疆域待核' },
    { year: 1279, last: 1300, name: '元朝' },
  ]);
});

test('固定层级的地块地址可持久化，五边形与六边形均能双向找到邻居', () => {
  assert.equal(tier(0), 0);
  assert.equal(tier(20), 7);
  assert.equal(hex(kaifeng, 3), '834094fffffffff');
  assert.equal(cell(hex(kaifeng, 0)).parent, null);
  for (const [pt, count] of [[kaifeng, 6], [[10,65], 5]]) {
    const id = hex(pt, 3);
    const detail = cell(id);
    assert.equal(hex([pt[0] - 360, pt[1]], 3), id);
    assert.equal(hex(detail.at, detail.r), id);
    assert.equal(cell(detail.parent).r, detail.r - 1);
    assert.ok(Number.isFinite(detail.km) && detail.km > 0);
    assert.equal(new Set(detail.neighbors).size, count);
    assert.equal(detail.neighbors.length, count);
    for (const other of detail.neighbors) {
      assert.notEqual(other, id);
      assert.ok(cell(other).neighbors.includes(id));
    }
  }
});

test('跨 180 度视野两侧都有地块，边界不横穿世界，选中与相邻状态唯一', () => {
  const pt = [179.88, 0];
  assert.equal(lonWrap(181), -179);
  assert.equal(lonWrap(-181), 179);
  assert.ok(distance([179.9,0], [-179.9,0]) < 23);
  const selected = cell(hex(pt, 3));
  const { features } = viewport([176,-4,184,4], 3, pt);
  const ids = new Set(features.map(f => f.properties.id));
  assert.equal(ids.size, features.length);
  for (const x of [177, -177]) assert.ok(ids.has(hex([x,2], 3)));
  assert.ok(!ids.has(hex([0,0], 3)));
  const state = s => features.filter(f => f.properties.state === s).map(f => f.properties.id);
  assert.deepEqual(state(2), [selected.id]);
  assert.deepEqual(new Set(state(1)), new Set(selected.neighbors));
  for (const { geometry } of features) {
    const ring = geometry.coordinates[0];
    assert.deepEqual(ring.at(-1), ring[0]);
    const [w, , e] = bounds(ring);
    assert.ok(e - w < 5);
  }
  for (const ext of [[-184,-4,-176,4], [176,-4,-176,4]]) {
    const wrapped = viewport(ext, 3, pt).features;
    assert.equal(wrapped.length, ids.size, String(ext));
    assert.deepEqual(new Set(wrapped.map(f => f.properties.id)), ids);
  }
});
