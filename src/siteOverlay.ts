import * as T from 'three'
import { inHall, inTower } from './beacon'
import { gradeMark, siteBounds, works } from './beaconSite'
import type { Space } from './world'

// One atlas for the whole survey. Bend each square onto the planned terrain,
// keeping the digits upright when the camera looks west as in the video.
export function siteOverlay(s: Space, cut: number) {
  const { x: x0, z: z0, w, d } = siteBounds
  const unit = 48
  const canvas = document.createElement('canvas')
  canvas.width = d * unit
  canvas.height = w * unit
  const ctx = canvas.getContext('2d')!
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = []
  for (const a of works(s)) {
    if (a.target > cut) continue
    const { x, z } = a
    const i = d - 1 - (z - z0),
      j = x - x0
    const mark = gradeMark(a)
    ctx.save()
    ctx.translate(i * unit, j * unit)
    ctx.fillStyle = mark.fill
    ctx.fillRect(0, 0, unit, unit)
    if (a.kind === 'unknown') {
      ctx.strokeStyle = '#98abb9'
      ctx.lineWidth = 2.2
      ctx.beginPath()
      ctx.moveTo(0, unit)
      ctx.lineTo(unit, 0)
      ctx.stroke()
    }
    ctx.strokeStyle = '#ffffffab'
    ctx.lineWidth = 1.5
    ctx.strokeRect(0, 0, unit, unit)
    for (const [di, dj, fx, fy, tx, ty] of [
      [-1, 0, 0, 0, 0, unit],
      [1, 0, unit, 0, unit, unit],
      [0, -1, 0, 0, unit, 0],
      [0, 1, 0, unit, unit, unit],
    ]) {
      const edge = a.foundation && !inHall(a.u + di, a.v + dj)
      if (!edge && !(a.tower && !inTower(a.u + di, a.v + dj))) continue
      ctx.setLineDash(edge ? [] : [8, 4])
      ctx.lineWidth = edge ? 9 : 6
      ctx.strokeStyle = edge ? '#193c40' : '#286667'
      ctx.beginPath()
      ctx.moveTo(fx, fy)
      ctx.lineTo(tx, ty)
      ctx.stroke()
    }
    if (mark.first) {
      ctx.fillStyle = '#b93520'
      ctx.beginPath()
      ctx.arc(unit / 2, unit / 2, 21, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.font = 'bold 33px Arial, PingFang SC, sans-serif'
    ctx.fillStyle = mark.first ? '#fff' : mark.ink
    ctx.fillText(mark.text, unit / 2, unit / 2 + 1, 39)
    ctx.restore()
    const h = a.target + 0.024,
      k = positions.length / 3
    positions.push(x, h, z + 1, x + 1, h, z + 1, x + 1, h, z, x, h, z)
    const l = i / d,
      r = (i + 1) / d,
      top = 1 - j / w,
      bottom = 1 - (j + 1) / w
    uvs.push(l, top, l, bottom, r, bottom, r, top)
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  geometry.setIndex(indices)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const material = new T.MeshBasicMaterial({ map, fog: false, toneMapped: false })
  material.addEventListener('dispose', () => map.dispose())
  const mesh = new T.Mesh(geometry, material)
  mesh.raycast = () => {}
  return mesh
}
