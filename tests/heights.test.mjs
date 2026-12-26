import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { crc32, deflateSync, gunzipSync } from 'node:zlib';
import { decode, encode, repair, steps, tileAt, tiles } from '../tools/heights.mjs';

const load = name => readFile(new URL('../web/data/heights.' + name, import.meta.url));
const index = JSON.parse(await load('json'));
const data = await load('bin');
const unpack = id => {
  const [offset, size] = index[id];
  const bytes = gunzipSync(data.subarray(offset, offset + size));
  assert.equal(bytes.length, 131072);
  const heights = new Int16Array(65536);
  for (let i = 0; i < heights.length; i++) {
    heights[i] = bytes.readInt16LE(2 * i) + (i % 256 ? heights[i - 1] : 0);
  }
  return heights;
};

test('高程包逐片解压，索引无缺口，量化和物理范围合理', () => {
  assert.equal(tiles().length, 1298);
  assert.deepEqual(Object.keys(index), tiles());
  let total = 0;
  const counts = {};
  for (const [id, [offset, length]] of Object.entries(index)) {
    assert.equal(offset, total);
    total += length;
    const z = id.split('/')[0];
    counts[z] = (counts[z] || 0) + 1;
    const values = unpack(id);
    for (let i = 0; i < values.length; i++) {
      const h = values[i];
      if (h < -10 || h > 8900 || (h !== -10 && h % steps[z] !== 0)) assert.fail(id + ' 样点异常 ' + i);
    }
  }
  assert.deepEqual(counts, { 4: 256, 6: 117, 7: 120, 8: 77, 9: 162, 10: 202, 11: 252, 12: 112 });
  assert.equal(total, data.length);
  assert.ok(total < 56 * 1024 * 1024);
});

test('关中、秦岭、开封及全球底层均可取值', () => {
  function sampled(z, lon, lat) {
    const [x, y] = tileAt(z + 8, lon, lat);
    return unpack([z, x >> 8, y >> 8].join('/'))[(y & 255) * 256 + (x & 255)];
  }
  assert.equal(sampled(11, 108.94, 34.26), 416);
  assert.equal(sampled(10, 114.3, 34.8), 74);
  assert.equal(sampled(4, -130, 20), -10);
  assert.equal(unpack('12/3274/1636')[214 * 256 + 28], 3753);
  assert.ok(unpack('4/4/3')[64 * 256 + 127] < 1000);
  assert.ok(unpack('8/208/98')[20 * 256 + 136] < 2000);
});

test('逐行差分、海底截断和局部异常值过滤', () => {
  const heights = new Float32Array(65536).fill(270);
  heights[255] = -800;
  heights[256] = 2040.5;
  heights[257] = 2038;
  const encoded = gunzipSync(encode(heights, 2));
  assert.equal(encoded.readInt16LE(510), -280);
  assert.equal(encoded.readInt16LE(512), 2040);
  assert.equal(encoded.readInt16LE(514), -2);
  heights[1801] = 7200;
  assert.equal(repair(heights, 11), 1);
  assert.equal(heights[1801], 270);
});

test('Terrarium 红绿蓝通道和完整性检查', () => {
  function chunk(type, body) {
    const buffer = Buffer.alloc(12 + body.length);
    buffer.writeUInt32BE(body.length);
    buffer.write(type, 4);
    body.copy(buffer, 8);
    buffer.writeUInt32BE(crc32(buffer.subarray(4, -4)), buffer.length - 4);
    return buffer;
  }
  const bytes = Buffer.alloc(256 * 769);
  bytes.set([137, 219, 68], 1);
  bytes.set([128, 0, 0], 4);
  const png = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.from('00000100000001000802000000', 'hex')),
    chunk('IDAT', deflateSync(bytes)), chunk('IEND', Buffer.alloc(0)),
  ]);
  const h = decode(png);
  assert.equal(h[0], 2523.265625);
  assert.equal(h[1], 0);
  png[48] ^= 1;
  assert.throws(() => decode(png), /校验失败/);
});
