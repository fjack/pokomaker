import * as T from 'three'
import { Batch } from '../art'
import { catalog } from '../catalog'
import { LocalModels, suggestions } from '../design/models'
import { footprint, isCenter, type Finish, type Original } from '../design/data'
import { hash } from '../world'
import { matches } from './matches'
import { fixed } from './layout'

export const candidates = { ...suggestions, ...matches }
export function objectColor(o: Original) {
  if (isCenter(o.id)) return '#c65340'
  if (o.name.includes('枯萎')) return /树/.test(o.name) ? '#765040' : '#a47740'
  if (/草|花|树|藤/.test(o.name)) return '#638842'
  if (o.name.includes('围边')) return '#ba6046'
  if (/石|钢|铁|玻璃|金属|岩/.test(o.name)) return '#797e86'
  return catalog[o.id]?.color ?? '#aa744c'
}
export function placement(o: Original) {
  const a = footprint(o)
  const angle = ((o.r & 3) * Math.PI) / 2
  return new T.Matrix4().makeRotationY(angle).setPosition(a.x + a.w / 2, o.y, a.z + a.d / 2)
}
function proxy(batch: Batch, o: Original) {
  const a = footprint(o),
    item = catalog[o.id],
    color = objectColor(o)
  if (item && !item.proxy && !isCenter(o.id) && ![679, 561].includes(o.id)) {
    batch.draw({ ...o, x: a.x, z: a.z, r: (4 - o.r) & 3 }, false, false, o)
    return
  }
  batch.origin.copy(placement(o))
  batch.hit = o
  if (isCenter(o.id)) {
    batch.add(0, 0.24, 0, 8, 0.48, 6, '#c4b5a2', 'stone')
    for (const dir of [-1, 1]) {
      batch.add(2.9 * dir, 0.88, 0, 1.6, 1.4, 5, '#c67759', 'brick')
      batch.add(2.9 * dir, 1.59, 0, 1.7, 0.33, 5.2, '#c04739')
      batch.add(dir * 1.75, 1.15, -1.5, 2.6, 1, 2.8, '#ba4537', 'roof', 0.28)
    }
    batch.add(0, 1, -2.4, 5, 2, 1, '#e3ccb3', 'brick')
  } else if (o.id === 1817) {
    for (const dir of [-1, 1])
      for (const sign of [-1, 1]) batch.add(dir * 0.43, 0.48, sign * 0.43, 0.09, 0.96, 0.09, '#626669')
    batch.add(0, 0.94, 0, 0.99, 0.12, 0.99, '#939593', 'stone')
    for (const sign of [-1, 1]) batch.add(sign * 0.43, 0.45, 0, 0.06, 1.13, 0.08, '#828384', 'plain', 0.81)
  } else if (/栏|栅|围栏/.test(o.name)) {
    batch.add(0, 0.37, 0, 0.22, 0.75, 0.24, color, 'wood')
    for (const h of [0.26, 0.56]) batch.add(0, h, 0, 1, 0.12, 0.12, color, 'wood')
  } else if (o.name.includes('树') && !o.name.includes('树枝')) {
    batch.form('trunk', 0, 1, 0, 0.4, 2.16, 0.4, color)
    for (let j = 0; j < 3; j++)
      batch.form(
        'trunk',
        Math.sin(j * 2) * 0.32,
        1.74,
        Math.cos(j * 2) * 0.32,
        0.19,
        1.25,
        0.19,
        color,
        j * 2,
        0.68,
      )
  } else if (/草|花|藤|海藻/.test(o.name)) {
    for (let j = 0; j < 5; j++)
      batch.form(
        'blade',
        Math.sin(j * 2) * 0.2,
        0.17,
        Math.cos(j * 2) * 0.2,
        0.16,
        0.52,
        0.12,
        color,
        j * 2,
        0.84,
      )
  } else if (/板|轨|顶|围边|桥|路/.test(o.name)) {
    batch.add(0, 0.085, 0, 1, 0.17, o.id === 1986 ? 0.5 : 1, color, 'wood')
  } else if (/箱|墙|柱|柜|钢骨|门/.test(o.name)) {
    batch.add(0, 0.46, 0, 0.93, 0.92, 0.93, color, 'wood')
  } else {
    batch.form('bud', 0, 0.13, 0, 0.55, 0.31, 0.48, color, hash(o.variant, o.x) * Math.PI)
  }
}
export function drawOriginals(
  group: T.Group,
  objects: Original[],
  available: Set<string>,
  loader: LocalModels,
  refresh: () => void,
) {
  const finishes: Record<number, Finish> = {}
  const batch = new Batch()
  for (const o of objects) {
    const model = candidates[o.id]
    if (available.has(model)) finishes[o.id] = { model, turn: 0, scale: 1 }
    if (!fixed(o) && !/藤|灯|天花/.test(o.name)) {
      const w = /树$|大石头/.test(o.name) ? 1.5 : 0.76
      batch.origin.identity()
      batch.form('shadow', o.x + 0.5, o.y + 0.012, o.z + 0.5, w, 1, w, '#605037')
    }
  }
  // Preserve the mesh origin (including small offsets into the ground). One
  // terrain cell spans 100 model units for the local static meshes.
  const unit = new T.Vector3(0.01, 0.01, 0.01)
  const fallback = loader.draw(group, objects, finishes, refresh, (o) => placement(o).scale(unit))
  for (const o of fallback) proxy(batch, o)
  batch.build(group)
}
