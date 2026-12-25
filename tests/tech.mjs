import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const points = JSON.parse(await readFile(new URL('../web/data/tech.json', import.meta.url), 'utf8'));
const categories = new Set(['农耕', '冶金', '工程', '交通', '传播', '科学']);

test('技术地标按代表年排序，涵盖首尾年份和六类技术', () => {
  assert.equal(points[0].year, -3000);
  assert.equal(points.at(-1).year, 2012);
  assert.deepEqual(new Set(points.map(p => p.category)), categories);
  const seen = new Set();
  for (const [i, p] of points.entries()) {
    assert.match(p.id, /^[a-z]+(?:-[a-z]+)*$/);
    assert.ok(!seen.has(p.id), p.id);
    seen.add(p.id);
    assert.ok(Number.isInteger(p.year) && p.year !== 0, p.id);
    if (i) assert.ok(points[i - 1].year <= p.year, p.id);
  }
});

test('技术地标含可定位的坐标、中文说明和出处', () => {
  for (const p of points) {
    assert.equal(p.at.length, 2, p.id);
    assert.ok(p.at.every(Number.isFinite), p.id);
    assert.ok(Math.abs(p.at[0]) <= 180 && Math.abs(p.at[1]) <= 90, p.id);
    for (const field of ['date', 'name', 'place', 'text', 'source']) {
      assert.ok(typeof p[field] === 'string' && p[field].trim().length > 0, p.id + ' ' + field);
    }
    assert.match(p.text, /\p{Script=Han}/u, p.id);
    const length = [...p.text].length;
    assert.ok(length >= 40 && length <= 80, p.id);
    const url = new URL(p.url);
    assert.ok(['https:', 'http:'].includes(url.protocol) && url.hostname && url.pathname !== '/', p.id);
  }
});
