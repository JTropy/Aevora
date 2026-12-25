import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  east, eastYears, hit, identity, labelAt, mapKey, period, phase, unzip, yearValue,
} from '../web/core.mjs';

const kaifeng = [114.35, 34.8];
const read = path => readFile(new URL('../web/data/' + path, import.meta.url));
async function mapFor(year, china) {
  const key = mapKey(year, china);
  const folder = china ? 'east' : 'history';
  return unzip((await read(folder + '/' + key + '.json.gz')).toString('base64'));
}

test('中国分期首尾年均可选，超出两端时切回全球图', () => {
  for (const year of [-3000, -404, 1949, 2012]) {
    assert.equal(phase(year), undefined);
    assert.equal(mapKey(year, true), period(year));
  }
  for (const entry of east) {
    for (const year of [entry.from, entry.to]) {
      assert.equal(phase(year).file, entry.file);
      assert.equal(mapKey(year, true), entry.file);
      assert.equal(mapKey(year, false), period(year));
    }
  }
  assert.equal(mapKey(-403, true), 's_zhanguo_a');
  assert.equal(mapKey(1948, true), 's_roc_1948');
  assert.equal(mapKey(1949, true), 1945);
});

test('公元前 1 年与公元 1 年使用同一西汉分期，索引不产生零年', () => {
  assert.equal(yearValue('公元0年'), null);
  for (const invalid of [0, -3001, 2013, 1100.5, NaN]) {
    assert.equal(phase(invalid), undefined);
    assert.equal(period(invalid), undefined);
    assert.equal(mapKey(invalid, true), undefined);
    assert.equal(mapKey(invalid, false), undefined);
  }
  assert.ok(!eastYears().includes(0));
  for (const year of [-1, 1]) {
    assert.equal(phase(year).title, '西汉');
    assert.equal(mapKey(year, true), 's_xihan_c');
    assert.equal(mapKey(year, false), -1);
  }
  assert.equal(phase(7).to, 7);
  assert.equal(phase(8).from, 8);
  assert.notEqual(mapKey(7, true), mapKey(8, true));
});

test('中国年表并入城市考证年份，保持升序去重，保留末年', async () => {
  const dates = eastYears();
  const cities = JSON.parse(await read('point-history.json'));
  assert.deepEqual(dates, [...new Set(dates)].sort((a,b) => a - b));
  assert.equal(dates[0], -403);
  assert.equal(dates.at(-1), 1948);
  for (const e of east) assert.ok(dates.includes(e.from));
  for (const { year } of cities) assert.ok(dates.includes(year));
  assert.ok(dates.every(year => phase(year)));
  assert.equal(mapKey(1100, true), mapKey(1072, true));
  assert.notEqual(mapKey(1100, false), mapKey(1072, false));
  assert.equal(mapKey(1205, true), 's_nansong_a');
  assert.equal(mapKey(1206, true), 's_nansong_b0');
  assert.equal(mapKey(1206, false), 1200);
});

test('地名校勘只影响当年和附近坐标，不能套用整段分期', async () => {
  for (const row of JSON.parse(await read('point-history.json'))) {
    const point = labelAt(row.at, row.year);
    assert.equal(point.name, row.name);
    assert.equal(point.polity, row.polity);
    assert.equal(point.label, row.label);
  }
  assert.equal(labelAt(kaifeng, 700).polity, '武周');
  assert.equal(labelAt([114.35,34.81], 1100).label, '东京开封府');
  assert.equal(labelAt([114.35,34.812], 1100), undefined);
  assert.equal(labelAt(kaifeng, 1101), undefined);
  assert.equal(labelAt(kaifeng, 1200).label, '南京开封府');
  assert.equal(labelAt([120.16,30.24], 1200).label, '临安府');
  assert.equal(labelAt([0,0], 1200), undefined);
});

test('开封的一级政区和政权各自标名，1127 年按中国分期换图', async () => {
  for (const [year, district, state] of [
    [1100, '京畿路', '北宋'], [1126, '京畿路', '北宋'],
    [1127, '南京（河南）路', '金朝'], [1200, '南京（河南）路', '金朝'],
  ]) {
    const map = await mapFor(year, true);
    const layers = hit(map, kaifeng).map(({ properties: p }) => {
      const info = identity(p, phase(year).from);
      return [p.layer, info.kind, info.label];
    });
    assert.deepEqual(layers, [
      ['region', '一级政区', district], ['polity', '历史区域', state],
    ]);
  }
});

test('全球图的待核标记不覆盖同年中国分区及当地考证', async () => {
  const world = await mapFor(1200, false);
  const f = hit(world, kaifeng).at(-1);
  const info = identity(f.properties, 1200);
  assert.equal(info.kind, '待核');
  assert.ok(info.warning && !info.code);
  assert.equal(labelAt(kaifeng, 1200).polity, '金朝');
  const china = await mapFor(1200, true);
  const hangzhou = hit(china, [120.16,30.24]).at(-1);
  assert.equal(identity(hangzhou.properties, 1200).label, '南宋');
});
