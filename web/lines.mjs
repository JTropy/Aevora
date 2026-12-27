// Display geometry only. Keep the original polygons for picking and history.
const mix = (a,b,t) => [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t]
const rounded = p => p.map(v=>Math.round(v*1e6)/1e6)
const length = (a,b) => Math.sqrt((a[0]-b[0])**2+(a[1]-b[1])**2)

// Split each border at every vertex on it, even when a neighbouring ring
// encodes the same stretch in the opposite direction with extra vertices.
function network(data) {
  const nodes=new Map(), rings=[]
  function node(p) {
    const k=p[0]+','+p[1]
    if(!nodes.has(k)) nodes.set(k,{p,edges:new Set()})
    return nodes.get(k)
  }
  for(const {geometry:g} of data.features) {
    for(const poly of g.type==='Polygon'?[g.coordinates]:g.coordinates)
      for(const ring of poly) rings.push(ring.map(node))
  }
  const order=[0,1].map(k=>[...nodes.values()].sort((a,b)=>a.p[k]-b.p[k]))
  function join(a,b) {a.edges.add(b); b.edges.add(a)}
  for(const ring of rings) for(let i=1;i<ring.length;i++) {
    const a=ring[i-1], b=ring[i]
    if(a===b)continue
    const dx=b.p[0]-a.p[0], dy=b.p[1]-a.p[1]
    const k=Math.abs(dx)<Math.abs(dy)?0:1, list=order[k]
    const min=Math.min(a.p[k],b.p[k]), max=Math.max(a.p[k],b.p[k])
    let lo=0, hi=list.length
    while(lo<hi) {
      const mid=(lo+hi)>>1
      if(list[mid].p[k]<min)lo=mid+1
      else hi=mid
    }
    const cuts=[]
    for(;lo<list.length && list[lo].p[k]<=max;lo++) {
      const v=list[lo]
      if(v===a||v===b)continue
      const x=v.p[0]-a.p[0], y=v.p[1]-a.p[1], t=k?x/dx:y/dy
      if(t>0 && t<1 && Math.abs(x*dy-y*dx)<1e-10)cuts.push({t,v})
    }
    let last=a
    for(const {v} of cuts.sort((l,r)=>l.t-r.t)){join(last,v);last=v}
    join(last,b)
  }
  return nodes.values()
}

// The digitised district contours have frequent 0.02° stair steps. Diffuse
// those steps locally, never moving a vertex by more than 0.017°. Retain
// isolated straight walls and long right angles. Junctions are chain ends.
function soften(path,loop) {
  if(path.length<=3 || (loop && path.length<=5))return path
  const src=loop?path.slice(0,-1):path, n=src.length
  const fixed=src.map((b,i)=>{
    if(!loop && (!i||i===n-1))return true
    const a=src[(i+n-1)%n], c=src[(i+1)%n]
    return ((a[0]===b[0]&&b[1]===c[1])||(a[1]===b[1]&&b[0]===c[0]))
      && Math.min(length(a,b),length(b,c))>=.13
  })
  let pts=src
  for(let pass=0;pass<4;pass++) {
    pts=pts.map((b,i)=>{
      if(fixed[i])return b
      const a=pts[(i+n-1)%n], c=pts[(i+1)%n]
      const ab=length(a,b), bc=length(b,c)
      if(!ab||!bc)return b
      const candidate=mix(b,mix(a,c,ab/(ab+bc)),.58)
      const d=length(src[i],candidate)
      return d>.017?mix(src[i],candidate,.017/d):candidate
    })
  }
  const out=[]
  function push(p) {
    const prev=out.at(-1)
    if(!prev||p[0]!==prev[0]||p[1]!==prev[1])out.push(p)
  }
  for(let i=0;i<n;i++) {
    const b=pts[i], a=pts[(i+n-1)%n], c=pts[(i+1)%n]
    const ab=length(a,b), bc=length(b,c)
    if(fixed[i]||!ab||!bc){push(b);continue}
    const cos=((b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]))/(ab*bc)
    if(cos>.995||cos<-.95){push(rounded(b));continue}
    // Trim at most halfway along either adjacent segment. The quadratic
    // stays within another 0.014° of the adjusted polyline.
    const start=mix(b,a,Math.min(.5,.028/ab)), end=mix(b,c,Math.min(.5,.028/bc))
    const steps=cos>.8?2:4
    for(let j=0;j<=steps;j++){
      const t=j/steps
      push(rounded(mix(mix(start,b,t),mix(b,end,t),t)))
    }
  }
  if(loop)push(out[0])
  return out.length>=(loop?4:2)?out:path
}

export function districtLines(data) {
  const nodes=[...network(data)], lines=[]
  const ends=nodes.filter(v=>v.edges.size!==2)
  const junctions=new Set(ends)
  // First walk junction-to-junction paths, then isolated rings and islands.
  for(const start of [...ends,...nodes])while(start.edges.size) {
    let v=start
    const path=[v.p]
    do {
      const w=v.edges.values().next().value
      v.edges.delete(w);w.edges.delete(v)
      path.push(w.p);v=w
    } while(v!==start && !junctions.has(v))
    lines.push(soften(path,v===start&&!junctions.has(start)))
  }
  return {type:'FeatureCollection',features:lines.map(coordinates=>({
    type:'Feature',properties:{},geometry:{type:'LineString',coordinates}
  }))}
}

// Keep river mouths and confluences pinned. Only trim appreciable bends;
// short or nearly straight runs retain their original vertices.
export function waterLines(data) {
  // The water file uses 4 decimal places. A numeric key avoids allocating
  // a string for each river vertex and leaves one digit of spare precision.
  const ends=new Set(), key=p=>Math.round(p[0]*1e5)+4e7*Math.round(p[1]*1e5)
  for(const {geometry:g} of data.features) {
    const parts=g.type==='LineString'?[g.coordinates]:g.type==='MultiLineString'?g.coordinates:[]
    for(const p of parts)if(p.length){ends.add(key(p[0]));ends.add(key(p.at(-1)))}
  }
  function smooth(line) {
    if(line.length<3)return line
    const out=[line[0]]
    for(let i=1;i<line.length-1;i++) {
      const a=line[i-1],b=line[i],c=line[i+1],ab=length(a,b),bc=length(b,c)
      const cos=((b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]))/(ab*bc)
      if(!(cos<.92 && cos>-.98)||Math.min(ab,bc)<.002||Math.max(ab,bc)>1||ends.has(key(b))) {
        out.push(b);continue
      }
      const d=Math.min(ab*.25,bc*.25,.006)
      out.push(rounded(mix(b,a,d/ab)),rounded(mix(b,c,d/bc)))
    }
    out.push(line.at(-1))
    return out
  }
  return {...data,features:data.features.map(f=>{
    const g=f.geometry
    if(g.type!=='LineString'&&g.type!=='MultiLineString')return f
    const coordinates=g.type==='LineString'?smooth(g.coordinates):g.coordinates.map(smooth)
    return {...f,geometry:{...g,coordinates}}
  })}
}

// Display-only topological smoothing for coarse historical territories
// (BORDERPRECISION !== 3). Shared borders between adjacent polities are
// extracted as canonical undirected arcs between fixed junctions so that
// neighbouring polygons deform identically with zero gaps or overlaps.
// Fine coastlines (short segments) and modern legal borders (BP === 3) are kept.
const vkey = p => Math.round(p[0]*1e5) + ',' + Math.round(p[1]*1e5)

function hashPair(ka, kb) {
  let h = 2166136261
  const s = ka + '|' + kb
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) / 4294967296
}

function subdivideSegment(a, b) {
  const len = length(a, b)
  if (len <= 0.48) return [a, b]
  const ka = vkey(a), kb = vkey(b)
  const flip = kb < ka
  const p0 = flip ? b : a, p1 = flip ? a : b
  const k0 = flip ? kb : ka, k1 = flip ? ka : kb
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1]
  const nx = -dy / len, ny = dx / len
  const h1 = hashPair(k0, k1), h2 = hashPair(k1, k0)
  const phi1 = h1 * Math.PI * 2, phi2 = h2 * Math.PI * 2
  const sign = h1 < 0.5 ? -1 : 1
  const amp = Math.min(len * 0.048, 0.18)
  const steps = Math.min(12, Math.max(3, Math.round(len / 0.34)))
  const pts = [p0]
  for (let j = 1; j < steps; j++) {
    const t = j / steps
    const env = Math.sin(Math.PI * t)
    const wave = sign * (0.72 * Math.sin(Math.PI * t + phi1) + 0.28 * Math.sin(2 * Math.PI * t + phi2)) * env
    const off = amp * wave
    pts.push(rounded([p0[0] + dx * t + nx * off, p0[1] + dy * t + ny * off]))
  }
  pts.push(p1)
  return flip ? pts.reverse() : pts
}

function smoothTerritoryArc(pts, loop) {
  const n = pts.length
  if (n < 2) return pts
  // Pass 1: round coarse corners at their true segment scale before subdividing.
  const roundedPts = []
  function pushTo(arr, p) {
    const prev = arr.at(-1)
    if (!prev || p[0] !== prev[0] || p[1] !== prev[1]) arr.push(p)
  }
  if (n >= 3) {
    for (let i = 0; i < n; i++) {
      const b = pts[i]
      if (!loop && (i === 0 || i === n - 1)) { pushTo(roundedPts, b); continue }
      const a = pts[(i + n - 1) % n], c = pts[(i + 1) % n]
      const ab = length(a, b), bc = length(b, c)
      if (!ab || !bc || Math.max(ab, bc) < 0.22) { pushTo(roundedPts, b); continue }
      const cos = ((b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])) / (ab * bc)
      if (cos > 0.992 || cos < -0.95) { pushTo(roundedPts, b); continue }
      const r = Math.min(ab * 0.36, bc * 0.36, 0.72)
      const start = mix(b, a, r / ab), end = mix(b, c, r / bc)
      const steps = cos > 0.7 ? 4 : 6
      for (let j = 0; j <= steps; j++) {
        const t = j / steps
        pushTo(roundedPts, rounded(mix(mix(start, b, t), mix(b, end, t), t)))
      }
    }
  } else {
    for (const p of pts) pushTo(roundedPts, p)
  }
  const base = roundedPts.length >= (loop ? 3 : 2) ? roundedPts : pts
  // Pass 2: gently curve any remaining long straight runs deterministically.
  const out = []
  const m = base.length, count = loop ? m : m - 1
  for (let i = 0; i < count; i++) {
    const seg = subdivideSegment(base[i], base[(i + 1) % m])
    for (let j = 0; j < seg.length - 1; j++) pushTo(out, seg[j])
  }
  if (!loop) pushTo(out, base[m - 1])
  return out.length >= (loop ? 3 : 2) ? out : base
}

function canonicalReversed(keys) {
  for (let i = 0, j = keys.length - 1; i < j; i++, j--) {
    if (keys[i] !== keys[j]) return keys[j] < keys[i]
  }
  return false
}

export function territoryPolygons(data) {
  if (!data?.features?.length) return data
  const coarse = f => f.properties?.BORDERPRECISION !== 3
    && (f.geometry?.type === 'Polygon' || f.geometry?.type === 'MultiPolygon')
  if (!data.features.some(coarse)) return data

  const adj = new Map()
  const link = (ka, kb) => {
    if (ka === kb) return
    let sa = adj.get(ka); if (!sa) adj.set(ka, sa = new Set())
    let sb = adj.get(kb); if (!sb) adj.set(kb, sb = new Set())
    sa.add(kb); sb.add(ka)
  }
  for (const f of data.features) {
    if (!coarse(f)) continue
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
    for (const poly of polys) {
      for (const ring of poly) {
        for (let i = 1; i < ring.length; i++) link(vkey(ring[i - 1]), vkey(ring[i]))
      }
    }
  }

  const arcCache = new Map()
  function smoothOpenArc(seg) {
    const keys = seg.map(vkey)
    const rev = canonicalReversed(keys)
    const normKeys = rev ? [...keys].reverse() : keys
    const cacheKey = normKeys.join(';')
    let smoothed = arcCache.get(cacheKey)
    if (!smoothed) {
      const normPts = rev ? [...seg].reverse() : seg
      smoothed = smoothTerritoryArc(normPts, false)
      arcCache.set(cacheKey, smoothed)
    }
    return rev ? [...smoothed].reverse() : smoothed
  }

  function smoothRing(ring) {
    if (ring.length < 4) return ring
    const pts = ring.slice(0, -1), n = pts.length
    const cuts = []
    for (let i = 0; i < n; i++) {
      if ((adj.get(vkey(pts[i]))?.size ?? 0) !== 2) cuts.push(i)
    }
    if (!cuts.length) {
      const loop = smoothTerritoryArc(pts, true)
      return loop.length >= 3 ? [...loop, loop[0]] : ring
    }
    const out = []
    for (let c = 0; c < cuts.length; c++) {
      const start = cuts[c], end = cuts[(c + 1) % cuts.length]
      const seg = []
      let i = start
      while (true) {
        seg.push(pts[i])
        if (i === end && seg.length > 1) break
        i = (i + 1) % n
        if (seg.length > n + 1) break
      }
      const smoothed = smoothOpenArc(seg)
      for (let j = c === 0 ? 0 : 1; j < smoothed.length; j++) out.push(smoothed[j])
    }
    if (out.length < 4) return ring
    if (out[0][0] !== out.at(-1)[0] || out[0][1] !== out.at(-1)[1]) out.push(out[0])
    return out
  }

  return {
    ...data,
    features: data.features.map(f => {
      if (!coarse(f)) return f
      const g = f.geometry
      const coordinates = g.type === 'Polygon'
        ? g.coordinates.map(smoothRing)
        : g.coordinates.map(poly => poly.map(smoothRing))
      return { ...f, geometry: { ...g, coordinates } }
    }),
  }
}
