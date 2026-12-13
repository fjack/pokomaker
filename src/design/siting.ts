import { size } from '../catalog'
import { get, pos, pattern, templates, transform, water, type Space, type Pt, type Zone } from '../world'
import { protectedAt, objectKey, type Original } from './data'

export type Trial = {
  p: Pt
  id: number
  r: number
  mirror: boolean
  bounds?: Zone
  mode: 'fit' | 'corner' | 'fixed'
  manual: number
  work: boolean
  wet: boolean
}
export type Site = Pt & { r: number; base: number; dig: number; fill: number; objects: number }
export type Surface = { w: number; d: number; height: Int16Array; exclude: Uint8Array; original: Uint8Array }
export function surface(
  s: Space,
  map: number,
  blank: boolean,
  objects: Original[] = [],
  avoidWork = true,
): Surface {
  const w = s.width,
    d = s.depth,
    n = w * d,
    height = new Int16Array(n),
    exclude = new Uint8Array(n),
    original = new Uint8Array(n)
  const keep = protectedAt(s),
    removed = new Set(s.design?.flags?.filter((f) => f.action === '拆除').map(objectKey))
  for (let z = 0, i = 0; z < d; z++)
    for (let x = 0; x < w; x++, i++) {
      const a = get(s, map, x, z, '规划', blank),
        k = pos(x, z)
      height[i] = a.h
      exclude[i] =
        a.missing || a.id === -11
          ? 1
          : keep.has(k)
            ? 2
            : a.sourceName === '熔岩'
              ? 8
              : avoidWork && s.plan.ground[k]
                ? 4
                : water(a.id)
                  ? 3
                  : 0
    }
  for (const b of s.plan.items) {
    const [u, , v] = size(b.id, b.r)
    for (let j = Math.max(0, b.z); j < Math.min(d, b.z + v); j++)
      for (let i = Math.max(0, b.x); i < Math.min(w, b.x + u); i++) exclude[j * w + i] = 5
  }
  for (const o of objects) if (!removed.has(objectKey(o))) original[o.z * w + o.x] = 1
  return { w, d, height, exclude, original }
}
export type Footprint = { w: number; d: number; levels: Int16Array; max: number }
export function footprint(id: number, r: number, mirror = false): Footprint {
  const t = templates[id],
    { tiles, blocks } = pattern(id)
  const w = r % 2 ? t.d : t.w,
    d = r % 2 ? t.w : t.d
  const levels = new Int16Array(w * d)
  for (const b of transform(tiles, t.w, t.d, r, mirror)) levels[b.x + b.z * w] = b.y
  return { w, d, levels, max: Math.max(...blocks.map((b) => b.y + size(b.id)[1])) }
}
export const siteErrors = [
  '',
  '缺失地表或边界',
  '已标为保留',
  '流体表面',
  '已有地形改造',
  '已有规划物件',
  '超出地图',
  '超出高度范围',
  '熔岩',
]
function medianHeight(hist: Int32Array, area: number, first: number, min: number, max: number) {
  let n = 0,
    lo = min,
    hi = min
  for (let i = min; i <= max; i++) {
    n += hist[i + 140]
    if (n < area / 2) continue
    lo = i
    while (n === area / 2 && i < max) n += hist[++i + 140]
    hi = i
    break
  }
  return Math.max(lo, Math.min(hi, first))
}
export function survey(
  a: Surface,
  t: Footprint,
  p: Pt,
  mode: 'fit' | 'corner' | number = 'fit',
  allowWater = false,
) {
  const { x, z } = p,
    w = t.w,
    d = t.d
  const cells: number[] = [],
    hist = new Int32Array(281),
    counts = new Int32Array(siteErrors.length)
  let objects = 0,
    min = 140,
    max = -140
  if (x < 0 || z < 0 || x + w > a.w || z + d > a.d) counts[6] = 1
  const corner = a.height[x + z * a.w]
  if (!counts[6])
    for (let j = 0, k = 0; j < d; j++)
      for (let i = 0; i < w; i++, k++) {
        const b = (z + j) * a.w + x + i,
          v = a.height[b] - t.levels[k]
        if (a.exclude[b]) counts[a.exclude[b]]++
        objects += a.original[b]
        cells.push(v)
        hist[140 + v]++
        min = Math.min(min, v)
        max = Math.max(max, v)
      }
  const fit = medianHeight(hist, w * d, corner, min, max)
  const base = mode === 'fit' ? fit : mode === 'corner' ? corner : mode
  if (!Number.isInteger(base) || base + t.max > 128 || base < -126) counts[7] = 1
  const errors = Array.from(counts, (n, i) =>
    n && !(i === 3 && allowWater) ? siteErrors[i] + (i < 6 ? ' ' + n + ' 格' : '') : '',
  ).filter(Boolean)
  let dig = 0,
    fill = 0,
    old = 0
  for (const n of cells) {
    dig += Math.max(0, n - base)
    fill += Math.max(0, base - n)
    old += Math.abs(corner - n)
  }
  return { base, dig, fill, old, corner, fit, objects, errors, counts, delta: cells.map((n) => base - n) }
}
// One histogram per worker, no sorting of hundreds of cells per candidate.
export function findSites(a: Surface, id: number, mirror = false, bounds?: Zone) {
  const sites: Site[] = [],
    hist = new Int32Array(281)
  const x0 = bounds?.x ?? 0,
    z0 = bounds?.z ?? 0,
    x1 = bounds ? x0 + bounds.w : a.w,
    z1 = bounds ? z0 + bounds.d : a.d
  for (let r = 0; r < 4; r++) {
    const t = footprint(id, r, mirror),
      n = t.w * t.d
    for (let z = z0; z <= z1 - t.d; z++) {
      candidate: for (let x = x0; x <= x1 - t.w; x++) {
        let min = 140,
          max = -140,
          objects = 0,
          k = 0
        hist.fill(0)
        for (let j = 0; j < t.d; j++) {
          let b = (z + j) * a.w + x
          for (let i = 0; i < t.w; i++, b++, k++) {
            if (a.exclude[b]) {
              x += i
              continue candidate
            }
            const v = a.height[b] - t.levels[k]
            hist[v + 140]++
            min = Math.min(min, v)
            max = Math.max(max, v)
            objects += a.original[b]
          }
        }
        const base = medianHeight(hist, n, a.height[z * a.w + x], min, max)
        if (base + t.max > 128 || base < -126) continue
        let dig = 0,
          fill = 0
        for (let h = min; h <= max; h++) {
          const cost = (h - base) * hist[h + 140]
          if (cost > 0) dig += cost
          else fill -= cost
        }
        sites.push({ x, z, r, base, dig, fill, objects })
      }
    }
  }
  sites.sort(
    (a, b) => a.dig + a.fill - b.dig - b.fill || a.objects - b.objects || a.x - b.x || a.z - b.z || a.r - b.r,
  )
  const top: Site[] = []
  for (const s of sites) {
    if (!top.some((t) => Math.abs(s.x - t.x) < 12 && Math.abs(s.z - t.z) < 12)) top.push(s)
    if (top.length === 3) break
  }
  return top
}
