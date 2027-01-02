// 固定 Cliopatria 来源，按政权拆成小包。默认从原仓库取数，--source 指向已下载的同一版原始资料。
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { gzipSync, inflateRawSync } from 'node:zlib';
import { normalize } from './history.mjs';

const upstream = 'Seshat-Global-History-Databank/cliopatria';
const revision = 'v0.2.2';
const archive = '20d8e38baf8ea958d149883bc9b8e10f72c703bfdc79cb655b4fe16534c2f003';
const output = fileURLToPath(new URL('../web/data/cliopatria/', import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

// 压缩包里只有一个文件，按中央目录找到它。
export function unzipOnly(buffer) {
  const end = buffer.lastIndexOf(Buffer.from('504b0506', 'hex'));
  if (end < 0 || buffer.readUInt16LE(end + 10) !== 1) throw Error('预期只含一个文件的压缩包');
  const entry = buffer.readUInt32LE(end + 16);
  const size = buffer.readUInt32LE(entry + 20), start = buffer.readUInt32LE(entry + 42);
  const body = start + 30 + buffer.readUInt16LE(start + 26) + buffer.readUInt16LE(start + 28);
  const data = buffer.subarray(body, body + size);
  return buffer.readUInt16LE(entry + 10) === 8 ? inflateRawSync(data) : data;
}

// 原表有五段止于 0 年，紧接着从 1 年起，按无公元 0 年改为止于前 1 年。
// 坐标留五位小数，约一米，远细于原图的精度。
const round = value => Array.isArray(value) ? value.map(round) : Math.round(value * 1e5) / 1e5;

export function group(features) {
  const shaped = new Map(normalize({
    type: 'FeatureCollection',
    features: features.map(f => ({ ...f, geometry: f.geometry && { type: f.geometry.type, coordinates: round(f.geometry.coordinates) } })),
  }).features.map(f => [f.id, f.geometry]));
  const polities = new Map();
  features.forEach(({ properties: p }, i) => {
    const geometry = shaped.get(i + 1);
    if (!geometry) return;
    const key = p.Type + '\0' + p.Name;
    if (!polities.has(key)) polities.set(key, { name: p.Name, type: p.Type, features: [] });
    polities.get(key).features.push({
      type: 'Feature', id: i + 1,
      properties: { NAME: p.Name, FROM: p.FromYear || 1, TO: p.ToYear || -1, WIKIDATA: p.Wikidata ?? '', PARTOF: p.MemberOf ?? '', PARTS: p.Components ?? '' },
      geometry,
    });
  });
  const list = [...polities.values()].sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : a.type < b.type ? -1 : 1);
  for (const polity of list) polity.features.sort((a, b) => a.properties.FROM - b.properties.FROM || a.id - b.id);
  return list;
}

async function build(folder) {
  const read = async (name) => folder ? readFile(join(folder, name)) : (await promisify(execFile)('curl', [
    '-fsSL', '--max-time', '300', '--retry', '3', `https://raw.githubusercontent.com/${upstream}/${revision}/${name}`,
  ], { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 })).stdout;
  const zip = await read('cliopatria.geojson.zip');
  if (sha(zip) !== archive) throw Error('原文件校验失败 cliopatria.geojson.zip');
  const license = await read('LICENSE.md');
  const { features } = JSON.parse(unzipOnly(zip));
  const polities = group(features);
  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
  const index = [], files = [];
  for (const [i, { name, type, features: own }] of polities.entries()) {
    const file = String(i + 1).padStart(4, '0');
    const bytes = Buffer.from(JSON.stringify({ type: 'FeatureCollection', features: own }));
    await writeFile(join(output, file + '.json.gz'), gzipSync(bytes, { level: 9 }));
    index.push({ file, name, type, spans: own.map(f => [f.properties.FROM, f.properties.TO]) });
    files.push({ file, features: own.length, geojsonSHA256: sha(bytes) });
  }
  const kept = files.reduce((n, f) => n + f.features, 0);
  await writeFile(join(output, 'LICENSE.md'), license);
  await writeFile(join(output, 'index.json'), '[\n' + index.map(r => JSON.stringify(r)).join(',\n') + '\n]\n');
  await writeFile(join(output, 'sources.json'), JSON.stringify({
    credit: 'Cliopatria，Seshat Global History Databank。', repository: 'https://github.com/' + upstream, revision, license: 'CC-BY-4.0',
    changes: '按政权拆包，坐标留五位小数，统一面的方向，剔除退化几何，字段精简，止于 0 年的五段改为止于前 1 年。', archiveSHA256: archive, licenseSHA256: sha(license),
    original: features.length, features: kept,
  }, null, 2).slice(0, -2) + ',\n  "snapshots": [\n' + files.map(f => '    ' + JSON.stringify(f)).join(',\n') + '\n  ]\n}\n');
  console.log('已写入', files.length, '个政权，', kept, '段疆域，原有', features.length, '段');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const at = process.argv.indexOf('--source');
  await build(at > 0 ? resolve(process.argv[at + 1]) : null);
}
