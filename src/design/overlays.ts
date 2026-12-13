import type { Pt, Zone, Space } from '../world'
import type { Network } from './data'
export const inks: Record<Network, string> = {
  电力: '#ce6001',
  铁轨: '#4e4669',
  缆车: '#be2776',
  电梯: '#8b39ba',
  水渠: '#0078af',
  步道: '#186045',
}
export function frame(g: CanvasRenderingContext2D, k: number, a: Zone, col = '#135949') {
  g.save()
  g.strokeStyle = '#ffffffe6'
  g.lineWidth = 4 / k
  g.strokeRect(a.x, a.z, a.w, a.d)
  g.lineWidth = 2 / k
  g.strokeStyle = col
  g.strokeRect(a.x, a.z, a.w, a.d)
  g.restore()
}
export function dot(g: CanvasRenderingContext2D, k: number, p: Pt, col: string, r = 0.32) {
  g.beginPath()
  g.arc(p.x + 0.5, p.z + 0.5, Math.max(r, 2.4 / k), 0, Math.PI * 2)
  g.fillStyle = col
  g.fill()
  g.strokeStyle = '#fff'
  g.lineWidth = 1.3 / k
  g.stroke()
}
export function stroke(g: CanvasRenderingContext2D, k: number, pts: Pt[], col: string) {
  if (!pts.length) return
  g.save()
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.beginPath()
  pts.forEach(({ x, z }, i) => (i ? g.lineTo(x + 0.5, z + 0.5) : g.moveTo(x + 0.5, z + 0.5)))
  g.strokeStyle = '#fffe'
  g.lineWidth = 6 / k
  g.stroke()
  g.strokeStyle = col
  g.lineWidth = 3.5 / k
  g.stroke()
  dot(g, k, pts[0], col)
  dot(g, k, pts[pts.length - 1], col)
  g.restore()
}
export function marks(g: CanvasRenderingContext2D, k: number, s: Space) {
  const d = s.design
  if (!d) return
  d.lines?.forEach((l) => stroke(g, k, l.points, inks[l.kind]))
  d.flags?.forEach((f) => dot(g, k, f, f.action === '保留' ? '#006453' : '#cc4d24'))
  if (d.center) dot(g, k, d.center, '#f25140', 0.5)
}
