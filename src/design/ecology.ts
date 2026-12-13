import habitats from './habitats.json'
import { catalog, list, size } from '../catalog'
import { get, overlap, pos, water, inBounds, type Block, type Pt, type Space, type Zone } from '../world'
import { inArea, protectedAt, objectKey, type Original } from './data'

export { habitats }
export type Habitat = (typeof habitats)[number]
type Part = Habitat['items'][number]
const groups: Record<string, number[]> = {
  '大树（任意）': [1229, 710, 1235],
  '树果树（任意）': [710],
  '草（任意）': [1201],
  '椅子（任意）': [1328, 465, 1985, 2046, 1338],
  '椅子（长）': [2047, 1351, 1517, 1339],
  '桌子（任意）': [1340, 1324, 466, 2048, 2088],
  '桌子（大）': [466, 1324],
  '植栽（任意）': [2051],
  '床铺（任意）': [1326, 464, 1833],
  '照明（任意）': [1353, 1521, 2050, 449, 1330, 1622, 2101],
  '路灯（任意）': [1521, 3381, 1703],
  '树桩（任意）': [1231],
  '菜田（任意）': [1005, 1006],
  '花篱（任意）': [778],
  '牌子（任意）': [1561],
  '分隔物（任意）': [679, 1520],
  '台座／展示台': [1528],
}
export function choices(part: Part) {
  if (part.id) return [part.id]
  if (groups[part.name]) return groups[part.name]
  const stem = part.name.split('（')[0]
  return list.filter((i) => i.name.includes(stem)).map((i) => i.id)
}
export function evidence(s: Space, map: number, blank: boolean, a: Zone, originals: Original[] = []) {
  const clues = new Set<string>(),
    ground = (x: number, z: number) => get(s, map, x, z, '规划', blank)
  for (let z = a.z - 1; z <= a.z + a.d; z++)
    for (let x = a.x - 1; x <= a.x + a.w; x++) {
      if (!inBounds(s, x, z)) continue
      const g = ground(x, z)
      if (g.missing) continue
      if (water(g.id) && g.sourceName !== '熔岩') clues.add('水边')
      if (g.sourceName === '海水') {
        clues.add('海边')
        clues.add('海底')
      }
      if (g.sourceName) clues.add(g.sourceName)
      if (g.h >= (s.initial?.datum ?? 0) + 5) clues.add('高处')
    }
  const removed = new Set(s.design?.flags?.filter((t) => t.action === '拆除').map(objectKey))
  for (const o of originals)
    if (inArea(o, a) && !removed.has(objectKey(o))) {
      if (catalog[o.id]?.kind === 'tree') clues.add('树荫')
      if (catalog[o.id]?.kind === 'light') clues.add('照明')
    }
  const pool = s.plan.items.filter((b) => inArea(b, a))
  for (const b of pool) {
    if (catalog[b.id].kind === 'tree') clues.add('树荫')
    if (catalog[b.id].kind === 'light') clues.add('照明')
  }
  return { clues, pool }
}
export function recommend(h: Habitat, e: ReturnType<typeof evidence>) {
  const match = h.tags.filter((t) => e.clues.has(t)).length
  const existing = h.items.filter((t) => e.pool.some((o) => choices(t).includes(o.id))).length
  return (
    match * 4 -
    (h.tags.length - match) * 2 +
    existing * 3 +
    (h.items.every((p) => p.count && choices(p).length) ? 1 : 0)
  )
}
// Place compact, non-overlapping suggestions. Only a trial layout, not a spawn rule.
export function habitatDraft(
  s: Space,
  map: number,
  blank: boolean,
  a: Zone,
  h: Habitat,
  ids: number[],
  counts: number[],
  originals: Original[] = [],
) {
  const { pool, clues } = evidence(s, map, blank, a, originals),
    keep = protectedAt(s)
  const used = new Set<Block>(),
    blocks: Block[] = [],
    spots: Pt[] = []
  const ground = (x: number, z: number) => get(s, map, x, z, '规划', blank)
  for (let z = a.z; z < a.z + a.d; z++)
    for (let x = a.x; x < a.x + a.w; x++) if (inBounds(s, x, z)) spots.push({ x, z })
  const dist = ({ x, z }: Pt) => (x - a.x - (a.w - 1) / 2) ** 2 + (z - a.z - (a.d - 1) / 2) ** 2
  spots.sort((a, b) => dist(a) - dist(b))
  const wet = h.tags.some((t) => ['海边', '水边', '温泉', '泥水'].includes(t))
  const nearWater = (p: Pt) =>
    [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ].some(([x, z]) => {
      if (!inBounds(s, p.x + x, p.z + z)) return false
      const g = ground(p.x + x, p.z + z)
      return h.tags.includes('海边') ? g.sourceName === '海水' : water(g.id) && g.sourceName !== '熔岩'
    })
  if (wet) spots.sort((a, b) => Number(nearWater(b)) - Number(nearWater(a)))
  const existing = s.plan.items.filter(
    (b) =>
      b.x < a.x + a.w && b.z < a.z + a.d && b.x + size(b.id, b.r)[0] > a.x && b.z + size(b.id, b.r)[2] > a.z,
  )
  const fits = (x: number, z: number, id: number, r = 0) => {
    const [w, bh, d] = size(id, r),
      g = ground(x, z)
    if (
      x < a.x ||
      z < a.z ||
      x + w > a.x + a.w ||
      z + d > a.z + a.d ||
      !inBounds(s, x + w - 1, z + d - 1) ||
      g.h + bh > 128
    )
      return
    for (let j = z; j < z + d; j++)
      for (let i = x; i < x + w; i++) {
        const v = ground(i, j)
        if (
          v.missing ||
          v.h !== g.h ||
          v.id === -11 ||
          v.sourceName === '熔岩' ||
          water(v.id) !== (id === 1221) ||
          keep.has(pos(i, j))
        )
          return
      }
    const b = { x, z, id, r, y: g.h }
    if (!existing.some((t) => overlap(t, b)) && !blocks.some((t) => overlap(t, b))) return b
  }
  let unresolved = false
  const parts = h.items.map((part, i) => {
    const id = ids[i] ?? choices(part)[0],
      n = counts[i] ?? part.count
    const allowed = ids[i] ? [id] : choices(part)
    const matches = pool.filter((b) => !used.has(b) && allowed.includes(b.id))
    let reuse = matches.slice(0, n),
      added: Block[] = []
    if (!n || !id) unresolved = true
    if (id && n === 4 && ['bush', 'flower'].includes(catalog[id].kind)) {
      // Only count existing plants that actually belong to the same level 2x2.
      const byCell = new Map(matches.map((b) => [pos(b.x, b.z), b]))
      reuse = []
      for (const { x, z } of spots) {
        if (x + 1 >= a.x + a.w || z + 1 >= a.z + a.d) continue
        const group = [
          [x, z],
          [x + 1, z],
          [x, z + 1],
          [x + 1, z + 1],
        ]
        const old: Block[] = [],
          fresh: Block[] = []
        const h = ground(x, z).h
        if (
          !group.every(([u, v]) => {
            const present = byCell.get(pos(u, v))
            const b = present || fits(u, v, id)
            if (!b || b.y !== h || ground(u, v).h !== h) return false
            if (present) old.push(b)
            else fresh.push(b)
            return true
          })
        )
          continue
        if (old.length > reuse.length || (!added.length && !reuse.length)) {
          reuse = old
          added = fresh
        }
        if (old.length === Math.min(matches.length, 4)) break
      }
    } else if (id) {
      for (const { x, z } of spots) {
        if (added.length >= n - reuse.length) break
        const b = fits(x, z, id) || fits(x, z, id, 1)
        if (b) added.push(b)
      }
    }
    reuse.forEach((t) => used.add(t))
    blocks.push(...added)
    const need = n - reuse.length,
      left = need - added.length
    if (left) unresolved = true
    return { part, id, n, have: reuse.length, need, left }
  })
  return { blocks, parts, clues, unresolved }
}

export const fields = ['亮度', '温度', '湿润度'] as const
export type Field = (typeof fields)[number]
export function influence(s: Space, map: number, blank: boolean, field: Field, radius: number) {
  const w = s.width,
    d = s.depth,
    result = new Float32Array(w * d)
  const sources: { x: number; z: number; power: number; name: string }[] = []
  function add(x: number, z: number, power: number, name: string, area = false) {
    const r = area ? radius : 0
    if (area) sources.push({ x, z, power, name })
    for (let j = Math.max(0, z - r); j <= Math.min(d - 1, z + r); j++)
      for (let i = Math.max(0, x - r); i <= Math.min(w - 1, x + r); i++) {
        const dist = Math.hypot(i - x, j - z)
        if (dist <= r) result[j * w + i] += power * (1 - dist / (r + 1))
      }
  }
  if (field !== '亮度' && map >= 0) {
    const wet = new Uint8Array(w * d)
    for (let z = 0; z < d; z++)
      for (let x = 0; x < w; x++) {
        const a = get(s, map, x, z, '规划', blank)
        if (field === '温度' && ['熔岩', '温泉'].includes(a.sourceName || ''))
          add(x, z, 1, a.sourceName!, true)
        if (field === '湿润度' && water(a.id) && a.sourceName !== '熔岩') wet[z * w + x] = 1
      }
    for (let i = 0; i < wet.length; i++)
      if (wet[i]) {
        const x = i % w,
          z = Math.floor(i / w)
        const edge =
          (x > 0 && !wet[i - 1]) ||
          (x < w - 1 && !wet[i + 1]) ||
          (z > 0 && !wet[i - w]) ||
          (z < d - 1 && !wet[i + w])
        add(x, z, edge ? 0.4 : 1, '水域', edge)
      }
  }
  for (const b of s.plan.items) {
    const it = catalog[b.id],
      k = it.kind,
      id = b.id
    if (field === '亮度' && ['roof', 'ridge'].includes(k)) {
      add(b.x, b.z, -1, it.name)
      continue
    }
    const power =
      field === '亮度'
        ? Number(k === 'light')
        : field === '温度'
          ? [1280, 1297, 1778, 1377].includes(id)
            ? 1
            : [1096, 1298, 1698].includes(id)
              ? -1
              : 0
          : id === 1299
            ? -1
            : [1300, 1382, 1800].includes(id)
              ? 1
              : it.cat === '自然' && k !== 'rock'
                ? 0.3
                : 0
    if (power) add(b.x, b.z, power, it.name, true)
  }
  return { result, sources }
}
