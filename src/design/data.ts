import { get, inBounds, pos, type Pt, type Space, type Zone } from '../world'
import { catalog } from '../catalog'

export type Original = Pt & { y: number; id: number; name: string; r: number; variant: number }
export type Flag = Original & { action: '保留' | '拆除' }
export type Cell3 = Pt & { y: number }
export type Voxel = Cell3 & { id: number } // y = inclusive bottom. -1 carve, 0 water, >0 catalog
export const networks = ['电力', '铁轨', '缆车', '电梯', '水渠', '步道'] as const
export type Network = (typeof networks)[number]
export type Line = { kind: Network; points: Cell3[] }
export type Finish = { model: string; turn: number; scale: number }
export type Design = {
  flags?: Flag[]
  voxels?: Voxel[]
  lines?: Line[]
  center?: Pt
  finishes?: Record<number, Finish>
}
export type Library = { icons: number[]; models: string[] }
export const same = (a: Pt, b: Pt) => a.x === b.x && a.z === b.z
export const inArea = (p: Pt, a: Zone) => p.x >= a.x && p.z >= a.z && p.x < a.x + a.w && p.z < a.z + a.d
export const key3 = (a: Cell3) => [a.x, a.z, a.y].join(',')
export const objectKey = (a: Original) => [a.x, a.z, a.y, a.variant, a.r].join(',')
export function flagObjects(s: Space, targets: Original[], action?: Flag['action']) {
  const keys = new Set(targets.map(objectKey))
  const d = (s.design ??= {})
  d.flags = (d.flags || []).filter((o) => !keys.has(objectKey(o)))
  if (action) for (const o of targets) d.flags.push({ ...o, action })
}
export function isCenter(id: number) {
  return [99, 2906, 2915, 2936, 472].includes(id)
}
// Original anchors lie on the front-left cell. Rotation 1 faces east.
// Only use multi-cell bounds where supported by occupancy or catalog data.
export function footprint(o: Original) {
  const [w, h, d] = isCenter(o.id) ? [8, 3, 6] : (catalog[o.id]?.size ?? [1, 1, 1])
  const r = o.r & 3
  return {
    x: o.x - (r === 1 ? d - 1 : r === 2 ? w - 1 : 0),
    z: o.z - (r === 0 ? d - 1 : r === 1 ? w - 1 : 0),
    w: r % 2 ? d : w,
    d: r % 2 ? w : d,
    h,
  }
}
export function protectedAt(s: Space) {
  const result = new Set<string>()
  for (const o of s.design?.flags ?? [])
    if (o.action === '保留') {
      const a = footprint(o)
      for (let x = a.x; x < a.x + a.w; x++) for (let z = a.z; z < a.z + a.d; z++) result.add(pos(x, z))
    }
  return result
}
export function lineLength(line: Line) {
  return line.points.reduce((total, b, i) => {
    if (!i) return 1
    const a = line.points[i - 1]
    return total + Math.max(Math.abs(b.x - a.x), Math.abs(b.z - a.z), Math.abs(b.y - a.y))
  }, 0)
}
export function checkDesign(s: Space) {
  const d = s.design
  if (d === undefined) return true
  const int = (n: number, min = 0, max = 65535) => Number.isInteger(n) && n >= min && n <= max
  const xy = (o: Pt) => o && int(o.x, 0, s.width - 1) && int(o.z, 0, s.depth - 1)
  const xyz = (o: Cell3) => xy(o) && int(o.y, -128, 128)
  const valid = <T>(a: T[] | undefined, max: number, test: (b: T) => boolean) =>
    a === undefined || (Array.isArray(a) && a.length <= max && a.every(test))
  return (
    d &&
    typeof d === 'object' &&
    !Array.isArray(d) &&
    (!('center' in d) || xy(d.center!)) &&
    valid(
      d.flags,
      30000,
      (f) =>
        xyz(f) &&
        int(f.id) &&
        int(f.variant) &&
        int(f.r) &&
        typeof f.name === 'string' &&
        f.name.length <= 100 &&
        ['保留', '拆除'].includes(f.action),
    ) &&
    valid(
      d.voxels,
      100000,
      (v) => xyz(v) && int(v.y, 0, 126) && int(v.id, -1) && (v.id <= 0 || catalog[v.id]?.cat === '方块'),
    ) &&
    valid(
      d.lines,
      1000,
      (l) =>
        l &&
        networks.includes(l.kind) &&
        Array.isArray(l.points) &&
        l.points.length >= 2 &&
        valid(l.points, 2048, xyz),
    ) &&
    (d.lines || []).reduce((n, l) => n + lineLength(l), 0) <= 100000 &&
    (d.finishes === undefined ||
      (!!d.finishes &&
        typeof d.finishes === 'object' &&
        !Array.isArray(d.finishes) &&
        Object.entries(d.finishes).every(
          ([k, v]) =>
            /^-?\d+$/.test(k) &&
            !!catalog[+k] &&
            v &&
            typeof v.model === 'string' &&
            /^[0-9a-f]{8}$/.test(v.model) &&
            int(v.turn, 0, 3) &&
            Number.isFinite(v.scale) &&
            v.scale >= 0.25 &&
            v.scale <= 3,
        )))
  )
}
export type Volume = {
  solid?: boolean
  palette: Record<number, [string, number, boolean]>
  columns: Map<number, number[]>
}
export function unpackVolume(width: number, palette: Volume['palette'], runs: string): Volume {
  const bytes = atob(runs),
    columns = new Map<number, number[]>()
  if (bytes.length % 8) throw Error('分层数据损坏')
  const word = (i: number) => bytes.charCodeAt(i) + 256 * bytes.charCodeAt(i + 1)
  for (let i = 0; i < bytes.length; i += 8) {
    const key = word(i) + width * word(i + 2),
      a = columns.get(key) ?? []
    a.push(bytes.charCodeAt(i + 4), bytes.charCodeAt(i + 5), word(i + 6))
    columns.set(key, a)
  }
  return { palette, columns }
}
export function geology(volume: Volume, s: Space, x: number, z: number, y: number) {
  const col = volume.columns.get(x + z * s.width)
  if (!col) return undefined
  for (let i = 0; i < col.length; i += 3) if (y >= col[i] && y < col[i + 1]) return volume.palette[col[i + 2]]
  return null
}
export async function extras(
  s: Space,
  map: number,
  kind: 'objects' | 'volume',
  signal?: AbortSignal,
): Promise<Volume | { all: Original[]; surface: Original[]; solid: boolean }> {
  if (!s.initial || map < 0 || map > 5) throw Error('请选择六张逐格初始地图之一')
  const res = await fetch('/api/design/' + kind + '/' + map, { signal })
  if (!res.ok) throw Error('本机缺少' + (kind === 'objects' ? '物件表 objects.csv' : '分层文件 volume.js'))
  const data = await res.json()
  if (!Array.isArray(data.fingerprints)) throw Error('当前服务未提供分层与物件接口，请使用新版本机服务')
  const sha = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s.initial.rows.join('')))
  const key = Array.from(new Uint8Array(sha), (x) => x.toString(16).padStart(2, '0')).join('')
  const variant = data.fingerprints.indexOf(key)
  if (variant < 0) throw Error('这份底图与本机固定片段不匹配，已停用叠加')
  if (kind === 'volume') return { ...unpackVolume(s.width, data.palette, data.runs), solid: variant === 1 }
  const all = (data.objects as Original[]).filter((o) => inBounds(s, o.x, o.z))
  return {
    all,
    surface: all.filter((o) => {
      const c = get(s, map, o.x, o.z, '初始')
      return !c.missing && c.h === o.y
    }),
    solid: variant === 1,
  }
}
