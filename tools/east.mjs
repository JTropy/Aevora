// 江山时序的独立转换器。只解析公开的政权、一级政区，按上游格式读取分期，绝不执行外部脚本。
import { normalize } from './history.mjs';
import { spawn, execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import { promisify } from 'node:util';
import { writeFile, mkdir } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = 'DeanChensj/jiangshan-map';
const ref = '42da477e41883c320f02c636edbacbed5597b651';
const base = 'https://raw.githubusercontent.com/' + repo + '/' + ref + '/';
const output = fileURLToPath(new URL('../web/data/east/', import.meta.url));
const fetchArgs = ['-fsSL', '--max-time', '75'];
const fetchText = async url => (await promisify(execFile)('curl', [...fetchArgs, '--retry', '2', url], {
  maxBuffer: 8 * 1024 * 1024,
})).stdout;
const blobHash = file => createHash('sha1').update('blob ' + file.size + '\0');

export function phases(dynasties) {
  const result = [];
  for (const [i, d] of dynasties.entries()) {
    if (d.fromYear > 1948) break;
    const list = d.phases?.length ? d.phases : [{ until: d.toYear, snap: 's_' + d.key }];
    const end = Math.min((dynasties[i + 1]?.fromYear ?? d.toYear + 1) - 1, 1948);
    for (const [j, item] of list.entries()) {
      const from = j ? list[j-1].until : d.fromYear;
      const to = j === list.length-1 ? end : Math.min(item.until-1, end);
      if (from <= to) result.push({ from, to, file: item.snap, title: d.title });
    }
  }
  return result;
}

const qualified = (key, id) => id.includes('/') ? id : key + '/' + id;

// 本版本的 GeoJSON 为固定缩进，大部分要素先给出 id。
// 先从 snapshot 的白名单建立可读集合。其他要素逐行跳过，不解析属性或坐标。
export async function selectLayers(lines, key, extra = [], late = new Map()) {
  const local = new Set(extra);
  const data = { polities: [], regions: [], features: [] };
  let layer, features = false, body = null, id, ordinal = 0;
  const pending = new Map();
  for await (const line of lines) {
    if (!features) {
      if (line.startsWith('  "features":')) { features = true; continue; }
      const region = /^    "regionRef": "(.*?)"/.exec(line);
      if (region) data.regionRef = region[1];
      const begin = /^    "(polities|regions)": \[(.*)/.exec(line);
      if (begin) {
        layer = begin[1];
        if (begin[2].length) {
          data[layer] = JSON.parse('[' + begin[2].replace(/,$/, ''));
          layer = null;
        }
      } else if (layer && line.startsWith('    ]')) layer = null;
      else if (layer) data[layer].push(JSON.parse(line.trim().replace(/,$/, '')));
      if (line.startsWith('  },')) {
        for (const v of [...data.polities, ...data.regions]) local.add(qualified(key, v));
      }
      continue;
    }
    if (line === '    {') {
      id = late.get(++ordinal);
      if (id && local.has(id)) body = ['{'];
    } else if (line.startsWith('      "id": ')) {
      id = key + '/' + JSON.parse(line.slice(12).replace(/,$/, ''));
      if (!local.has(id)) continue;
      if (line.endsWith(',')) body = ['{'];
      else if (!body) pending.set(ordinal, id);
    } else if (body && line.startsWith('    }')) {
      const { geometry, properties } = JSON.parse(body.join('').replace(/,$/, '') + '}');
      const { title, role, anchor, category, kind } = properties;
      data.features.push([id, { geometry, properties: { NAME: title, role, anchor, category, kind } }]);
      body = null;
    } else if (body) body.push(line);
  }
  if (!features || body) throw Error('原文件格式异常 ' + key);
  return { data, pending };
}

async function fetchLayer(file, key, extra, late) {
  const curl = spawn('curl', [...fetchArgs, base + file.path], { stdio: ['ignore','pipe','inherit'] });
  const done = new Promise((ok, no) => { curl.once('error', no); curl.once('exit', ok); });
  const hash = blobHash(file);
  curl.stdout.on('data', bytes => hash.update(bytes));
  const lines = createInterface({ input: curl.stdout, crlfDelay: Infinity });
  let selected;
  try { selected = await selectLayers(lines, key, extra, late); }
  finally { if (!selected) curl.kill(); }
  const { data, pending } = selected;
  if (await done !== 0 || hash.digest('hex') !== file.sha) throw Error('读取或校验失败 ' + key);
  // 少数要素把 id 放在末尾。凭第一次读取的序号再流式取一次，避免缓存未知要素的坐标。
  if (pending.size && late) throw Error('无法识别后置编号 ' + key);
  if (pending.size) return fetchLayer(file, key, extra, pending);
  return data;
}

async function obtain() {
  const tree = JSON.parse(await fetchText('https://api.github.com/repos/' + repo + '/git/trees/' + ref + '?recursive=1'));
  if (tree.sha !== ref || tree.truncated) throw Error('文件树不完整或版本错误');
  const assets = new Map(tree.tree.map(f => [f.path, f]));
  const read = async path => {
    const text = await fetchText(base + path);
    const file = assets.get(path);
    if (blobHash(file).update(text).digest('hex') !== file.sha) throw Error('文件校验失败 ' + path);
    return text;
  };
  // 只提取声明中的纯 JSON 数组，脚本其余部分不参与计算。
  const src = await read('js/map_data.js');
  const index = phases(JSON.parse(src.match(/^window\.DYNASTY_DATA = (\[[\s\S]*?\n\]);/m)[1]));
  const paths = new Map(tree.tree.filter(f => /^data\/atlas\/.*\.geojson$/.test(f.path))
    .map(f => [basename(f.path, '.geojson'), f]));
  const keys = [...new Set(index.map(p => p.file))];
  if (index.length !== 233 || keys.length !== 233) throw Error('预期 233 个独立分期');
  const sources = new Map();
  const batches = async (ids, extra) => {
    let pos = 0;
    await Promise.all(Array.from({length: 6}, async () => {
      while (pos < ids.length) {
        const id = ids[pos++];
        const file = paths.get(id);
        if (!file || id === 's_prc' || id === 'neighbors') throw Error('无效历史分期 ' + id);
        let data;
        for (let i = 0; i < 3; i++) {
          try { data = await fetchLayer(file, id, extra); break; }
          catch (e) { if (i === 2) throw e; }
        }
        sources.set(id, data);
      }
    }));
  };
  await batches(keys);
  const wanted = new Set();
  const known = new Set();
  for (const [key, data] of sources) {
    for (const id of [...data.polities, ...data.regions]) wanted.add(qualified(key, id));
    for (const [id] of data.features) known.add(id);
  }
  // 有些政权要素只供别的年代引用，本地快照未列出。第二遍按所有年代的白名单取回。
  const missing = [...wanted].filter(id => !known.has(id));
  if (missing.length) await batches([...new Set(missing.map(s => s.split('/')[0]))], wanted);
  return { index, paths, sources, license: await read('LICENSE') };
}

export function collect(sources) {
  const lookup = new Map([...sources.values()].flatMap(s => s.features));
  const fromLayer = (key, refs, layer) => refs.map(id => {
    const ref = qualified(key, id);
    const f = lookup.get(ref);
    if (!f?.geometry || !f.properties.NAME) throw Error('缺少引用要素 ' + ref);
    return { type: 'Feature', properties: { ...f.properties, layer }, geometry: f.geometry };
  });
  function regions(key, visited = new Set()) {
    const item = sources.get(key);
    if (!item || visited.has(key)) throw Error('一级政区引用无效 ' + key);
    visited.add(key);
    if (item.regions.length || !item.regionRef) return fromLayer(key, item.regions, 'region');
    return regions(item.regionRef, visited);
  }
  return key => {
    const features = [...regions(key), ...fromLayer(key, sources.get(key).polities, 'polity')];
    const out = normalize({ type: 'FeatureCollection', features });
    if (out.features.length !== features.length) {
      const keep = new Set(out.features.map(f => f.id));
      const skipped = features.filter((_, i) => !keep.has(i + 1));
      throw Error('无效几何 ' + key + ' ' + skipped.map(f => f.properties.NAME).join(','));
    }
    for (const f of out.features) f.properties = features[f.id - 1].properties;
    return out;
  };
}

async function write({ index, sources, paths, license }) {
  const create = collect(sources);
  const logs = [];
  await mkdir(output, { recursive: true });
  for (const key of new Set(index.map(s => s.file))) {
    const fc = create(key);
    const bytes = Buffer.from(JSON.stringify(fc));
    const compressed = gzipSync(bytes, { level: 9 });
    const file = paths.get(key);
    const polities = fc.features.filter(f => f.properties.layer === 'polity').length;
    logs.push({
      file: key, path: file.path, blob: file.sha, bytes: compressed.length,
      polities, regions: fc.features.length - polities,
      geojsonSHA256: createHash('sha256').update(bytes).digest('hex'),
    });
    await writeFile(join(output, key + '.json.gz'), compressed);
  }
  const manifest = {
    credit: '基于江山时序 Jiangshan Atlas 的独立转换，并非官方产品。© 2026 DeanChensj。',
    repository: 'https://github.com/' + repo,
    revision: ref, license: 'GPL-3.0',
    sources: '政权层源自 https://github.com/aourednik/historical-basemaps ，一级区划由江山时序依史籍绘制。只含这两类示意边界，不含郡州府级图层。',
    changes: '2026-12-26 依据原分期展开引用，精简属性、转换环顺序及压缩为 GeoJSON 包。',
    snapshots: logs,
  };
  await writeFile(join(output, 'LICENSE'), license);
  await writeFile(join(output, 'sources.json'), JSON.stringify(manifest, null, 2) + '\n');
  await writeFile(join(output, 'index.json'), JSON.stringify(index, null, 2) + '\n');
  console.log('已导出', index.length, '个分期、', logs.length, '份地图，共', logs.reduce((n, f) => n + f.bytes, 0), '字节');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  await write(await obtain());
}
