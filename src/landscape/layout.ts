import { footprint, isCenter, objectKey, inArea, type Original } from '../design/data'
import { get, pos, visible, type Space, type Stage, type Zone } from '../world'
import { size } from '../catalog'
import { onSite, siteWork } from '../beaconSite'
import { account } from '../book'

export function fixed(o: Original) {
  return (
    isCenter(o.id) ||
    /楼梯|桥|脚手架|屋顶|屋瓦|地板|护栏|栏杆|轨|管|梯子|钢骨|玻璃|围边|木板路|墙|柱|扶手|栅栏|围栏/.test(
      o.name,
    )
  )
}
export function arrangement(s: Space, stage: Stage, all: Original[], clearing = false) {
  const actions = new Map(s.design?.flags?.map((o) => [objectKey(o), o.action]))
  const occupied = new Map<string, number[]>()
  function add(x: number, z: number, bottom: number, top: number) {
    const key = pos(x, z),
      spans = occupied.get(key) ?? []
    spans.push(bottom, top)
    occupied.set(key, spans)
  }
  for (const b of visible(s, stage)) {
    const [w, h, d] = size(b.id, b.r)
    for (let x = b.x; x < b.x + w; x++) for (let z = b.z; z < b.z + d; z++) add(x, z, b.y, b.y + h)
  }
  if (stage === '规划')
    for (const b of s.design?.voxels ?? [])
      add(b.x, b.z, b.id === -1 ? b.y + 1 : b.y, b.y + (b.id === -1 ? 2 : 1))
  const displaced = (o: Original) => {
    const a = footprint(o)
    for (let x = a.x; x < a.x + a.w; x++)
      for (let z = a.z; z < a.z + a.d; z++) {
        const k = pos(x, z),
          spans = occupied.get(k)
        if (spans)
          for (let i = 0; i < spans.length; i += 2)
            if (spans[i] < o.y + a.h && spans[i + 1] > o.y) return true
        const edited = (stage === '规划' && s.plan.ground[k]) || s.base.ground[k]
        if (edited && s.initial) {
          const initial = get(s, 0, x, z, '初始')
          if (
            !initial.missing &&
            ((initial.h === o.y && (edited.h !== o.y || edited.id !== initial.id)) ||
              (initial.h <= o.y && edited.h > o.y))
          )
            return true
        }
      }
    return false
  }
  return all.filter((o) => {
    if (!o.id) return false
    if (stage === '初始' && !clearing) return true
    const action = actions.get(objectKey(o))
    if (action === '保留') return true
    if (stage === '规划' || clearing) {
      if (action === '拆除') return false
      if (clearing) return fixed(o)
    }
    return !displaced(o)
  })
}
export function estimate(s: Space, map: number, a: Zone, all?: Original[]) {
  let dig = 0,
    fill = 0,
    unknown = 0
  const counts: Record<number, number> = {}
  const inc = (id: number, n = 1) => {
    if (id !== 0) counts[id] = (counts[id] ?? 0) + n
  }
  for (const [k, b] of Object.entries(s.plan.ground)) {
    const [x, z] = k.split(',').map(Number)
    if (!inArea({ x, z }, a)) continue
    const prev = get(s, map, x, z, '现状')
    const delta =
      onSite(s, x, z) && !prev.check ? siteWork(s, x, z).amount : prev.missing ? undefined : b.h - prev.h
    if (delta === undefined) {
      unknown++
      continue
    }
    if (delta || prev.id !== b.id) inc(b.id, Math.max(1, delta))
    dig += Math.max(0, -delta)
    fill += Math.max(0, delta)
  }
  const flags = s.design?.flags?.filter((o) => inArea(o, a)) ?? []
  const count = all?.filter((o) => inArea(o, a)).length
  const voxels = s.design?.voxels?.filter((o) => inArea(o, a)).length ?? 0
  const key = (o: Space['plan']['items'][number]) => [o.x, o.z, o.y, o.id, o.r, o.tint].join(',')
  const before = new Set(s.base.items.map(key))
  const added = s.plan.items.filter((o) => inArea(o, a) && !before.has(key(o)))
  for (const b of added) inc(b.id)
  const { bill } = account(counts, {})
  return {
    count,
    remove: flags.filter((o) => o.action === '拆除').length,
    keep: flags.filter((o) => o.action === '保留').length,
    dig,
    fill,
    unknown,
    items: added.length,
    voxels,
    bill,
  }
}
