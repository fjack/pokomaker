import { swatch } from '../landscape/colors'
import { useEffect, useMemo, useRef, useState } from 'react'
import { catalog, list, size } from '../catalog'
import { get, colorOf, pos, type Pt, type Zone, type Space } from '../world'
import { geology, key3, protectedAt, type Volume, type Voxel } from './data'
import { PlanMap, Coords, Num, frame, type Context } from './Map'

const paint = (id: number) => (id < 0 ? '#263a43' : colorOf(id))
function profile(s: Space, v: Volume, p: Pt, y: number, cross: boolean, voxels: Map<string, Voxel>) {
  const c = document.createElement('canvas'),
    w = cross ? s.depth : s.width
  c.width = w
  c.height = 128
  const g = c.getContext('2d')!
  g.fillStyle = '#d8e1e3'
  g.fillRect(0, 0, w, 128)
  for (let i = 0; i < w; i++) {
    const x = cross ? p.x : i,
      z = cross ? i : p.z
    const col = v.columns.get(z * s.width + x)
    if (!col) continue
    g.fillStyle = '#f6fafc'
    g.fillRect(i, 0, 1, 128)
    for (let j = 0; j < col.length; j += 3) {
      const [name, id] = v.palette[col[j + 2]]
      g.fillStyle = swatch(id, name, true)
      g.fillRect(i, 128 - col[j + 1], 1, col[j + 1] - col[j])
    }
  }
  for (const b of s.plan.items) {
    const [u, h, d] = size(b.id, b.r)
    if (cross ? p.x >= b.x && p.x < b.x + u : p.z >= b.z && p.z < b.z + d) {
      g.fillStyle = colorOf(b.id)
      g.fillRect(cross ? b.z : b.x, 128 - b.y - h, cross ? d : u, h)
    }
  }
  for (const b of voxels.values())
    if (cross ? b.x === p.x : b.z === p.z) {
      g.fillStyle = paint(b.id)
      g.fillRect(cross ? b.z : b.x, 127 - b.y, 1, 1)
    }
  g.fillStyle = '#b70d408c'
  g.fillRect(0, 127 - y, w, 1)
  g.fillRect(cross ? p.z : p.x, 0, 1, 128)
  return c
}
export function Section({ ctx }: { ctx: Context }) {
  const { s, map, start, edit } = ctx
  const vol = ctx.source?.volume
  const [p, select] = useState(start)
  const [y, set] = useState(Math.min(126, Math.max(0, get(s, map, p.x, p.z, '初始').h - 1))),
    [cross, turn] = useState(false)
  const [a, box] = useState<Zone | undefined>(ctx.region),
    [id, pick] = useState(-1)
  const canvas = useRef<HTMLCanvasElement>(null)
  const changes = useMemo(() => new Map(s.design?.voxels?.map((o) => [key3(o), o])), [s])
  const base = useMemo(() => {
    if (!vol) return
    const c = document.createElement('canvas')
    c.width = s.width
    c.height = s.depth
    const g = c.getContext('2d')!
    g.fillStyle = '#d8e1e3'
    g.fillRect(0, 0, c.width, c.height)
    for (const n of vol.columns.keys()) {
      const x = n % s.width,
        z = Math.floor(n / s.width)
      const rock = geology(vol, s, x, z, y)
      g.fillStyle = !rock ? '#f6fafc' : swatch(rock[1], rock[0])
      g.fillRect(x, z, 1, 1)
    }
    for (const b of s.plan.items) {
      const [w, h, d] = size(b.id, b.r)
      if (b.y <= y && b.y + h > y) {
        g.fillStyle = colorOf(b.id)
        g.fillRect(b.x, b.z, w, d)
      }
    }
    return c
  }, [s, vol, y])
  useEffect(() => {
    if (!vol || !canvas.current) return
    const src = profile(s, vol, p, y, cross, changes),
      c = canvas.current
    c.width = src.width
    c.height = src.height
    c.getContext('2d')!.drawImage(src, 0, 0)
  }, [s, p, y, cross, changes, vol])
  const area = a || { ...p, w: 1, d: 1, name: '' }
  const keep = protectedAt(s)
  const next = new Map(changes)
  let blocked = 0
  for (let z = area.z; z < area.z + area.d; z++)
    for (let x = area.x; x < area.x + area.w; x++) {
      const v = { x, z, y, id }
      if (id === -2) next.delete(key3(v))
      else if (keep.has(pos(x, z)) || !vol?.columns.has(z * s.width + x)) blocked++
      else next.set(key3(v), v)
    }
  const at = vol && geology(vol, s, p.x, p.z, y)
  const mark = changes.get(key3({ ...p, y }))
  const point = (v: Pt) => {
    select(v)
    box(undefined)
  }
  if (!vol)
    return (
      <div className="d-empty">
        {ctx.unavailable || '正在加载地形分层…'}
        <p>剖面使用本机逐格初始地图和对应的 volume.js。</p>
      </div>
    )
  return (
    <>
      <PlanMap
        ctx={ctx}
        pick={point}
        focus={p}
        base={base}
        span={52}
        box={box}
        showMarks={false}
        draw={(g, k) => {
          for (const v of changes.values())
            if (v.y === y) {
              g.fillStyle = paint(v.id)
              g.fillRect(v.x, v.z, 1, 1)
              g.strokeStyle = '#e65320'
              g.lineWidth = 1.4 / k
              g.strokeRect(v.x, v.z, 1, 1)
            }
          g.fillStyle = '#b70d4075'
          g.fillRect(cross ? p.x : 0, cross ? 0 : p.z, cross ? 1 : s.width, cross ? s.depth : 1)
          frame(g, k, area)
        }}
        extra={
          <div className="d-section">
            <div className="between">
              <b>{cross ? '北 → 南' : '西 → 东'} · 剖面</b>
              <button className="link" onClick={() => turn(!cross)}>
                切换方向
              </button>
            </div>
            <canvas
              ref={canvas}
              aria-label="地形剖面"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect()
                const x = Math.min(0.999999, Math.max(0, (e.clientX - r.x) / r.width))
                point(cross ? { ...p, z: Math.floor(x * s.depth) } : { ...p, x: Math.floor(x * s.width) })
                set(Math.min(126, Math.max(0, 127 - Math.floor(((e.clientY - r.top) * 128) / r.height))))
              }}
            />
          </div>
        }
        caption={<span>点击剖面定位 · 灰色缺列，白色为无实体记录，深色为拟挖空</span>}
      />
      <section className="d-side">
        <h3>地下与水下 · Z {y + 1} 切片</h3>
        <Coords s={s} p={p} set={point} />
        <div className="d-row">
          <Num min={1} max={127} label="顶面 Z" n={y + 1} set={(v) => set(v - 1)} />
          <button
            className="btn"
            onClick={() => set(Math.min(126, Math.max(0, get(s, map, p.x, p.z, '初始').h - 1)))}
          >
            回顶面
          </button>
        </div>
        <input
          aria-label="切片标高"
          type="range"
          min={1}
          max={127}
          value={y + 1}
          onChange={(e) => set(+e.target.value - 1)}
        />
        <div className="d-summary">
          <b>初始 · {at === undefined ? '缺少分层' : at === null ? '无实体记录' : at[0]}</b>
          <p>
            规划 ·{' '}
            {mark ? (mark.id === -1 ? '挖空' : mark.id === 0 ? '水' : catalog[mark.id].name) : '无切片改动'}
          </p>
          <small>剖面与切片显示初始非空片段、规划物件和分层标记，不推断缺失结构或模拟水流。</small>
        </div>
        <button className="btn wide" onClick={() => ctx.visit(p, '3D 建造', 0, y + 1)}>
          在 3D 查看 Z {y + 1} 以下
        </button>
        {vol.solid && <small>剖面供对照，保留原始流体。3D 只显示去流体地形和规划改动。</small>}
        {next.size > 100000 && <p className="d-warn">标记合计超过十万格，请缩小范围。</p>}
        <h3>
          标记本层 · {area.w} × {area.d}
        </h3>
        <select aria-label="分层操作" value={id} onChange={(e) => pick(+e.target.value)}>
          <option value={-1}>挖空 · 地下室 / 隧道</option>
          <option value={0}>引水</option>
          {list
            .filter((t) => t.cat === '方块')
            .map((t) => (
              <option value={t.id} key={t.id}>
                铺设 · {t.name}
              </option>
            ))}
          <option value={-2}>清除此层标记</option>
        </select>
        <button
          className="btn primary"
          disabled={!!blocked || next.size > 100000}
          onClick={() =>
            edit(
              (t) => {
                ;(t.design ??= {}).voxels = Array.from(next.values())
              },
              '已更新 Z ' + (y + 1) + ' 分层标记',
            )
          }
        >
          应用到 Z {y + 1}
        </button>
        {!!blocked && <p className="d-warn">{blocked} 个位置缺少分层或已保留，请重新框选。</p>}
        <small>
          已标记 {changes.size} 格，单空间上限 10
          万格。分层标记随方案保存，在手册中单列待核，不改地表或计入已确认挖填。
        </small>
      </section>
    </>
  )
}
