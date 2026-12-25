import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { normalize, yearOf } from '../tools/history.mjs';

const root = new URL('../web/data/history/', import.meta.url);
const read = file => readFile(new URL(file, root));

test('从历史疆域原文件名识别纪年，排除无效年和地点数据', () => {
  for (const [file, year] of [
    ['world_bc3000.geojson', -3000], ['world_bc1.geojson', -1], ['world_2012.geojson', 2012],
    ['world_0.geojson', null], ['world_bc0.geojson', null], ['world_bc5000.geojson', null],
    ['world_bc300.qmd', null], ['world_2013.geojson', null], ['places.geojson', null],
  ]) assert.equal(yearOf('geojson/' + file), year);
});

test('保留空白地区和内环，剔除退化几何及无效占位值', () => {
  const outside = [[0, 0, 0], [0, 4], [0, 4], [4, 4], [4, 0]];
  const inside = [[1, 1], [3, 1], [2, 2], [1, 1]];
  const line = [[1, 1], [2, 2], [3, 1], [2, 2], [1, 1]];
  const feature = (geometry, properties) => ({ type: 'Feature', properties, geometry });
  const input = { type: 'FeatureCollection', features: [
    feature(null), feature({ type: 'Point', coordinates: [1, 1] }),
    feature({ type: 'MultiPolygon', coordinates: [[], [line, inside], [outside, inside]] },
      { NAME: '  ', SUBJECTO: '3', PARTOF: 'true', type: 'culture', BORDERPRECISION: null }),
    feature({ type: 'Polygon', coordinates: [line] }),
    feature({ type: 'Polygon', coordinates: [inside] }, { NAME: ' 地区 ', BORDERPRECISION: 1 }),
    feature({ type: 'Polygon', coordinates: [[[182, 1], [2, 1], [3, 3]]] }),
  ] };
  const { features } = normalize(input);
  assert.deepEqual(features.map(f => f.id), [3, 5]);
  assert.deepEqual(features[0].properties, {
    NAME: '', SUBJECTO: '', PARTOF: '', TYPE: 'culture', BORDERPRECISION: 0,
  });
  assert.deepEqual(features[0].geometry.coordinates, [[
    [[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]], [...inside].reverse(),
  ]]);
  assert.equal(features[1].properties.NAME, '地区');
  assert.equal(features[1].properties.BORDERPRECISION, 1);
});

function validateRing(ring, exterior) {
  assert.ok(ring.length >= 4);
  const [x, y] = ring[0];
  assert.deepEqual(ring.at(-1), ring[0]);
  let area = 0;
  for (let i = 1; i < ring.length; i++) {
    const [ax, ay] = ring[i - 1], [bx, by] = ring[i];
    if (ring[i].length !== 2 || !Number.isFinite(bx) || !Number.isFinite(by) ||
        Math.abs(bx) > 180 || Math.abs(by) > 90 || (ax === bx && ay === by)) {
      assert.fail('无效坐标或重复顶点');
    }
    area += (ax - x) * (by - y) - (bx - x) * (ay - y);
  }
  assert.ok(exterior ? area > 0 : area < 0);
}

test('逐年解压全量数据，核对来源、唯一编号、字段和每个面的结构', async () => {
  const years = JSON.parse(await read('index.json'));
  const { snapshots, licenseBlob } = JSON.parse(await read('sources.json'));
  const license = await read('LICENSE');
  assert.equal(createHash('sha1').update('blob ' + license.length + '\0').update(license).digest('hex'), licenseBlob);
  assert.equal(years.length, 54);
  assert.deepEqual(years, snapshots.map(s => s.year));
  assert.equal(years[0], -3000);
  assert.equal(years.at(-1), 2012);
  assert.ok(years.every((y, i) => Number.isInteger(y) && y !== 0 && (!i || years[i - 1] < y)));
  assert.ok([1871, 1872, 1873].every(y => years.includes(y)));
  const dictionary = JSON.parse(await read('../names.json'));
  const sourceNames = new Set();
  let count = 0, named = 0;
  for (const row of snapshots) {
    const bytes = gunzipSync(await read(row.year + '.json.gz'));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), row.geojsonSHA256);
    assert.equal(yearOf(row.path), row.year);
    const data = JSON.parse(bytes);
    assert.equal(data.type, 'FeatureCollection');
    assert.equal(data.features.length, row.features);
    assert.equal(data.features.filter(f => f.properties.NAME).length, row.named);
    count += row.features;
    named += row.named;
    const ids = new Set();
    for (const { id, type, geometry, properties } of data.features) {
      assert.equal(type, 'Feature');
      assert.ok(Number.isInteger(id) && id > 0 && id <= row.original && !ids.has(id));
      ids.add(id);
      for (const k of ['NAME', 'SUBJECTO', 'PARTOF', 'TYPE']) {
        assert.equal(typeof properties[k], 'string');
        assert.equal(properties[k].trim(), properties[k]);
      }
      for (const key of ['NAME', 'SUBJECTO', 'PARTOF']) {
        if (properties[key]) sourceNames.add(properties[key]);
      }
      if ((row.year <= 1400 || row.year >= 1871) && properties.NAME) {
        assert.ok(Object.hasOwn(dictionary, properties.NAME), row.year + ' ' + properties.NAME);
      }
      assert.ok([0, 1, 2, 3].includes(properties.BORDERPRECISION));
      assert.equal(geometry.type, 'MultiPolygon');
      assert.ok(geometry.coordinates.length > 0);
      for (const polygon of geometry.coordinates) {
        assert.ok(polygon.length > 0);
        polygon.forEach((r, i) => validateRing(r, i === 0));
      }
    }
  }
  for (const [original, translation] of Object.entries(dictionary)) {
    assert.ok(sourceNames.has(original), '原图中不存在的词条 ' + original);
    assert.match(translation, /\p{Script=Han}/u, original);
  }
  assert.equal(count, 17840);
  assert.equal(named, 11296);
});
