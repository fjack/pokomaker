import { useState, useMemo } from 'react'
import { catalog, facilities } from '../catalog'
import { get, maps, pos, overlap, type Pt, type Block } from '../world'
import { networks, lineLength, protectedAt, key3, same, type Network, type Cell3 } from './data'
import { doors, threshold, walkGrid, pathfind, linePoints, connected, facilityCheck, cardinal } from './town'
import { PlanMap, Coords, Num, dot, stroke, xy, inks, type Context } from './Map'

export function Roads({ ctx }: { ctx: Context }) {
  const { s, map, project, edit } = ctx
  const homes = useMemo(() => doors(s), [s])
  const [i, choose] = useState(homes.length ? 0 : -1),
    [point, from] = useState(ctx.start)
  const [goal, to] = useState<Pt>(() => {
    const c = map >= 0 && !project.blank ? maps[map]?.center : null
    return s.design?.center || (c && c[0] < s.width && c[1] < s.depth ? { x: c[0], z: c[1] } : s.origin)
  })
  const [target, end] = useState(false)
  const [reverse, flip] = useState(false)
  const start = homes[i] ? threshold(homes[i], reverse && !catalog[homes[i].id].kit) : point
  const grid = useMemo(() => walkGrid(s, map, !!project.blank), [s, map, project.blank])
  const path = useMemo(() => pathfind(grid, start, goal), [grid, start.x, start.z, goal])
  const [focus, move] = useState(start)
  const [preview, route] = useState(false)
  const points = path.points
  const full = (s.design?.lines || []).reduce((n, l) => n + lineLength(l), 0) + points.length > 100000
  const save = () => {
    edit((t) => {
      const d = (t.design ??= {})
      d.center = goal
      ;(d.lines ??= []).push({ kind: '步道', points })
    }, '已保存步道与中心入口，可在电力交通中管理')
  }
  return (
    <>
      <PlanMap
        ctx={ctx}
        focus={focus}
        pick={(pt) => {
          if (target) to(pt)
          else {
            from(pt)
            choose(-1)
          }
        }}
        span={Math.max(32, Math.min(260, Math.hypot(start.x - goal.x, start.z - goal.z) * 1.6))}
        draw={(g, k) => {
          for (const b of homes) dot(g, k, threshold(b), '#145f50')
          if (points.length) stroke(g, k, points, preview || !path.repairs.length ? '#007a60' : '#b75c22')
          if (!preview) for (const p of path.repairs) dot(g, k, p, '#c54231')
          dot(g, k, start, '#00483a', 0.5)
          dot(g, k, goal, '#e03d61', 0.5)
        }}
        caption={<span>绿点为入口 · 粉色为目的地 · 红点待修整</span>}
      />
      <section className="d-side">
        <h3>住宅到宝可梦中心</h3>
        <select
          aria-label="道路起点"
          value={i}
          onChange={(e) => {
            const j = +e.target.value
            choose(j)
            flip(false)
            move(j < 0 ? point : threshold(homes[j]))
            route(false)
          }}
        >
          <option value={-1}>自定起点</option>
          {homes.map((b, j) => (
            <option value={j} key={j}>
              {catalog[b.id].name} · {xy(s, b)}
            </option>
          ))}
        </select>
        {homes[i] && !catalog[homes[i].id].kit && (
          <label>
            <input
              type="checkbox"
              checked={reverse}
              onChange={() => {
                flip(!reverse)
                move(threshold(homes[i], !reverse))
              }}
            />
            切换门内外侧
          </label>
        )}
        <div className="d-segments">
          <button aria-pressed={!target} onClick={() => end(false)}>
            点选起点
          </button>
          <button aria-pressed={target} onClick={() => end(true)}>
            标中心入口
          </button>
        </div>
        <Coords
          s={s}
          p={target ? goal : start}
          set={(pt) => {
            move(pt)
            if (target) to(pt)
            else {
              choose(-1)
              from(pt)
            }
          }}
        />
        <small>
          起点 {xy(s, start)}　终点 {xy(s, goal)}。默认中心为参考位置，请点选可走的入口格。
        </small>
        <div className="d-summary">
          <b>
            {path.error ||
              (!path.repairs.length ? '预计可步行' : '当前不连通 · ' + path.repairs.length + ' 处待修整')}
          </b>
          {!!points.length && (
            <p>
              {points.length - 1} 步 · {preview ? '假定已修复所有红点' : '按地形及规划障碍试算'}
            </p>
          )}
        </div>
        {!!path.repairs.length && (
          <label>
            <input type="checkbox" checked={preview} onChange={() => route(!preview)} />
            预览补台阶、架桥和清障后的路线
          </label>
        )}
        {path.repairs.slice(0, 10).map((b, j) => (
          <button key={j} className="d-choice" onClick={() => move(b)}>
            {xy(s, b)}
            <small>{b.reason}</small>
          </button>
        ))}
        {path.repairs.length > 10 && <small>仅列前十处，全部位置已标在图上。</small>}
        <button
          className="btn primary"
          disabled={
            points.length < 2 || points.length > 2048 || full || (s.design?.lines?.length || 0) >= 1000
          }
          onClick={save}
        >
          保存步道建议与中心
        </button>
        <small>
          按四向相邻、高差不超过一格和两格净空估算。绘制的步道只做规划参考，修整后重新计算。不会代替实机寻路。
        </small>
      </section>
    </>
  )
}
const kinds: Record<Network, number[]> = {
  铁轨: [1463],
  电梯: [1469, 1369],
  缆车: [1457],
  水渠: [1800, 1382, 1378],
  步道: [1405, 1044],
  电力: [1378, 1377, 1379, 1396, 1922, 1521],
}
export function Utilities({ ctx }: { ctx: Context }) {
  const { s, map, project, start, edit } = ctx,
    lines = s.design?.lines || []
  const [kind, change] = useState<Network>('电力'),
    [pts, set] = useState<Cell3[]>([]),
    [index, select] = useState(-1)
  const [p, focus] = useState(start)
  const ground = (a: Pt) => get(s, map, a.x, a.z, '规划', project.blank)
  const [y, level] = useState(ground(p).h),
    [snap, stick] = useState(true)
  const axis = s.initial ? 'Z' : 'Y'
  const here = { ...p, y: snap ? ground(p).h : y }
  const active = lines[index],
    selected = active ? connected(lines, index) : new Set<number>()
  const draft = { kind, points: pts }
  const report = facilityCheck(
    s,
    map,
    !!project.blank,
    active ? lines.filter((_, i) => selected.has(i)) : pts.length ? [draft] : [],
  )
  const err =
    lines.reduce((n, l) => n + lineLength(l), 0) + lineLength(draft) > 100000
      ? '线路合计超过十万格'
      : pts.length < 2
        ? '请至少添加两个节点'
        : kind === '缆车' &&
            (pts.length !== 2 || same(pts[0], pts[1]) || (pts[0].x !== pts[1].x && pts[0].z !== pts[1].z))
          ? '缆车需设两个沿同一轴的端点'
          : kind === '电梯' && !pts.every((q) => same(q, pts[0]))
            ? '电梯需设置同一平面位置的不同高度'
            : pts.length > 2048
              ? '节点数量超过限制'
              : ''
  function go(q: Pt) {
    focus({ x: q.x, z: q.z })
    if (snap) level(ground(q).h)
  }
  function reset() {
    set([])
    select(-1)
  }
  function append() {
    if (pts.at(-1) && key3(here) === key3(pts.at(-1)!)) return
    set([...pts, here])
    select(-1)
  }
  const marks = protectedAt(s)
  function facility(id: number, points: Cell3[]) {
    const blocks: Block[] = []
    const added = new Set<string>()
    for (const [i, v] of points.entries()) {
      if (
        added.has(key3(v)) ||
        s.plan.items.some((b) => b.id === id && b.x === v.x && b.z === v.z && b.y === v.y)
      )
        continue
      const other = points[1 - i]
      const r =
        id === 1457 && other
          ? cardinal.findIndex(([x, z]) => x === Math.sign(other.x - v.x) && z === Math.sign(other.z - v.z))
          : 0
      const b = { ...v, id, r: Math.max(0, r) }
      const a = ground(v)
      if (
        a.missing ||
        a.id === -11 ||
        a.sourceName === '熔岩' ||
        marks.has(pos(v.x, v.z)) ||
        v.y < a.h ||
        v.y + catalog[id].size[1] > 128 ||
        [...s.plan.items, ...blocks].some((t) => overlap(t, b))
      )
        return
      blocks.push(b)
      added.add(key3(v))
    }
    return blocks
  }
  const line = active || draft
  const fit = kind === '铁轨' || kind === '缆车' || kind === '电梯'
  const fill =
    fit && line.points.length >= 2 && lineLength(line) <= 4096
      ? facility(kinds[kind][0], kind === '铁轨' ? linePoints(line) : line.points)
      : undefined
  return (
    <>
      <PlanMap
        ctx={ctx}
        pick={go}
        focus={p}
        span={36}
        showMarks={false}
        draw={(g, k) => {
          lines.forEach((v, i) => {
            g.globalAlpha = !active || selected.has(i) ? 1 : 0.24
            stroke(g, k, v.points, inks[v.kind])
          })
          g.globalAlpha = 1
          for (const b of s.plan.items)
            if (facilities[b.id] || catalog[b.id].kind === 'light') dot(g, k, b, '#25665a')
          if (!active && pts.length) stroke(g, k, pts, inks[kind])
          if (!active && pts.length) {
            g.globalAlpha = 0.6
            stroke(g, k, [pts.at(-1)!, p], inks[kind])
            g.globalAlpha = 1
          }
          dot(g, k, p, '#c54421', 0.5)
        }}
        caption={<span>点地图定位，再添加节点 · 绿点为配套设施</span>}
      />
      <section className="d-side">
        <h3>线路与设施</h3>
        <div className="d-row">
          {networks.map((k) => (
            <button
              key={k}
              className="btn"
              aria-pressed={k === kind}
              onClick={() => {
                change(k)
                reset()
              }}
            >
              <i style={{ background: inks[k] }} />
              {k}
            </button>
          ))}
        </div>
        <Coords s={s} set={go} p={p} />
        <div className="d-row">
          <label>
            <input type="checkbox" checked={snap} onChange={() => stick(!snap)} />
            随地形
          </label>
          {snap ? (
            <b>
              {axis} {here.y}
            </b>
          ) : (
            <Num min={-127} max={127} n={y} set={level} label={axis + ' 高度'} />
          )}
        </div>
        {!active ? (
          <>
            <div className="d-row">
              <button className="btn" onClick={append}>
                添加节点
              </button>
              <button className="link" disabled={!pts.length} onClick={() => set(pts.slice(0, -1))}>
                退一步
              </button>
              <button className="link" onClick={reset}>
                重画
              </button>
            </div>
            <small>
              {pts.length} 个节点　{err || '可保存，施工前需在实机核实'}
            </small>
            <button
              disabled={!!err || lines.length >= 1000}
              className="btn primary"
              onClick={() => {
                edit(
                  (t) => {
                    ;((t.design ??= {}).lines ??= []).push(draft)
                  },
                  '已保存' + kind + '线路',
                )
                select(lines.length)
                set([])
              }}
            >
              保存{kind}线路
            </button>
          </>
        ) : (
          <div className="d-row">
            <b>
              已选 {index + 1} · 相连 {selected.size} 条
            </b>
            <button className="link" onClick={reset}>
              新线路
            </button>
            <button
              className="link"
              onClick={() => {
                edit((t) => {
                  t.design!.lines!.splice(index, 1)
                }, '已删除线路，保留已放置物件')
                reset()
              }}
            >
              删除线路
            </button>
          </div>
        )}
        {fit && line.points.length > 1 && (
          <button
            className="btn"
            disabled={!fill?.length || (!active && !!err)}
            onClick={() => edit((s) => s.plan.items.push(...fill!), '已放置规划占位')}
          >
            沿线放置{facilities[kinds[kind][0]]} {fill?.length ?? '· 有冲突'}
          </button>
        )}
        <div className="d-summary">
          <b>沿线设施 · {report.linked.join('、') || '暂无'}</b>
          {report.warnings.map((w) => (
            <p key={w}>{w}</p>
          ))}
          <small>同高度同格的线路视为相连。线路单独保存，距离、朝向、输电负载和水流待核实。</small>
        </div>
        <div className="d-row">
          {kinds[kind].map((id) => {
            const items = facility(id, [here])
            return (
              <button
                className="btn"
                key={id}
                disabled={!items?.length}
                onClick={() => edit((s) => s.plan.items.push(...items!), '已加入 ' + catalog[id].name)}
              >
                {catalog[id].name}
              </button>
            )
          })}
        </div>
        <small>
          点设施名放置到当前格，扩展设施按单格占位。电梯请关闭随地形，设置两个高度。缆车请沿同一轴布站。
        </small>
        {lines.map((l, i) => (
          <button
            className="d-choice"
            aria-pressed={selected.has(i)}
            key={i}
            onClick={() => {
              select(i)
              set([])
              change(l.kind)
              go(l.points[0])
            }}
          >
            {i + 1} · {l.kind}　{xy(s, l.points[0])}
            <span>{l.points.length} 节点</span>
          </button>
        ))}
      </section>
    </>
  )
}
