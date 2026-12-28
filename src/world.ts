import type { BeaconSite } from './beaconSite'
import type { Design } from './design/data'
import maps from './terrain.json'
import { catalog, size } from './catalog'
import { beacon, beaconLot, beaconPattern, compactBeacon, shore } from './beacon'
import { giftHouse, giftPattern } from './giftHouse'
export const names = ['干巴巴荒野', '暗沉沉海边', '凸隆隆山地', '亮晶晶空岛', '空空镇', '冒泡泡海底', '云岛']
export { maps }
export type Pt = { x: number; z: number }
export type Block = Pt & { y: number; id: number; r: number; tint?: string; uid?: string }
export type Cell = { id: number; h: number; check?: boolean; sourceName?: string; missing?: boolean }
// Local Z-up imports use the engine's x,z plane and y height internally.
// Each five-digit hex group stores the surface Z (2) and material code (3).
export type InitialTerrain = {
  format: 'xyz-v1'
  rows: string[]
  materials: Record<number, { id: number; name: string }>
  datum: number
}
export type Zone = Pt & { w: number; d: number; name: string }
export type Layer = { items: Block[]; ground: Record<string, Cell> }
export type Space = {
  design?: Design
  winter?: boolean
  beacon?: Pt
  beaconSite?: BeaconSite
  initial?: InitialTerrain
  width: number
  depth: number
  base: Layer
  plan: Layer
  zones: Zone[]
  origin: Pt
  label: string
  photo?: { url: string; x: number; z: number; scale: number; alpha: number }
}
export type Project = {
  version: 1
  key: string
  map: number
  name: string
  spaces: Record<string, Space>
  stock: Record<string, number>
  done: string[]
  demo: boolean
  blank?: boolean
}
export type Stage = '初始' | '现状' | '规划'
export const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36)
export const hash = (x: number, z: number) => {
  const a = Math.sin(x * 456.73 + z * 354.556) * 43218
  return a - Math.floor(a)
}
export function layer(): Layer {
  return { items: [], ground: {} }
}
export function space(w: number, d: number, x: number, z: number): Space {
  return { width: w, depth: d, origin: { x, z }, label: '施工原点', base: layer(), plan: layer(), zones: [] }
}
export function create(map: number, demo = false, blank = false): Project {
  const n = maps[map].n * 8
  const [x, z] = [
    [151, 67],
    [113, 110],
    [136, 136],
    [176, 176],
    [192, 192],
    [136, 136],
    [184, 184],
  ][map]
  const s = space(n, n, x, z)
  const p: Project = {
    key: uid(),
    version: 1,
    name: demo ? '河畔小屋' : names[map] + '建设方案',
    map,
    spaces: { world: s },
    stock: {},
    done: [],
    demo,
    blank,
  }
  if (demo) {
    landscape(s)
    stamp(s, 0, x - 12, z - 10, 0, false)
    s.label = '庭院中心'
  }
  return p
}
export const pos = (x: number, z: number) => x + ',' + z
export const inBounds = (s: Space, x: number, z: number) => x >= 0 && z >= 0 && x < s.width && z < s.depth
export const water = (id: number) => id === 0 || id === -10
export function natural(map: number, x: number, z: number, blank = false): Cell {
  if (map < 0) return { h: 0, id: 1046 }
  if (blank) return { h: 0, id: -12 }
  const m = maps[map],
    code = m.grid[(z >> 3) * m.n + (x >> 3)]
  switch (code) {
    case 'W':
      return { h: -1, id: 0 }
    case 'B':
      return { h: -3, id: -10 }
    case 'X':
      return { h: -2, id: -11 }
    case 'R':
      return { h: map === 2 ? 4 : 2, id: map === 2 ? 1009 : 1007 }
    case 'S':
      return { h: 0, id: 1010 }
    case 'D':
      return { h: 0, id: 1001 }
    case 'P':
      return { h: 0, id: 1119 }
    case 'G':
      return { h: 0, id: 1002 }
    default:
      return { h: 0, id: -12 }
  }
}
export const colors: Record<number, string> = {
  0: '#46c3d5',
  [-10]: '#3a9aae',
  [-11]: '#b2ced0',
  [-12]: '#c8cabc',
}
export const colorOf = (id: number) => catalog[id]?.color || colors[id] || '#d1d1c5'
export const nameOf = (id: number) =>
  catalog[id]?.name ||
  ({ 0: '水面', '-10': '海床', '-11': '区域边缘', '-12': '待校准' } as Record<number, string>)[id] ||
  '未知'
function initialCell(t: InitialTerrain, x: number, z: number): Cell {
  const value = parseInt(t.rows[z]?.slice(x * 5, x * 5 + 5), 16)
  // The datum keeps the camera stable over gaps. It isn't a measured height.
  if (!value || x < 0) return { id: -12, h: t.datum, missing: true }
  const material = t.materials[value & 4095]
  return { id: material.id, h: value >> 12, sourceName: material.name }
}
export function get(s: Space, map: number, x: number, z: number, stage: Stage = '规划', blank = false): Cell {
  const k = pos(x, z)
  return (
    (stage === '规划' && s.plan.ground[k]) ||
    (stage !== '初始' && s.base.ground[k]) ||
    (s.initial ? initialCell(s.initial, x, z) : natural(map, x, z, blank))
  )
}
export function visible(s: Space, stage: Stage) {
  return stage === '初始' ? [] : stage === '现状' ? s.base.items : s.plan.items
}
export function box(b: Block) {
  const [w, h, d] = size(b.id, b.r)
  return { ...b, w, d, h }
}
export function covers(b: Block, x: number, z: number) {
  const [w, , d] = size(b.id, b.r)
  return x >= b.x && x < b.x + w && z >= b.z && z < b.z + d
}
export function overlap(a: Block, b: Block) {
  const [w, h, d] = size(a.id, a.r),
    [u, v, t] = size(b.id, b.r)
  return a.x < b.x + u && a.x + w > b.x && a.z < b.z + t && a.z + d > b.z && a.y < b.y + v && a.y + h > b.y
}
export function transform(items: Block[], w: number, d: number, rot: number, mirror: boolean) {
  return items.map((item) => {
    let { x, z, r } = item,
      [a, , b] = item.id === 0 ? [1, 1, 1] : size(item.id, r),
      width = w,
      depth = d
    if (mirror) {
      x = w - a - x
      // Diagonal corners mirror about an edge, not a face normal.
      r = (([455, 456, 666, 2085].includes(item.id) ? 5 : 4) - r) % 4
    }
    for (let i = 0; i < rot; i++) {
      ;[x, z] = [depth - b - z, x]
      ;[width, depth] = [depth, width]
      ;[a, b] = [b, a]
      r = (r + 1) % 4
    }
    return { ...item, x, z, r }
  })
}
function landscape(s: Space) {
  const { x: cx, z: cz } = s.origin
  for (let i = -32; i <= 32; i++)
    for (let j = -32; j <= 32; j++) {
      const x = cx + i,
        z = cz + j
      const h = Math.max(
        0,
        Math.min(4, Math.floor((-j - 6 + Math.sin(i * 0.68) * 1.1) / 2.5)),
        Math.min(3, Math.floor((-i - 8 + Math.sin(j * 0.63)) / 2.4)),
      )
      const creek = i - Math.round(7.6 - 0.18 * j + Math.sin(j * 0.66) * 0.7 - Math.max(j - 5, 0) * 0.8)
      const wet = creek >= 0 && creek < 4
      s.base.ground[pos(x, z)] = { id: wet ? 0 : 1002, h: wet ? -1 : h }
      if (i >= -12 && i < 12 && j >= -10 && j < 10) continue
      const f = hash(i, j)
      const id = f < 0.046 ? (i % 3 ? 1229 : 710) : f < 0.13 ? 1201 : f < 0.16 ? 2533 : 0
      if (id && !wet && i * i + j * j < 480 && !(j >= 10 && j < 16 && Math.abs(i + 3) <= 2))
        s.base.items.push({ x, z, y: h, id, r: 0 })
    }
  s.plan.items = structuredClone(s.base.items)
}
export const templates = [
  { name: '河畔小屋', style: '自然田园', w: 24, d: 20, info: '木屋 · 花园 · 溪流木桥' },
  { name: '月见茶庭', style: '日式庭院', w: 28, d: 20, info: '茶屋 · 石灯 · 温泉小院' },
  { name: '晴空街角', style: '现代街区', w: 32, d: 24, info: '双层住宅 · 小店 · 喷泉广场' },
  giftHouse,
  beaconLot,
]
export function createBeacon() {
  const p = create(1, false, true)
  p.name = beacon.name
  p.demo = true
  const s = p.spaces.world
  s.label = '餐厅放样图 (8, 7)'
  const x = s.origin.x - shore.u,
    z = s.origin.z - shore.v
  for (let u = -56; u <= 72; u++)
    for (let v = -56; v <= 70; v++) s.base.ground[pos(x + u, z + v)] = { h: -2, id: 0 }
  s.beacon = { x, z }
  stampLayout(s, beacon, beaconPattern(), x + shore.left, z + shore.back, 0, false, 0)
  return p
}

export function createGiftHouse() {
  const p = create(4, false, true)
  p.demo = true
  p.name = giftHouse.name
  const s = p.spaces.world
  s.winter = true
  const { x, z } = s.origin
  s.label = '礼盒屋中心'
  // The winter landscape beyond the lot is context, excluded from the bill.
  for (let i = -40; i <= 40; i++)
    for (let j = -40; j <= 40; j++) {
      const edge = Math.max(Math.abs(i) - 14, Math.abs(j) - 9)
      const h = Math.max(0, Math.min(5, Math.floor((edge + 1.4 * Math.sin(i / 3) + Math.cos(j / 3)) / 4)))
      s.base.ground[pos(x + i, z + j)] = { h, id: edge > 0 ? 1136 : 1001 }
      if (edge > 3 && (j < -7 || Math.abs(i) > 17) && hash(i, j) < 0.045)
        s.base.items.push({ x: x + i, z: z + j, y: h, id: 1229, r: 0 })
    }
  s.plan.items = structuredClone(s.base.items)
  stamp(s, templates.indexOf(giftHouse), x - 14, z - 9, 0, false)
  return p
}
export function pattern(index: number) {
  if (templates[index] === beaconLot) return compactBeacon()
  if (templates[index] === giftHouse) return giftPattern()
  const { w, d } = templates[index],
    blocks: Block[] = [],
    tiles: Block[] = []
  function place(x: number, z: number, y: number, id: number, r = 0, tint?: string) {
    blocks.push({ x, z, y, id, r, tint })
  }
  function floor(x: number, z: number, id: number, h = 0) {
    tiles.push({ x, z, y: h, id, r: 0 })
  }
  const area = (x: number, z: number, a: number, b: number, id: number, y: number) => {
    for (let i = x; i < x + a; i++) for (let j = z; j < z + b; j++) floor(i, j, id, y)
  }
  function house(x: number, z: number, japan: boolean, modern: boolean, levels = 1) {
    const roof = japan ? 1977 : 1409
    for (let level = 0; level < levels; level++) {
      const base = level * 4
      for (let i = 0; i <= 8; i++)
        for (let j = 0; j <= 5; j++) {
          if (!(modern && level && j >= 1 && j <= 3 && i === 1))
            place(x + i, z + j, base, modern ? 1154 : 1046)
          if (i !== 0 && i !== 8 && j !== 0 && j !== 5) continue
          const post =
            (i === 0 || i === 8 || j === 0 || j === 5) &&
            (i === 0 || i === 8 ? j % 5 === 0 : i === 3 || i === 5)
          for (let k = 1; k <= 3; k++) {
            const front = j === 5
            if (front && i === 4 && !level) {
              if (k === 1) place(x + i, z + j, k, japan ? 451 : modern ? 2058 : 2057)
              if (k <= 2 || japan) continue
            }
            const glass =
              !post && (front || j === 0 || j === 2 || j === 3) && (k === 2 || (modern && k === 1))
            const id = glass
              ? 1544
              : post
                ? modern
                  ? 1135
                  : 1483
                : k === 3 && !modern
                  ? 1042
                  : modern
                    ? 1100
                    : japan
                      ? 696
                      : 1100
            place(x + i, z + j, base + k, id, i === 0 || i === 8 ? 1 : 0)
          }
        }
      if (!modern) {
        for (let i = -1; i <= 9; i++)
          for (let j = -1; j <= 6; j++) {
            const v = Math.min(j + 1, 6 - j)
            place(x + i, z + j, base + 4 + v, roof, j <= 2 ? 2 : 0)
            if (j >= 0 && j <= 5 && i >= 0 && i <= 8)
              for (let a = 0; a < v; a++)
                if (i === 0 || i === 8 || j === 0 || j === 5)
                  place(
                    x + i,
                    z + j,
                    base + 4 + a,
                    (i === 0 || i === 8) && a === 1 ? 1544 : 1042,
                    i === 0 || i === 8 ? 1 : 0,
                  )
          }
        if (!japan) {
          for (let k = 7; k <= 8; k++) place(x + 1, z + 1, k, 1105)
          place(x + 1, z + 1, 9, 1975)
          // A small timber dormer set into the south slope.
          for (let q = 3; q <= 5; q++) {
            place(x + q, z + 5, 6, q === 4 ? 1544 : 1042)
            place(x + q, z + 4, 7, q === 4 ? 1042 : 1409, q === 3 ? 1 : 3)
            place(x + q, z + 5, 7, q === 4 ? 1407 : 1409, q === 3 ? 1 : 3)
          }
        }
      } else if (level === levels - 1)
        for (let i = 0; i <= 8; i++) for (let j = 0; j <= 5; j++) place(x + i, z + j, base + 4, 1135)
      if (modern && levels > 1 && !level) for (let k = 0; k < 3; k++) place(x + 1, z + 3 - k, 1 + k, 1405)
      place(x + (modern ? 2 : 1), z + 1, base + 1, japan ? 464 : 1326)
      place(x + 6, z + 2, base + 1, japan ? 466 : 1340)
      place(x + 5, z + 2, base + 1, japan ? 465 : 1328, 1)
      place(x + 7, z + 1, base + 1, 2045)
      place(x + 7, z + 1, base + 2, 1353)
    }
    for (let i = 0; i < 9; i++) place(x + i, z + 6, 0, modern ? 1044 : 695)
    for (let i of modern && levels === 1 ? [0, 8] : [0, 2, 6, 8]) place(x + i, z + 6, 1, 2051)
    for (let i of [3, 4, 5]) place(x + i, z + 7, 0, modern ? 1398 : 1405)
  }
  if (index === 0) {
    area(0, 0, 24, 20, 1002, 0)
    for (let j = 0; j < 20; j++)
      for (let i = 0; i < 24; i++) {
        const z = j - 10,
          a = i - 12 - Math.round(7.6 - 0.18 * z + Math.sin(z * 0.66) * 0.7 - Math.max(z - 5, 0) * 0.8)
        if (a >= 0 && a < 4) floor(i, j, 0, -1)
        else if (j <= 2 || i < 2) floor(i, j, 1002, 1 + (j === 0 ? 1 : 0))
      }
    area(8, 12, 3, 8, 1044, 0)
    area(11, 13, 7, 2, 1044, 0)
    house(5, 5, false, false)
    for (let i = 17; i < 23; i++) for (let j = 12; j <= 15; j++) place(i, j, 0, 695)
    for (let i = 17; i <= 22; i++) for (let j of [12, 15]) place(i, j, 1, 679)
    for (let j of [13, 14]) {
      place(16, j, 0, 1405, 1)
      place(23, j, 0, 1405, 3)
    }
    for (let i of [3, 4, 5, 6, 7, 11, 12, 13, 14, 15, 16]) place(i, 15, 0, 679)
    for (let i of [3, 16]) for (let j = 7; j <= 14; j++) if (i === 3 || j < 13) place(i, j, 0, 679, 1)
    for (let i of [7, 11]) place(i, 14, 0, 1521)
    for (let i of [4, 5, 6, 12, 13, 14, 15])
      for (let j of [12, 13, 14]) place(i, j, 0, (i + j) % 3 === 0 ? 1201 : (i + j) % 2 ? 2533 : 1214)
    for (let [x, z] of [
      [2, 6],
      [1, 12],
      [4, 3],
      [7, 2],
      [11, 1],
      [15, 3],
      [17, 6],
      [17, 9],
      [2, 17],
      [15, 19],
      [4, 19],
      [12, 3],
      [6, 1],
      [16, 1],
      [0, 4],
      [2, 2],
      [19, 2],
    ]) {
      const a = tiles.findLast((t) => t.x === x && t.z === z)!
      if (!water(a.id)) place(x, z, a.y, (x + z) % 3 === 0 || z < 3 ? 1229 : 710)
    }
    for (let i of [12, 13]) for (let j of [16, 17]) place(i, j, 0, 1201)
    for (let i = 0; i < 24; i++)
      for (let j = 0; j < 20; j++) {
        if (i >= 3 && i <= 16 && j >= 4 && j <= 15) continue
        const t = tiles.findLast((t) => t.x === i && t.z === j)!
        if (t.id === 1002 && !blocks.some((b) => b.x === i && b.z === j) && hash(i, j) < 0.29)
          place(i, j, t.y, hash(j, i) < 0.75 ? 1201 : 2533)
      }
  } else {
    area(0, 0, w, d, index === 1 ? 1002 : 1196, 0)
    area(0, 13, w, 3, index === 1 ? 1119 : 1044, 0)
    area(7, 11, 3, 9, 1119, 0)
    house(4, 4, index === 1, index === 2, index === 2 ? 2 : 1)
    if (index === 1) {
      area(17, 4, 8, 7, 1076, 0)
      area(18, 5, 6, 5, 0, -1)
      for (const i of [17, 24]) for (const j of [4, 10]) place(i, j, 0, 2050)
      for (let i = 15; i < 27; i++) place(i, 2, 0, 679)
      for (let x of [2, 14, 26]) for (let z of [4, 7, 10]) place(x, z, 0, z === 7 ? 710 : 1229)
      for (let x = 15; x <= 25; x++) if (x !== 20 && x !== 21) place(x, 3, 0, x % 3 ? 1201 : 765)
      for (let i = 1; i <= 26; i++) if (i % 4 > 0) place(i, 19, 0, i % 3 ? 1201 : 1214)
      area(19, 11, 3, 2, 1119, 0)
      place(17, 11, 0, 1517)
    } else {
      house(19, 4, false, true)
      area(13, 17, 6, 6, 1076, 0)
      area(14, 18, 4, 4, 0, -1)
      place(15, 19, -1, 1121)
      place(15, 19, 0, 1121)
      place(15, 19, 1, 2050)
      for (let j = 1; j <= 3; j++)
        for (let i of [20, 21, 22, 24, 25, 26]) place(i, 10, j, j === 2 ? 1544 : 1100)
      for (let i = 19; i <= 27; i++) place(i, 11, 3, 1981, 0, i % 2 ? '#f6ece0' : '#e16842')
      place(23, 18, 0, 2048)
      place(22, 18, 0, 2046, 3)
      place(24, 18, 0, 2046, 1)
    }
    for (let i = 1; i < w; i += 5) {
      place(i, 16, 0, index === 1 ? 449 : 3381)
      place(i, 1, 0, index === 1 ? 1229 : 710)
      if (index !== 2 || i !== 16) place(i, 18, 0, 2051)
    }
  }
  return { tiles: [...new Map(tiles.map((t) => [pos(t.x, t.z), t])).values()], blocks }
}
export function stamp(s: Space, index: number, x: number, z: number, r: number, mirror: boolean, base = 0) {
  stampLayout(s, templates[index], pattern(index), x, z, r, mirror, base)
}
function stampLayout(
  s: Space,
  { w, d }: { w: number; d: number },
  { tiles, blocks }: { tiles: Block[]; blocks: Block[] },
  x: number,
  z: number,
  r: number,
  mirror: boolean,
  base: number,
) {
  for (const t of transform(tiles, w, d, r, mirror))
    s.plan.ground[pos(x + t.x, z + t.z)] = { id: t.id, h: t.y + base }
  for (const b of transform(blocks, w, d, r, mirror))
    s.plan.items.push({ ...b, x: b.x + x, z: b.z + z, y: b.y + base })
}
export function switchBaseline(s: Space, change: (l: Layer) => void) {
  const previous = structuredClone(s.base)
  change(s.base)
  const key = (b: Block) => JSON.stringify(b)
  const now = new Set(s.base.items.map(key)),
    was = new Set(previous.items.map(key))
  s.plan.items = s.plan.items.filter((b) => !was.has(key(b)) || now.has(key(b)))
  for (const b of s.base.items)
    if (!was.has(key(b)) && !s.plan.items.some((o) => key(o) === key(b))) s.plan.items.push({ ...b })
}
