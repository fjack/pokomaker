import { useEffect, useRef, useState } from 'react'
import { Check, FilePlus2, Mountain, Upload, Waves } from 'lucide-react'
import { checkProject, local } from './store'
import { swatch } from "./landscape/colors"
import { create, get, maps, names, type Project } from './world'

type Variant = 'surface' | 'solid'
type Available = Record<Variant, boolean>

function Preview({ map, variant, onCreate }: {
  map: number
  variant: Variant
  onCreate: (project: Project) => void
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [preview, setPreview] = useState<{ project: Project; count: number; min: number; max: number }>()
  const [error, setError] = useState(false)
  const [point, setPoint] = useState<{ x: number; z: number }>()
  useEffect(() => {
    let active = true
    local(`terrain/${map}/${variant}`).then((initial) => {
      if (!active) return
      const project = create(map)
      const s = project.spaces.world
      s.initial = initial
      checkProject(project)
      project.name = names[map] + (variant === 'surface' ? ' · 初始地表' : ' · 实体顶面')
      const center = maps[map].center
      if (center) {
        s.origin = { x: center[0], z: center[1] }
        s.label = '中心参考点'
      }

      const el = canvas.current!
      el.width = s.width
      el.height = s.depth
      const g = el.getContext('2d')!
      const heights = new Uint8Array(s.width * s.depth)
      let count = 0, min = 128, max = 0
      for (let z = 0; z < s.depth; z++)
        for (let x = 0; x < s.width; x++) {
          const { missing, h, id, sourceName } = get(s, map, x, z, '初始')
          if (missing) continue
          count++
          min = Math.min(min, h)
          max = Math.max(max, h)
          const i = z * s.width + x
          heights[i] = h
          g.fillStyle = swatch(id,sourceName)
          g.fillRect(x, z, 1, 1)
          // Shade changes in elevation without treating missing neighbors as zero.
          const west = (x && heights[i - 1]) || h
          const north = heights[i - s.width] || h
          const slope = h * 2 - west - north
          if (slope) {
            g.fillStyle = slope > 0 ? '#fff' : '#20352f'
            g.globalAlpha = Math.min(0.33, Math.abs(slope) * 0.1)
            g.fillRect(x, z, 1, 1)
            g.globalAlpha = 1
          }
        }
      if (!count) throw Error()
      setPreview({ project, count, min, max })
      setPoint(s.origin)
    }).catch(() => {
      if (active) setError(true)
    })
    return () => { active = false }
  }, [map, variant])

  const s = preview?.project.spaces.world
  const cell = s && point && get(s, map, point.x, point.z, '初始')
  function inspect(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!s) return
    const rect = e.currentTarget.getBoundingClientRect()
    setPoint({
      x: Math.min(s.width - 1, Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * s.width))),
      z: Math.min(s.depth - 1, Math.max(0, Math.floor(((e.clientY - rect.top) / rect.height) * s.depth))),
    })
  }
  return (
    <div className="terrainPreview">
      <div className="terrainCanvas">
        <canvas
          ref={canvas}
          aria-label={names[map] + '地形预览'}
          onPointerDown={inspect}
          onPointerMove={inspect}
        />
        {!preview && <span role="status">{error ? '读取失败，请检查本地地表文件或换一张图' : '正在读取地形…'}</span>}
        {s && point && (
          <i style={{ left: ((point.x + 0.5) / s.width) * 100 + '%', top: ((point.z + 0.5) / s.depth) * 100 + '%' }} />
        )}
      </div>
      <div className="terrainReadout">
        {cell && point && (
          <>
            <b>X {point.x}　Y {point.z}　Z {cell.missing ? '—' : cell.h}</b>
            <span>{cell.sourceName || '缺少地表数据'}</span>
          </>
        )}
      </div>
      <div className="between">
        <div>
          <strong>{names[map]}</strong>
          <small>{preview && `Z ${preview.min}–${preview.max} · ${preview.count.toLocaleString('zh-CN')} 格有记录`}</small>
        </div>
        <button className="btn primary" disabled={!preview} onClick={() => preview && onCreate(preview.project)}>
          <FilePlus2 size={16} /> 新建方案
        </button>
      </div>
    </div>
  )
}

export function TerrainPicker({ current, onCreate, onImport }: {
  current: number
  onCreate: (project: Project) => void
  onImport: () => void
}) {
  const [catalog, setCatalog] = useState<Available[]>()
  const [map, setMap] = useState(current)
  const [variant, setVariant] = useState<Variant>('surface')
  const [error, setError] = useState(false)
  useEffect(() => {
    local('terrain').then((list: Available[]) => {
      if (!Array.isArray(list) || list.length !== maps.length) throw Error()
      const first = list.findIndex((entry) => entry.surface || entry.solid)
      if (first !== -1) {
        const selected = list[current].surface || list[current].solid ? current : first
        setMap(selected)
        if (!list[selected].surface) setVariant('solid')
      }
      setCatalog(list)
    }).catch(() => setError(true))
  }, [current])

  const entry = catalog?.[map]
  const hasMaps = entry?.surface || entry?.solid
  return (
    <>
      {catalog && entry && hasMaps ? (
        <div className="terrainPicker">
          <div>
            <div className="terrainVariants" role="group" aria-label="地表版本">
              <button disabled={!entry.surface} aria-pressed={variant === 'surface'} onClick={() => setVariant('surface')}>
                <Waves size={16} /> 含水面
              </button>
              <button disabled={!entry.solid} aria-pressed={variant === 'solid'} onClick={() => setVariant('solid')}>
                <Mountain size={16} /> 去除流体
              </button>
            </div>
            <div className="terrainList">
              {catalog.map((item, i) => (item.surface || item.solid) && (
                <button key={maps[i].slug} aria-pressed={map === i} onClick={() => {
                  setMap(i)
                  if (!item[variant]) setVariant(item.surface ? 'surface' : 'solid')
                }}>
                  {names[i]}
                  <small>{maps[i].n * 8} × {maps[i].n * 8}</small>
                  {map === i && <Check size={16} />}
                </button>
              ))}
            </div>
            <small className="terrainHint">
              {variant === 'surface' ? '保留水面等流体的顶面。' : '显示水下的河床、海床等实体顶面。'}
              在预览图上指向或点按格子查看高度。灰色区域缺少记录，可在「现状」中实测补齐。
            </small>
          </div>
          <Preview key={map + variant} map={map} variant={variant} onCreate={onCreate} />
        </div>
      ) : (
        <p className="hint" role="status">
          {error ? '无法连接本机地图库。请检查本地服务。' : catalog ? '本机暂未找到游戏地表文件，可手动导入初始地表。' : '正在读取本机地图…'}
        </p>
      )}
      <div className="terrainFoot">
        <small>新方案独立保存，已有方案保留。X 向东、Y 向南、Z 为高度。</small>
        <button className="link" onClick={onImport}><Upload size={14} /> 导入初始地表 JSON</button>
      </div>
    </>
  )
}
