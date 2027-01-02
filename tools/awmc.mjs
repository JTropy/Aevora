// 固定 AWMC 古地中海资料：几个时期的版图、罗马行省界线与道路。--source 指向已下载的同一版原始资料。
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { normalize } from './history.mjs';

const upstream = 'AWMC/geodata';
const revision = '7ecf8bccea2efe1e1e9df2daf6001942de73fb87';
const output = fileURLToPath(new URL('../web/data/awmc/', import.meta.url));
const shading = 'Cultural-Data/political_shading/';
// 年份只取原文件名写明的，没写的留 null，不替它推断。原文件不带地名，中文名由文件名翻译。
export const sheets = [
  ['roman-60bc', '罗马共和国', -60, 'area', shading + 'roman_empire_bce_60/roman_empire_bce_60.geojson', 'a06ecdb5'],
  ['roman-117', '罗马帝国', 117, 'area', shading + 'roman_empire_ce_117_extent/roman_empire_ce_117_extent.geojson', 'd222cd31'],
  ['roman-200', '罗马帝国', 200, 'area', shading + 'roman_empire_ce_200_extent/roman_empire_ce_200_extent.geojson', '11716b6f'],
  ['provinces-200', '罗马行省界', 200, 'line', shading + 'roman_empire_ce_200_provinces/roman_empire_ce_200_provinces.geojson', 'c5c7762e'],
  ['provinces-late', '戴克里先后行省界', null, 'line', shading + 'roman_empire_provinces post_diocletian/roman_empire_provinces post_diocletian.geojson', 'b11655c2'],
  ['senatorial', '元老院行省', null, 'area', shading + 'senatorial_province/roman_senatorial_provinces.geojson', '9c144b3d'],
  ['alexander', '亚历山大帝国', null, 'area', shading + 'alexanders_empire/alexanders_empire.geojson', 'b6c51bd7'],
  ['persia', '波斯帝国', null, 'area', shading + 'persian_extent/extent_of_the_persian_empire.geojson', '6c3a5d41'],
  ['hasmonean', '哈斯蒙尼王国', null, 'area', shading + 'hasmonean/hasmonean_kingdom.geojson', '5719fe02'],
  ['herod', '希律王国', null, 'area', shading + 'herod/herods_kingdom.geojson', 'eb66fdc8'],
  ['roads', '罗马道路', null, 'line', 'Cultural-Data/roads/roads.geojson', 'e5b53dfb'],
];

const text = value => typeof value === 'string' && value !== 'delete_name' ? value.replaceAll('_', ' ').trim() : '';
const round = value => Array.isArray(value) ? value.map(round) : Math.round(value * 1e5) / 1e5;

export function lines(raw) {
  const features = [];
  for (const [i, { geometry, properties }] of raw.features.entries()) {
    const parts = geometry?.type === 'LineString' ? [geometry.coordinates] : geometry?.type === 'MultiLineString' ? geometry.coordinates : [];
    const coordinates = parts.map(part => round(part.map(p => p.slice(0, 2))).filter((p, k, all) => !k || p[0] !== all[k - 1][0] || p[1] !== all[k - 1][1])).filter(part => part.length > 1);
    if (!coordinates.length) continue;
    features.push({
      type: 'Feature', id: i + 1,
      properties: 'Major_or_M' in properties ? { NAME: text(properties.Name), MAJOR: text(properties.Major_or_M), KNOWN: text(properties.Known_or_a), PERIOD: text(properties.timeperiod) } : {},
      geometry: { type: 'MultiLineString', coordinates },
    });
  }
  return { type: 'FeatureCollection', features };
}

export function areas(raw) {
  const made = normalize({ ...raw, features: raw.features.map(f => ({ ...f, geometry: { type: f.geometry.type, coordinates: round(f.geometry.coordinates) } })) });
  return { ...made, features: made.features.map(f => ({ ...f, properties: {} })) };
}

async function build(folder) {
  // 本地备料按文件名平放，空格写成下划线。
  const read = async path => folder ? readFile(join(folder, path.split('/').at(-1).replaceAll(' ', '_'))) : (await promisify(execFile)('curl', [
    '-fsSL', '--max-time', '90', '--retry', '3', `https://raw.githubusercontent.com/${upstream}/${revision}/${encodeURI(path)}`,
  ], { encoding: 'buffer', maxBuffer: 16 * 1024 * 1024 })).stdout;
  const verified = async (path, want) => {
    const bytes = await read(path);
    const blob = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
    if (!blob.startsWith(want)) throw Error('原文件校验失败 ' + path);
    return [bytes, blob];
  };
  const [license, licenseBlob] = await verified('LICENSE.txt', 'e4db5a61');
  const made = [];
  for (const [file, name, year, kind, path, want] of sheets) {
    const [source, blob] = await verified(path, want), raw = JSON.parse(source);
    const data = (kind === 'line' ? lines : areas)(raw), bytes = Buffer.from(JSON.stringify(data));
    made.push({ bytes, row: { file, name, year, kind, path, blob, original: raw.features.length, features: data.features.length, geojsonSHA256: createHash('sha256').update(bytes).digest('hex') } });
  }
  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
  for (const { bytes, row } of made) await writeFile(join(output, row.file + '.json.gz'), gzipSync(bytes, { level: 9 }));
  await writeFile(join(output, 'LICENSE.txt'), license);
  await writeFile(join(output, 'index.json'), JSON.stringify(made.map(({ row: { file, name, year, kind } }) => ({ file, name, year, kind })), null, 2) + '\n');
  await writeFile(join(output, 'sources.json'), JSON.stringify({
    credit: 'Ancient World Mapping Center，© OpenStreetMap contributors。', repository: 'https://github.com/' + upstream, revision, license: 'ODbL-1.0', licenseBlob,
    changes: '只取版图、行省界线和道路。坐标留五位小数，统一面的方向，字段精简，中文名依文件名翻译。', snapshots: made.map(({ row }) => row),
  }, null, 2) + '\n');
  console.log('已写入', made.length, '份古地中海资料');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const at = process.argv.indexOf('--source');
  await build(at > 0 ? resolve(process.argv[at + 1]) : null);
}
