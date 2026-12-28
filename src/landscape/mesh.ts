import * as T from 'three'
import { hash } from '../world'
import { Columns, offset } from './columns'
import { SurfaceAtlas } from './atlas'
import { swatch, swatches } from './colors'

const axes = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
]
const top = [
  [0, 1, 0],
  [0, 1, 1],
  [1, 1, 1],
  [1, 1, 0],
]
const floor = [
  [1, 0, 0],
  [1, 0, 1],
  [0, 0, 1],
  [0, 0, 0],
]
const walls = axes.map(([dx, dz]) =>
  [
    [1, 1],
    [1, 0],
    [-1, 0],
    [-1, 1],
  ].map(([sign, y]) => [(1 + dx - dz * sign) / 2, y, (1 + dz + dx * sign) / 2]),
)

// Bevel the upper rim of exposed blocks. Two tiles sharing the same edge
// must choose the same inset, including when they live in different chunks.
function rim(open: boolean[], continues: (j: number) => boolean) {
  const cut = 0.049
  const cap = top.map(([x, y, z], i) => {
    const u = x ? 0 : 2,
      v = z ? 1 : 3
    if (!open[u] && !open[v]) return [x, y, z]
    const corner = open[u] && open[v]
    if (!corner && !continues(i)) return [x, y, z]
    return [x + (open[u] ? (x ? -cut : cut) : 0), y, z + (open[v] ? (z ? -cut : cut) : 0)]
  })
  return cap
}
const endpoints = [
  [2, 3],
  [1, 2],
  [0, 1],
  [3, 0],
]
type Face = { tint: T.Color; uv: number[] }
class Faces {
  positions: number[] = []
  colors: number[] = []
  uv: number[] = []
  indices: number[] = []
  add(x: number, y: number, z: number, corners: number[][], face: Face, light: number, occlusion?: number[]) {
    const index = this.positions.length / 3
    const { tint, uv } = face
    for (let i = 0; i < 4; i++) {
      const c = corners[i],
        brightness = light * (occlusion?.[i] ?? 1)
      this.positions.push(x + c[0], y + c[1], z + c[2])
      this.colors.push(tint.r * brightness, tint.g * brightness, tint.b * brightness)
      this.uv.push(uv[0] + (i < 2 ? 2 : 62) / 2048, uv[1] + (i === 0 || i === 3 ? 2 : 62) / 2048)
    }
    this.indices.push(index, index + 1, index + 2, index, index + 2, index + 3)
  }
  build(group: T.Group, atlas: SurfaceAtlas, water = false) {
    if (!this.indices.length) return
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    geo.setIndex(this.indices)
    geo.computeVertexNormals()
    const mat = new T.MeshLambertMaterial({
      vertexColors: true,
      map: atlas.texture,
      transparent: water,
      opacity: water ? 0.68 : 1,
      depthWrite: !water,
    })
    const m = new T.Mesh(geo, mat)
    m.userData.ground = true
    m.castShadow = !water
    m.receiveShadow = true
    group.add(m)
  }
}
export function buildTerrain(
  cx: number,
  cz: number,
  cols: Columns,
  atlas: SurfaceAtlas,
  icons: Set<number>,
  grid: boolean,
) {
  const g = new T.Group(),
    solid = new Faces(),
    water = new Faces(),
    lines: number[] = [],
    foam: number[] = [],
    missing: number[] = [],
    hatch: number[] = []
  const materials = new Map<number, { wet: boolean; top: Face; side: Face }>()
  function material(key: number) {
    let cached = materials.get(key)
    if (!cached) {
      const [name, id, liquid] = cols.material(key)
      const face = (side: boolean) => ({
        tint: new T.Color(swatches[name] ? 'white' : swatch(id, name, side)),
        uv: atlas.coords(name, side, icons),
      })
      cached = { wet: liquid && name !== '熔岩', top: face(false), side: face(true) }
      materials.set(key, cached)
    }
    return cached
  }
  const empty = new Int32Array(256)
  for (let x = cx * 16; x < cx * 16 + 16; x++)
    for (let z = cz * 16; z < cz * 16 + 16; z++) {
      const col = cols.at(x, z)
      if (!col || col.low === col.high) {
        // The western open sea is absent from the fixed map. A hatched
        // backdrop has no hit target, depth reading or bill of materials.
        if (cols.s.beaconSite && col && x >= 7 && x < 38 && z >= 49 && z < 190 && cols.cut >= 32) {
          const h = 30.96
          missing.push(x, h, z, x, h, z + 1, x + 1, h, z + 1, x, h, z, x + 1, h, z + 1, x + 1, h, z)
          if ((x + z) % 2 === 0) hatch.push(x, h + 0.01, z + 1, x + 1, h + 0.01, z)
        }
        continue
      }
      const { data, low, high } = col
      const neighbors = axes.map(([dx, dz]) => cols.at(x + dx, z + dz)?.data ?? empty)
      const tint = 0.936 + 0.105 * hash(x, z)
      for (let y = low; y < high; y++) {
        const i = y + offset,
          code = data[i]
        if (!code) continue
        const mat = material(code)
        const exposed = (other: number) => !other || (!mat.wet && other !== code && material(other).wet)
        const bucket = mat.wet ? water : solid
        let cap: number[][] | undefined
        if (exposed(data[i + 1])) {
          if (!mat.wet) {
            const open = neighbors.map((n) => exposed(n[i]))
            if (open.includes(true)) {
              cap = rim(open, (k) => {
                const [u, , v] = top[k]
                const facing = neighbors[open[u ? 0 : 2] ? (v ? 1 : 3) : u ? 0 : 2]
                return exposed(facing[i + 1]) && exposed(cols.at(x + 2 * u - 1, z + 2 * v - 1)?.data[i] ?? 0)
              })
            }
          }
          const ambient = neighbors.map((n) => (n[i + 1] && !material(n[i + 1]).wet ? 0.15 : 0))
          const occlusion = top.map(([u, , v]) => 1 - ambient[u ? 0 : 2] - ambient[v ? 1 : 3])
          let shade = tint
          if (mat.wet) {
            let depth = 1
            while (depth < 16 && data[i - depth] && material(data[i - depth]).wet) depth++
            shade *= 1.17 - depth * 0.028
            for (let j = 0; j < 4; j++)
              if (neighbors[j][i] && !material(neighbors[j][i]).wet) {
                const [dx, dz] = axes[j]
                const px = x + 0.5 + 0.47 * dx,
                  pz = z + 0.5 + 0.47 * dz
                foam.push(
                  px - 0.48 * dz,
                  y + 1.009,
                  pz - 0.48 * dx,
                  px + 0.48 * dz,
                  y + 1.009,
                  pz + 0.48 * dx,
                )
              }
            if (hash(z, x) < 0.19) foam.push(x + 0.12, y + 1.01, z + 0.45, x + 0.52, y + 1.01, z + 0.45)
          } else if (grid) {
            const h = y + 1.007
            lines.push(x, h, z, x + 1, h, z, x, h, z, x, h, z + 1)
          }
          bucket.add(x, y, z, cap ?? top, mat.top, shade, occlusion)
        }
        if (!mat.wet && !data[i - 1]) solid.add(x, y, z, floor, mat.side, 0.66)
        for (let j = 0; j < 4; j++) {
          const other = neighbors[j]
          if (!exposed(other[i])) continue
          // Do not project a fictitious, deep cliff at the edge of a surface-only import.
          if (!cols.volume && other === empty && y < high - 3) continue
          const contact = other[i - 1] && !material(other[i - 1]).wet ? 0.72 : 1
          let wall = walls[j]
          if (cap) {
            const [a, b] = endpoints[j]
            const lower = (k: number) => cap![k][0] !== top[k][0] || cap![k][2] !== top[k][2]
            if (lower(a) || lower(b)) {
              wall = wall.map(([u, h, v], index) => [u, h && lower(index === 0 ? a : b) ? 0.951 : h, v])
              bucket.add(x, y, z, [cap[a], wall[0], wall[3], cap[b]], mat.top, tint)
            }
          }
          bucket.add(x, y, z, wall, mat.side, tint, [1, contact, contact, 1])
        }
      }
    }
  if (missing.length) {
    const mesh = new T.Mesh(
      new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(missing, 3)),
      new T.MeshBasicMaterial({ color: 0x9bcbd2 }),
    )
    mesh.raycast = () => {}
    g.add(mesh)
    const lines = new T.LineSegments(
      new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(hatch, 3)),
      new T.LineBasicMaterial({ color: 0x719ca8, transparent: true, opacity: 0.52 }),
    )
    lines.raycast = () => {}
    g.add(lines)
  }
  solid.build(g, atlas)
  water.build(g, atlas, true)
  for (const coords of [lines, foam])
    if (coords.length) {
      const mesh = new T.LineSegments(
        new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(coords, 3)),
        new T.LineBasicMaterial({
          color: coords === foam ? 0xddffff : 0x51402a,
          transparent: true,
          opacity: coords === foam ? 0.65 : 0.088,
        }),
      )
      mesh.raycast = () => {}
      g.add(mesh)
    }
  return g
}
