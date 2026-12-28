import { get, pos, type Space } from './world'
import { inHall, inTower } from './beacon'
import { siteBounds, gradeMark, seaInk, trialFill, type SiteWork, type WorkKind } from './beaconSite'
import { swatch } from './landscape/colors'

export type SiteMode = '填挖量' | '原地形' | '目标高度' | '缺测试算'
const step = 24
export const widthMargin = 45,
  heightMargin = 33
export function plotBounds(video: boolean, onlyBase: boolean) {
  const { x, z, w, d } = onlyBase ? { x: 32, z: 112, w: 15, d: 17 } : siteBounds
  const cols = (video ? d : w) + 2,
    rows = (video ? w : d) + 2
  const X = x - 1,
    Y = z - 1
  return {
    cols,
    rows,
    width: widthMargin * 2 + cols * step,
    height: heightMargin * 2 + rows * step,
    real: (i: number, j: number) => (video ? { x: X + j, z: Y + cols - 1 - i } : { x: X + i, z: Y + j }),
  }
}
export function getPoint(event: React.MouseEvent<SVGSVGElement>, video: boolean, onlyBase: boolean) {
  const { width, height, real } = plotBounds(video, onlyBase)
  const rect = event.currentTarget.getBoundingClientRect()
  const i = Math.floor((((event.clientX - rect.left) * width) / rect.width - widthMargin) / step)
  const j = Math.floor((((event.clientY - rect.top) * height) / rect.height - heightMargin) / step)
  return real(i, j)
}
type Props = {
  s: Space
  cells: SiteWork[]
  mode: SiteMode
  video: boolean
  onlyBase: boolean
  depth?: number
  filter?: WorkKind
  picked?: string
  choose?: (k: string) => void
}
const series = (n: number) => Array.from({ length: n }, (_, i) => i)
const elevation = [
  '#b3d9f4',
  '#82c5e8',
  '#80c4c7',
  '#e5edd7',
  '#d6e8ac',
  '#bad78b',
  '#9fca7e',
  '#7dc1a5',
  '#64ae90',
  '#489778',
]
const textInk = '#163d45'
export function SitePlot({ s, cells, mode, video, onlyBase, filter, picked, choose, depth = 3 }: Props) {
  const { cols, rows, width, height, real } = plotBounds(video, onlyBase)
  const byKey = new Map(cells.map((c) => [c.k, c]))
  const edges: string[] = [],
    tower: string[] = []
  let cursor: number[] = []
  const grid = []
  for (const j of series(rows))
    for (const i of series(cols)) {
      const { x, z } = real(i, j)
      const key = pos(x, z),
        item = byKey.get(key),
        old = get(s, 1, x, z, '初始')
      const fx = i * step,
        fy = j * step
      let fill = old.missing ? '#f0f4f5' : old.id === 0 ? '#cce6eb' : swatch(old.id, old.sourceName)
      let ink = textInk,
        text = '',
        hatch = false
      const first = x === 46 && z === 124
      if (item) {
        if (mode === '缺测试算' && item.kind === 'unknown') {
          const n = trialFill(item, depth)
          text = String(n)
          fill = seaInk(n)
          if (n >= 4) ink = '#fff'
        } else if (mode === '填挖量' || mode === '缺测试算') {
          const mark = gradeMark(item)
          fill = mark.fill
          text = mark.text
          ink = mark.ink
          hatch = item.kind === 'unknown'
        } else if (mode === '目标高度') {
          text = String(item.target)
          fill = elevation[Math.max(0, Math.min(9, item.target - 29))]
          if (item.target >= 38) ink = '#fff'
        } else {
          hatch = item.bed === undefined
          text = item.bed === undefined ? '' : String(item.bed)
          if (item.wet) fill = '#a0d9ee'
          else if (item.originalZ !== undefined) fill = old.h > 32 ? '#e3b6bd' : '#f3e4c5'
          if (item.observed) fill = '#c4e7c1'
        }
      }
      for (const [fn, segments] of [
        [inHall, edges],
        [inTower, tower],
      ] as const) {
        if (!fn(128 - z, x - 32)) continue
        for (const [di, dj, segment] of [
          [-1, 0, 'M' + fx + ' ' + fy + 'v24'],
          [1, 0, 'M' + (fx + step) + ' ' + fy + 'v24'],
          [0, -1, 'M' + fx + ' ' + fy + 'h24'],
          [0, 1, 'M' + fx + ' ' + (fy + step) + 'h24'],
        ] as const) {
          const nb = real(i + di, j + dj)
          if (!fn(128 - nb.z, nb.x - 32)) segments.push(segment)
        }
      }
      if (key === picked) cursor = [fx, fy]
      const faded =
        item && ((filter && item.kind !== filter) || (mode === '缺测试算' && item.kind !== 'unknown'))
      grid.push(
        <g
          key={key}
          data-cell={item ? key : undefined}
          style={item ? { cursor: 'pointer' } : undefined}
          transform={`translate(${fx} ${fy})`}
          opacity={faded ? 0.22 : item ? 1 : old.missing ? 0.62 : 0.36}
        >
          <rect
            width="24"
            height="24"
            fill={hatch ? 'url(#quay-unmeasured)' : fill}
            stroke={item ? '#ffffff' : '#bed4d4'}
            strokeWidth={item ? 1 : 0.5}
            strokeOpacity={item ? 0.84 : 0.38}
          />
          {item?.kind === 'unknown' && mode === '缺测试算' && (
            <path d="M0 6L6 0M18 24L24 18" stroke="white" strokeWidth="2" opacity=".7" />
          )}
          {first && <circle cx="12" cy="12" r="10.3" fill="#b93520" />}
          {text && (
            <text
              x="12"
              y="17.1"
              fontSize={text.length === 1 ? 16 : 14.5}
              fontWeight="740"
              fill={first ? 'white' : ink}
            >
              {text}
            </text>
          )}
          {item && (
            <title>{`X ${x}　Y ${z} · ${item.part}　${item.bed === undefined ? '待测' : 'Z ' + item.bed} → Z ${item.target}`}</title>
          )}
        </g>,
      )
    }
  return (
    <svg
      className="quayGrid"
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      role="img"
      aria-label={`西岸旧码头${mode}，${video ? '图上为西' : '图上为北'}，点格查看明细`}
      onClick={(e) => {
        const a = getPoint(e, video, onlyBase),
          key = pos(a.x, a.z)
        if (byKey.has(key)) choose?.(key)
      }}
      style={{
        fontFamily: 'Nunito, PingFang SC, Microsoft YaHei, sans-serif',
        textAnchor: 'middle',
        fontVariantNumeric: 'tabular-nums',
      }}
    >
      <defs>
        <pattern id="quay-unmeasured" width="12" height="12" patternUnits="userSpaceOnUse">
          <rect width="12" height="12" fill="#e0e5ea" />
          <path d="M-3 3L3 -3M0 12L12 0M9 15L15 9" stroke="#b4c0cb" strokeWidth="1.4" />
        </pattern>
      </defs>
      <rect width={width} height={height} fill="#f7faf9" />
      <g transform={`translate(${widthMargin} ${heightMargin})`}>
        {grid}
        <g stroke="#3d6367" strokeWidth="1" strokeOpacity=".32" fill="none" pointerEvents="none">
          {series(cols).map((i) => {
            const a = real(i, 0)
            const n = video ? a.z : a.x
            return n % 5 === 0 ? <path key={i} d={`M${i * step} 0v${step * rows}`} /> : null
          })}
          {series(rows).map((j) => {
            const a = real(0, j)
            const n = video ? a.x : a.z
            return n % 5 === 0 ? <path key={j} d={`M0 ${j * step}h${step * cols}`} /> : null
          })}
        </g>
        <g fill={textInk} fontSize={16} fontWeight={700}>
          {series(cols).map((i) => {
            const a = real(i, 0)
            const n = video ? a.z : a.x
            return n % 2 && (!onlyBase || n >= 100) ? null : (
              <g key={i} transform={`translate(${i * step + 12} 0)`}>
                <text y="-10">{n}</text>
                <text y={rows * step + 21}>{n}</text>
              </g>
            )
          })}
          {series(rows).map((j) => {
            const a = real(0, j)
            const n = video ? a.x : a.z
            return n % 2 && !onlyBase ? null : (
              <g key={j} transform={`translate(0 ${j * step + 17})`}>
                <text x="-22">{n}</text>
                <text x={cols * step + 22}>{n}</text>
              </g>
            )
          })}
          <text x="-21" y="-10">
            {video ? 'Y' : 'X'}
          </text>
          <text x="-21" y={step * rows + 21}>
            {video ? 'X' : 'Y'}
          </text>
        </g>
        <g pointerEvents="none" fill="none">
          <path d={tower.join('')} stroke="#27666b" strokeWidth="2.5" strokeDasharray="6 3" />
          <path d={edges.join('')} stroke="#183940" strokeWidth="3.5" strokeLinecap="square" />
          {cursor.length > 0 && (
            <g data-cursor="true">
              <rect
                x={cursor[0] - 2}
                y={cursor[1] - 2}
                rx="4"
                width="28"
                height="28"
                stroke="white"
                strokeWidth="6"
              />
              <rect
                x={cursor[0] - 2}
                y={cursor[1] - 2}
                width="28"
                height="28"
                rx="4"
                stroke="#142832"
                strokeWidth="3.5"
              />
            </g>
          )}
        </g>
      </g>
    </svg>
  )
}
