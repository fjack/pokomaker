import { beacon, beaconPattern, inHall, inTower, shore } from './beacon'
import { create, get, nameOf, pos, transform, type InitialTerrain, type Space } from './world'
import { flagObjects, type Original, type Volume } from './design/data'

// Map coordinates use the engine's x,z for east,south and y for elevation.
// The red brick in the video at 03:17 is (u=4,v=14) on the old quay.
export const siteKey = 'beacon-bleakbeach-quay'
export const siteLevel = 32
export const mapPoint = (u: number, v: number) => ({ x: 32 + v, z: 128 - u })
export const siteStart = mapPoint(4, 14)
export const siteCenter = mapPoint(8, 7)
export const siteBounds = {
  ...mapPoint(shore.left + beacon.w - 1, shore.back),
  w: beacon.d,
  d: beacon.w,
}
export const isBeaconPlot = (x: number, z: number) =>
  x >= siteBounds.x && x < siteBounds.x + siteBounds.w && z >= siteBounds.z && z < siteBounds.z + siteBounds.d
export const onSite = (s: Space, x: number, z: number) =>
  !!(s.beaconSite && isBeaconPlot(x, z) && s.plan.ground[pos(x, z)]?.id)
export type BeaconSite = {
  beds: Record<string, number>
  // Empty levels in a raised column do not count as excavation.
  gaps?: Record<string, number[]>
  soundings?: Record<string, number>
}
export function createBeaconSite(
  surface: InitialTerrain,
  solid: InitialTerrain,
  volume?: Volume,
  objects?: Original[],
) {
  const p = create(1),
    s = p.spaces.world
  p.name = '灯塔餐厅 · 西岸码头'
  s.initial = surface
  s.origin = { ...siteStart }
  s.label = '西岸旧码头 · 红砖起点'
  const bedSpace = { ...s, initial: solid }
  const anchor = get(s, 1, siteStart.x, siteStart.z, '初始')
  if (
    anchor.h !== siteLevel ||
    anchor.sourceName !== '砖块地板' ||
    get(s, 1, 38, 120, '初始').id !== 0 ||
    get(bedSpace, 1, 38, 120, '初始').id === 0
  )
    throw Error('旧码头与本机地表不匹配，请核对暗沉沉海边的两份初始地图。')
  const data: BeaconSite = { beds: {}, ...(volume ? { gaps: {} } : {}) }
  s.beaconSite = data
  const { x: x0, z: z0 } = siteBounds
  const { tiles, blocks } = beaconPattern()
  // Turn the complete model 90° counterclockwise. transform also rotates
  // the anchor of each multi-cell piece, including the door and the turbine.
  for (const t of transform(tiles, beacon.w, beacon.d, 3, false)) {
    const x = x0 + t.x,
      z = z0 + t.z,
      k = pos(x, z)
    const top = get(s, 1, x, z, '初始'),
      bed = get(bedSpace, 1, x, z, '初始')
    if (!bed.missing && top.id === 0) data.beds[k] = bed.h
    // The blue background of the standalone example is not a dredging plan.
    if (!t.id) continue
    const h = siteLevel + t.y
    s.plan.ground[k] = { id: t.id, h }
    if (bed.missing) continue
    const col = volume?.columns.get(z * s.width + x)
    if (!col || !volume) continue
    const solids = new Set<number>()
    for (let i = 0; i < col.length; i += 3) {
      if (!volume.palette[col[i + 2]] || volume.palette[col[i + 2]][2]) continue
      for (let j = col[i]; j < col[i + 1]; j++) solids.add(j)
    }
    if (Math.max(...solids) + 1 !== bed.h) throw Error('海床与分层地形不匹配')
    for (let j = h; j < bed.h; j++) if (!solids.has(j)) (data.gaps![k] ??= []).push(j)
  }
  for (const b of transform(blocks, beacon.w, beacon.d, 3, false)) {
    const x = x0 + b.x,
      z = z0 + b.z
    // The original water surface here is two blocks above the example's sea.
    const y = b.id === 1416 ? get(s, 1, x, z, '初始').h : siteLevel + b.y
    s.plan.items.push({ ...b, x, z, y })
  }
  // Keep cleanup annotations separate from both the original map and earthwork.
  // The calendar is attached to the back of the wall bordering the extra paving.
  if (objects) {
    const clearing = objects.filter(
      (o) => o.id && (onSite(s, o.x, o.z) || (o.x === 47 && o.z === 133 && o.y === 33 && o.name === '挂历')),
    )
    flagObjects(s, clearing, '拆除')
  }
  return p
}

export const workLabels = {
  sea: '填海',
  raise: '陆地垫高',
  dig: '开挖',
  wall: '拆旧屋',
  dry: '仅排水',
  flat: '等高',
  unknown: '待测',
}
export type WorkKind = keyof typeof workLabels
export const workKinds = Object.keys(workLabels) as WorkKind[]
export function sitePart(x: number, z: number) {
  const u = 128 - z,
    v = x - 32
  if (x >= 42 && x <= 43 && z >= 120 && z <= 122) return '水车坑'
  if (x === 38 && z >= 119 && z <= 122) return '面包窑槽'
  if (x === siteStart.x && z === siteStart.z) return '红砖起点'
  if (inTower(u, v)) return '灯塔地基'
  if (inHall(u, v)) return '餐厅地基'
  if (z === 132 && (x === 47 || x === 48)) return '旧屋与侧路'
  if (x < 32) return '西侧高堤与岩坡'
  if (z < 114) return '北侧堤岸'
  if (z > 128) return '南侧通路'
  return '东侧前庭与码头'
}
export function siteWork(s: Space, x: number, z: number) {
  const site = s.beaconSite!,
    k = pos(x, z),
    plan = s.plan.ground[k]
  const initial = get(s, 1, x, z, '初始'),
    survey = site.soundings?.[k]
  const wet = initial.id === 0 || (initial.missing && survey !== undefined && survey < siteLevel)
  const originalZ = initial.missing ? undefined : initial.h
  const bed = survey ?? (wet ? site.beds[k] : originalZ)
  const target = plan.h
  const gap = survey === undefined ? (site.gaps?.[k] ?? []).filter((h) => h >= target).length : 0
  const amount =
    bed === undefined ? undefined : target >= bed ? target - bed : Math.min(0, target - bed + gap)
  const wall = initial.sourceName === '灰泥墙' && bed !== undefined && bed > siteLevel && target >= siteLevel
  const kind: WorkKind =
    amount === undefined
      ? 'unknown'
      : amount > 0
        ? wet
          ? 'sea'
          : 'raise'
        : amount < 0
          ? wall
            ? 'wall'
            : 'dig'
          : wet
            ? 'dry'
            : 'flat'
  const submerged = kind === 'sea' ? Math.max(0, Math.min(target, originalZ ?? siteLevel) - bed!) : 0
  return {
    x,
    z,
    k,
    u: 128 - z,
    v: x - 32,
    kind,
    part: sitePart(x, z),
    wet,
    originalZ,
    bed,
    target,
    amount,
    submerged,
    gap,
    observed: survey !== undefined,
    material: nameOf(plan.id),
    before: initial.sourceName ?? '无记录',
    foundation: inHall(128 - z, x - 32),
    tower: inTower(128 - z, x - 32),
  }
}
export type SiteWork = ReturnType<typeof siteWork>
export function works(s: Space) {
  const cells: SiteWork[] = []
  const { x, z, w, d } = siteBounds
  for (let j = z; j < z + d; j++)
    for (let i = x; i < x + w; i++) if (s.plan.ground[pos(i, j)]?.id) cells.push(siteWork(s, i, j))
  return cells
}
// Sensitivity only. A hypothetical bed is never written to the project or CSV.
export function trialFill(cell: SiteWork, depth: number) {
  return cell.kind === 'unknown' ? Math.max(0, cell.target - (cell.originalZ ?? siteLevel) + depth) : 0
}
export function summarizeSite(cells: SiteWork[]) {
  const totals = Object.fromEntries(workKinds.map((k) => [k, { area: 0, quantity: 0 }])) as Record<
    WorkKind,
    { area: number; quantity: number }
  >
  let submerged = 0,
    soundings = 0,
    withoutSurface = 0
  for (const a of cells) {
    totals[a.kind].area++
    totals[a.kind].quantity += Math.abs(a.amount ?? 0)
    submerged += a.submerged
    if (a.observed) soundings++
    if (a.originalZ === undefined && a.kind === 'unknown') withoutSurface++
  }
  return { totals, submerged, soundings, withoutSurface, area: cells.length }
}

export function siteCSV(cells: SiteWork[]) {
  const rows = [
    [
      '地图X向东',
      '地图Y向南',
      '视频u向右',
      '视频v向下',
      '区域',
      '原地表',
      '原顶面Z',
      '实体顶面Z',
      '目标顶面Z',
      '作业',
      '填方块数',
      '开挖块数',
      '拆旧屋块数',
      '其中水下填方',
      '目标表层',
      '依据',
      '跳过空层数',
    ],
    ...cells.map((a) => [
      a.x,
      a.z,
      a.u,
      a.v,
      a.part,
      a.before,
      a.originalZ,
      a.bed,
      a.target,
      workLabels[a.kind],
      a.kind === 'unknown' ? undefined : Math.max(0, a.amount ?? 0),
      a.kind === 'dig' ? -a.amount! : a.kind === 'unknown' ? undefined : 0,
      a.kind === 'wall' ? -a.amount! : a.kind === 'unknown' ? undefined : 0,
      a.kind === 'unknown' ? undefined : a.submerged,
      a.material,
      a.observed
        ? '现场录入'
        : a.kind === 'unknown'
          ? a.originalZ === undefined
            ? '无初始列'
            : '海床缺失'
          : '初始地图估算',
      a.gap,
    ]),
  ]
  return (
    '\uFEFF' +
    rows
      .map((r) =>
        r
          .map((c) => {
            if (typeof c !== 'string') return c ?? ''
            const safe = /^\s*[=+@-]/.test(c) ? "'" + c : c
            return /[",\r\n]/.test(safe) ? '"' + safe.replaceAll('"', '""') + '"' : safe
          })
          .join(','),
      )
      .join('\r\n')
  )
}

export const siteInks: Record<WorkKind, string> = {
  sea: '#268abc',
  raise: '#36a572',
  dig: '#dc5136',
  wall: '#9f5298',
  dry: '#e7a62f',
  flat: '#e8e8d8',
  unknown: '#c9d0d7',
}
export function gradeMark(c: SiteWork) {
  const first = c.x === siteStart.x && c.z === siteStart.z
  const light =
    (c.kind === 'sea' && c.amount! >= 4) || c.kind === 'dig' || c.kind === 'wall' || c.kind === 'raise'
  const text = first ? '起' : c.kind === 'dry' ? '排' : c.amount ? String(c.amount).replace('-', '−') : ''
  return { first, fill: depthInk(c), ink: light ? '#fff' : '#163d45', text }
}
function depthInk(c: SiteWork) {
  return c.kind === 'sea' ? seaInk(c.amount!) : siteInks[c.kind]
}
export function seaInk(amount: number) {
  if (!amount) return siteInks.flat
  const shades = ['#a2e2f2', '#75cce6', '#4fb7d8', '#269aca', '#197db1', '#19659b', '#174b80']
  return shades[Math.min(shades.length - 1, amount - 1)]
}
