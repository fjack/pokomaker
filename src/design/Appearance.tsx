import { useState } from 'react'
import { Search, ArrowRight } from 'lucide-react'
import { list, catalog } from '../catalog'
import { suggestions } from './models'
import type { Context } from './Map'

export function Appearance({ ctx }: { ctx: Context }) {
  const { s, library, edit } = ctx
  const saved = s.design?.finishes || {}
  const placed = new Set(s.plan.items.map((b) => b.id))
  const candidates = Object.keys(suggestions)
    .map(Number)
    .filter((i) => library.models.includes(suggestions[i]))
  const [id, select] = useState(() =>
    placed.has(ctx.item) || suggestions[ctx.item]
      ? ctx.item
      : (candidates.find((i) => placed.has(i)) ?? ctx.item),
  )
  const [current, pick] = useState(saved[id]?.model || suggestions[id] || '')
  const [turn, rotate] = useState(saved[id]?.turn ?? 0),
    [scale, resize] = useState(saved[id]?.scale ?? 1)
  const [q, search] = useState(''),
    [page, go] = useState(0)
  const models = library.models.filter((k) => k.includes(q.trim().toLowerCase()))
  const count = 30,
    pages = Math.ceil(models.length / count)
  const target = s.plan.items.find((b) => b.id === id)
  function choose(n: number) {
    select(n)
    pick(saved[n]?.model || suggestions[n] || '')
    rotate(saved[n]?.turn ?? 0)
    resize(saved[n]?.scale ?? 1)
  }
  const ok = library.models.includes(current)
  return (
    <>
      <div className="d-view">
        <div className="d-gallery-head">
          <label className="d-input">
            <Search />
            <input
              placeholder="搜索模型编号"
              value={q}
              onChange={(e) => {
                search(e.target.value)
                go(0)
              }}
            />
          </label>
          <button className="btn" onClick={() => go(page - 1)} disabled={!page}>
            上一页
          </button>
          <span>
            {pages ? page + 1 : 0} / {pages}
          </span>
          <button className="btn" onClick={() => go(page + 1)} disabled={page + 1 >= pages}>
            下一页
          </button>
        </div>
        {models.length ? (
          <div className="d-gallery" key={page + q}>
            {models.slice(page * count, (page + 1) * count).map((k) => (
              <button key={k} aria-pressed={k === current} onClick={() => pick(k)}>
                <img alt="" src={'/api/design/preview/' + k} loading="lazy" />
                {k}
              </button>
            ))}
          </div>
        ) : (
          <p className="d-empty">
            {library.models.length ? '未找到该编号' : '本机未提供模型与预览图，仍可使用基础外观。'}
          </p>
        )}
      </div>
      <section className="d-side">
        <h3>本地外观 · {library.models.length} 个模型</h3>
        <select aria-label="外观物品" value={id} onChange={(e) => choose(+e.target.value)}>
          {[...list]
            .sort((a, b) => Number(placed.has(b.id)) - Number(placed.has(a.id)))
            .map((o) => (
              <option key={o.id} value={o.id}>
                {placed.has(o.id) ? '已放 · ' : ''}
                {o.name}
                {saved[o.id] ? ' · 已关联' : candidates.includes(o.id) ? ' · 有参考' : ''}　#{o.id}
              </option>
            ))}
        </select>
        <div className="d-preview">
          {library.icons.includes(id) ? (
            <img alt={catalog[id].name} src={'/api/design/icon/' + id} />
          ) : (
            catalog[id].name
          )}
          <ArrowRight />
          {ok ? <img alt="所选模型" src={'/api/design/preview/' + current} /> : <span>从图库挑选</span>}
        </div>
        {candidates.includes(id) && (
          <button className="link" onClick={() => pick(suggestions[id])}>
            使用相似模型 {suggestions[id]}
          </button>
        )}
        <small>
          图标按物品编号显示。相似模型经图形比对挑选，请核对外形后关联。仅改变本空间规划物件的 3D
          外观，尺寸、碰撞、用料和地表不变。使用模型自带材质，暂不叠加染色。
        </small>
        <div className="d-row">
          <button className="btn" onClick={() => rotate((turn + 1) % 4)}>
            旋转 {turn * 90}°
          </button>
          <label>
            缩放 {scale.toFixed(2)}
            <input
              aria-label="模型缩放"
              type="range"
              min=".25"
              max="3"
              step=".05"
              value={scale}
              onChange={(e) => resize(+e.target.value)}
            />
          </label>
        </div>
        <button
          className="btn primary"
          disabled={!ok}
          onClick={() =>
            edit((t) => {
              const f = ((t.design ??= {}).finishes ??= {})
              f[id] = { model: current, turn, scale }
            }, '已关联模型 ' + current)
          }
        >
          关联 {current} · {catalog[id].name}
        </button>
        <div className="d-row">
          <button className="btn" disabled={!target} onClick={() => ctx.visit(target!, '3D 建造')}>
            前往 3D 查看
          </button>
          <button
            className="link"
            disabled={!saved[id]}
            onClick={() =>
              edit((t) => {
                delete t.design!.finishes![id]
              }, '已恢复基础外观')
            }
          >
            恢复基础外观
          </button>
        </div>
        {!target && <small>当前空间尚未放置该物件，关联后可从材料库添加。</small>}
        {Object.keys(saved).map((k) => (
          <button key={k} className="d-choice" onClick={() => choose(+k)}>
            {catalog[+k].name}
            <span>
              {saved[+k].model} {library.models.includes(saved[+k].model) ? '' : '· 缺文件'}
            </span>
          </button>
        ))}
      </section>
    </>
  )
}
