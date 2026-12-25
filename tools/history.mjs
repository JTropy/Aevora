// 固定历史疆域来源。默认从原仓库取数，--source 指向已下载的同一版原始资料。
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const upstream = 'aourednik/historical-basemaps';
const revision = '2bc211ee968eef5706857a171e68c199ae47c80f';
const output = fileURLToPath(new URL('../web/data/history/', import.meta.url));
const run = promisify(execFile);

async function fetchSource(url) {
  const { stdout } = await run('curl', [
    '-fsSL', '--max-time', '90', '--retry', '3', url,
  ], { encoding: 'buffer', maxBuffer: 8 * 1024 * 1024 });
  return stdout;
}

export function yearOf(path) {
  const match = /^geojson\/world_(bc)?([0-9]+)\.geojson$/.exec(path);
  if (!match) return null;
  const year = Number(match[2]) * (match[1] ? -1 : 1);
  return year !== 0 && year >= -3000 && year <= 2012 ? year : null;
}

function field(text) {
  const value = typeof text === 'string' ? text.trim() : '';
  // 原档少数条目的关系字段误填数字、问号或布尔字面量。
  return /^(?:\?|\d+|true|false)$/i.test(value) ? '' : value;
}

function properties(raw) {
  return {
    NAME: field(raw.NAME),
    SUBJECTO: field(raw.SUBJECTO),
    PARTOF: field(raw.PARTOF),
    BORDERPRECISION: [1, 2, 3].includes(raw.BORDERPRECISION) ? raw.BORDERPRECISION : 0,
    TYPE: field(raw.TYPE ?? raw.type),
  };
}

function equal(a, b) {
  return a?.[0] === b[0] && a?.[1] === b[1];
}

function ring(points, exterior) {
  if (!Array.isArray(points)) return null;
  const clean = [];
  for (const point of points) {
    if (!Array.isArray(point)) return null;
    const [x, y] = point;
    if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 180 || Math.abs(y) > 90) return null;
    if (equal(clean.at(-1), point)) continue;
    // 有的“面”只沿同一条线来回走，先折掉这种原路返回的线段。
    if (equal(clean.at(-2), point)) clean.pop();
    else clean.push([x, y]);
  }
  if (clean.length < 3) return null;
  if (!equal(clean.at(-1), clean[0])) clean.push(clean[0]);
  if (clean.length < 4) return null;

  // 相对于首点计算有向面积，保留小岛细节。外环逆时针，内环顺时针。
  const [x, y] = clean[0];
  let area = 0;
  for (let i = 1; i < clean.length; i++) {
    const [ax, ay] = clean[i - 1], [bx, by] = clean[i];
    area += (ax - x) * (by - y) - (bx - x) * (ay - y);
  }
  if (area === 0) return null;
  return (area > 0) === exterior ? clean : clean.reverse();
}

function polygon(raw) {
  if (!Array.isArray(raw)) return null;
  const outer = ring(raw[0], true);
  if (!outer) return null;
  return [outer, ...raw.slice(1).map(r => ring(r, false)).filter(Boolean)];
}

export function normalize(raw) {
  if (raw?.type !== 'FeatureCollection' || !Array.isArray(raw.features)) throw Error('预期 GeoJSON FeatureCollection');
  const features = [];
  for (const [index, feature] of raw.features.entries()) {
    if (feature?.type !== 'Feature') continue;
    const geometry = feature.geometry;
    const polygons = geometry?.type === 'Polygon' ? [geometry.coordinates]
      : geometry?.type === 'MultiPolygon' ? geometry.coordinates : null;
    if (!Array.isArray(polygons)) continue;
    const coordinates = polygons.map(polygon).filter(Boolean);
    if (!coordinates.length) continue;
    features.push({
      type: 'Feature', id: index + 1, properties: properties(feature.properties ?? {}),
      geometry: { type: 'MultiPolygon', coordinates },
    });
  }
  return { type: 'FeatureCollection', features };
}

async function build(folder) {
  const read = path => folder ? readFile(join(folder, path)) :
    fetchSource('https://raw.githubusercontent.com/' + upstream + '/' + revision + '/' + path);
  // 仓库自带的 index.json 会漏掉年份，按同一提交的完整文件树枚举。
  const tree = JSON.parse(await (folder ? read('tree.json') :
    fetchSource('https://api.github.com/repos/' + upstream + '/git/trees/' + revision + '?recursive=1')));
  if (tree.sha !== revision || tree.truncated) throw Error('原仓库文件树版本不匹配或不完整');
  const files = tree.tree.filter(f => f.type === 'blob' && yearOf(f.path) !== null)
    .sort((a, b) => yearOf(a.path) - yearOf(b.path));
  const years = files.map(f => yearOf(f.path));
  if (years.length !== 54 || new Set(years).size !== years.length) throw Error('原始疆域年份缺失或重复');
  async function verified(file) {
    const bytes = await read(file.path);
    const blob = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
    if (blob !== file.sha) throw Error('原文件校验失败 ' + file.path);
    return bytes;
  }
  await mkdir(output, { recursive: true });
  const license = tree.tree.find(f => f.path === 'LICENSE');
  await writeFile(join(output, 'LICENSE'), await verified(license));
  const snapshots = [];
  for (let i = 0; i < files.length; i += 4) {
    const rows = await Promise.all(files.slice(i, i + 4).map(async file => {
      const year = yearOf(file.path);
      const raw = JSON.parse(await verified(file));
      const { features: original } = raw;
      const data = normalize(raw);
      if (!data.features.length) throw Error('没有有效疆域 ' + file.path);
      const bytes = Buffer.from(JSON.stringify(data));
      await writeFile(join(output, year + '.json.gz'), gzipSync(bytes, { level: 9 }));
      return {
        year, path: file.path, blob: file.sha, original: original.length,
        features: data.features.length, named: data.features.filter(f => f.properties.NAME).length,
        geojsonSHA256: createHash('sha256').update(bytes).digest('hex'),
      };
    }));
    snapshots.push(...rows);
  }
  const manifest = {
    repository: 'https://github.com/' + upstream,
    revision, license: 'GPL-3.0', licenseBlob: license.sha, snapshots,
  };
  await writeFile(join(output, 'sources.json'), JSON.stringify(manifest, null, 2) + '\n');
  await writeFile(join(output, 'index.json'), JSON.stringify(years) + '\n');
  console.log('已写入', snapshots.length, '份疆域，共', snapshots.reduce((n, s) => n + s.features, 0), '个面要素');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--source')) throw Error('用法见 docs/疆域数据.md');
  await build(args[1]);
}
