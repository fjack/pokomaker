import { useEffect, useMemo, useState, useRef } from 'react'
import { FlipHorizontal2, RotateCw, Search } from 'lucide-react'
import { templates, stamp, pattern, transform, colorOf, type Pt, type Zone } from '../world'
import { surface, survey, footprint, type Site } from './siting'
import { type Context, PlanMap, Coords, Num, frame, mid, dot, xy } from './Map'
import { flagObjects, inArea, objectKey, same, type Original } from './data'

export function Sites({ ctx }: { ctx: Context }) {
  const { s, map, project, edit, originals, start } = ctx
  const { trial } = ctx
  const auto = useRef(!trial)
  const [id, blue] = useState(trial?.id ?? ctx.blue),
    [r, turn] = useState(trial?.r ?? 0),
    [mirror, flip] = useState(trial?.mirror ?? false)
  const [p, locate] = useState<Pt>(
    trial?.p || ctx.region || { x: Math.max(0, start.x - 12), z: Math.max(0, start.z - 10) },
  )
  const [bounds, zone] = useState(trial ? trial.bounds : ctx.region)
  const [manual, level] = useState(trial?.manual ?? s.initial?.datum ?? 0),
    [mode, useHeight] = useState<'fit' | 'corner' | 'fixed'>(trial?.mode ?? 'fit')
  const [work, setWork] = useState(trial?.work ?? false),
    [wet, setWet] = useState(trial?.wet ?? false),
    [art, setArt] = useState(false)
  const [sites, setSites] = useState<Site[]>(),
    [error, failed] = useState(false),
    [preview, peek] = useState<Pt>(),
    [follow, track] = useState(false)
  const a = useMemo(
    () => surface(s, map, !!project.blank, originals?.surface, !work),
    [s, map, project.blank, originals, work],
  )
  const t = useMemo(() => footprint(id, r, mirror), [id, r, mirror])
  const tiles = useMemo(
    () => transform(pattern(id).tiles, templates[id].w, templates[id].d, r, mirror),
    [id, r, mirror],
  )
  const here = follow && preview ? preview : p
  const v = survey(a, t, here, mode === 'fixed' ? manual : mode, wet)
  const box = { ...here, w: t.w, d: t.d, name: '' }
  const focus = {
    x: Math.min(s.width - 1, p.x + Math.floor(t.w / 2)),
    z: Math.min(s.depth - 1, p.z + Math.floor(t.d / 2)),
  }
  function pinpoint(pt: Pt) {
    auto.current = false
    locate({ x: pt.x, z: pt.z })
    track(false)
  }
  function changeBounds(a?: Zone) {
    auto.current = true
    zone(a)
  }
  const axis = s.initial ? 'Z' : 'Y'
  useEffect(() => {
    setSites(undefined)
    failed(false)
    const worker = new Worker(new URL('./siting.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e) => {
      const top = e.data[0]
      if (auto.current && top) {
        locate({ x: top.x, z: top.z })
        turn(top.r)
        useHeight('fit')
      }
      setSites(e.data)
      worker.terminate()
    }
    worker.onerror = () => {
      failed(true)
      worker.terminate()
    }
    worker.postMessage({ surface: a, id, mirror, bounds })
    return () => worker.terminate()
  }, [a, id, mirror, bounds])
  function apply() {
    if (v.errors.length || (preview && follow)) return
    edit((q) => stamp(q, id, p.x, p.z, r, mirror, v.base), '已按基准 ' + axis + ' ' + v.base + ' 放置蓝图')
    ctx.visit(focus, '3D 建造', r)
  }
  const inspect = (tab: '原始物件' | '分层剖面') =>
    ctx.inspect(box, tab, { p, id, r, mirror, bounds, mode, manual, work, wet })
  const unavailable = v.counts[1] || v.counts[6]
  return (
    <>
      <PlanMap
        ctx={ctx}
        focus={focus}
        span={46}
        pick={pinpoint}
        box={changeBounds}
        hover={follow ? peek : undefined}
        leave={() => peek(undefined)}
        draw={(g, k) => {
          if (bounds) frame(g, k, bounds, '#2b6599')
          if (sites)
            sites.forEach((q, i) => {
              const x = q.x + 0.5,
                z = q.z + 0.5
              if (!same(here, q)) {
                dot(g, k, q, '#116248', 0.48)
                if (k > 10) {
                  g.fillStyle = 'white'
                  g.font = 'bold ' + 12 / k + 'px sans-serif'
                  g.textAlign = 'center'
                  g.fillText(String(i + 1), x, z + 4 / k)
                }
              }
            })
          if (!v.counts[6])
            for (let j = 0, b = 0; j < t.d; j++)
              for (let i = 0; i < t.w; i++, b++) {
                const x = here.x + i,
                  z = here.z + j,
                  n = x + z * a.w
                g.fillStyle = a.exclude[n]
                  ? '#a41c3cdd'
                  : v.delta[b] > 0
                    ? '#6558c5dc'
                    : v.delta[b] < 0
                      ? '#df731ce3'
                      : '#ffffffe0'
                g.fillRect(x, z, 1, 1)
                if (a.original[n]) dot(g, k, { x, z }, '#264437', 0.16)
              }
          if (art)
            for (const b of tiles) {
              g.fillStyle = colorOf(b.id)
              g.fillRect(here.x + b.x, here.z + b.z, 1, 1)
            }
          frame(g, k, box, v.errors.length ? '#b42f35' : '#125b49')
        }}
        caption={
          <span>{art ? '铺装预览' : '橙色挖低 · 紫色填高 · 红色限制 · 黑点待清场'}　点左上角定位</span>
        }
      />
      <section className="d-side">
        <div className="d-row">
          <select
            aria-label="选址蓝图"
            value={id}
            onChange={(e) => {
              auto.current = true
              blue(+e.target.value)
            }}
          >
            {templates.map((b, i) => (
              <option key={i} value={i}>
                {b.name}
              </option>
            ))}
          </select>
          <button
            className="btn"
            onClick={() => {
              auto.current = false
              turn((r + 1) % 4)
            }}
          >
            <RotateCw size={14} />
            {r * 90}°
          </button>
          <button
            className="btn"
            aria-pressed={mirror}
            onClick={() => {
              auto.current = false
              flip(!mirror)
            }}
          >
            <FlipHorizontal2 size={15} />
            镜像
          </button>
        </div>
        <div className="between">
          <h3>推荐地块</h3>
          {bounds ? (
            <button className="link" onClick={() => changeBounds()}>
              取消范围 {bounds.w}×{bounds.d}
            </button>
          ) : (
            <small>四个朝向 · 整张地图</small>
          )}
        </div>
        <div className="d-stack">
          {error ? (
            <p>选址计算失败，可手动选点</p>
          ) : !sites ? (
            <p>正在比较各地块…</p>
          ) : !sites.length ? (
            <p>范围内无完整陆地候选，可扩大选区或先校准。</p>
          ) : (
            sites.map((q, i) => (
              <button
                key={i}
                className="d-choice"
                aria-pressed={same(p, q) && r === q.r}
                onClick={() => {
                  pinpoint(q)
                  turn(q.r)
                  useHeight('fit')
                }}
              >
                <span>
                  {i + 1}　{xy(s, q)} · {q.r * 90}°
                </span>
                <b>高差 {q.dig + q.fill}</b>
              </button>
            ))
          )}
        </div>
        <div className="d-row">
          <label>
            <input
              type="checkbox"
              checked={follow}
              onChange={() => {
                track(!follow)
                peek(undefined)
              }}
            />
            跟随鼠标试摆
          </label>
          <label>
            <input type="checkbox" checked={art} onChange={() => setArt(!art)} />
            预览铺装
          </label>
        </div>
        <div className="between">
          <h3>
            左上角 · {t.w} × {t.d}
          </h3>
          <Coords s={s} p={p} set={pinpoint} />
        </div>
        <div className="d-segments">
          <button
            aria-pressed={mode === 'fit'}
            onClick={() => {
              auto.current = false
              useHeight('fit')
            }}
          >
            贴合地形
          </button>
          <button
            aria-pressed={mode === 'corner'}
            onClick={() => {
              auto.current = false
              useHeight('corner')
            }}
          >
            左上角
          </button>
          <button
            aria-pressed={mode === 'fixed'}
            onClick={() => {
              auto.current = false
              level(v.fit)
              useHeight('fixed')
            }}
          >
            指定高度
          </button>
        </div>
        {mode === 'fixed' && (
          <Num label={'基准 ' + axis} n={manual} min={-126} max={128 - t.max} set={level} />
        )}
        {!unavailable ? (
          <div className="d-summary">
            <b>
              基准 {axis} {v.base}　累计高差 {v.dig + v.fill} 格
            </b>
            <p>
              预计挖 {v.dig} 格 · 填 {v.fill} 格　{originals ? '物件落点 ' + v.objects + ' 格' : ''}
            </p>
            <small>
              左上角 {axis} {v.corner} 时共 {v.old} 格。按当前规划顶面估算，实测后核料。
            </small>
          </div>
        ) : null}
        {v.errors.length > 0 && <p className="d-warn">{v.errors.join(' · ')}</p>}
        <button
          className="btn primary"
          disabled={!!v.errors.length || !!(follow && preview) || (!sites && !error)}
          onClick={apply}
        >
          应用蓝图并查看 3D
        </button>
        {s.initial && !v.counts[6] && (
          <div className="d-row">
            <button className="link" onClick={() => inspect('原始物件')}>
              核对该地块物件
            </button>
            <button className="link" onClick={() => inspect('分层剖面')}>
              查看该地块剖面
            </button>
          </div>
        )}
        <label>
          <input type="checkbox" checked={work} onChange={() => setWork(!work)} />
          允许覆盖已有规划地面
        </label>
        <label>
          <input type="checkbox" checked={wet} onChange={() => setWet(!wet)} />
          手动选址允许改造水面，水下结构待核
        </label>
        <small>
          {ctx.unavailable ||
            (!originals
              ? '未叠加初始物件。'
              : originals.solid
                ? '去流体地表可能位于水下，请先检查剖面。'
                : '物件仅核对表面落点，实际占地需复核。')}{' '}
          推荐按高差排序，同分优先较少物件。
        </small>
      </section>
    </>
  )
}

export function Originals({ ctx }: { ctx: Context }) {
  const { s, start, originals, edit, unavailable } = ctx
  const [p, set] = useState(start),
    [a, box] = useState<Zone | undefined>(ctx.region),
    [q, search] = useState(''),
    [all, toggle] = useState(false),
    [page, more] = useState(1)
  const status = new Map(s.design?.flags?.map((f) => [objectKey(f), f.action]))
  const pool = (all ? originals?.all : originals?.surface) ?? s.design?.flags ?? []
  const match = pool.filter((o) =>
    (o.name + ' ' + o.id + ' ' + (status.get(objectKey(o)) || '')).includes(q.trim()),
  )
  const selected = match.filter((o) => (a ? inArea(o, a) : same(p, o)))
  const list = a || selected.length ? selected : match
  function mark(targets: Original[], action?: '保留' | '拆除') {
    edit(
      (s) => flagObjects(s, targets, action),
      targets.length + ' 个落点已' + (action ? '标为' + action : '清除标记'),
    )
  }
  return (
    <>
      <PlanMap
        ctx={ctx}
        pick={(pt) => {
          set(pt)
          box(undefined)
          more(1)
        }}
        box={(v) => {
          box(v)
          more(1)
        }}
        focus={a ? mid(a) : p}
        showMarks={false}
        draw={(g, k) => {
          for (const o of match) {
            const action = status.get(objectKey(o))
            dot(g, k, o, action === '保留' ? '#006453' : action === '拆除' ? '#ce4e20' : '#435368', 0.26)
          }
          frame(g, k, a || { ...p, w: 1, d: 1, name: '' })
        }}
        caption={<span>灰色原物件 · 绿色保留 · 橙色拆除</span>}
      />
      <section className="d-side">
        <h3>原始物件 · {match.length} 条</h3>
        {unavailable && <p className="d-warn">{unavailable}</p>}
        <label className="d-input">
          <Search size={16} />
          <input
            value={q}
            onChange={(e) => {
              search(e.target.value)
              more(1)
            }}
            placeholder="搜索名称、编号、保留或拆除"
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={all}
            onChange={() => {
              toggle(!all)
              more(1)
            }}
          />
          包含地下与架空物件
        </label>
        <div className="between">
          <Coords
            s={s}
            p={p}
            set={(pt) => {
              set(pt)
              box(undefined)
            }}
          />
          {a && (
            <button className="link" onClick={() => box(undefined)}>
              取消框选
            </button>
          )}
        </div>
        <div className="d-summary">
          选中 {selected.length} 条 · 已保留 {s.design?.flags?.filter((f) => f.action === '保留').length || 0}{' '}
          · 待拆 {s.design?.flags?.filter((f) => f.action === '拆除').length || 0}
          <div className="d-row">
            {(['保留', '拆除', undefined] as const).map((action) => (
              <button
                key={action || 'clear'}
                className="btn"
                disabled={!selected.length}
                onClick={() => mark(selected, action)}
              >
                {action ? '标为' + action : '撤销标记'}
              </button>
            ))}
          </div>
        </div>
        <small>
          点落点或拖动框选。保留会锁定参考占地，拆除会在规划中隐藏并列入待核清单。位置来自固定模板，同一格可能有多层。
        </small>
        <div className="d-stack">
          {list.slice(0, page * 30).map((o) => (
            <div key={objectKey(o)} className="d-choice">
              <button
                onClick={() => {
                  set(o)
                  box(undefined)
                }}
              >
                {ctx.library.icons.includes(o.id) && (
                  <img width="30" height="30" alt="" loading="lazy" src={'/api/design/icon/' + o.id} />
                )}
                <span>
                  {o.name}
                  <small>
                    {xy(s, o)} · Z {o.y}
                  </small>
                </span>
              </button>
              <select
                aria-label={o.name + '处理方式'}
                value={status.get(objectKey(o)) || ''}
                onChange={(e) => mark([o], (e.target.value as '保留' | '拆除') || undefined)}
              >
                <option value="">未标</option>
                <option>保留</option>
                <option>拆除</option>
              </select>
            </div>
          ))}
        </div>
        {list.length > page * 30 && (
          <button className="btn" onClick={() => more(page + 1)}>
            更多落点
          </button>
        )}
      </section>
    </>
  )
}
