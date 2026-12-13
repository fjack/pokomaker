import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { catalog, list, size } from '../catalog'
import { colorOf, type Pt, type Zone } from '../world'
import {
  habitats,
  habitatDraft,
  evidence,
  recommend,
  choices,
  fields,
  influence,
  type Field,
} from './ecology'
import { inspectHome, doors, restyle, styles, threshold } from './town'
import { PlanMap, Coords, Num, frame, dot, around, mid, xy, type Context } from './Map'

export function Garden({ ctx }: { ctx: Context }) {
  const { s, map, project, library, edit, originals } = ctx
  const [a, zone] = useState(ctx.region || around(s, ctx.start, 6))
  const [q, search] = useState(''),
    [id, pick] = useState(3)
  const [ids, subs] = useState<number[]>([]),
    [counts, qty] = useState<number[]>([])
  const h = habitats.find((h) => h.id === id)!
  const blank = !!project.blank
  const draft = useMemo(
    () => habitatDraft(s, map, blank, a, h, ids, counts, originals?.surface),
    [s, map, blank, a, h, ids, counts, originals],
  )
  const opts = useMemo(() => {
    const e = evidence(s, map, blank, a, originals?.surface)
    return habitats
      .map((v) => ({ v, score: recommend(v, e) }))
      .sort((a, b) => b.score - a.score || a.v.id - b.v.id)
      .filter(({ v }) =>
        [v.name, String(v.id), ...v.tags, ...v.items.flatMap((i) => [i.name, String(i.id)])].some((t) =>
          t.includes(q.trim()),
        ),
      )
  }, [s, map, blank, a, q, originals])
  function choose(n: number) {
    pick(n)
    subs([])
    qty([])
  }
  function commit() {
    edit((o) => {
      o.plan.items.push(...draft.blocks)
      o.zones.push({ ...a, name: '栖息地 · ' + h.name })
    }, '已加入候选布局，可在主画布调整')
    ctx.visit(mid(a))
  }
  return (
    <>
      <PlanMap
        ctx={ctx}
        focus={mid(a)}
        span={Math.max(13, a.w + 6, a.d + 6)}
        pick={(p) => zone(around(s, p, a.w, a.d))}
        box={zone}
        draw={(g, k) => {
          frame(g, k, a)
          for (const [i, b] of draft.blocks.entries()) {
            const [w, , d] = size(b.id, b.r)
            g.fillStyle = colorOf(b.id)
            g.fillRect(b.x, b.z, w, d)
            frame(g, k, { ...b, w, d, name: '' })
            if (k > 13) {
              g.fillStyle = '#162e29'
              g.strokeStyle = 'white'
              g.lineWidth = 2 / k
              g.textAlign = 'center'
              g.font = 'bold ' + Math.min(k * 0.65, 14) / k + 'px sans-serif'
              g.strokeText('' + (i + 1), b.x + w / 2, b.z + d / 2 + 0.14)
              g.fillText('' + (i + 1), b.x + w / 2, b.z + d / 2 + 0.14)
            }
          }
        }}
        caption={<span>点选中心或框选庭院 · 数字为建议摆放顺序</span>}
      />
      <section className="d-side">
        <div className="between">
          <h3>栖息地设计</h3>
          <small>
            框选 {a.w} × {a.d}
          </small>
        </div>
        <label className="d-input">
          <Search size={16} />
          <input placeholder="按栖息地、材料或编号搜索" value={q} onChange={(e) => search(e.target.value)} />
        </label>
        <div className="d-row">
          {opts.slice(0, 3).map(({ v }) => (
            <button className="link" key={v.id} onClick={() => choose(v.id)}>
              {v.name}
            </button>
          ))}
        </div>
        <select aria-label="栖息地" value={id} onChange={(e) => choose(+e.target.value)}>
          {!opts.some((o) => o.v.id === id) && <option value={id}>{h.name} · 当前</option>}
          {opts.map(({ v }) => (
            <option value={v.id} key={v.id}>
              {v.name} · #{v.id}
            </option>
          ))}
        </select>
        <small>
          {opts.length} / {habitats.length} 条 · 按区域线索与已有物品优先排序
        </small>
        <div className="d-summary">
          <b>{h.name}</b>
          <p>
            {h.tags.length
              ? h.tags.map((t) => t + (draft.clues.has(t) ? ' ✓ 有线索' : ' · 待核')).join('　')
              : '紧邻试摆，间距与触发条件待核'}
          </p>
          <small>
            附近线索　
            {[...draft.clues]
              .filter((t) =>
                ['高处', '树荫', '照明', '水边', '海边', '海底', '温泉', '熔岩', '泥水'].includes(t),
              )
              .join('、') || '暂无'}
          </small>
        </div>
        {draft.parts.map(({ part, id, n, have, need, left }, i) => {
          const options = choices(part)
          return (
            <div className="d-part" key={i}>
              <div className="between">
                <b>
                  {part.name} {part.count ? '× ' + part.count : '· 数量待核'}
                </b>
                <small>
                  已有 {have} · 缺 {need}
                </small>
              </div>
              <div className="d-row">
                {id && library.icons.includes(id) ? (
                  <img width="32" height="32" alt="" src={'/api/design/icon/' + id} />
                ) : null}
                {!part.id && (
                  <select
                    aria-label={part.name + '选材'}
                    value={id || 0}
                    onChange={(e) => {
                      const t = ids.slice()
                      t[i] = +e.target.value
                      subs(t)
                    }}
                  >
                    {!options.length && <option value={0}>选择代用标记</option>}
                    {(options.length ? options : list.map((o) => o.id).filter((i) => i > 0)).map((k) => (
                      <option value={k} key={k}>
                        {catalog[k].name}
                      </option>
                    ))}
                  </select>
                )}
                {!part.count && (
                  <Num
                    label="试摆数量"
                    min={0}
                    max={30}
                    n={n}
                    set={(v) => {
                      const t = counts.slice()
                      t[i] = v
                      qty(t)
                    }}
                  />
                )}
                {id && catalog[id]?.proxy ? <small>单格占位</small> : null}
              </div>
              {!!left && !!id && (
                <small className="d-warn">仍有 {left} 件放不下，请扩大区域或调整地面。</small>
              )}
            </div>
          )
        })}
        <small>
          四株草花优先同高 2 ×
          2，已有数量仅计入可复用的规划物件。数量参考本机展示记录。分组选材及单格占位仅供排布，需在游戏中确认尺寸、环境和触发结果。
        </small>
        <button className="btn primary" disabled={draft.unresolved} onClick={commit}>
          标注栖息地 · 新增 {draft.blocks.length} 件
        </button>
        {draft.unresolved && <p className="d-warn">请补全待核数量或选材，并确认有足够的可用地面。</p>}
      </section>
    </>
  )
}

export function Climate({ ctx }: { ctx: Context }) {
  const { s, map, project } = ctx
  const [field, choose] = useState<Field>('亮度'),
    [radius, adjust] = useState(4),
    [p, select] = useState(ctx.start)
  const { result, sources } = useMemo(
    () => influence(s, map, !!project.blank, field, radius),
    [s, map, project.blank, field, radius],
  )
  const nearby = sources.filter((v) => Math.hypot(v.x - p.x, v.z - p.z) <= radius)
  const shade = result[p.z * s.width + p.x]
  const [high, low] =
    field === '亮度' ? ['明亮', '遮光'] : field === '温度' ? ['升温', '降温'] : ['湿润', '干燥']
  return (
    <>
      <PlanMap
        ctx={ctx}
        focus={p}
        pick={select}
        span={30}
        draw={(g, k) => {
          g.fillStyle = '#132c35a3'
          g.fillRect(0, 0, s.width, s.depth)
          for (let n = 0; n < result.length; n++) {
            const v = result[n]
            if (!v) continue
            g.fillStyle = v > 0 === (field !== '湿润度') ? '#ffb739' : '#64caff'
            g.globalAlpha = Math.min(0.9, 0.18 + Math.abs(v) * 0.6)
            g.fillRect(n % s.width, Math.floor(n / s.width), 1, 1)
          }
          g.globalAlpha = 1
          for (const v of sources) if (v.name !== '水域') dot(g, k, v, '#133c35', 0.2)
          frame(g, k, { ...p, w: 1, d: 1, name: '' })
        }}
        caption={
          <span>
            橙色{field === '湿润度' ? low : high} · 蓝色{field === '湿润度' ? high : low} · 点选查看来源
          </span>
        }
      />
      <section className="d-side">
        <h3>{map === -1 ? '室内' : '室外'}环境参考</h3>
        <div className="d-segments">
          {fields.map((t) => (
            <button key={t} aria-pressed={t === field} onClick={() => choose(t)}>
              {t}
            </button>
          ))}
        </div>
        <label>
          试算半径　{radius} 格
          <input type="range" min="1" max="10" value={radius} onChange={(e) => adjust(+e.target.value)} />
        </label>
        <Coords p={p} s={s} set={select} />
        <div className="d-summary">
          <b>
            {xy(s, p)} · {shade > 0.01 ? high : shade < -0.01 ? low : '无明显影响'}
          </b>
          <p>{[...new Set(nearby.map((v) => v.name))].join('、') || '附近未发现影响源'}</p>
        </div>
        <p>
          {field === '亮度'
            ? '可尝试增减灯具。斜屋顶和屋脊对下方格子产生遮光提示。'
            : field === '温度'
              ? '可摆放篝火、炽热岩石、冰块或冰冷岩石进行对比。'
              : '水岸、绿植和洒水器增加湿润度，沙沙岩石提供干燥提示。'}
        </p>
        <small>
          只模拟本空间内的相对影响。平面径向衰减，未模拟墙体阻隔、机器供电或天气。半径可自行校准。
        </small>
        <button className="btn" onClick={() => ctx.visit(p)}>
          回到此处布置
        </button>
      </section>
    </>
  )
}

export function House({ ctx }: { ctx: Context }) {
  const { s, project, room } = ctx
  const homes = doors(s)
  const [index, select] = useState(() =>
    Math.max(
      0,
      homes.findIndex((o) => o.x === ctx.start.x && o.z === ctx.start.z),
    ),
  )
  const [large, set] = useState(false),
    [flip, reverse] = useState(false)
  const b = homes[index],
    check = inspectHome(project, room, b, large, flip)
  const focus = b || ctx.start
  return (
    <>
      <PlanMap
        ctx={ctx}
        focus={focus}
        pick={(p) => {
          const idx = homes.findIndex((o) => o.x === p.x && o.z === p.z)
          if (idx >= 0) select(idx)
        }}
        span={24}
        draw={(g, k) => {
          g.fillStyle = '#00c28588'
          for (const key of check.area) {
            const [x, z] = key.split(',').map(Number)
            g.fillRect(x, z, 1, 1)
          }
          for (const step of check.opening) {
            g.fillStyle = '#c8553988'
            g.fillRect(step.x, step.z, 1, 1)
          }
          for (const a of homes) dot(g, k, a, a === b ? '#00644b' : '#e49023')
          if (b) dot(g, k, threshold(b, flip && !catalog[b.id].kit), '#ba4a25')
        }}
        caption={
          <span>
            绿色为选中房间 · 黄点切换入口 · 红点为门外
            {check.opening.length > 0 ? ' · 橙色为可能外泄路径' : ''}
          </span>
        }
      />
      <section className="d-side">
        <h3>入住检查</h3>
        {!!homes.length && (
          <select
            value={index}
            aria-label="房屋入口"
            onChange={(e) => {
              select(+e.target.value)
              reverse(false)
            }}
          >
            {homes.map((v, i) => (
              <option key={i} value={i}>
                {catalog[v.id].name} · {xy(s, v)}
              </option>
            ))}
          </select>
        )}
        {b && !catalog[b.id].kit && (
          <label>
            <input type="checkbox" checked={flip} onChange={() => reverse(!flip)} />
            切换门内外侧
          </label>
        )}
        <label>
          <input type="checkbox" checked={large} onChange={() => set(!large)} />
          按大型住客检查
        </label>
        <div className="d-summary">
          <b>室内家具 {check.kinds.length} 种 · 参考目标 3 种</b>
          <p>{check.kinds.map((i) => catalog[i].name).join('、') || '暂无家具'}</p>
        </div>
        {check.issues.map((t) => (
          <p className="d-warn" key={t}>
            {t}
          </p>
        ))}
        {!check.issues.length && <p>基础检查通过。请在游戏中确认入住。</p>}
        <small>
          门内侧按门底高度检查围合，开放区最多探测 1024
          格。套组统计关联室内，用物品编号区分家具，床椅尺寸仅作提醒。
        </small>
        <button className="btn" onClick={() => ctx.visit(focus, '3D 建造')}>
          查看房屋
        </button>
      </section>
    </>
  )
}

export function Styles({ ctx }: { ctx: Context }) {
  const { s, edit } = ctx
  const [a, zone] = useState<Zone>(ctx.region || around(s, ctx.start, 32, 24)),
    [index, select] = useState(0),
    [before, toggle] = useState(false)
  const draft = useMemo(() => restyle(s, a, styles[index]), [s, a, index])
  const copy = { ...ctx, s: useMemo(() => (before ? s : { ...s, plan: draft.layer }), [before, s, draft]) }
  const counts = new Map<string, number>()
  for (const c of draft.changes) {
    const label = catalog[c.from].name + ' → ' + catalog[c.to].name
    counts.set(label, (counts.get(label) || 0) + 1)
  }
  return (
    <>
      <PlanMap
        ctx={copy}
        focus={mid(a)}
        box={zone}
        pick={(p: Pt) => zone(around(s, p, a.w, a.d))}
        span={Math.max(a.w, a.d) + 6}
        draw={(g, k) => {
          frame(g, k, a)
          for (const c of draft.changes) {
            g.fillStyle = before ? colorOf(c.from) : colorOf(c.to)
            g.fillRect(c.x + 0.12, c.z + 0.12, 0.76, 0.76)
          }
        }}
        caption={<span>框选建筑或点选中心 · 高亮格将随风格更换</span>}
      />
      <section className="d-side">
        <h3>
          成套换装 · {a.w} × {a.d} 格
        </h3>
        {styles.map((t, i) => (
          <button
            key={i}
            className="d-choice"
            aria-pressed={i === index}
            onClick={() => {
              select(i)
              toggle(false)
            }}
          >
            {t.name}
            <span className="d-row">
              {[t.roof, t.wall, t.floor, t.chair].map((k) => (
                <i key={k} style={{ background: colorOf(k) }} />
              ))}
            </span>
          </button>
        ))}
        <div className="d-segments">
          <button aria-pressed={before} onClick={() => toggle(true)}>
            原有布局
          </button>
          <button aria-pressed={!before} onClick={() => toggle(false)}>
            预览换装
          </button>
        </div>
        <div className="d-summary">
          替换 {draft.changes.length} 处 · 跳过 {draft.skipped} 处
        </div>
        <small>
          仅替换选区内可兼容的屋顶、墙、地板和家具。保留落点及较大新家具会跳过。替换对象恢复原色。
        </small>
        {[...counts].map(([name, n]) => (
          <div className="between" key={name}>
            {name}
            <b>× {n}</b>
          </div>
        ))}
        <button
          disabled={!draft.changes.length || before}
          className="btn primary"
          onClick={() => {
            edit((q) => {
              q.plan = draft.layer
            }, '已应用 ' + styles[index].name)
            ctx.visit(mid(a), '3D 建造')
          }}
        >
          应用风格并查看 3D
        </button>
      </section>
    </>
  )
}
