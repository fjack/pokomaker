import type { Landscape } from '../landscape/source'
import { marks, frame } from './overlays'
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent,
} from 'react'
import { Focus, Maximize2, Plus, Minus } from 'lucide-react'
import { drawMap } from '../scene'
import { get, inBounds, type Project, type Pt, type Space, type Zone } from '../world'
import { type Library } from './data'
import type { Trial } from './siting'

export type Context = {
  project: Project
  s: Space
  map: number
  room: string
  start: Pt
  region?: Zone
  item: number
  blue: number
  library: Library
  source?: Landscape
  originals?: Landscape['objects']
  unavailable: string
  trial?: Trial
  inspect: (area: Zone, tab: '原始物件' | '分层剖面', trial: Trial) => void
  edit: (fn: (s: Space) => void, msg: string) => void
  visit: (pt: Pt, mode?: '俯视图' | '3D 建造', rotation?: number, cut?: number) => void
}
export type Brush = (g: CanvasRenderingContext2D, k: number) => void
export { inks, frame, stroke, dot } from './overlays'
export function area(a: Pt, b: Pt): Zone {
  return {
    name: '',
    x: Math.min(a.x, b.x),
    z: Math.min(a.z, b.z),
    w: Math.abs(a.x - b.x) + 1,
    d: Math.abs(a.z - b.z) + 1,
  }
}
export function around(s: Space, p: Pt, width: number, depth = width): Zone {
  const w = Math.min(s.width, width),
    d = Math.min(s.depth, depth)
  return {
    x: Math.max(0, Math.min(s.width - w, p.x - Math.floor(w / 2))),
    z: Math.max(0, Math.min(s.depth - d, p.z - Math.floor(d / 2))),
    w,
    d,
    name: '',
  }
}
export const mid = (a: Zone) => ({ x: a.x + Math.floor(a.w / 2), z: a.z + Math.floor(a.d / 2) })
export const xy = (s: Space, p: Pt) => 'X ' + p.x + ' · ' + (s.initial ? 'Y ' : 'Z ') + p.z
export function Num({
  label,
  n,
  max,
  set,
  min = 0,
}: {
  label: string
  n: number
  max: number
  set: (n: number) => void
  min?: number
}) {
  return (
    <label>
      {label}
      <input
        aria-label={label}
        type="number"
        min={min}
        max={max}
        value={n}
        onFocus={(e) => e.target.select()}
        onChange={(e) => set(Math.min(max, Math.max(min, Math.round(+e.target.value))))}
      />
    </label>
  )
}
export function Coords({ s, p, set }: { s: Space; p: Pt; set: (pt: Pt) => void }) {
  return (
    <div className="d-row">
      <Num label="X" n={p.x} max={s.width - 1} set={(x) => set({ ...p, x })} />
      <Num label={s.initial ? 'Y' : 'Z'} n={p.z} max={s.depth - 1} set={(z) => set({ ...p, z })} />
    </div>
  )
}
export function PlanMap({
  ctx,
  draw,
  pick,
  box,
  focus,
  caption,
  base,
  span = 42,
  extra,
  hover,
  leave,
  showMarks = true,
}: {
  ctx: Context
  draw: Brush
  pick: (p: Pt) => void
  box?: (a: Zone) => void
  focus: Pt
  caption: ReactNode
  base?: HTMLCanvasElement
  span?: number
  extra?: ReactNode
  hover?: (p: Pt) => void
  leave?: () => void
  showMarks?: boolean
}) {
  const { s, project, map } = ctx
  const el = useRef<HTMLCanvasElement>(null)
  const [center, move] = useState(focus),
    [width, zoom] = useState(Math.min(span, Math.max(s.width, s.depth) + 2)),
    [sel, select] = useState<Zone>(),
    [mouse, point] = useState<Pt>()
  const drag = useRef<{ x: number; y: number; p: Pt; c: Pt; pan: boolean; moved: boolean } | null>(null)
  const extent = Math.max(s.width, s.depth)
  const flat = useMemo(() => {
    if (base) return base
    const c = document.createElement('canvas')
    drawMap(c, {
      s,
      map,
      blank: !!project.blank,
      stage: '规划',
      mode: '俯视图',
      day: 0,
      roof: true,
      grid: false,
      cut: 128,
    })
    return c
  }, [s, map, base, project.blank])
  const clamp = (p: Pt) => ({
    x: Math.max(0, Math.min(s.width - 1, p.x)),
    z: Math.max(0, Math.min(s.depth - 1, p.z)),
  })
  const scale = () => Math.max(1, Math.min(el.current!.clientWidth, el.current!.clientHeight)) / width
  const anchor = () => {
    move(clamp(focus))
    zoom(Math.min(extent + 2, span))
  }
  useEffect(() => {
    move(clamp(focus))
  }, [focus.x, focus.z])
  const modify = (by: number) => zoom((v) => Math.min(extent * 1.6, Math.max(5, v * by)))
  function render() {
    const c = el.current!,
      g = c.getContext('2d')!,
      w = c.clientWidth,
      h = c.clientHeight,
      k = scale(),
      ratio = devicePixelRatio
    if (!w || !h) return
    if (c.width !== Math.round(w * ratio) || c.height !== Math.round(h * ratio)) {
      c.width = Math.round(w * ratio)
      c.height = Math.round(h * ratio)
    }
    g.setTransform(ratio, 0, 0, ratio, 0, 0)
    g.clearRect(0, 0, w, h)
    g.save()
    g.translate(w / 2 - k * (center.x + 0.5), h / 2 - k * (center.z + 0.5))
    g.scale(k, k)
    g.imageSmoothingEnabled = false
    g.drawImage(flat, 0, 0, s.width, s.depth)
    g.save()
    draw(g, k)
    g.restore()
    if (k >= 7) {
      g.lineWidth = 0.65 / k
      g.strokeStyle = '#143a3430'
      g.beginPath()
      for (let i = 0; i <= s.width; i++) {
        g.moveTo(i, 0)
        g.lineTo(i, s.depth)
      }
      for (let i = 0; i <= s.depth; i++) {
        g.moveTo(0, i)
        g.lineTo(s.width, i)
      }
      g.stroke()
    }
    if (showMarks) marks(g, k, s)
    if (sel) frame(g, k, sel)
    if (mouse && inBounds(s, mouse.x, mouse.z)) frame(g, k, { ...mouse, name: '', w: 1, d: 1 }, '#1b332e')
    g.restore()
  }
  useLayoutEffect(render)
  const latest = useRef(render)
  latest.current = render
  useLayoutEffect(() => {
    const c = el.current!,
      watch = new ResizeObserver(() => latest.current())
    watch.observe(c)
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      modify(Math.exp(Math.max(-0.28, Math.min(0.28, e.deltaY * 0.0015))))
    }
    c.addEventListener('wheel', wheel, { passive: false })
    return () => {
      watch.disconnect()
      c.removeEventListener('wheel', wheel)
    }
  }, [extent])
  const locate = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = el.current!.getBoundingClientRect()
    return {
      x: Math.round(center.x + (e.clientX - r.left - r.width / 2) / scale()),
      z: Math.round(center.z + (e.clientY - r.top - r.height / 2) / scale()),
    }
  }
  const current = mouse && inBounds(s, mouse.x, mouse.z) ? mouse : focus
  const cell = get(s, map, current.x, current.z, '规划', project.blank)
  return (
    <div className="d-view">
      <div className="d-map">
        <canvas
          aria-label="规划地图"
          ref={el}
          onContextMenu={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            const p = locate(e)
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = {
              x: e.clientX,
              y: e.clientY,
              c: center,
              p,
              pan: e.button !== 0 || e.shiftKey || !inBounds(s, p.x, p.z),
              moved: false,
            }
          }}
          onPointerMove={(e) => {
            const a = drag.current,
              p = locate(e)
            if (!a) {
              point(p)
              if (inBounds(s, p.x, p.z)) hover?.(p)
              else leave?.()
              return
            }
            const x = e.clientX - a.x,
              y = e.clientY - a.y
            if (!a.moved && Math.hypot(x, y) < 4) return
            a.moved = true
            if (a.pan || !box) move(clamp({ x: a.c.x - x / scale(), z: a.c.z - y / scale() }))
            else select(area(a.p, clamp(p)))
          }}
          onPointerUp={(e) => {
            const a = drag.current,
              p = locate(e)
            drag.current = null
            select(undefined)
            if (!a || a.pan) return
            if (a.moved) box?.(area(a.p, clamp(p)))
            else if (inBounds(s, p.x, p.z)) {
              leave?.()
              pick(p)
            }
          }}
          onPointerCancel={() => {
            drag.current = null
            select(undefined)
          }}
          onPointerLeave={() => {
            point(undefined)
            leave?.()
          }}
        />
        <div className="d-read">
          {xy(s, current)} · {s.initial ? 'Z' : 'Y'} {cell.missing ? '—' : cell.h}　北 ↑
        </div>
        <div className="d-zoom">
          <button title="放大地图" onClick={() => modify(0.7)}>
            <Plus />
          </button>
          <button title="缩小地图" onClick={() => modify(1 / 0.7)}>
            <Minus />
          </button>
          <button title="回到选区" onClick={anchor}>
            <Focus />
          </button>
          <button
            title="缩放到全图"
            onClick={() => {
              move({ x: (s.width - 1) / 2, z: (s.depth - 1) / 2 })
              zoom(extent * 1.04)
            }}
          >
            <Maximize2 />
          </button>
        </div>
      </div>
      {extra}
      <div className="d-caption">
        {caption}
        <small>{box ? '拖动框选 · Shift 拖动平移' : '拖动平移'} · 滚轮缩放</small>
      </div>
    </div>
  )
}
