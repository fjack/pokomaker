import { useMemo, useState } from 'react'
import { ArrowDownToLine, Compass, LocateFixed, X } from 'lucide-react'
import { pos, type Space, type Pt } from './world'
import {
  works,
  trialFill,
  summarizeSite,
  siteCSV,
  workLabels,
  workKinds,
  siteInks,
  type WorkKind,
  type SiteWork,
} from './beaconSite'
import { SitePlot, type SiteMode } from './SitePlot'
import { save } from './book'
import './site.css'
type Props = {
  s: Space
  start?: Pt
  locate?: (pt: Pt) => void
  close: () => void
  measure: (key: string, h?: number) => void
}
const modes: SiteMode[] = ['填挖量', '原地形', '目标高度', '缺测试算']
const locations = [
  ['起点', '46,124'],
  ['水车坑', '42,120'],
  ['面包窑', '38,122'],
  ['塔基', '35,115'],
  ['旧屋', '48,132'],
]
function cue(a: SiteWork) {
  switch (a.kind) {
    case 'sea':
      return (
        '从海床向上填 ' +
        a.amount +
        ' 块' +
        (a.submerged === a.amount ? '，含最上面的铺面。' : '，其中水下 ' + a.submerged + ' 块。')
      )
    case 'raise':
      return '在原地面上垫高 ' + a.amount + ' 块，含表层。'
    case 'wall':
      return (
        '拓宽侧路需拆 ' +
        -a.amount! +
        ' 块墙体和地基' +
        (a.gap ? '，已扣除空层。' : '。') +
        '侧路收窄一格可保留旧屋。'
      )
    case 'dig':
      return (
        (a.wet ? '先围住坑位排水，再' : '从原地面向下') +
        '挖 ' +
        -a.amount! +
        ' 块，' +
        (a.part === '水车坑' ? '水车底座' : '地面') +
        '顶面留到 Z ' +
        a.target +
        '。'
      )
    case 'dry':
      return '只隔水排水，换铺' + a.material + '，保留原高度。'
    case 'flat':
      return a.k === '46,124' ? '移开金属桶，把第一块棕砖放在原砖地面上。' : '不用挖填，按需要换铺表面。'
    case 'unknown':
      return a.wet ? '只记录到海水，未见海床。先核对水深。' : '初始地图缺少这格。先核对可建范围和实体顶面。'
  }
}
function Measure({ a, measure }: { a: SiteWork; measure: Props['measure'] }) {
  const [h, setH] = useState('')
  const ok = /^\d{1,3}$/.test(h) && +h >= 0 && +h <= 127
  return (
    <form
      className="quayMeasure"
      onSubmit={(event) => {
        event.preventDefault()
        if (ok) measure(a.k, +h)
      }}
    >
      <label>
        实测顶面 Z{' '}
        <input
          type="number"
          value={h}
          placeholder={a.observed ? String(a.bed) : '待测'}
          min="0"
          max="127"
          onChange={(e) => setH(e.target.value)}
        />
      </label>
      <button disabled={!ok} type="submit">
        记入方案
      </button>
      {a.observed && (
        <button type="button" onClick={() => measure(a.k)}>
          重置
        </button>
      )}
    </form>
  )
}
export function SitePanel({ s, start, close, measure, locate }: Props) {
  const [video, setVideo] = useState(true),
    [onlyBase, setOnly] = useState(false)
  const [mode, setMode] = useState<SiteMode>('填挖量')
  const [depth, setDepth] = useState(3)
  const [filter, show] = useState<WorkKind>()
  const [picked, pick] = useState(start ? pos(start.x, start.z) : '42,120')
  const all = useMemo(() => works(s), [s])
  const cells = useMemo(() => (onlyBase ? all.filter((c) => c.foundation) : all), [all, onlyBase])
  const { totals, area, submerged, soundings, withoutSurface } = summarizeSite(cells)
  const simulated = mode === '缺测试算'
  const extra = simulated ? cells.reduce((n, c) => n + trialFill(c, depth), 0) : 0
  const a = cells.find((c) => c.k === picked) ?? cells.find((c) => c.k === '42,120') ?? cells[0]
  function choose(k: string) {
    if (!cells.some((c) => c.k === k)) setOnly(false)
    pick(k)
    show(undefined)
  }
  const exportCSV = () =>
    save('灯塔原址-' + (onlyBase ? '房基' : '全场') + '填挖.csv', siteCSV(cells), 'text/csv;charset=utf-8')
  return (
    <div
      className="backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section className="quayPanel" role="dialog" aria-label="灯塔原址填挖图" aria-modal="true">
        <header>
          <div>
            <h2>西岸码头 · 填挖图</h2>
            <small>
              暗沉沉海边　/　{area} 格{soundings ? ' · 实测 ' + soundings + ' 格' : ' · 初始地图估算'}
            </small>
          </div>
          <div className="quayModes">
            {modes.map((v) => (
              <button
                key={v}
                aria-pressed={mode === v}
                onClick={() => {
                  setMode(v)
                  show(undefined)
                  if (v === '缺测试算' && a?.kind !== 'unknown')
                    pick(
                      cells.find((c) => c.k === '35,115' && c.kind === 'unknown')?.k ??
                        cells.find((c) => c.kind === 'unknown')?.k ??
                        picked,
                    )
                }}
              >
                {v}
              </button>
            ))}
          </div>
          <button className="quayExport" title="导出本范围逐格明细，不含缺测试算" onClick={exportCSV}>
            <ArrowDownToLine size={15} />
            CSV
          </button>
          <button className="quayClose" onClick={close} aria-label="关闭填挖图">
            <X size={20} />
          </button>
        </header>
        <div className="quayLayout">
          <div className="quayPlan">
            <div className="quayTools">
              <div className="quayModes">
                <button
                  aria-pressed={!onlyBase}
                  onClick={() => {
                    setOnly(false)
                    show(undefined)
                  }}
                >
                  全场
                </button>
                <button
                  aria-pressed={onlyBase}
                  onClick={() => {
                    setOnly(true)
                    show(undefined)
                  }}
                >
                  只看房基
                </button>
              </div>
              <button className="quayNorth" onClick={() => setVideo(!video)}>
                <Compass size={16} />
                {video ? '视频朝向 · 上西右北' : '地图朝向 · 上北右东'} ↻
              </button>
            </div>
            {simulated && (
              <div className="quayTrial">
                <label>
                  假设水面 Z 32，水深 <b>{depth}</b> 格
                  <input
                    aria-label="假设水深"
                    type="range"
                    min={1}
                    max={16}
                    value={depth}
                    onChange={(e) => setDepth(+e.target.value)}
                  />
                </label>
                <strong>
                  待测 {totals.unknown.area} 格约补 {extra} 块
                </strong>
              </div>
            )}
            <div className="quayMap">
              <SitePlot {...{ s, cells, video, onlyBase, mode, filter, choose, depth }} picked={a?.k} />
            </div>
            <div className="quayCaption">
              {simulated
                ? '仅试算缺测格的实心填方，不写入方案和 CSV。'
                : mode === '填挖量'
                  ? '数字为方块数，斜纹待测。'
                  : mode === '原地形'
                    ? '数字为实体顶面 Z，蓝色为海水下的海床。'
                    : '数字为施工后的地面顶面 Z，未加建筑。'}{' '}
              实线为房基，虚线为塔基。
            </div>
          </div>
          <aside className="quayDesk">
            <div className="quayHead">
              <b>
                {onlyBase ? '房基' : '全场'}工程量{simulated ? ' · 不含试算' : ''}
              </b>
              <span>{filter ? <button onClick={() => show(undefined)}>显示全部</button> : '点类别筛选'}</span>
            </div>
            <div className="quayKey">
              {workKinds.map((k) => {
                const t = totals[k]
                if (!t.area) return null
                return (
                  <button
                    key={k}
                    aria-pressed={filter === k}
                    onClick={() => {
                      setMode('填挖量')
                      show(filter === k ? undefined : k)
                      if (filter !== k) pick(cells.find((c) => c.kind === k)!.k)
                    }}
                  >
                    <i style={{ background: siteInks[k] }} />
                    <span>{workLabels[k]}</span>
                    <b>{t.area} 格</b>
                    <strong>
                      {t.quantity
                        ? t.quantity + ' 块'
                        : k === 'unknown'
                          ? '未计'
                          : k === 'flat'
                            ? '可换铺'
                            : '免挖'}
                    </strong>
                  </button>
                )
              })}
            </div>
            <p>
              填海量含水下 {submerged} 块，填方已含顶层。
              {withoutSurface > 0 && <>{withoutSurface} 格无地表记录。</>}
              {totals.unknown.area > withoutSurface && <>{totals.unknown.area - withoutSurface} 格缺海床。</>}
              {!s.beaconSite?.gaps && '缺分层记录，拆旧屋按整列估计。'}
            </p>
            <div className="quayLinks">
              {locations.map(([label, k]) => (
                <button key={k} aria-pressed={k === a?.k} onClick={() => choose(k)}>
                  {label}
                </button>
              ))}
            </div>
            {a && (
              <div className="quayRead" aria-live="polite">
                <div>
                  <strong>
                    X {a.x}　Y {a.z}
                  </strong>
                  <b>{a.part}</b>
                  {locate && (
                    <button className="quayLocate" onClick={() => locate({ x: a.x, z: a.z })}>
                      <LocateFixed size={14} />
                      3D 定位
                    </button>
                  )}
                </div>
                <small>
                  {a.before}
                  {a.originalZ !== undefined ? ' Z ' + a.originalZ : ''}　·　{a.material}　·　图纸 ({a.u},{' '}
                  {a.v})
                </small>
                <b>
                  {a.observed ? '实测' : a.wet ? '海床' : '实体'} Z {a.bed ?? '待测'}　→　目标 Z {a.target}
                </b>
                <div>
                  {simulated && a.kind === 'unknown'
                    ? '假设海床 Z ' + (32 - depth) + '，这格预计补 ' + trialFill(a, depth) + ' 块。'
                    : cue(a)}
                </div>
                {(a.observed || a.kind === 'unknown') && (
                  <Measure key={a.k + String(a.bed)} a={a} measure={measure} />
                )}
              </div>
            )}
            <div className="quayNote">
              红色「起」是旧码头金属桶的位置。西侧斜纹区请先确认可建范围。填方按实心填至海床估算。
            </div>
          </aside>
        </div>
      </section>
    </div>
  )
}
