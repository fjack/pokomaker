import { useEffect, useRef, useState, type RefObject } from 'react'
import { ImagePlus, X } from 'lucide-react'
import type { Viewport } from './scene'

/** The comparison picture is deliberately transient and never enters a project or the LAN guide. */
export function Lens({
  engine,
  open,
  close,
  walking,
}: {
  engine: RefObject<Viewport | undefined | null>
  open: boolean
  close: () => void
  walking: boolean
}) {
  const file = useRef<HTMLInputElement>(null)
  const [url, setUrl] = useState('')
  const [split, setSplit] = useState(50)
  const [angle, setAngle] = useState(walking ? 67 : 41)
  const [error, setError] = useState(false)
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )
  useEffect(() => {
    if (open && engine.current) setAngle(engine.current.camera.fov)
  }, [walking, open, engine])
  function adjust(fov: number, pitch?: number, span?: number) {
    const scene = engine.current!
    scene.camera.fov = fov
    if (pitch !== undefined) scene.pitch = pitch
    if (span !== undefined) scene.span = span
    setAngle(fov)
    scene.refresh()
  }
  return (
    <>
      {url && (
        <div className="compare">
          <img
            alt="本机实机截图"
            onError={() => {
              setUrl('')
              setError(true)
            }}
            src={url}
            style={{ clipPath: 'inset(0 ' + (100 - split) + '% 0 0)' }}
          />
          <div className="curtain" style={{ left: split + '%' }} />
          <div className="compareSlider glass">
            实机
            <input
              aria-label="实机对照分隔线"
              type="range"
              min={0}
              max={100}
              value={split}
              onChange={(e) => setSplit(+e.target.value)}
            />
            规划
            <button aria-label="结束对照" onClick={() => setUrl('')}>
              <X size={17} />
            </button>
          </div>
        </div>
      )}
      {open && (
        <div className="pop lens">
          <div className="between">
            <h3>镜头与实机对照</h3>
            <button aria-label="收起镜头" onClick={close}>
              <X size={17} />
            </button>
          </div>
          <label className="field">
            垂直视场角 {angle}°
            <input type="range" min={28} max={82} value={angle} onChange={(e) => adjust(+e.target.value)} />
          </label>
          {walking ? (
            <button className="btn wide" onClick={() => adjust(67)}>
              恢复漫游视角
            </button>
          ) : (
            <div className="between">
              {engine.current?.params.s.initial && (
                <button className="btn" onClick={() => adjust(47, 0.49, 17.5)}>
                  场地
                </button>
              )}
              <button className="btn" onClick={() => adjust(53, 0.29, 15)}>
                街景
              </button>
              <button className="btn" onClick={() => adjust(41, 0.515, 21)}>
                标准
              </button>
              <button className="btn" onClick={() => adjust(35, 1.1, 32)}>
                鸟瞰
              </button>
            </div>
          )}
          <input
            type="file"
            hidden
            aria-label="实机画面"
            ref={file}
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) {
                setError(true)
                return
              }
              setError(false)
              setUrl(URL.createObjectURL(f))
              setSplit(50)
              close()
            }}
          />
          <button className="btn wide" onClick={() => file.current?.click()}>
            <ImagePlus size={16} />
            {url ? '更换实机截图' : '导入实机截图'}
          </button>
          <small>
            {error
              ? '无法打开图片，请使用 PNG、JPG 或 WebP。'
              : '拖动分隔滑块，对比同一角度的建筑与光照。图片仅临时显示，不会保存或分享。'}
          </small>
        </div>
      )}
    </>
  )
}
