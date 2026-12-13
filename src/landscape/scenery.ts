import * as T from 'three'
import type { View } from '../scene'
import { release } from '../art'
import { get } from '../world'
import { footprint, isCenter, type Original } from '../design/data'
import { LocalModels } from '../design/models'
import { Columns } from './columns'
import { SurfaceAtlas } from './atlas'
import { buildTerrain } from './mesh'
import { fixed, arrangement } from './layout'
import { drawOriginals, candidates } from './objects'

export function originals(p: View) {
  const all = p.source?.objects?.all ?? []
  return arrangement(p.s, p.stage, all, p.clearing).filter(
    (o) => o.y <= p.cut && (p.roof || !/屋顶|屋瓦/.test(o.name)),
  )
}
export function surfaceObjects(p: View) {
  return originals(p)
    .filter((o) => {
      const c = get(p.s, p.map, o.x, o.z, p.stage)
      return isCenter(o.id) || (!c.missing && o.y >= Math.min(c.h, p.cut) - 0.5)
    })
    .sort((a, b) => a.y - b.y)
}
export class Scenery {
  readonly props = new T.Group()
  readonly before = new T.Group()
  private priorProps = new T.Group()
  private models = new LocalModels()
  private atlas?: SurfaceAtlas
  private icons = new Set<number>()
  private available = new Set<string>()
  private propsKey = ''
  private current: Original[][] = [[], []]
  private shown: Original[] = []
  private initial: Original[] = []
  private priorCols?: Columns
  private priorChunks = new Map<string, T.Group>()
  private flatIndex = new Map<number, Original>()
  columns?: Columns
  constructor(private refresh: () => void) {
    this.before.add(this.priorProps)
  }
  reset(p: View, compare: boolean) {
    release(this.props)
    release(this.priorProps)
    this.priorChunks.forEach((g) => {
      this.before.remove(g)
      release(g)
    })
    this.priorChunks.clear()
    this.flatIndex.clear()
    this.propsKey = ''
    this.current = [[], []]
    this.columns = undefined
    this.priorCols = undefined
    this.shown = []
    this.initial = []
    if (!p.s.initial) return
    this.icons = new Set(p.library?.icons)
    this.available = new Set(p.library?.models)
    this.columns = new Columns(p.s, p.stage, p.source?.volume, p.cut)
    if (p.mode === '俯视图') {
      for (const o of surfaceObjects(p)) {
        const a = footprint(o)
        for (let x = a.x; x < a.x + a.w; x++)
          for (let z = a.z; z < a.z + a.d; z++) this.flatIndex.set(x + z * p.s.width, o)
      }
    }
    this.shown = originals(p)
    if (compare) {
      this.initial = originals({ ...p, stage: '初始', clearing: false })
      this.priorCols = new Columns(p.s, '初始', p.source?.volume, p.cut)
    }
  }
  flatAt(key: number) {
    return this.flatIndex.get(key)
  }
  loaded(o: Original) {
    return this.models.has(candidates[o.id])
  }
  chunk(cx: number, cz: number, grid: boolean) {
    const atlas = (this.atlas ??= new SurfaceAtlas(this.refresh))
    if (this.priorCols) {
      const g = buildTerrain(cx, cz, this.priorCols, atlas, this.icons, grid)
      this.before.add(g)
      this.priorChunks.set(cx + ',' + cz, g)
    }
    return buildTerrain(cx, cz, this.columns!, atlas, this.icons, grid)
  }
  remove(key: string) {
    const g = this.priorChunks.get(key)
    if (g) {
      this.before.remove(g)
      release(g)
      this.priorChunks.delete(key)
    }
  }
  height(x: number, z: number, defaultY: number) {
    const c = this.columns?.at(x, z)
    return c && c.low < c.high ? c.high : defaultY
  }
  update(x: number, z: number, radius: number) {
    const cx = Math.floor(x / 8) * 8 + 4,
      cz = Math.floor(z / 8) * 8 + 4
    const key = [cx, cz, radius].join()
    if (key === this.propsKey) return
    this.propsKey = key
    const near = (o: Original) => {
      const dist = Math.max(Math.abs(o.x - cx), Math.abs(o.z - cz))
      if (dist > radius + 5 || (dist > 36 && !fixed(o) && !/树|岩|大石/.test(o.name))) return false
      return true
    }
    this.renderProps(this.shown.filter(near), this.priorCols ? this.initial.filter(near) : [])
  }
  private renderProps(shown: Original[], initial: Original[]) {
    this.current = [shown, initial]
    const redraw = () => {
      // A model may finish decoding after a change of project or camera.
      this.renderProps(this.current[0], this.current[1])
      this.refresh()
    }
    release(this.props)
    drawOriginals(this.props, shown, this.available, this.models, redraw)
    if (this.priorCols) {
      release(this.priorProps)
      drawOriginals(this.priorProps, initial, this.available, this.models, redraw)
    }
  }
  dispose() {
    release(this.props)
    release(this.before)
    this.atlas?.dispose()
    this.models.dispose()
  }
}
