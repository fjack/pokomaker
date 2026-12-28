import { siteOverlay } from './siteOverlay'
import { siteCenter, siteStart } from './beaconSite'
import { changedChunks } from './landscape/columns'
import { Scenery, surfaceObjects } from './landscape/scenery'
import { swatch } from './landscape/colors'
import { objectColor } from './landscape/objects'
import { footprint, type Original, type Library } from './design/data'
import type { Landscape } from './landscape/source'
import { marks } from './design/overlays'
import { LocalModels } from './design/models'
import { makeSky } from './shapes'
import * as T from 'three'
import { Batch, lighting, release, tintGround } from './art'
import { catalog, size } from './catalog'
import {
  maps,
  colorOf,
  get,
  hash,
  inBounds,
  water,
  visible,
  type Space,
  type Stage,
  type Block,
  type Pt,
  type Zone,
} from './world'
export type Hit = Pt & { b?: Block; y: number; original?: Original; sourceName?: string }
export type Mode = '俯视图' | '3D 建造' | '漫游'
export interface View {
  s: Space
  map: number
  blank: boolean
  stage: Stage
  mode: Mode
  grid: boolean
  cut: number
  roof: boolean
  day: number
  source?: Landscape
  library?: Library
  clearing?: boolean
  compare?: boolean
  grading?: boolean
}
export function drawMap(c: HTMLCanvasElement, v: View, mini = false) {
  const { s, map, stage, cut, roof, blank } = v,
    n = mini ? 1 : 5
  c.width = s.width * n
  c.height = s.depth * n
  const g = c.getContext('2d')!
  for (let z = 0; z < s.depth; z++)
    for (let x = 0; x < s.width; x++) {
      const a = get(s, map, x, z, stage, blank)
      g.fillStyle = a.id === -11 ? (map === 3 ? '#dde8e6' : '#93bec8') : swatch(a.id, a.sourceName)
      g.fillRect(n * x, n * z, n, n)
      const shade = a.h - (s.initial?.datum ?? 0)
      if (!mini && shade !== 0) {
        g.fillStyle = shade > 0 ? '#fff' : '#234'
        g.globalAlpha = Math.min(0.3, Math.abs(shade) * (s.initial ? 0.013 : 0.045))
        g.fillRect(n * x, n * z, n, n)
        g.globalAlpha = 1
      }
    }
  if (v.source?.objects)
    for (const o of surfaceObjects(v)) {
      const a = footprint(o)
      g.fillStyle = objectColor(o)
      const pad = mini ? 0 : 0.45
      g.fillRect(a.x * n + pad, a.z * n + pad, a.w * n - 2 * pad, a.d * n - 2 * pad)
    }
  const center = !blank && maps[map]?.center
  if (center && mini) {
    const [x, z] = center
    g.fillStyle = '#fb6250'
    g.fillRect(x - 4, z - 4, 9, 9)
  }
  const blocks = visible(s, stage)
    .filter((b) => b.y <= cut && (roof || !['ridge', 'roof'].includes(catalog[b.id].kind)))
    .sort((a, b) => a.y - b.y)
  for (const b of blocks) {
    let [w, , d] = size(b.id, b.r)
    g.fillStyle = b.tint || colorOf(b.id)
    g.fillRect(n * b.x, n * b.z, n * w, n * d)
    if (!mini) {
      g.strokeStyle = '#30413849'
      g.lineWidth = 0.38
      g.strokeRect(n * b.x, n * b.z, n * w, n * d)
    }
  }
}
export class Viewport {
  scene = new T.Scene()
  orbit = new T.PerspectiveCamera(41, 1, 0.1, 180)
  eye = new T.PerspectiveCamera(67, 1, 0.04, 150)
  caster = new T.Raycaster()
  renderer?: T.WebGLRenderer
  dome = makeSky()
  light = lighting(this.scene)
  lamps = new T.Group()
  savedFocus?: T.Vector3
  chunks = new Map<string, T.Group>()
  parts = new T.Group()
  scenery = new Scenery(() => {
    this.dirty = true
  })
  split = 0.5
  setSplit(percent: number) {
    this.split = percent / 100
    this.dirty = true
    this.overlay()
  }
  private models = new LocalModels()
  guide = new T.Group()
  target = new T.Vector3()
  angle = 0.52
  pitch = 0.545
  yaw = 0.35
  turn = -0.13
  span = 21
  private focusHeight = 0
  flatspan = 27
  posY = 0
  params!: View
  keys = new Set<string>()
  flat = document.createElement('canvas')
  image = new Image()
  mark?: Zone
  hover?: Hit
  timer = 0
  last = 0
  stepX = 0
  stepZ = 0
  dirty = false
  onChange = () => {}
  constructor(
    public canvas: HTMLCanvasElement,
    public top: HTMLCanvasElement,
  ) {
    try {
      const renderer = (this.renderer = new T.WebGLRenderer({
        canvas,
        antialias: true,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: true,
      }))
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = T.PCFShadowMap
      const sun = this.light.sun
      sun.castShadow = true
      sun.shadow.mapSize.set(2048, 2048)
      Object.assign(sun.shadow.camera, { left: -25, right: 25, top: 25, bottom: -25, near: 0.1, far: 110 })
      sun.shadow.normalBias = 0.018
      sun.shadow.bias = -0.00032
      sun.shadow.radius = 2
      this.scene.add(this.parts, this.guide, this.lamps, this.dome, this.scenery.props, this.scenery.before)
      this.scenery.before.visible = false
    } catch {
      this.renderer = undefined
    }
    this.loop(0)
  }
  get isFlat() {
    return !this.renderer || this.params.mode === '俯视图'
  }
  get walking() {
    return this.params.mode === '漫游' && !!this.renderer
  }
  get width() {
    return this.canvas.clientWidth || 1
  }
  get height() {
    return this.canvas.clientHeight || 1
  }
  get scale() {
    return this.height / this.flatspan
  }
  get camera() {
    return this.walking ? this.eye : this.orbit
  }
  resize() {
    this.renderer?.setSize(this.width, this.height, false)
    this.top.width = this.width * devicePixelRatio
    this.top.height = this.height * devicePixelRatio
    if (this.params) this.refresh()
  }
  reset(p?: Pt, full = false, rotation = 0) {
    const { s } = this.params
    p = p || (full ? { x: s.width / 2, z: s.depth / 2 } : s.origin)
    const home =
      !!s.beaconSite && p === s.origin && s.origin.x === siteStart.x && s.origin.z === siteStart.z && !full
    if (home) p = siteCenter
    this.target.set(p.x + 0.5, 0, p.z + 0.5)
    this.angle = 0.375 - (rotation * Math.PI) / 2
    this.pitch = s.initial ? 0.49 : 0.515
    if (s.initial) {
      this.angle = 0.21 - (rotation * Math.PI) / 2
      this.orbit.fov = 47
    }
    this.span = Math.min(21, Math.max(s.width, s.depth) * 1.52)
    if (s.initial) this.span = 17.5
    // Frame tall builds above the foundation when opening or centering a site.
    const floor = this.cell(p.x, p.z).h
    let height = 0
    for (const b of this.blocks())
      if (Math.abs(b.x - p.x) <= 12 && Math.abs(b.z - p.z) <= 12 && catalog[b.id].cat !== '自然')
        height = Math.max(height, b.y + size(b.id)[1] - floor)
    if (this.focusHeight && !s.initial) this.orbit.fov = 41
    this.focusHeight = height > 11 ? height * 0.39 : 0
    if (this.focusHeight) {
      this.angle = 0.48 - (rotation * Math.PI) / 2
      this.pitch = 0.345
      this.orbit.fov = 28
      this.span = Math.max(height * 1.64, Math.min(65, (33 * this.height) / this.width))
    }
    if (s.beacon && p === s.origin && this.focusHeight) {
      this.angle = -0.56
      this.pitch = 0.305
      this.focusHeight = 8.5
      this.span = Math.max(39.5, (44 * this.height) / this.width)
    }
    if (home) {
      // Face west over the old quay. The front of the restaurant faces east.
      this.angle = Math.PI / 2 - 0.55
      this.pitch = 0.48
      this.orbit.fov = 32
      this.focusHeight = 7
      this.span = Math.max(49, (48 * this.height) / this.width)
    }
    if (home && this.params.grading) {
      this.target.set(37.5, 0, 118.5)
      this.angle = Math.PI / 2
      this.pitch = 1.51
      this.focusHeight = 2
      this.span = Math.max(51, (49 * this.height) / this.width)
    }
    this.flatspan = full
      ? Math.max((s.width * this.height) / this.width, s.depth) * 1.06
      : home
        ? Math.max(48, (42 * this.height) / this.width)
        : Math.min(32, s.depth * 1.2)
    if (this.walking) this.enter()
    this.refresh()
  }
  focusWork(p: Pt) {
    this.target.set(p.x + 0.5, 0, p.z + 0.5)
    this.angle = Math.PI / 2
    this.pitch = 1.535
    this.focusHeight = 0
    this.orbit.fov = 32
    this.span = Math.max(16, (14 * this.height) / this.width)
    this.refresh()
    this.cursor({ ...p, y: this.cell(p.x, p.z).h + 0.03 })
  }
  // Focus on a construction detail without changing the stored site origin.
  detail(u: number, v: number, y: number, span: number, angle: number, pitch: number) {
    const origin = this.params.s.beacon
    if (!origin) return
    this.target.set(origin.x + u + 0.5, 0, origin.z + v + 0.5)
    this.focusHeight = y - this.cell(Math.floor(this.target.x), Math.floor(this.target.z)).h
    this.span = Math.max(span, (span * 1.1 * this.height) / this.width)
    this.angle = angle
    this.pitch = pitch
    this.orbit.fov = 28
    this.refresh()
  }
  enter() {
    const { s } = this.params
    this.savedFocus = this.target.clone()
    const nearest = this.blocks().find(
      (b) =>
        catalog[b.id].kind === 'door' &&
        Math.hypot(b.x - this.target.x, b.z - this.target.z) < (s.beacon ? 10 : 7) &&
        b.r === 0,
    )
    if (nearest) {
      this.target.x = nearest.x + 0.5
      this.target.z = Math.min(s.depth - 0.5, nearest.z + 8.5)
    } else {
      this.target.z = Math.min(s.depth - 0.5, this.target.z + Math.min(6, s.depth / 3))
    }
    if (s.initial && this.cell(Math.floor(this.target.x), Math.floor(this.target.z)).missing) {
      this.target.x = s.origin.x + 0.5
      this.target.z = s.origin.z + 0.5
    }
    const entrance = s.beaconSite && this.blocks().find((b) => b.id === 1522 && b.r === 3)
    if (entrance) this.target.set(entrance.x + 6.5, 0, entrance.z + 1)
    this.yaw = entrance ? Math.PI / 2 : 0
    this.turn = 0.105
    this.posY = this.cell(Math.floor(this.target.x), Math.floor(this.target.z)).h + 1.62
    this.posY = this.foot(this.target.x, this.target.z) + 1.62
  }
  set(p: View, reset = false) {
    const old = this.params
    this.params = p
    const { mode, day, s } = p
    if (!reset && old?.mode === '漫游' && mode !== '漫游' && this.savedFocus)
      this.target.copy(this.savedFocus)
    if (
      old?.s !== s ||
      old?.source !== p.source ||
      old?.library !== p.library ||
      old?.clearing !== p.clearing ||
      old?.compare !== p.compare ||
      old?.grading !== p.grading ||
      (s.initial && old?.mode !== p.mode) ||
      old?.stage !== p.stage ||
      old?.roof !== p.roof ||
      old?.cut !== p.cut ||
      old?.day !== p.day ||
      old?.grid !== p.grid ||
      reset
    ) {
      const reuse =
        s.initial &&
        !reset &&
        !this.isFlat &&
        !p.compare &&
        !old.compare &&
        old.source === p.source &&
        old.library === p.library &&
        old.cut === p.cut &&
        old.grid === p.grid
      this.clearChunks(reuse ? changedChunks(old.s, old.stage, s, p.stage) : undefined)
      this.scenery.reset(p, !!p.compare)
      if (this.isFlat) drawMap(this.flat, p)
      this.buildParts()
    } else if (this.isFlat && old?.mode !== mode) {
      drawMap(this.flat, p)
    } else if (old?.mode === '俯视图' && mode !== '俯视图') {
      this.buildParts()
    }
    if (!reset && mode === '漫游' && old?.mode !== '漫游') this.enter()
    this.lamps.clear()
    if (!this.isFlat) {
      for (const b of this.blocks()
        .filter((b) => b.id === 1723 || ((day === 2 || s.winter) && catalog[b.id].kind === 'light'))
        .slice(0, 8)) {
        const hearth = b.id === 1723
        const [w, h, d] = size(b.id, b.r)
        const light = new T.PointLight(0xffad46, hearth ? 16 : day === 2 ? 10 : 6, 6, 1.6)
        light.position.set(b.x + w / 2, b.y + (hearth ? 0.95 : h - 0.25), b.z + d / 2)
        if (hearth) {
          light.position.x += [0, -1, 0, 1][b.r]
          light.position.z += [1, 0, -1, 0][b.r]
        }
        this.lamps.add(light)
      }
    }
    if (s.photo && this.image.src !== s.photo.url) {
      this.image.onload = () => this.refresh()
      this.image.src = s.photo.url
    }
    this.top.style.pointerEvents = this.isFlat ? 'auto' : 'none'
    const bg = [s.winter ? '#d5e0f5' : s.initial ? '#c6e4e9' : '#a5e5ff', '#ffc3a4', '#494b8c'][day]
    const uniforms = this.dome.material.uniforms
    uniforms.horizon.value.set(bg)
    uniforms.zenith.value.set(['#47aff3', '#df8a9f', '#172253'][day])
    uniforms.cloud.value.set(['#fffefa', '#fff5d9', '#625d8a'][day])
    uniforms.night.value = day === 2 ? 1 : 0
    this.scene.background = new T.Color(bg)
    this.scene.fog = new T.Fog(bg, this.walking ? 10 : 30, this.walking ? 51 : 63)
    const { sun, sky } = this.light
    sky.color.set([s.winter ? '#c6d5ff' : '#e6eeff', '#ffe1dc', '#b4aeff'][day])
    sky.intensity = [s.initial ? 1.66 : 1.84, 1.58, 1.15][day]
    sun.color.set(['#fff5dc', '#ffbc79', '#abc9ff'][day])
    sun.intensity = [s.initial || s.winter ? 1.94 : 2.36, 2.65, 0.85][day]
    if (reset && !s.initial && old?.s.initial) this.orbit.fov = 41
    if (reset || !!old?.grading !== !!p.grading) this.reset()
    else this.refresh()
  }
  private buildParts() {
    release(this.parts)
    if (this.isFlat) return
    const { stage, day, s } = this.params
    if (this.params.grading && s.beaconSite) {
      this.parts.add(siteOverlay(s, this.params.cut))
      this.dirty = true
      return
    }
    const batch = new Batch(s.winter)
    const finishes = stage === '规划' && s.design?.finishes
    const items = finishes
      ? this.models.draw(this.parts, this.blocks(), finishes, () => this.buildParts())
      : this.blocks()
    if (items.some((b) => b.id === 1635 || b.id === 1640))
      batch.supports = new Map(items.map((b) => [[b.x, b.y, b.z].join(','), b.id]))
    for (const b of items) batch.draw(b, day === 2)
    batch.build(this.parts)
    this.dirty = true
  }
  blocks() {
    if (this.params.grading) return []
    const { s, stage, cut, roof } = this.params
    return visible(s, stage).filter(
      (b) => b.y <= cut && (roof || !['roof', 'ridge'].includes(catalog[b.id].kind)),
    )
  }
  cell(x: number, z: number) {
    const { s, stage, map, blank } = this.params
    return get(s, map, x, z, stage, blank)
  }
  clearChunks(changed?: Set<string>) {
    for (const [key, g] of this.chunks) {
      if (changed && !changed.has(key)) continue
      release(g)
      this.scene.remove(g)
      this.chunks.delete(key)
    }
  }
  chunk(cx: number, cz: number) {
    if (this.scenery.columns) {
      const g = this.scenery.chunk(cx, cz, this.params.grid)
      this.chunks.set(cx + ',' + cz, g)
      this.scene.add(g)
      return
    }
    const group = new T.Group(),
      batch = new Batch(),
      detail = new Batch()
    const { s, map, grid } = this.params
    const lines: number[] = []
    for (let i = cx * 16; i < (cx + 1) * 16; i++)
      for (let j = cz * 16; j < (cz + 1) * 16; j++) {
        if (!inBounds(s, i, j)) continue
        const { id, h, missing } = this.cell(i, j)
        if (missing || (id === -11 && map === 3)) continue
        let low = h - 1
        for (const [dx, dz] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          const neighbor = inBounds(s, i + dx, j + dz) && this.cell(i + dx, j + dz)
          low = Math.min(low, neighbor && !neighbor.missing ? neighbor.h - 1 : h - 3)
        }
        const x = i + 0.5,
          z = j + 0.5
        batch.hit = { x: i, z: j, y: h - 1, id, r: 0 }
        if (low < h - 0.22 && !water(id))
          batch.add(
            x,
            (low + h - 0.22) / 2,
            z,
            1,
            h - 0.22 - low,
            1,
            id === 1002 ? '#ecc994' : tintGround(id, i, j),
            id === 1002 ? 'loam' : 'rock',
          )
        const wet = water(id)
        const kind = catalog[id]?.kind || 'plain'
        const tex = wet
          ? 'pond'
          : id === 1044
            ? 'paver'
            : ['grass', 'rock', 'soil', 'brick', 'wood', 'log', 'stone', 'cotton'].includes(kind)
              ? kind
              : 'plain'
        batch.add(x, h - (wet ? 0.5 : 0.11), z, 1, wet ? 1 : 0.22, 1, tintGround(id, i, j), tex)
        if (id === 1002) {
          const f = hash(j, i)
          if (hash(i, j) < 0.19) {
            const stem = f < 0.31 ? '#fff29b' : '#a2bf45'
            for (let a = 0; a < 3; a++)
              detail.form(
                'blade',
                x + 0.068 * Math.sin(a * 2),
                h + 0.024,
                z + 0.07 * Math.cos(a * 2),
                0.085,
                0.175,
                0.045,
                stem,
                a * 2,
                1.05,
              )
          }
          // A short rounded fringe is present only where the cut soil is exposed.
          if (low < h - 1)
            for (const [dx, dz] of [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ]) {
              if (this.cell(i + dx, j + dz).h >= h) continue
              for (let a = -2; a <= 2; a++)
                detail.form(
                  'bud',
                  x + dx * 0.391 + dz * a * 0.2,
                  h - 0.135,
                  z + dz * 0.391 + dx * a * 0.2,
                  0.275,
                  0.245 + hash(a, i) * 0.05,
                  0.275,
                  '#c4dc58',
                )
            }
        }
        if (wet) {
          for (const [dx, dz] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]) {
            const nb = this.cell(i + dx, j + dz)
            if (!water(nb.id) && nb.h >= h)
              detail.add(
                x + dx * 0.465,
                h + 0.012,
                z + dz * 0.465,
                dx ? 0.075 : 1,
                0.012,
                dz ? 0.075 : 1,
                '#baf3f6',
              )
          }
        }
        if (wet && hash(i, j) < 0.45)
          detail.form('bud', x, h + 0.005, z + hash(i, 15) * 0.5, 0.49, 0.009, 0.034, '#aef3fb')
        if (grid && !wet && id !== -11) {
          const y = h + 0.008
          lines.push(i, y, j, i + 1, y, j, i, y, j, i, y, j + 1)
        }
      }
    batch.build(group, false)
    detail.build(group, false)
    if (lines.length)
      group.add(
        new T.LineSegments(
          new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(lines, 3)),
          new T.LineBasicMaterial({ color: 0x3f5835, transparent: true, opacity: 0.089 }),
        ),
      )
    this.chunks.set(cx + ',' + cz, group)
    this.scene.add(group)
  }
  refresh() {
    const { s, day } = this.params
    const t = this.target,
      ratio = this.width / this.height
    t.x = Math.min(s.width, Math.max(0, t.x))
    t.z = Math.min(s.depth, Math.max(0, t.z))
    const elevation = this.cell(
      Math.min(s.width - 1, Math.floor(t.x)),
      Math.min(s.depth - 1, Math.floor(t.z)),
    ).h
    t.y =
      (s.initial
        ? this.scenery.height(Math.floor(t.x), Math.floor(t.z), Math.min(this.params.cut, elevation))
        : elevation) +
      Math.max(
        s.initial ? 1.55 : 2.12,
        Math.min(this.focusHeight, this.params.cut - elevation, s.beacon ? Infinity : this.span * 0.32),
      )
    if (this.isFlat) {
      this.paintFlat()
      this.onChange()
      return
    }
    const span = this.span,
      cx = Math.floor(t.x / 16),
      cz = Math.floor(t.z / 16)
    const a = Math.ceil(
      Math.min(
        3.7,
        (this.walking ? 36 : span * Math.max(0.9, ratio * 0.6, (1 / Math.sin(this.pitch)) * 0.57)) / 16,
      ),
    )
    for (const [key, g] of this.chunks) {
      const [x, z] = key.split(',').map(Number)
      if (Math.abs(x - cx) > a || Math.abs(z - cz) > a) {
        this.scene.remove(g)
        release(g)
        this.scenery.remove(key)
        this.chunks.delete(key)
      }
    }
    for (let x = cx - a; x <= cx + a; x++)
      for (let z = cz - a; z <= cz + a; z++)
        if (x >= 0 && z >= 0 && x * 16 < s.width && z * 16 < s.depth && !this.chunks.has(x + ',' + z))
          this.chunk(x, z)
    if (s.initial) this.scenery.update(t.x, t.z, a * 16)
    const { sun } = this.light
    sun.position.copy(t).add(new T.Vector3(-19, day === 1 ? 14 : 32, 17))
    sun.target.position.copy(t)
    if (this.walking) {
      this.eye.aspect = ratio
      this.eye.position.set(t.x, this.posY, t.z)
      this.eye.rotation.order = 'YXZ'
      this.eye.rotation.set(this.turn, this.yaw, 0)
    } else {
      const distance = span / (2 * Math.tan((this.orbit.fov * Math.PI) / 360))
      this.orbit.aspect = ratio
      if (this.scene.fog instanceof T.Fog) {
        this.scene.fog.near = s.initial ? distance + 4 : s.beacon ? distance + 8 : distance * 0.94
        this.scene.fog.far = distance + (s.initial ? 38 : s.beacon ? 46 : 30)
      }
      this.orbit.position
        .copy(t)
        .add(
          new T.Vector3(
            Math.sin(this.angle) * Math.cos(this.pitch),
            Math.sin(this.pitch),
            Math.cos(this.angle) * Math.cos(this.pitch),
          ).multiplyScalar(distance),
        )
      this.orbit.lookAt(t)
    }
    this.dome.position.copy(this.camera.position)
    this.camera.updateProjectionMatrix()
    this.camera.updateMatrixWorld()
    this.onChange()
    this.dirty = true
    this.overlay()
  }
  overlay() {
    const ctx = this.top.getContext('2d')!
    if (this.isFlat) {
      this.paintFlat()
      return
    }
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0)
    ctx.clearRect(0, 0, this.width, this.height)
    if (this.walking) return
    if (this.params.compare) {
      ctx.fillStyle = '#29493966'
      ctx.fillRect(this.split * this.width - 2, 0, 4, this.height)
      ctx.fillStyle = '#fff'
      ctx.fillRect(this.split * this.width - 1, 0, 2, this.height)
      return
    }
    if (this.params.s.initial && this.params.stage === '初始') return
    for (const zone of this.params.s.zones) {
      const pt = new T.Vector3(
        zone.x + zone.w / 2,
        this.cell(zone.x, zone.z).h + 3,
        zone.z + zone.d / 2,
      ).project(this.camera)
      const x = ((pt.x + 1) * this.width) / 2,
        y = ((1 - pt.y) * this.height) / 2
      ctx.fillStyle = '#163e37de'
      ctx.font = 'bold 14px sans-serif'
      ctx.textAlign = 'center'
      const w = ctx.measureText(zone.name).width + 21
      ctx.beginPath()
      ctx.roundRect(x - w / 2, y - 15, w, 26, 8)
      ctx.fill()
      ctx.fillStyle = 'white'
      ctx.fillText(zone.name, x, y + 3)
    }
  }
  paintFlat() {
    const { s, grid, stage, blank, map } = this.params,
      k = this.scale
    const g = this.top.getContext('2d')!
    g.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0)
    g.fillStyle = '#dde8e8'
    g.fillRect(0, 0, this.width, this.height)
    g.save()
    g.translate(this.width / 2 - this.target.x * k, this.height / 2 - this.target.z * k)
    g.scale(k, k)
    g.imageSmoothingEnabled = false
    g.drawImage(this.flat, 0, 0, s.width, s.depth)
    const p = s.photo
    if (p && this.image.complete && this.image.naturalWidth && stage !== '初始') {
      g.globalAlpha = p.alpha
      g.drawImage(this.image, p.x, p.z, this.image.width * p.scale, this.image.height * p.scale)
      g.globalAlpha = 1
    }
    if (grid) {
      for (let j = k >= 8 ? 1 : 8; j <= 8; j *= 8) {
        g.lineWidth = (j === 1 ? 0.8 : 1.2) / k
        g.strokeStyle = j === 1 ? '#25443f3b' : '#30504266'
        g.beginPath()
        for (let x = 0; x <= s.width; x += j) {
          g.moveTo(x, 0)
          g.lineTo(x, s.depth)
        }
        for (let z = 0; z <= s.depth; z += j) {
          g.moveTo(0, z)
          g.lineTo(s.width, z)
        }
        g.stroke()
      }
      if (stage !== '初始')
        for (const [key, c] of Object.entries(s.base.ground))
          if (c.check) {
            const [x, z] = key.split(',').map(Number)
            g.fillStyle = '#196454'
            g.fillRect(x + 0.1, z + 0.1, 0.18, 0.18)
          }
    }
    if (stage === '规划') marks(g, k, s)
    for (const zone of [
      ...(s.initial && stage === '初始' ? [] : s.zones),
      ...(this.mark ? [this.mark] : []),
    ]) {
      g.fillStyle = '#fffada44'
      g.strokeStyle = '#195e56'
      g.lineWidth = 2 / k
      g.fillRect(zone.x, zone.z, zone.w, zone.d)
      g.strokeRect(zone.x, zone.z, zone.w, zone.d)
      g.fillStyle = '#143f39'
      g.font = 'bold ' + 14 / k + 'px sans-serif'
      g.fillText(zone.name, zone.x, zone.z - 4 / k)
    }
    if (k > 19) {
      g.font = 'bold ' + Math.min(0.32, 12 / k) + 'px sans-serif'
      g.fillStyle = '#193222'
      for (const b of this.blocks()) g.fillText(catalog[b.id].name.slice(0, 3), b.x + 0.05, b.z + 0.6, 0.9)
    }
    const center = !blank && maps[map]?.center
    if (center) {
      const [cx, cz] = center
      g.save()
      g.translate(cx, cz)
      g.scale(1 / k, 1 / k)
      g.fillStyle = '#fff'
      g.beginPath()
      g.roundRect(-8, -8, 16, 16, 5)
      g.fill()
      g.fillStyle = '#e7614c'
      g.fillRect(-2, -6, 4, 12)
      g.fillRect(-6, -2, 12, 4)
      g.font = 'bold 12px sans-serif'
      g.textAlign = 'center'
      g.fillStyle = '#273b39'
      g.fillText('宝可梦中心 · 参考', 0, -13)
      g.restore()
    }
    g.fillStyle = '#eb603d'
    g.strokeStyle = 'white'
    g.lineWidth = 1.8 / k
    g.beginPath()
    g.arc(s.origin.x + 0.5, s.origin.z + 0.5, 5.5 / k, 0, Math.PI * 2)
    g.fill()
    g.stroke()
    g.restore()
  }
  cursor(a?: Hit, w = 1, d = 1, h = 0.03, bad = false) {
    release(this.guide)
    this.mark = a ? { x: a.x, z: a.z, w, d, name: '' } : undefined
    if (this.isFlat) {
      this.paintFlat()
      return
    }
    if (a && !this.walking) {
      const c = bad ? 0xe95138 : 0x0c947b
      const m = new T.Mesh(
        new T.BoxGeometry(w, h, d),
        new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.24, depthTest: false }),
      )
      m.position.set(a.x + w / 2, a.y + h / 2 + 0.014, a.z + d / 2)
      const line = new T.LineSegments(
        new T.EdgesGeometry(m.geometry),
        new T.LineBasicMaterial({ color: c, transparent: true, opacity: 0.9, depthTest: false }),
      )
      line.position.copy(m.position)
      this.guide.add(m, line)
    }
    this.dirty = true
  }
  pick(px: number, py: number): Hit | undefined {
    if (this.isFlat) {
      const x = Math.floor(this.target.x + (px - this.width / 2) / this.scale),
        z = Math.floor(this.target.z + (py - this.height / 2) / this.scale)
      if (!inBounds(this.params.s, x, z)) return
      const b = this.blocks()
        .filter((v) => v.x <= x && v.z <= z && v.x + size(v.id, v.r)[0] > x && v.z + size(v.id, v.r)[2] > z)
        .sort((a, b) => b.y - a.y)[0]
      const original = b ? undefined : this.scenery.flatAt(x + z * this.params.s.width)
      return { x, z, b, original, y: b ? b.y + size(b.id)[1] : this.cell(x, z).h }
    }
    this.caster.setFromCamera(
      new T.Vector2((px / this.width) * 2 - 1, 1 - (2 * py) / this.height),
      this.camera,
    )
    if (this.params.compare) return
    const hits = this.caster.intersectObjects([this.parts, this.scenery.props, ...this.chunks.values()], true)
    for (const hit of hits) {
      if (hit.object.userData.ground && hit.face) {
        const inside = hit.point.clone().addScaledVector(hit.face.normal, -0.001)
        const x = Math.floor(inside.x),
          z = Math.floor(inside.z),
          y = Math.floor(inside.y)
        const cols = this.scenery.columns!,
          code = cols.at(x, z)?.data[y + 128]
        if (code) {
          const [name, id] = cols.material(code)
          return { x, z, y: y + 1, sourceName: name || catalog[id]?.name || (id === 0 ? '水面' : undefined) }
        }
      }
      const b: Block = hit.object.userData.targets?.[hit.instanceId ?? -1]
      if (!b) continue
      if (hit.object.parent === this.scenery.props) return { x: b.x, z: b.z, y: b.y, original: b as Original }
      if (hit.object.parent === this.parts) return { x: b.x, z: b.z, b, y: b.y + size(b.id)[1] }
      return { x: b.x, z: b.z, y: this.cell(b.x, b.z).h }
    }
  }
  zoom(delta: number, px = this.width / 2, py = this.height / 2) {
    if (this.walking) return
    const k = this.scale
    if (this.isFlat) {
      this.flatspan = T.MathUtils.clamp(
        this.flatspan * delta,
        5,
        Math.max(this.params.s.width, this.params.s.depth) * 2,
      )
      this.target.x += (px - this.width / 2) * (1 / k - 1 / this.scale)
      this.target.z += (py - this.height / 2) * (1 / k - 1 / this.scale)
    } else this.span = T.MathUtils.clamp(this.span * delta, 5, this.params.s.beaconSite ? 110 : 52)
    this.refresh()
  }
  move(dx: number, dy: number, pan: boolean) {
    if (this.walking) {
      this.yaw -= dx * 0.006
      this.turn = T.MathUtils.clamp(this.turn - dy * 0.005, -1.4, 1.4)
    } else if (this.isFlat) {
      this.target.x -= dx / this.scale
      this.target.z -= dy / this.scale
    } else if (pan) {
      const a = this.angle,
        k = this.span / this.height
      dy /= Math.sin(this.pitch)
      this.target.x -= k * (dx * Math.cos(a) - dy * Math.sin(a))
      this.target.z -= k * (dy * Math.cos(a) + dx * Math.sin(a))
    } else {
      this.angle -= dx * 0.008
      this.pitch = T.MathUtils.clamp(this.pitch + dy * 0.006, 0.18, 1.52)
    }
    this.refresh()
  }
  foot(px: number, pz: number) {
    const x = Math.floor(px),
      z = Math.floor(pz)
    let y = this.scenery.height(x, z, this.cell(x, z).h)
    for (const b of this.blocks()) {
      const [w, h, d] = size(b.id, b.r)
      if (
        px < b.x ||
        px >= b.x + w ||
        pz < b.z ||
        pz >= b.z + d ||
        ['door', 'flower', 'bush', 'lily', 'light'].includes(catalog[b.id].kind)
      )
        continue
      if (b.y > this.posY + 0.04) continue
      y = Math.max(y, b.y + h)
    }
    return y
  }
  loop = (t: number) => {
    this.timer = requestAnimationFrame(this.loop)
    const dt = Math.min(0.05, (t - this.last) / 1000)
    this.last = t
    if (!this.params) return
    if (this.walking && this.keys.size) {
      const a = this.yaw,
        k = (s: string) => Number(this.keys.has(s)),
        x = k('d') - k('a'),
        z = k('s') - k('w')
      const tx = this.target.x + dt * 5 * (x * Math.cos(a) + z * Math.sin(a)),
        tz = this.target.z + dt * 5 * (z * Math.cos(a) - x * Math.sin(a))
      const y = this.foot(tx, tz),
        ground = this.cell(Math.floor(tx), Math.floor(tz))
      if (inBounds(this.params.s, tx, tz) && y <= this.posY - 0.5 && !ground.missing && ground.id !== -11) {
        this.target.set(tx, 0, tz)
        this.posY = y + 1.62
        this.refresh()
      }
    }
    if (this.dirty && !this.isFlat) {
      const r = this.renderer!
      r.render(this.scene, this.camera)
      if (this.params.compare && this.split > 0) {
        const planned = [this.parts, this.scenery.props, this.guide, this.lamps, ...this.chunks.values()]
        for (const g of planned) g.visible = false
        this.scenery.before.visible = true
        r.setScissorTest(true)
        r.setScissor(0, 0, this.width * this.split, this.height)
        r.render(this.scene, this.camera)
        r.setScissorTest(false)
        this.scenery.before.visible = false
        for (const g of planned) g.visible = true
      }
      this.dirty = false
    }
  }
  dispose() {
    cancelAnimationFrame(this.timer)
    this.clearChunks()
    release(this.parts)
    release(this.guide)
    this.models.dispose()
    this.scenery.dispose()
    this.light.sun.shadow.dispose()
    this.dome.geometry.dispose()
    this.dome.material.dispose()
    this.renderer?.dispose()
  }
}
