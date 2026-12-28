import { useEffect, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Check,
  Download,
  Printer,
  CheckCircle2,
  MapPin,
  FileSpreadsheet,
  QrCode,
} from 'lucide-react'
import { nameOf, colorOf } from './world'
import { catalog, paintName } from './catalog'
import { csv, sheetCanvas, totals, delta, type Guide, type Sheet } from './book'

function Page({ page }: { page: Sheet }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    setSrc(sheetCanvas(page).toDataURL())
  }, [page])
  return (
    <div className="sheet">
      <img src={src} alt={page.title} />
      <div className="chips">
        {totals(page.items).map(({ id, tint, count }, i) => (
          <span key={i}>
            <i style={{ background: tint || colorOf(id) }}>{i + 1}</i>
            {nameOf(id)}
            {tint && ' · ' + paintName(tint)} × {count}
          </span>
        ))}
      </div>
      <a
        download={page.title + '.png'}
        className="link noprint"
        href={src}
        onClick={(e) => {
          e.currentTarget.href = sheetCanvas(page, true).toDataURL()
        }}
      >
        <Download size={15} />
        保存该层 PNG
      </a>
      <details className="noprint">
        <summary>逐格位置 · {page.items.length}</summary>
        <div className="rows">
          {page.items.map((b, i) => (
            <div key={i}>
              <span>
                {nameOf(b.id)}{' '}
                {b.tint && (
                  <>
                    <i style={{ background: b.tint }} />
                    {paintName(b.tint)}
                  </>
                )}
              </span>
              <span>
                {delta(b.x - page.origin.x, b.z - page.origin.z)} · {page.vertical || 'Y'} {b.y} ·{' '}
                {'南西北东'[b.r]}
              </span>
            </div>
          ))}
        </div>
      </details>
    </div>
  )
}
export function Handbook({
  data: g,
  change,
  toggle,
  jump,
  share,
}: {
  data: Guide
  change?: (s: string, n: number) => void
  toggle: (id: string) => void
  jump?: (i: number) => void
  share?: () => void
}) {
  const [tab, setTab] = useState(change ? 0 : 1),
    [pageNo, setPage] = useState(0)
  const index = Math.min(g.pages.length - 1, pageNo),
    current = g.pages[index],
    done = g.pages.filter((p) => g.done.includes(p.id)).length
  const field = (k: string) => (
    <input
      aria-label={'库存 ' + k}
      className="quantity"
      type="number"
      min="0"
      readOnly={!change}
      value={g.stock[k] || 0}
      onFocus={(e) => e.target.select()}
      onChange={(e) => change?.(k, Math.min(999999, Math.max(0, Math.floor(+e.target.value))))}
    />
  )
  return (
    <section className="book">
      <div className="between">
        <div>
          <h2>{g.name}</h2>
          <small>
            {g.map}　·　{g.total} 件材料　·　已完成 {done}/{g.pages.length} 步
          </small>
        </div>
        {share && (
          <button className="btn primary noprint" onClick={share}>
            <QrCode size={18} />
            扫码查看
          </button>
        )}
      </div>
      <div className="barTabs noprint">
        {['材料清单', '施工步骤', '检查结果 ' + g.issues.length].map((s, i) => (
          <button key={s} className={tab === i ? 'active' : ''} onClick={() => setTab(i)}>
            {s}
          </button>
        ))}
      </div>
      {tab === 0 && (
        <>
          <div className="hint">
            {g.earthwork && (
              <div>
                西岸码头估算 · 填海 {g.earthwork.totals.sea.quantity} 块，陆地垫高{' '}
                {g.earthwork.totals.raise.quantity} 块， 开挖 {g.earthwork.totals.dig.quantity} 块，拆旧屋{' '}
                {g.earthwork.totals.wall.quantity} 块。 另有 {g.earthwork.totals.unknown.area}{' '}
                格待测。备料只计未实测格的表层，填方含表层，请勿重复相加。
              </div>
            )}
            已核实挖方 {g.dig} 格，填方 {g.fill} 格。
            {g.unverified > 0 && (
              <>
                有 {g.unverified} 个施工位置尚未实测，高差约 {g.pending} 格待核对，未计入确定填料。
              </>
            )}
          </div>
          <h3>需要准备的原料</h3>
          <table>
            <thead>
              <tr>
                <th>材料</th>
                <th>需要</th>
                <th>库存</th>
                <th>还缺</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(g.raw).map(([k, v]) => (
                <tr key={k}>
                  <td>{k}</td>
                  <td>{v}</td>
                  <td>{field(k)}</td>
                  <td>
                    <b>{Math.max(0, v - (g.stock[k] || 0))}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <h3>新增成品与套组</h3>
          <table>
            <thead>
              <tr>
                <th>物品</th>
                <th>用量</th>
                <th>已有</th>
                <th>缺口</th>
                <th>制作</th>
              </tr>
            </thead>
            <tbody>
              {g.bill.map((b) => (
                <tr key={b.id}>
                  <td>
                    <i style={{ background: colorOf(b.id) }} />
                    {nameOf(b.id)}
                    {catalog[b.id].proxy && ' (单格占位，待核)'}
                    {catalog[b.id].cat === '壁纸' ? ' (壁纸)' : ''}
                    {Object.entries(g.colors[b.id] || {}).map(([color, n]) => (
                      <div key={color}>
                        <small>
                          <i style={{ background: color }} />
                          {paintName(color)} × {n}
                        </small>
                      </div>
                    ))}
                  </td>
                  <td>{b.count}</td>
                  <td>{field(String(b.id))}</td>
                  <td>{b.short}</td>
                  <td>{b.times ? b.times + (b.id < 0 ? ' 座' : ' 批') : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {g.bill
            .filter((b) => b.id < 0)
            .map((b) => (
              <p className="hint" key={b.id}>
                {nameOf(b.id)} · {catalog[b.id].kit}。持有套组仍需准备施工材料。
              </p>
            ))}
          <h3>拆除与移位</h3>
          <p>
            {Object.entries(g.remove)
              .map(([id, n]) => nameOf(+id) + ' × ' + n)
              .join('　') || '没有需要拆除的物品'}
          </p>
          <small>
            拆除不自动抵扣库存。按成品合并后向上取整制作批次，未收录配方的物品单独备齐。染色消耗需另核。
          </small>
          {!!g.notes?.length && (
            <>
              <h3>规划标记 · {g.notes.length} 条待核</h3>
              <small>分层标记按顶面标高列出。标记本身不计入实测挖填与备料。CSV 含全部记录。</small>
              {g.notes.slice(0, 100).map((t, i) => (
                <p key={i}>{t}</p>
              ))}
              {g.notes.length > 100 && <p>仅展示前 100 条，请导出 CSV 查看其余记录。</p>}
            </>
          )}
          <div className="actions noprint">
            <button className="btn" onClick={() => csv(g)}>
              <FileSpreadsheet size={16} />
              导出 CSV
            </button>
            <button className="btn primary" onClick={() => window.print()}>
              <Printer size={16} />
              打印 / 存为 PDF
            </button>
          </div>
        </>
      )}
      {tab === 1 &&
        (!current ? (
          <p className="hint">放置建材或修改地形后，这里会生成分层施工图。</p>
        ) : (
          <>
            <div className="stepnav">
              <button className="icon" disabled={index <= 0} onClick={() => setPage(index - 1)}>
                <ChevronLeft />
              </button>
              <select value={index} onChange={(e) => setPage(+e.target.value)}>
                {g.pages.map((p, i) => (
                  <option value={i} key={p.id}>
                    {i + 1} / {g.pages.length}　{p.title} {p.space !== 'world' ? p.label : ''}{' '}
                    {g.done.includes(p.id) ? '✓' : ''}
                  </option>
                ))}
              </select>
              <button
                className="icon"
                disabled={index + 1 >= g.pages.length}
                onClick={() => setPage(index + 1)}
              >
                <ChevronRight />
              </button>
            </div>
            <p className="hint">
              以{current.label}（{current.origin.x}, {current.origin.z}
              ）为原点，向右为东，向下为南。数字对应图例，箭头指示朝向。
              {current.step === 0 ? '先拆除原有物件，水域与下挖处按目标高度整平。' : '施工前请复核标高。'}
            </p>
            <Page page={current} />
            <button
              className={'btn wide ' + (g.done.includes(current.id) ? 'soft' : 'primary')}
              onClick={() => toggle(current.id)}
            >
              <CheckCircle2 size={18} />
              {g.done.includes(current.id) ? '已完成 · 点击撤销' : '标记本步已完成'}
            </button>
          </>
        ))}
      {tab === 2 && (
        <>
          {g.issues.length === 0 && (
            <div className="notice">
              <Check size={19} />
              未发现已检查的空间冲突
            </div>
          )}
          {g.issues.map((note, i) => (
            <button className="problem" key={i} onClick={() => jump?.(i)}>
              <MapPin size={16} />
              {note.reason}
              <small>
                {note.x}, {note.z}
              </small>
            </button>
          ))}
          <p className="hint">
            检查重叠、边界、套组地基、入户、楼梯净空、道路连通与已标注栖息地的绿色草。房屋认定、生态条件和高度限制请在游戏内确认。
            {g.unverified > 0 ? '待实测位置 ' + g.unverified + ' 格。' : ''}
          </p>
        </>
      )}
      <small className="footnote">
        pokomaker · Pokopia 非官方规划图　|　材料资料 Xzonn · CC BY-NC-SA 4.0　|　套组 52Poké、Serebii
      </small>
    </section>
  )
}
export function Mobile() {
  const [g, setG] = useState<Guide>(),
    [error, setError] = useState(false)
  const url = '/data/' + location.pathname.split('/').pop()
  useEffect(() => {
    let revision = -1,
      alive = true
    async function update() {
      try {
        const r = await fetch(url + '?v=' + revision, { cache: 'no-store' })
        if (!r.ok) throw Error()
        const data = await r.json()
        if (alive && data.guide) {
          setG(data.guide)
          revision = data.revision
        }
        if (alive) setError(false)
      } catch {
        if (alive) setError(true)
      }
    }
    update()
    const t = setInterval(update, 2500)
    return () => {
      alive = false
      clearInterval(t)
    }
  }, [])
  async function toggle(id: string) {
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, checked: !g!.done.includes(id) }),
      })
      if (!r.ok) throw Error()
      setG((await r.json()).guide)
    } catch {
      setError(true)
    }
  }
  return (
    <main className="mobile">
      <header>
        <img src="/logo.svg" width="34" />
        <span className="wordmark">
          <b>poko</b>
          <strong>maker</strong>
        </span>{' '}
        <span>施工手册</span>
      </header>
      {error ? (
        <p className="hint">连接已断开，请检查电脑是否仍开启分享并连接同一 Wi-Fi。</p>
      ) : g ? (
        <Handbook key={g.key} data={g} toggle={toggle} />
      ) : (
        <p>正在读取本地方案…</p>
      )}
    </main>
  )
}
export function PrintHandbook({ g }: { g: Guide }) {
  return (
    <div className="print">
      <Handbook data={g} change={() => {}} toggle={() => {}} />
      {g.pages.map((p) => (
        <div key={p.id} className="printPage">
          <h3>
            {g.name} · {p.label} ({p.origin.x}, {p.origin.z})
          </h3>
          <Page page={p} />
        </div>
      ))}
    </div>
  )
}
