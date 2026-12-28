import { onSite } from '../beaconSite'
import { get, inBounds, pos, type Space, type Stage } from '../world'
import type { Volume, Voxel } from '../design/data'

// 0 is air. Positive keys reference the local palette and negative keys
// encode authored catalog items (including water) independently of raw IDs.
export const offset = 128
export const authored = (id: number) => -1 - id
export type Column = { data: Int32Array; low: number; high: number }
export class Columns {
  private cache = new Map<number, Column>()
  private edits = new Map<number, Voxel[]>()
  constructor(
    readonly s: Space,
    readonly stage: Stage,
    readonly volume: Volume | undefined,
    readonly cut: number,
  ) {
    if (stage === '规划')
      for (const v of s.design?.voxels ?? []) {
        const key = v.z * s.width + v.x
        const list = this.edits.get(key) ?? []
        list.push(v)
        this.edits.set(key, list)
      }
  }
  at(x: number, z: number): Column | undefined {
    const { s, stage, volume, cut } = this
    if (!inBounds(s, x, z)) return
    const key = x + s.width * z
    const previous = this.cache.get(key)
    if (previous) return previous
    const data = new Int32Array(256)
    const col = volume?.columns.get(key)
    const source = get(s, 0, x, z, '初始')
    const edit =
      stage !== '初始' && ((stage === '规划' && s.plan.ground[pos(x, z)]) || s.base.ground[pos(x, z)])
    if (col && volume) {
      for (let i = 0; i < col.length; i += 3) {
        const id = col[i + 2]
        if (!volume.palette[id] || (volume.solid && volume.palette[id][2])) continue
        data.fill(id, offset + col[i], offset + col[i + 1])
      }
    } else if (!volume && !source.missing) {
      // Surface-only projects have no information about cavities.
      const raw = parseInt(s.initial!.rows[z].slice(x * 5 + 2, x * 5 + 5), 16)
      data.fill(raw || authored(source.id), offset + Math.min(source.h - 1, 0), offset + source.h)
    }
    if (edit) {
      // At the quay the reference top may be sea water. Extend planned fill
      // down to the solid bed. No guessed submerged depth in missing columns.
      const planSite = stage === '规划' && onSite(s, x, z) ? s.beaconSite : undefined
      const bed = planSite?.soundings?.[pos(x, z)] ?? planSite?.beds[pos(x, z)]
      const start =
        bed !== undefined
          ? Math.min(bed, edit.h - 1)
          : source.missing
            ? planSite
              ? Math.min(31, edit.h - 1)
              : edit.h - 1
            : Math.min(source.h, edit.h - 1)
      data.fill(0, offset + edit.h)
      data.fill(authored(edit.id), Math.max(0, offset + start), offset + edit.h)
      // Height-only changes retain the exact top material even when several
      // terrain codes share one editable catalog ID.
      if (
        edit.sourceName &&
        edit.sourceName === source.sourceName &&
        edit.id === source.id &&
        edit.h > -128
      ) {
        data[offset + edit.h - 1] = parseInt(s.initial!.rows[z].slice(x * 5 + 2, x * 5 + 5), 16)
      }
    }
    for (const v of this.edits.get(key) ?? []) data[offset + v.y] = v.id < 0 ? 0 : authored(v.id)
    if (cut < 128) data.fill(0, Math.max(0, offset + cut))
    let low = 0,
      high = data.length
    while (low < high && !data[low]) low++
    while (high > low && !data[high - 1]) high--
    const result = { data, low: low - offset, high: high - offset }
    if (this.cache.size >= 32768) this.cache.clear()
    this.cache.set(key, result)
    return result
  }
  material(key: number): [string, number, boolean] {
    if (key < 0) return ['', -1 - key, key === -1]
    const raw = this.volume?.palette[key]
    if (raw) return raw
    const mat = this.s.initial?.materials[key]
    return [mat?.name ?? '', mat?.id ?? -12, mat?.id === 0]
  }
}

// Projects are cloned for undo. Compare just the authored deltas, so that
// placing an item does not rebuild every terrain mesh around the camera.
export function changedChunks(prev: Space, from: Stage, next: Space, to: Stage) {
  const changed = new Set<string>()
  const touch = (x: number, z: number) => {
    for (const i of [Math.floor((x - 1) / 16), Math.floor((x + 1) / 16)])
      for (const j of [Math.floor((z - 1) / 16), Math.floor((z + 1) / 16)]) changed.add(i + ',' + j)
  }
  function changes(s: Space, stage: Stage) {
    const result = new Map<string, string>()
    if (stage === '初始') return result
    for (const layer of stage === '现状' ? [s.base] : [s.base, s.plan]) {
      for (const [k, v] of Object.entries(layer.ground)) result.set(k, [v.id, v.h, v.sourceName].join(','))
    }
    if (stage === '规划')
      for (const [k, h] of Object.entries(s.beaconSite?.soundings ?? {})) result.set(k + ',bed', String(h))
    if (stage === '规划')
      for (const o of s.design?.voxels ?? []) result.set([o.x, o.z, o.y].join(','), String(o.id))
    return result
  }
  const a = changes(prev, from),
    b = changes(next, to)
  for (const k of new Set([...a.keys(), ...b.keys()])) {
    if (a.get(k) === b.get(k)) continue
    const [x, z] = k.split(',').map(Number)
    touch(x, z)
  }
  return changed
}
