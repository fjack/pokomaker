import React, { useEffect, useLayoutEffect, useRef, useState, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import { Lens } from './Lens'
import { loadBeaconSite } from './loadBeaconSite'
import { onSite, siteWork, siteKey, siteInks, workLabels, workKinds } from './beaconSite'
import { SitePanel } from './SitePanel'
import { TerrainPicker } from './TerrainPicker'
import {
  Camera,
  Printer,
  Box,
  Boxes,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Check,
  ClipboardList,
  Copy,
  Download,
  FilePlus2,
  FolderOpen,
  Footprints,
  Grid2X2,
  Grid3X3,
  Heart,
  ImagePlus,
  Layers3,
  Map as MapIcon,
  MapPin,
  Maximize2,
  Minus,
  Moon,
  MousePointer2,
  Move,
  PackageOpen,
  Paintbrush,
  PanelLeftOpen,
  Plus,
  QrCode,
  Redo2,
  RotateCw,
  Ruler,
  Search,
  SquareDashed,
  Sun,
  Sunset,
  Undo2,
  Upload,
  X,
  Scan,
  Mountain,
  CheckCircle2,
  FlipHorizontal2,
  Eraser,
  Navigation,
  ArrowLeft,
  LayoutTemplate,
} from 'lucide-react'
import QR from 'qrcode'
import { catalog, list, cats, size, paints } from './catalog'
import { preview } from './art'
import { Viewport, drawMap, type Mode, type Hit } from './scene'
import {
  get,
  inBounds,
  overlap,
  pos,
  nameOf,
  maps,
  names,
  space,
  create,
  createGiftHouse,
  createBeacon,
  uid,
  visible,
  switchBaseline,
  stamp,
  templates,
  transform,
  type Project,
  type Space,
  type Stage,
  type Block,
  type Pt,
  type Zone,
} from './world'
import { book, save, delta, type Guide } from './book'
import { Handbook, Mobile, PrintHandbook } from './Guide'
import { checkProject, load, local, persist } from './store'
import './style.css'
import { Workbench, type Tab } from './design/Workbench'
import { mid } from './design/Map'
import { useLandscape } from './landscape/source'
import { estimate } from './landscape/layout'
import { footprint as siteFootprint } from './design/siting'
import { candidates } from './landscape/objects'
import { checkDesign, flagObjects, footprint, objectKey, protectedAt, type Library } from './design/data'

const tools = [
  ['选择', MousePointer2],
  ['放置', Box],
  ['涂刷', Paintbrush],
  ['擦除', Eraser],
  ['框选', SquareDashed],
  ['地形', Mountain],
  ['测距', Ruler],
  ['蓝图', LayoutTemplate],
] as const
const modes = [
  ['俯视图', Grid2X2],
  ['3D 建造', Box],
  ['漫游', Footprints],
] as const
type Tool = (typeof tools)[number][0]
type Dialog =
  | ''
  | '地图'
  | '初始地图'
  | '方案'
  | '校准'
  | '蓝图'
  | '施工手册'
  | '分享'
  | '帮助'
  | '保存蓝图'
  | '规划助手'
  | '填挖图'
const tips: Record<Tool, string> = {
  选择: '点选物件或地块',
  放置: '单击放置 · R 旋转',
  涂刷: '拖动连续铺设',
  擦除: '单击移除物件或恢复地面',
  框选: '拖动框选区域',
  地形: '单击改造地形',
  测距: '依次点击起点和终点',
  蓝图: '单击放置蓝图',
}
function Icon({
  title,
  children,
  active,
  click,
  disabled,
}: {
  title: string
  children: React.ReactNode
  active?: boolean
  click: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      className={'icon ' + (active ? 'active' : '')}
      onClick={click}
      disabled={disabled}
    >
      {children}
    </button>
  )
}
const IconSet = React.createContext(new Set<number>())
function Thumb({ id }: { id: number }) {
  const el = useRef<HTMLImageElement>(null)
  const localIcon = React.useContext(IconSet).has(id)
  useEffect(() => {
    const o = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && el.current) {
        el.current.onerror = () => {
          if (el.current) {
            el.current.onerror = null
            el.current.src = preview(id)!
          }
        }
        el.current.src = localIcon ? '/api/design/icon/' + id : preview(id)!
        o.disconnect()
      }
    })
    if (el.current) o.observe(el.current)
    return () => o.disconnect()
  }, [id, localIcon])
  return <img ref={el} draggable={false} alt="" />
}
const mapLink = (i: number) =>
  i === 6
    ? 'https://gamewith.jp/pocoapokemon/545334'
    : 'https://www.serebii.net/pokemonpokopia/locations/' + maps[i].slug + '.shtml'
function TileMap({ map }: { map: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    drawMap(
      ref.current!,
      {
        s: create(map).spaces.world,
        map,
        mode: '俯视图',
        blank: false,
        stage: '初始',
        grid: false,
        roof: true,
        cut: 128,
        day: 0,
      },
      true,
    )
  }, [map])
  return <canvas ref={ref} />
}
const requested = new URL(location.href)
const requestSite = requested.searchParams.get('example') === 'beacon-site'
const requestWorks = requestSite && requested.searchParams.get('view') === 'works'
const requestGrade = requestSite && requested.searchParams.get('view') === 'grade'
function initialProject(projects: Project[]) {
  const url = new URL(location.href)
  const example = url.searchParams.get('example')
  if (requestSite) {
    url.searchParams.delete('example')
    url.searchParams.delete('view')
    history.replaceState(null, '', url)
    return projects.find((p) => p.key === siteKey)!
  }
  if (example === 'gift' || example === 'beacon') {
    url.searchParams.delete('example')
    history.replaceState(null, '', url)
    const key = example === 'beacon' ? 'beacon-restaurant' : 'gift-house'
    return (
      projects.find((p) => p.key === key) ?? {
        ...(example === 'beacon' ? createBeacon() : createGiftHouse()),
        key,
      }
    )
  }
  return projects.find((p) => p.key === localStorage.lastProject) || projects[0] || create(0, true)
}
function App({ initial }: { initial: Project[] }) {
  const [all, setAll] = useState(initial),
    [p, setP] = useState(() => initialProject(initial))
  const [room, setRoom] = useState('world'),
    inside = room !== 'world' && !!p.spaces[room],
    s = p.spaces[room] || p.spaces.world,
    map = inside ? -1 : p.map,
    vertical = s.initial ? 'Z' : 'Y'
  const source = useLandscape(s, map, p.key)
  const [grading, setGrading] = useState(requestGrade)
  const [pickedSite, setPickedSite] = useState<Pt>()
  const [loadingSite, setLoadingSite] = useState(false)
  const [clearing, setClearing] = useState(false),
    [compare, setCompare] = useState(false)
  const [stage, changeStage] = useState<Stage>('规划'),
    [mode, setMode] = useState<Mode>('3D 建造'),
    [tool, setTool] = useState<Tool>('选择'),
    [id, setID] = useState(1002),
    [cat, setCat] = useState('全部')
  const [grid, setGrid] = useState(true),
    [cut, setCut] = useState(128),
    [roof, setRoof] = useState(true),
    [day, setDay] = useState(0),
    [rotation, setRotation] = useState(0),
    [mirror, setMirror] = useState(false),
    [tint, setTint] = useState('')
  function setStage(value: Stage) {
    setGrading(false)
    setClearing(false)
    setCompare(false)
    changeStage(value)
  }
  const [library, setLibrary] = useState<Library>({ icons: [], models: [] })
  const [tab, setTab] = useState<Tab>('智能选址')
  const icons = useMemo(() => new Set(library.icons), [library])
  const protectedCells = useMemo(() => protectedAt(s), [s])
  useEffect(() => {
    local('design/library')
      .then((v) => {
        if (Array.isArray(v.icons) && Array.isArray(v.models)) setLibrary(v)
      })
      .catch(() => {})
  }, [])
  const [drawer, setDrawer] = useState<Dialog>(requestWorks ? '填挖图' : ''),
    [panel, setPanel] = useState(() => window.innerWidth > 760),
    [menu, setMenu] = useState(''),
    [q, setQ] = useState(''),
    [fav, setFav] = useState<number[]>(() => JSON.parse(localStorage.fav || '[]')),
    [onlyFav, setOnlyFav] = useState(false)
  const [message, setMessage] = useState(''),
    [selected, setSelected] = useState<Hit>(),
    [outline, setOutline] = useState<Zone>(),
    [region, setRegion] = useState<{ items: Block[]; w: number; d: number; move?: boolean }>(),
    [start, setStart] = useState<Pt>(),
    [blue, setBlue] = useState(0)
  const [terrain, setTerrain] = useState('抬高'),
    [radius, setRadius] = useState(1),
    [level, setLevel] = useState(s.initial?.datum ?? 0),
    [snap, setSnap] = useState(true),
    [zoneName, setZoneName] = useState('住宅区')
  const [saved, setSaved] = useState('保存中'),
    [sharing, setSharing] = useState(''),
    [qr, setQR] = useState(''),
    [mark, setMark] = useState<Pt[]>([]),
    [real, setReal] = useState(16),
    [calibrating, setCalibrating] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null),
    top = useRef<HTMLCanvasElement>(null),
    mini = useRef<HTMLCanvasElement>(null),
    engine = useRef<Viewport>(null),
    file = useRef<HTMLInputElement>(null),
    pic = useRef<HTMLInputElement>(null),
    miniPin = useRef<HTMLDivElement>(null),
    coords = useRef<HTMLDivElement>(null)
  const undo = useRef<Project[]>([]),
    redo = useRef<Project[]>([]),
    lastKey = useRef(''),
    state = useRef(p),
    timeout = useRef(0),
    rev = useRef(0),
    remote = useRef(false)
  const item = catalog[id],
    tmp = templates[blue]
  const guide: Guide = useMemo(
    () => ({ ...book(p), name: p.name, map: names[p.map], key: p.key, stock: p.stock, done: p.done }),
    [p],
  )
  function note(msg: string) {
    setMessage(msg)
    clearTimeout(timeout.current)
    timeout.current = window.setTimeout(() => setMessage(''), 3300)
  }
  function update(next: Project) {
    state.current = next
    setP(next)
  }
  function edit(fn: (a: Space, n: Project) => void, record = true) {
    const prev = state.current,
      n = structuredClone(prev),
      a = n.spaces[room] || n.spaces.world
    fn(a, n)
    if (record) {
      undo.current = [...undo.current.slice(-39), prev]
      redo.current = []
    }
    update(n)
  }
  function clear() {
    setSelected(undefined)
    setOutline(undefined)
    setStart(undefined)
    setRegion(undefined)
    engine.current?.cursor()
  }
  function choose(t: Tool) {
    clear()
    setMenu('')
    setMirror(false)
    setTool(t)
    if (t === '蓝图') setDrawer('蓝图')
    if (t === '框选' || t === '测距') setMode('俯视图')
    if (t !== '选择') {
      setCompare(false)
      setGrading(false)
    }
    if (stage === '初始' && t !== '选择' && t !== '测距') setStage('规划')
    if (t === '地形' && terrain.startsWith('实测') && !base) setTerrain('抬高')
  }
  function dialog(d: Dialog) {
    setDrawer(d)
    setMenu('')
  }
  function assistant(name: Tab = inside ? '入住检查' : '智能选址') {
    setMessage('')
    engine.current?.keys.clear()
    setTab(name)
    dialog('规划助手')
  }
  function travel(back = true) {
    const [a, b] = back ? [undo, redo] : [redo, undo]
    const prev = a.current.pop()
    if (prev) {
      b.current.push(state.current)
      update({ ...prev, stock: p.stock, done: p.done, name: p.name })
      if (!prev.spaces[room]) setRoom('world')
      clear()
    }
  }
  function openProject(next: Project) {
    setAll((a) =>
      [...a.filter((o) => o.key !== p.key && o.key !== next.key), p, next].filter(
        (v, i, a) => a.findLastIndex((t) => t.key === v.key) === i,
      ),
    )
    if (sharing) stopSharing()
    setRoom('world')
    undo.current = []
    redo.current = []
    update(next)
    if (next.spaces.world.initial || s.initial) setLevel(next.spaces.world.initial?.datum ?? 0)
    setStage('规划')
    setCut(128)
    setDay(0)
    setRoof(true)
    dialog('')
    choose('选择')
    const three = !!engine.current?.renderer && (next.demo || !!next.spaces.world.initial)
    setMode(three ? '3D 建造' : '俯视图')
    if (!three) requestAnimationFrame(() => engine.current?.reset(undefined, true))
  }
  async function newBeaconSite() {
    setLoadingSite(true)
    try {
      const built = await loadBeaconSite()
      openProject(built)
    } catch (e) {
      note(e instanceof Error ? e.message : '请检查两份暗沉沉海边初始地图')
    } finally {
      setLoadingSite(false)
    }
  }
  function seeWorks(point?: Pt) {
    setPickedSite(point)
    dialog('填挖图')
  }
  function previewWorks(pt?: Pt) {
    dialog('')
    choose('选择')
    setStage('规划')
    setMode('3D 建造')
    setCut(128)
    setGrading(true)
    requestAnimationFrame(() => {
      if (pt) engine.current?.focusWork(pt)
      else engine.current?.reset()
    })
  }
  function switchMap(i: number) {
    openProject(i === p.map ? p : all.find((x) => x.map === i && !x.blank) || create(i))
  }
  function openTerrain(project: Project) {
    openProject(project)
    setStage('初始')
    note('已新建独立方案。按 F 回到中心参考点，选择「建设完成」开始规划。')
  }
  function view(m: Mode) {
    if (!engine.current?.renderer && m !== '俯视图') return note('浏览器未提供 WebGL 2，请开启硬件加速后重试')
    setMode(m)
    setGrading(false)
    setCompare(false)
    clear()
    setMenu('')
    if (m === '漫游') {
      setTool('选择')
      setCut(128)
    }
  }
  function goRoom(k: string) {
    setRoom(k)
    setStage('规划')
    setMode('3D 建造')
    setCut(128)
    choose('选择')
    setQ('')
    setOnlyFav(false)
    setCat(k === 'world' ? '全部' : '家具')
  }
  useLayoutEffect(() => {
    const e = (engine.current = new Viewport(canvas.current!, top.current!))
    const observer = new ResizeObserver(() => e.resize())
    observer.observe(canvas.current!)
    if (!e.renderer) {
      setMode('俯视图')
      setGrading(false)
      if (requestGrade) dialog('填挖图')
      note('当前浏览器未提供 WebGL 2，已启用平面编辑')
    }
    return () => {
      e.dispose()
      observer.disconnect()
    }
  }, [])
  useLayoutEffect(() => {
    const e = engine.current!,
      key = p.key + room
    e.onChange = () => {
      const x = Math.floor(e.target.x),
        z = Math.floor(e.target.z)
      if (miniPin.current) {
        miniPin.current.style.left = (x / s.width) * 100 + '%'
        miniPin.current.style.top = (z / s.depth) * 100 + '%'
        miniPin.current.style.transform =
          'translate(-50%,-50%) rotate(' + (e.isFlat ? 0 : -(e.walking ? e.yaw : e.angle)) + 'rad)'
      }
      if (coords.current) {
        const h = e.cell(x, z).h
        coords.current.textContent = coordinates(
          x,
          z,
          e.isFlat ? h : e.scenery.height(x, z, Math.min(h, cut)),
        )
      }
    }
    e.set(
      {
        s,
        map,
        blank: !!p.blank,
        stage,
        mode,
        grid,
        cut,
        roof,
        day,
        source,
        library,
        clearing,
        grading,
        compare: compare && mode === '3D 建造',
      },
      key !== lastKey.current,
    )
    lastKey.current = key
    if (mini.current) drawMap(mini.current, e.params, true)
  }, [p.key, room, s, stage, mode, grid, cut, roof, day, source, library, clearing, grading, compare])
  useEffect(() => {
    localStorage.lastProject = p.key
    let alive = true
    setSaved('保存中')
    persist(p)
      .then(() => {
        if (alive) setSaved('已保存')
      })
      .catch(() => {
        if (alive) setSaved('请导出备份')
      })
    return () => {
      alive = false
    }
  }, [p])
  useEffect(() => {
    localStorage.fav = JSON.stringify(fav)
  }, [fav])
  useEffect(() => {
    if (sharing) QR.toDataURL(sharing, { width: 256, margin: 2, color: { dark: '#16483d' } }).then(setQR)
  }, [sharing])
  useEffect(() => {
    if (!sharing) return
    if (remote.current) {
      remote.current = false
      return
    }
    const t = setTimeout(
      () =>
        local('push', { ...guide, _revision: rev.current })
          .then((r) => {
            rev.current = r.revision
            if (r.done && r.key === p.key && JSON.stringify(r.done) !== JSON.stringify(state.current.done)) {
              remote.current = true
              update({ ...state.current, done: r.done })
            }
          })
          .catch(() => note('同步失败')),
      300,
    )
    return () => clearTimeout(t)
  }, [guide, sharing])
  useEffect(() => {
    if (!sharing) return
    const t = setInterval(async () => {
      try {
        const r = await local('state')
        if (r.url !== sharing) return setSharing('')
        if (r.revision > rev.current && r.key === state.current.key) {
          rev.current = r.revision
          remote.current = true
          update({ ...state.current, done: r.done })
        }
      } catch {
        note('本地分享已断开')
      }
    }, 1800)
    return () => clearInterval(t)
  }, [sharing])
  useEffect(() => {
    local('state')
      .then((r) => {
        if (r.key === p.key && r.url) {
          rev.current = r.revision
          update({ ...state.current, done: r.done })
          setSharing(r.url)
        }
      })
      .catch(() => {})
  }, [])
  async function startSharing() {
    try {
      const r = await local('start', guide)
      rev.current = r.revision
      setSharing(r.url)
    } catch (e) {
      note(String(e))
    }
  }
  async function stopSharing() {
    try {
      await local('stop', {})
      setSharing('')
      setQR('')
    } catch {
      note('无法联系本地服务，请检查服务状态')
    }
  }
  const base = stage === '现状'
  const cell = (x: number, z: number) => get(s, map, x, z, stage, p.blank)
  // Imported projects expose an east/south/up coordinate system.
  function coordinates(x: number, z: number, height: number, object = false) {
    if (!s.initial) return `X ${x}　Z ${z}　Y ${height}`
    return `X ${x}　Y ${z}　Z ${!object && cell(x, z).missing ? '—' : height}`
  }
  function changeLayer(fn: (l: Space['plan']) => void) {
    edit((a) => (base ? switchBaseline(a, fn) : fn(a.plan)))
  }
  function planItem(h: Hit): Block {
    return { x: h.x, z: h.z, y: snap ? h.y : level, id, r: rotation, ...(tint ? { tint } : {}) }
  }
  function valid(b: Block, skip?: Block[]) {
    const [w, , d] = size(b.id, b.r)
    if (!inBounds(s, b.x, b.z) || !inBounds(s, b.x + w - 1, b.z + d - 1)) return '超出地图边界'
    if (s.initial || protectedCells.size)
      for (let x = b.x; x < b.x + w; x++)
        for (let z = b.z; z < b.z + d; z++) {
          if (!base && protectedCells.has(pos(x, z))) return '这里有保留物件，请先在规划助手中解除标记'
          if (cell(x, z).missing) return '缺少初始高程，请先在现状中实测'
        }
    if (b.y > 127 || b.y < -127) return '超出规划高度'
    if (catalog[b.id].cat === '壁纸' && !inside) return '壁纸请放在套组的独立室内'
    if (catalog[b.id].kit && inside) return '套组只能放在室外'
    if (!base && cell(b.x, b.z).id === -11) return '参考边缘，请先校准现状'
    if (visible(s, stage).some((v) => !skip?.includes(v) && overlap(b, v)))
      return '这里已被占用，试试其他位置或高度'
    return ''
  }
  function areaEnd(a: Pt, b: Pt) {
    return {
      x: Math.min(a.x, b.x),
      z: Math.min(a.z, b.z),
      w: Math.abs(a.x - b.x) + 1,
      d: Math.abs(a.z - b.z) + 1,
      name: '',
    }
  }
  function click(h: Hit, erase = false) {
    const { x, z, b } = h,
      e = engine.current!
    if (calibrating) {
      setMark((old) => (old.length === 1 ? [...old, h] : [h]))
      if (mark.length === 1) {
        setCalibrating(false)
        dialog('校准')
      }
      return
    }
    if (compare) return
    if (grading) return onSite(s, x, z) ? seeWorks({ x, z }) : note('这格在规划范围外，保留初始地形')
    if (!erase && tool === '选择') {
      setSelected(h)
      setMenu('')
      return
    }
    if (tool === '测距') {
      if (start) {
        const a = areaEnd(start, h)
        setOutline({ ...a, name: '测距' })
        setStart(undefined)
      } else {
        setOutline(undefined)
        setStart(h)
      }
      return
    }
    if (stage === '初始') return note('初始地形只读，请切换到规划')
    if (!base && protectedCells.has(pos(x, z)) && !b) return note('这里有保留物件，请先在规划助手中解除标记')
    if (erase || tool === '擦除') {
      if (h.original) {
        if (base) return note('原始物件请在规划层标记拆除')
        edit((a) => flagObjects(a, [h.original!], '拆除'))
        return
      }
      if (
        b?.uid &&
        Object.keys(p.spaces).some((k) => k.startsWith(b.uid! + ':')) &&
        !confirm('移除此套组也会移除关联的室内方案，可以撤销。')
      )
        return
      if (b?.uid) {
        edit((a, n) => {
          a.plan.items = a.plan.items.filter((v) => v.uid !== b.uid)
          if (base) a.base.items = a.base.items.filter((v) => v.uid !== b.uid)
          for (const k of Object.keys(n.spaces)) if (k.startsWith(b.uid! + ':')) delete n.spaces[k]
        })
      } else
        changeLayer((l) => {
          if (b) l.items.splice(visible(s, stage).indexOf(b), 1)
          else delete l.ground[pos(x, z)]
        })
      return
    }
    if (tool === '蓝图') {
      const w = rotation % 2 ? tmp.d : tmp.w,
        d = rotation % 2 ? tmp.w : tmp.d
      if (!inBounds(s, x + w - 1, z + d - 1)) return note('地块太小，向地图中心移动')
      if (cell(x, z).h + siteFootprint(blue, rotation, mirror).max > 128)
        return note('蓝图顶部超出规划高度，请换一处较低的地块')
      for (let i = x; i < x + w; i++)
        for (let j = z; j < z + d; j++) {
          if (protectedCells.has(pos(i, j))) return note('蓝图区域有保留物件')
          const ground = cell(i, j)
          if (ground.sourceName === '熔岩') return note('蓝图区域含熔岩，请先核实地形')
          if (ground.id === -11 || ground.missing) return note('蓝图触及参考边界或缺失区域，请先实测校准')
        }
      if (
        s.plan.items.some((o) => {
          const [a, , c] = size(o.id, o.r)
          return o.x < x + w && o.x + a > x && o.z < z + d && o.z + c > z
        })
      )
        return note('蓝图区域已有物件，请换一块空地')
      edit((a) => stamp(a, blue, x, z, rotation, mirror, cell(x, z).h))
      choose('选择')
      setMode('3D 建造')
      requestAnimationFrame(() =>
        e.reset({ x: x + Math.floor(w / 2), z: z + Math.floor(d / 2) }, false, rotation),
      )
      note('已放置 ' + tmp.name)
      return
    }
    if (tool === '地形') {
      if (s.initial && cut < 128 && cell(x, z).h > cut)
        return note('地形工具编辑地表。请恢复显示全部，或在分层剖面编辑当前层。')
      if (cell(x, z).missing && !terrain.startsWith('实测')) return note('缺少初始高程，请先在现状中实测')
      if (terrain.startsWith('实测') && !base) return note('请切换到当前现状录入实测值')
      const r = (radius - 1) / 2
      changeLayer((l) => {
        for (let j = z - r; j <= z + r; j++)
          for (let i = x - r; i <= x + r; i++) {
            if (!inBounds(s, i, j) || (!base && (cell(i, j).id === -11 || protectedCells.has(pos(i, j)))))
              continue
            const old = cell(i, j),
              ground = old.id > 0 ? old.id : 1002
            if ((s.initial && old.h > cut) || (old.missing && !terrain.startsWith('实测'))) continue
            const y =
              terrain === '抬高'
                ? old.h + 1
                : terrain === '挖低'
                  ? old.h - 1
                  : terrain === '平整' || terrain.startsWith('实测')
                    ? level
                    : old.h
            l.ground[pos(i, j)] = {
              ...(['抬高', '挖低', '平整'].includes(terrain) && old.id > 0 && old.sourceName
                ? { sourceName: old.sourceName }
                : {}),
              id: terrain.endsWith('水面') ? 0 : terrain === '铺面' || terrain === '实测' ? id : ground,
              h: Math.max(-127, Math.min(127, y)),
              check: base && terrain.startsWith('实测'),
            }
          }
      })
      return
    }
    if (region) {
      const { items, w, d, move } = region
      const lowest = Math.min(...items.map((v) => v.y))
      const result = transform(items, w, d, rotation, mirror).map((v) => ({
        ...v,
        x: x + v.x,
        z: z + v.z,
        y: v.y - lowest + (snap ? h.y : level),
      }))
      const removed =
        move && outline
          ? visible(s, stage).filter((v) =>
              items.some(
                (b) => b.x + outline.x === v.x && b.z + outline.z === v.z && v.y === b.y && v.id === b.id,
              ),
            )
          : []
      const reason = result.map((v) => valid(v, removed)).find(Boolean)
      if (reason) return note(reason)
      const old = visible(s, stage)
      changeLayer((l) => {
        l.items = l.items.filter((_, i) => !removed.includes(old[i]))
        l.items.push(...result)
      })
      choose('选择')
      return
    }
    const block = planItem(h),
      reason = valid(block)
    if (reason) return note(reason)
    if (item.rooms) block.uid = uid()
    changeLayer((l) => l.items.push(block))
  }
  function within(b: Block, q: Zone) {
    const [w, , d] = size(b.id, b.r)
    return b.x >= q.x && b.z >= q.z && b.x + w <= q.x + q.w && b.z + d <= q.z + q.d
  }
  function duplicate(move = false, single?: Block) {
    const shape = single
      ? {
          x: single.x,
          z: single.z,
          w: size(single.id, single.r)[0],
          d: size(single.id, single.r)[2],
          name: '',
        }
      : outline!
    const group = single
      ? [single]
      : visible(s, stage).filter(
          (b) => within(b, shape) && b.y <= cut && (roof || !['roof', 'ridge'].includes(catalog[b.id].kind)),
        )
    if (!group.length) return note('请先框选物件')
    if (group.some((v) => v.uid) && !move) return note('带独立室内的套组请通过材料库另建')
    setOutline(move ? shape : undefined)
    setRegion({
      items: group.map((v) => ({ ...v, x: v.x - shape.x, z: v.z - shape.z })),
      w: shape.w,
      d: shape.d,
      move,
    })
    setRotation(0)
    setMirror(false)
    setTool('放置')
    setSelected(undefined)
  }
  const drag = useRef<{
    x: number
    y: number
    from?: Hit
    last?: Hit
    dx: number
    dy: number
    moved: boolean
    pan: boolean
    brush: Hit[]
  } | null>(null)
  const frame = useRef(0)
  function locate(e: React.PointerEvent) {
    const r = canvas.current!.getBoundingClientRect()
    return engine.current!.pick(e.clientX - r.left, e.clientY - r.top)
  }
  function down(e: React.PointerEvent<HTMLDivElement>) {
    if (menu) setMenu('')
    if ((e.target as HTMLElement).tagName !== 'CANVAS') return
    cancelAnimationFrame(frame.current)
    e.currentTarget.setPointerCapture(e.pointerId)
    const from = locate(e)
    drag.current = {
      x: e.clientX,
      y: e.clientY,
      from,
      last: from,
      dx: e.clientX,
      dy: e.clientY,
      moved: false,
      pan: e.button !== 0 || e.shiftKey,
      brush: from ? [from] : [],
    }
  }
  function move(e: React.PointerEvent) {
    const v = engine.current!,
      a = drag.current
    if (a) {
      const dx = e.clientX - a.dx,
        dy = e.clientY - a.dy
      if (Math.hypot(e.clientX - a.x, e.clientY - a.y) > 3) a.moved = true
      if (!a.moved) return
      a.dx = e.clientX
      a.dy = e.clientY
      if (!a.pan && a.from && (tool === '框选' || tool === '涂刷')) {
        const h = locate(e)
        if (!h) return
        a.last = h
        const rect = areaEnd(a.from, h)
        if (tool === '涂刷') {
          const before = a.brush.at(-1)!,
            steps = Math.max(Math.abs(before.x - h.x), Math.abs(before.z - h.z))
          for (let i = 1; i <= steps; i++)
            a.brush.push({
              ...h,
              x: Math.round(before.x + ((h.x - before.x) * i) / steps),
              z: Math.round(before.z + ((h.z - before.z) * i) / steps),
            })
        }
        v.cursor({ ...rect, y: h.y }, rect.w, rect.d)
        return
      }
      v.move(dx, dy, a.pan)
      return
    }
    if (mode === '漫游' || (e.target as HTMLElement).tagName !== 'CANVAS') return
    cancelAnimationFrame(frame.current)
    frame.current = requestAnimationFrame(() => {
      const h = locate(e)
      if (!h) return v.cursor()
      if (coords.current) coords.current.textContent = coordinates(h.x, h.z, h.y, !!h.b)
      if (grading && coords.current && onSite(s, h.x, h.z)) {
        const a = siteWork(s, h.x, h.z)
        coords.current.textContent +=
          '　' + workLabels[a.kind] + (a.amount ? ' ' + Math.abs(a.amount) + ' 块' : '')
      }
      if (tool === '地形') {
        const r = (radius - 1) / 2
        v.cursor({ ...h, x: h.x - r, z: h.z - r }, radius, radius)
      } else if (tool === '蓝图' || region) {
        const { w, d } = region || tmp
        v.cursor(h, rotation % 2 ? d : w, rotation % 2 ? w : d)
      } else if (tool === '放置' || tool === '涂刷') {
        const [w, a, d] = size(id, rotation)
        v.cursor({ ...h, y: snap ? h.y : level }, w, d, a, !!valid(planItem(h)))
      } else if (tool === '擦除' || tool === '测距') v.cursor(h)
    })
  }
  function up() {
    const a = drag.current
    drag.current = null
    if (!a || mode === '漫游' || !a.from || a.pan) return
    if (tool === '框选' && a.last) {
      const rect = areaEnd(a.from, a.last)
      setOutline(rect)
      engine.current!.cursor({ ...rect, y: 0 }, rect.w, rect.d)
      return
    }
    if (tool === '涂刷' && stage !== '初始') {
      const group: Block[] = []
      for (const h of a.brush) {
        const b = planItem(h)
        if (!valid(b) && !group.some((v) => overlap(b, v))) group.push(b)
      }
      if (!group.length || item.kit) return note('请选择空地和普通建材涂刷')
      changeLayer((l) => l.items.push(...group))
      return
    }
    if (!a.moved) click(a.from)
  }
  useEffect(() => {
    const e = engine.current!
    const key = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).matches('input,textarea,select')) return
      const k = event.key.toLowerCase()
      if (k === 'escape') {
        if (drawer) dialog('')
        else if (compare) setCompare(false)
        else if (mode === '漫游') view('3D 建造')
        else {
          setCalibrating(false)
          choose('选择')
        }
        return
      }
      if (drawer) return
      if ((event.metaKey || event.ctrlKey) && k === 'z') {
        event.preventDefault()
        travel(!event.shiftKey)
        return
      }
      if (mode === '漫游') {
        e.keys.add(k)
        return
      }
      if (k === 'r') setRotation((rotation + 1) % 4)
      if (k === 'g') setGrid(!grid)
      if (k === 'f') e.reset()
      if (k === 'm') setMirror(!mirror)
      if (/^[1-8]$/.test(k)) choose(tools[+k - 1][0])
    }
    const stop = (ev: KeyboardEvent) => e.keys.delete(ev.key.toLowerCase()),
      blur = () => e.keys.clear()
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', stop)
    window.addEventListener('blur', blur)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', stop)
      window.removeEventListener('blur', blur)
    }
  })
  function toggle(id: string) {
    const n = state.current
    update({ ...n, done: n.done.includes(id) ? n.done.filter((d) => d !== id) : n.done.concat(id) })
  }
  function pick(id: number) {
    setID(id)
    if (window.innerWidth <= 760) setPanel(false)
    setRotation(0)
    setTint('')
    if (tool === '地形' && ['实测', '铺面'].includes(terrain) && catalog[id].cat === '方块') return
    choose(tool === '涂刷' ? '涂刷' : '放置')
  }
  const filtered = list.filter(
    (it) =>
      (!onlyFav || fav.includes(it.id)) &&
      (cat === '全部' || cat === it.cat) &&
      (!q || it.name.includes(q) || String(it.id).includes(q)),
  )
  const photo = s.photo
  const patchImage = (props: Partial<NonNullable<Space['photo']>>) =>
    edit((a) => Object.assign(a.photo!, props), false)
  function loadPhoto(f?: File) {
    if (!f || !['image/png', 'image/jpeg', 'image/webp'].includes(f.type))
      return note('请选择 JPG、PNG 或 WebP 游戏截图')
    const reader = new FileReader()
    reader.onload = () => {
      const image = new Image()
      image.onload = () => {
        edit((a) => {
          a.photo = { url: image.src, scale: a.width / image.width, x: 0, z: 0, alpha: 0.68 }
        })
        view('俯视图')
        setStage('现状')
        requestAnimationFrame(() => engine.current?.reset(undefined, true))
      }
      image.src = String(reader.result)
    }
    reader.readAsDataURL(f)
  }
  function resize(axis: 'width' | 'depth', value: number) {
    const next = { ...s, [axis]: value }
    if (!checkDesign(next)) return note('新范围会截断规划标记，请先调整标记')
    edit((a) => {
      a[axis] = value
    })
  }
  function atFocus() {
    const a = engine.current!.target
    return { x: Math.min(s.width - 1, Math.floor(a.x)), z: Math.min(s.depth - 1, Math.floor(a.z)) }
  }
  const original = selected?.original
  const action = original && s.design?.flags?.find((o) => objectKey(o) === objectKey(original))?.action
  const costs = useMemo(
    () => (outline && s.initial ? estimate(s, map, outline, source?.objects?.all) : null),
    [outline, s, map, source],
  )
  const current = selected?.b,
    sel = current ? catalog[current.id] : null,
    selectedCell = selected && cell(selected.x, selected.z)
  const pop = (key: string) => setMenu(menu === key ? '' : key)
  const mainTitle = inside ? s.label : p.name
  const numeric = (v: number, set: (n: number) => void) => (
    <input
      type="number"
      min="-127"
      max="127"
      value={v}
      onChange={(e) => set(Math.max(-127, Math.min(127, Math.round(+e.target.value))))}
    />
  )
  useEffect(() => {
    const narrow = window.matchMedia('(max-width: 760px)')
    const collapse = () => {
      if (narrow.matches) setPanel(false)
    }
    narrow.addEventListener('change', collapse)
    return () => narrow.removeEventListener('change', collapse)
  }, [])
  const sidebar = panel && mode !== '漫游'
  const sharedPrint = drawer === '施工手册' || drawer === '分享'

  return (
    <IconSet.Provider value={icons}>
      <div className="app">
        <header className="header">
          <button aria-label="pokomaker 使用帮助" className="brand" onClick={() => dialog('帮助')}>
            <img src="/logo.svg" />
            <span className="wordmark">
              <b>poko</b>
              <strong>maker</strong>
            </span>
          </button>
          <span className="sep" />
          <button className="mapSelect" onClick={() => dialog('地图')}>
            <MapPin size={18} />
            {names[p.map]}
            <ChevronDown size={16} />
          </button>
          <button className="terrainLaunch" title="从游戏初始地图新建方案" onClick={() => dialog('初始地图')}>
            <MapIcon size={16} /> 初始地图
          </button>
          <nav className="modes">
            {modes.map(([key, I]) => (
              <button className={mode === key ? 'active' : ''} key={key} onClick={() => view(key)}>
                <I size={17} />
                {key}
              </button>
            ))}
          </nav>
          <div className="tools">
            <Icon title="撤销 ⌘Z" click={() => travel()} disabled={!undo.current.length}>
              <Undo2 />
            </Icon>
            <Icon title="重做 ⇧⌘Z" click={() => travel(false)} disabled={!redo.current.length}>
              <Redo2 />
            </Icon>
            <span className="sep" />
            <Icon title="导入、导出与方案管理" click={() => dialog('方案')}>
              <FolderOpen />
            </Icon>
            <Icon title="手机查看" click={() => dialog('分享')} active={!!sharing}>
              <QrCode />
            </Icon>
            <button className="btn primary" onClick={() => dialog('施工手册')}>
              <ClipboardList size={18} />
              施工手册
            </button>
          </div>
        </header>
        <div className="body">
          {sidebar && (
            <aside className="shelf">
              <div className="shelfHead">
                <div className="between">
                  <h2>
                    <Boxes size={21} />
                    材料库
                  </h2>
                  <div className="row">
                    <Icon title="我的收藏" active={onlyFav} click={() => setOnlyFav(!onlyFav)}>
                      <Heart fill={onlyFav ? 'currentColor' : 'none'} />
                    </Icon>
                    <Icon title="收起材料库" click={() => setPanel(false)}>
                      <ChevronLeft />
                    </Icon>
                  </div>
                </div>
                <label className="search">
                  <Search size={17} />
                  <input placeholder="搜索材料名称或编号" value={q} onChange={(e) => setQ(e.target.value)} />
                  {q && (
                    <button onClick={() => setQ('')}>
                      <X size={14} />
                    </button>
                  )}
                </label>
                <div className="cats">
                  {cats.map((c) => (
                    <button key={c} className={cat === c ? 'chosen' : ''} onClick={() => setCat(c)}>
                      {c}
                    </button>
                  ))}
                </div>
              </div>
              <div className="scroll">
                <div className="materials">
                  {filtered.map((it) => (
                    <button
                      className={'swatch ' + (it.id === id ? 'selected' : '')}
                      key={it.id}
                      title={it.name + (it.proxy ? ' · 单格占位，尺寸待核' : ' · ' + it.size.join('×'))}
                      onClick={() => pick(it.id)}
                    >
                      <Thumb id={it.id} />
                      <span>
                        {it.name}
                        {it.proxy && <sup>估</sup>}
                      </span>
                      {it.id === id && <Check className="tick" size={14} strokeWidth={3} />}
                      {fav.includes(it.id) && <Heart className="star" size={13} fill="currentColor" />}
                    </button>
                  ))}
                </div>
                {!filtered.length && (
                  <div className="empty">
                    <PackageOpen />
                    <p>{onlyFav ? '此分类暂无收藏' : '没找到匹配的材料'}</p>
                    <button
                      className="link"
                      onClick={() => {
                        setOnlyFav(false)
                        setCat('全部')
                        setQ('')
                      }}
                    >
                      显示全部材料
                    </button>
                  </div>
                )}
              </div>
              <div className="inspector">
                <div className="between">
                  <h3>{item.name}</h3>
                  <Icon
                    title="收藏所选材料"
                    active={fav.includes(id)}
                    click={() => setFav(fav.includes(id) ? fav.filter((f) => f !== id) : fav.concat(id))}
                  >
                    <Heart fill={fav.includes(id) ? 'currentColor' : 'none'} />
                  </Icon>
                </div>
                <div className="dimensions">
                  <span>{item.cat}</span>
                  <span>{item.size.join(' × ')}</span>
                  <button className="link" onClick={() => pop('item')}>
                    材料详情 <ChevronRight size={13} />
                  </button>
                </div>
              </div>
            </aside>
          )}
          <main className={'world ' + (mode === '漫游' ? 'walking' : '')}>
            <div
              className="canvas"
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={() => (drag.current = null)}
              onPointerLeave={() => {
                if (!drag.current && !outline) engine.current?.cursor()
              }}
              onContextMenu={(e) => e.preventDefault()}
              onWheel={(ev) => {
                const r = ev.currentTarget.getBoundingClientRect()
                engine.current!.zoom(
                  Math.exp(Math.max(-0.25, Math.min(0.25, ev.deltaY * 0.0015))),
                  ev.clientX - r.left,
                  ev.clientY - r.top,
                )
              }}
            >
              <canvas ref={canvas} />
              <canvas ref={top} />
            </div>
            {mode !== '俯视图' && !compare && (
              <Lens
                key={p.key + room}
                engine={engine}
                open={menu === 'lens'}
                close={() => setMenu('')}
                walking={mode === '漫游'}
              />
            )}
            <div className="projectWrap">
              {!sidebar && mode !== '漫游' && (
                <button className="floatIcon" title="材料库" onClick={() => setPanel(true)}>
                  <PanelLeftOpen size={20} />
                </button>
              )}
              {inside && (
                <button className="floatIcon" title="回到城镇" onClick={() => goRoom('world')}>
                  <ArrowLeft size={20} />
                </button>
              )}
              <div className="project glass">
                <button onClick={() => dialog('方案')}>
                  <span>{mainTitle}</span>
                  <ChevronDown size={15} />
                </button>
                <small className={saved === '请导出备份' ? 'error' : ''}>
                  <CheckCircle2 size={14} />
                  {saved}
                </small>
              </div>
              <button className="stage glass" onClick={() => pop('stage')}>
                <Layers3 size={16} />
                {stage === '初始' ? '初始地形' : stage === '现状' ? '当前现状' : '规划中'}
                <ChevronDown size={14} />
              </button>
              <button className="launch" title="规划助手" aria-label="规划助手" onClick={() => assistant()}>
                <LayoutTemplate size={16} />
                <span>规划助手</span>
              </button>
            </div>
            {s.beacon && !menu && !selected && mode === '3D 建造' && stage === '规划' && (
              <div className="scenes glass" aria-label="灯塔餐厅视角">
                {(
                  [
                    ['全景', 128, 8, 7, 10, 35, -0.56, 0.305],
                    ['地基', 0, 8, 7, 0, 21, 0, 1.51],
                    ['餐厅', 2, 8, 7, 1, 19, -0.12, 1.18],
                    ['餐台', 3, 8, 7, 2, 7.5, 0.25, 0.59],
                    ['外梯', 128, 9, -2, 12, 23, 2.7, 0.46],
                    ['灯室', 17, 13, 3, 16, 11.5, 2.87, 1.1],
                  ] as const
                ).map(([name, level, u, v, y, span, angle, pitch]) => (
                  <button
                    key={name}
                    onClick={() => {
                      setCut(level)
                      setRoof(true)
                      requestAnimationFrame(() =>
                        name === '全景'
                          ? engine.current?.reset()
                          : engine.current?.detail(u, v, y, span, angle, pitch),
                      )
                    }}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
            {s.initial && !menu && !selected && mode !== '漫游' && (
              <div className={'scenes glass' + (s.beaconSite ? ' siteViews' : '')} aria-label="初始地图视图">
                {compare ? (
                  <>
                    <b>原貌</b>
                    <input
                      type="range"
                      defaultValue={(engine.current?.split ?? 0.5) * 100}
                      aria-label="建设前后分隔线"
                      onChange={(e) => engine.current!.setSplit(+e.target.value)}
                    />
                    <b>规划</b>
                    <button aria-label="关闭前后对比" onClick={() => setCompare(false)}>
                      <X size={15} />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      aria-pressed={stage === '初始' && !clearing}
                      onClick={() => {
                        choose('选择')
                        setStage('初始')
                      }}
                    >
                      游戏原貌
                    </button>
                    <button
                      aria-pressed={clearing}
                      disabled={!source?.objects}
                      title="预览移走草木和散件，保留基础设施与标记保留的物件"
                      onClick={() => {
                        choose('选择')
                        setStage('初始')
                        setClearing(true)
                      }}
                    >
                      清场预览
                    </button>
                    {s.beaconSite && mode === '3D 建造' && (
                      <button aria-pressed={grading} onClick={() => previewWorks()}>
                        填挖预览
                      </button>
                    )}
                    <button
                      aria-pressed={stage === '规划' && !grading}
                      onClick={() => {
                        choose('选择')
                        setStage('规划')
                        if (s.beaconSite) {
                          setCut(128)
                          setRoof(true)
                        }
                      }}
                    >
                      建设完成
                    </button>
                    {mode === '3D 建造' && (
                      <button
                        className="diff"
                        onClick={() => {
                          choose('选择')
                          setStage('规划')
                          engine.current!.setSplit(50)
                          setCompare(true)
                        }}
                      >
                        前后对比
                      </button>
                    )}
                    {s.beaconSite && (
                      <button className="siteOpen" onClick={() => seeWorks()}>
                        <MapIcon size={14} />
                        填挖图
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
            {grading && !menu && (
              <button className="siteLegend glass" onClick={() => seeWorks()}>
                {workKinds.map((k) => (
                  <span key={k}>
                    <i style={{ background: siteInks[k] }} />
                    {workLabels[k]}
                  </span>
                ))}
                <b>点格查深度</b>
              </button>
            )}
            {menu === 'stage' && (
              <div className="pop stageMenu">
                <h4>视图与编辑对象</h4>
                {s.initial && (
                  <small>
                    {source?.errors.length
                      ? source.errors.join(' · ')
                      : source
                        ? '本机固定片段 · 模型按外观匹配，材质取自图标。清场预览保留基础设施与已标记保留的物件。'
                        : '正在核对本机地图…'}
                  </small>
                )}
                {(['初始', '现状', '规划'] as const).map((k, i) => (
                  <button
                    className="lineBtn"
                    key={k}
                    onClick={() => {
                      setStage(k)
                      choose('选择')
                    }}
                  >
                    {['初始地形 · 只读', '当前现状 · 录入存档', '建设规划 · 编辑方案'][i]}
                    {stage === k && <Check size={16} />}
                  </button>
                ))}
                <button className="lineBtn" onClick={() => dialog('校准')}>
                  <ImagePlus size={16} />
                  地图校准
                </button>
              </div>
            )}
            {menu === 'item' && (
              <div className="pop detail">
                <div className="between">
                  <h3>{item.name}</h3>
                  <Icon title="关闭" click={() => setMenu('')}>
                    <X />
                  </Icon>
                </div>
                <p>
                  {item.id > 0 ? 'No. ' + item.id : '建筑套组'} · 宽{item.size[0]} 高{item.size[1]} 深
                  {item.size[2]}
                </p>
                <p>
                  {item.needs
                    ? Object.entries(item.needs)
                        .map(([key, n]) => key + ' × ' + n)
                        .join(' + ') +
                      ' → ' +
                      item.yield +
                      ' 件'
                    : item.get}
                </p>
                {item.needs && <small>{item.get}</small>}
                {item.kit && <p>{item.kit} · 高度参考</p>}
                {item.paint && (
                  <div className="colors">
                    {paints.map((c) => (
                      <button
                        key={c}
                        aria-label={c || '原色'}
                        style={{ background: c || item.color }}
                        className={tint === c ? 'selected' : ''}
                        onClick={() => {
                          setTint(c)
                          choose('放置')
                        }}
                      />
                    ))}
                  </div>
                )}
                <a
                  className="link"
                  target="_blank"
                  rel="noreferrer"
                  href={
                    id > 0
                      ? 'https://pokopia.xzonn.top/i/' + id
                      : 'https://www.serebii.net/pokemonpokopia/building.shtml'
                  }
                >
                  查看图鉴来源 ↗
                </a>
              </div>
            )}
            <div className="miniWrap">
              <div className="mini glass" title="点击小地图定位">
                <canvas
                  ref={mini}
                  onClick={(ev) => {
                    const r = ev.currentTarget.getBoundingClientRect()
                    engine.current!.reset({
                      x: ((ev.clientX - r.left) * s.width) / r.width,
                      z: ((ev.clientY - r.top) * s.depth) / r.height,
                    })
                  }}
                />
                <div className="pin" ref={miniPin}>
                  <Navigation size={17} fill="white" />
                </div>
                <b>N</b>
                <button
                  title="全图"
                  onClick={() => {
                    view('俯视图')
                    requestAnimationFrame(() => engine.current?.reset(undefined, true))
                  }}
                >
                  <Maximize2 size={15} />
                </button>
              </div>
            </div>
            <div className="sideTools">
              <div className="stack glass">
                <Icon
                  title={['白天', '黄昏', '夜晚'][day] + ' · 切换光照'}
                  click={() => setDay((day + 1) % 3)}
                >
                  {day === 0 ? <Sun className="sun" /> : day === 1 ? <Sunset /> : <Moon />}
                </Icon>
                {mode !== '俯视图' && (
                  <Icon
                    title="镜头与实机对照"
                    active={menu === 'lens'}
                    click={() => {
                      setCompare(false)
                      pop('lens')
                    }}
                  >
                    <Camera />
                  </Icon>
                )}
                <Icon
                  title="剖切与楼层"
                  active={menu === 'layers' || cut < 128 || !roof}
                  click={() => pop('layers')}
                >
                  <Layers3 />
                </Icon>
                <Icon title="网格 G" active={grid} click={() => setGrid(!grid)}>
                  <Grid3X3 />
                </Icon>
              </div>
              <div className="stack glass">
                <Icon title="放大" click={() => engine.current!.zoom(0.8)}>
                  <Plus />
                </Icon>
                <Icon title="缩小" click={() => engine.current!.zoom(1.25)}>
                  <Minus />
                </Icon>
                <Icon title="回到施工原点 F" click={() => engine.current!.reset()}>
                  <Scan />
                </Icon>
              </div>
            </div>
            {menu === 'layers' && (
              <div className="pop layers">
                <div className="between">
                  <h3>楼层剖切</h3>
                  <Icon title="关闭" click={() => pop('layers')}>
                    <X />
                  </Icon>
                </div>
                {s.initial && <small>3D 按顶面 Z 剖切地形。物件按落点高度显示，俯视底图保留地表。</small>}
                <div className="lineBtn">最高显示层 {cut === 128 ? '全部' : vertical + ' ' + cut}</div>
                <input
                  type="range"
                  min={s.initial ? 1 : -5}
                  max={Math.max(s.initial ? 128 : 10, ...s.plan.items.map((b) => b.y + 1))}
                  value={cut}
                  onChange={(e) => setCut(+e.target.value)}
                />
                <div className="between">
                  <button
                    className="btn"
                    onClick={() =>
                      setCut(
                        cut === 128
                          ? Math.max(s.initial?.datum ?? 0, ...s.plan.items.map((b) => b.y)) - 1
                          : Math.max(s.initial ? 1 : -5, cut - 1),
                      )
                    }
                  >
                    下一层
                  </button>
                  <button className="btn" onClick={() => setCut(Math.min(cut + 1, 128))}>
                    上一层
                  </button>
                </div>
                <label className="lineBtn">
                  <input type="checkbox" checked={roof} onChange={() => setRoof(!roof)} />
                  显示屋顶
                </label>
                <button
                  className="link"
                  onClick={() => {
                    setCut(128)
                    setRoof(true)
                  }}
                >
                  显示全部
                </button>
              </div>
            )}
            {selected && !menu && tool === '选择' && (
              <div className="pop selectedCard">
                <div className="between">
                  <h3>
                    {original?.name ||
                      sel?.name ||
                      selected.sourceName ||
                      selectedCell?.sourceName ||
                      nameOf(cell(selected.x, selected.z).id)}
                  </h3>
                  <Icon title="取消选择" click={clear}>
                    <X />
                  </Icon>
                </div>
                <small>
                  {coordinates(
                    original?.x ?? selected.x,
                    original?.z ?? selected.z,
                    current?.y ?? selected.y,
                    !!current || !!original,
                  )}
                  　
                  {original
                    ? '原始物件'
                    : stage !== '初始' && s.base.ground[pos(selected.x, selected.z)]?.check
                      ? '地表已实测'
                      : p.demo && stage !== '初始'
                        ? '示例场地'
                        : selectedCell?.missing
                          ? '无固定地形记录'
                          : selectedCell?.sourceName
                            ? '固定片段 · 待校准'
                            : '参考 · 待校准'}
                </small>
                <p>
                  距{s.label}　{delta(selected.x - s.origin.x, selected.z - s.origin.z)}
                </p>
                {onSite(s, selected.x, selected.z) && (
                  <button className="link" onClick={() => seeWorks(selected)}>
                    查看这格的填挖量
                  </button>
                )}
                {original && (
                  <>
                    <small>
                      占地参考 {footprint(original).w} × {footprint(original).d} · 朝向 {original.r} · 变体{' '}
                      {original.variant}
                    </small>
                    <p>
                      {mode === '俯视图'
                        ? library.models.includes(candidates[original.id])
                          ? '有本机候选模型'
                          : '示意外观'
                        : engine.current?.scenery.loaded(original)
                          ? '本机模型 · 外观匹配'
                          : '示意外观'}{' '}
                      · {action ? '已标记' + action : '未标记'}
                    </p>
                    <div className="row">
                      {(['保留', '拆除', undefined] as const).map((k) => (
                        <button
                          className="btn"
                          key={k ?? '取消'}
                          disabled={action === k}
                          onClick={() => {
                            edit((a) => flagObjects(a, [original], k))
                            if (k === '拆除' && (stage === '规划' || clearing)) clear()
                            note(k ? '已在规划中标记' + k : '已撤销标记')
                          }}
                        >
                          {k ? '标为' + k : '撤销标记'}
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {stage !== '初始' && current && (
                  <div className="row">
                    <Icon title="移动" click={() => duplicate(true, current)}>
                      <Move />
                    </Icon>
                    <Icon title="复制" click={() => duplicate(false, current)}>
                      <Copy />
                    </Icon>
                    <Icon
                      title="旋转物件"
                      click={() => {
                        const b = { ...current, r: (current.r + 1) % 4 },
                          reason = valid(b, [current])
                        if (reason) return note(reason)
                        changeLayer((l) => (l.items[visible(s, stage).indexOf(current)] = b))
                        clear()
                      }}
                    >
                      <RotateCw />
                    </Icon>
                    <Icon
                      title="移除"
                      click={() => {
                        click(selected, true)
                        clear()
                      }}
                    >
                      <Eraser />
                    </Icon>
                    <button
                      className="link"
                      onClick={() => {
                        pick(current.id)
                        setPanel(true)
                      }}
                    >
                      用同款
                    </button>
                  </div>
                )}
                {current?.uid && sel?.rooms && stage === '规划'
                  ? Array.from({ length: sel.rooms }, (_, j) => (
                      <button
                        key={j}
                        className="btn wide soft"
                        onClick={() => {
                          const k = current.uid + ':' + j
                          if (!p.spaces[k])
                            edit((_, n) => {
                              const a = space(10, 8, 5, 4)
                              a.label = sel.name + ' ' + (j + 1) + 'F'
                              n.spaces[k] = a
                            })
                          goRoom(k)
                        }}
                      >
                        布置室内 · {j + 1}F
                      </button>
                    ))
                  : null}
                <button
                  className="lineBtn"
                  onClick={() => {
                    const label = prompt('设置地标名称', s.label)
                    if (label === null) return
                    edit((a) => {
                      a.origin = { x: selected.x, z: selected.z }
                      a.label = label.trim().slice(0, 20) || a.label
                    })
                    clear()
                  }}
                >
                  <MapPin size={15} />
                  设为施工原点
                </button>
              </div>
            )}
            {mode !== '漫游' ? (
              <div className="bottomTools">
                {calibrating ? (
                  <div className="bubble">
                    在截图上选取第 {mark.length + 1} 个实测点{' '}
                    <button onClick={() => setCalibrating(false)}>取消</button>
                  </div>
                ) : (
                  <>
                    {tool === '地形' && (
                      <div className="bubble row">
                        <select
                          value={terrain}
                          onChange={(ev) => {
                            const t = ev.target.value
                            setTerrain(t)
                            if (['实测', '铺面'].includes(t) && item.cat !== '方块') setID(1002)
                            if (t.startsWith('实测')) setStage('现状')
                          }}
                        >
                          {['抬高', '挖低', '平整', '铺面', '水面', '实测', '实测水面'].map((t) => (
                            <option key={t}>{t}</option>
                          ))}
                        </select>
                        <select value={radius} onChange={(e) => setRadius(+e.target.value)}>
                          {[1, 3, 5, 9].map((r) => (
                            <option key={r} value={r}>
                              {r} × {r}
                            </option>
                          ))}
                        </select>
                        {['平整', '实测', '实测水面'].includes(terrain) && (
                          <>
                            {vertical} {numeric(level, setLevel)}
                          </>
                        )}
                        {['实测', '铺面'].includes(terrain) && item.name}
                      </div>
                    )}
                    {['涂刷', '放置', '蓝图'].includes(tool) && (
                      <div className="bubble row">
                        <b>
                          {tool === '蓝图'
                            ? tmp.name
                            : region
                              ? (region.move ? '移动' : '复制') + ' ' + region.items.length + ' 件'
                              : item.name}
                        </b>
                        <Icon title="旋转 R" click={() => setRotation((rotation + 1) % 4)}>
                          <RotateCw />
                        </Icon>
                        {'南西北东'[rotation]}
                        {region || tool === '蓝图' ? (
                          <Icon title="镜像 M" active={mirror} click={() => setMirror(!mirror)}>
                            <FlipHorizontal2 />
                          </Icon>
                        ) : null}
                        {tool !== '蓝图' && (
                          <>
                            <button
                              className="link"
                              onClick={() => {
                                setSnap(!snap)
                                if (snap) setLevel(cut < 128 ? cut : (s.initial?.datum ?? 0))
                              }}
                            >
                              {snap ? '表面吸附' : '固定 ' + vertical}
                            </button>
                            {!snap && numeric(level, setLevel)}
                          </>
                        )}
                        <Icon title="退出" click={() => choose('选择')}>
                          <X />
                        </Icon>
                      </div>
                    )}
                    {tool === '测距' && (
                      <div className="bubble">
                        {outline
                          ? '横向 ' +
                            (outline.w - 1) +
                            ' 格 · 纵向 ' +
                            (outline.d - 1) +
                            ' 格 · 直线 ' +
                            Math.hypot(outline.w - 1, outline.d - 1).toFixed(1) +
                            ' 格'
                          : start
                            ? '点击终点'
                            : '点击起点'}
                      </div>
                    )}
                    {tool === '框选' && costs && (
                      <div className="bubble areaCosts">
                        <span>
                          原始落点 {costs.count ?? '—'} · 标拆 {costs.remove} · 保留 {costs.keep}
                        </span>
                        <span>
                          预计挖 {costs.dig} 格 · 填 {costs.fill} 格 · 新增 {costs.items} 件
                          {costs.voxels ? ' · 分层编辑 ' + costs.voxels + ' 格' : ''}
                          {costs.unknown ? ' · 待测 ' + costs.unknown + ' 格' : ''}
                        </span>
                        <button className="link" onClick={() => assistant('原始物件')}>
                          核对与标记
                        </button>
                        {costs.bill.length > 0 && (
                          <details>
                            <summary>预计用料</summary>
                            <div>
                              {costs.bill.map((b) => (
                                <span key={b.id}>
                                  {nameOf(b.id)} × {b.count}
                                </span>
                              ))}
                              <small>按落点统计，含预计填方，未扣库存。</small>
                            </div>
                          </details>
                        )}
                      </div>
                    )}
                    {tool === '框选' && (
                      <div className="bubble row">
                        {outline ? (
                          <>
                            <b>
                              {outline.w} × {outline.d}
                            </b>
                            <button className="link" onClick={() => assistant(inside ? '风格' : '栖息地')}>
                              规划此区
                            </button>
                            <button className="link" onClick={() => duplicate()}>
                              复制
                            </button>
                            <input
                              className="zoneName"
                              value={zoneName}
                              onChange={(e) => setZoneName(e.target.value)}
                              placeholder="区域名称"
                            />
                            <button
                              className="link"
                              onClick={() => {
                                edit((a) => a.zones.push({ ...outline, name: zoneName || '区域' }))
                                clear()
                              }}
                            >
                              标注
                            </button>
                            <button
                              className="link"
                              onClick={() => {
                                edit((a) => {
                                  a.zones = a.zones.filter((z) => !inZone(z, outline))
                                })
                                clear()
                              }}
                            >
                              清除标注
                            </button>
                          </>
                        ) : (
                          '拖动框选物件或标注区域'
                        )}
                      </div>
                    )}
                    <div className="palette glass">
                      {tools.map(([t, I], i) => (
                        <button
                          key={t}
                          title={tips[t] + ' (' + (i + 1) + ')'}
                          className={tool === t ? 'active' : ''}
                          onClick={() => choose(t)}
                        >
                          <I size={21} />
                          <span>{t}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div className="bottomTools">
                <div className="bubble row">
                  W A S D 行走　·　拖动环视
                  <button className="link" onClick={() => view('3D 建造')}>
                    退出漫游 Esc
                  </button>
                </div>
              </div>
            )}
            <div className="coords">
              <div ref={coords} />
              <small>
                {inside
                  ? '室内尺寸待校准'
                  : p.demo && stage !== '初始'
                    ? '示例场地'
                    : stage === '现状'
                      ? '正在记录现状'
                      : s.initial
                        ? !source
                          ? '核对本机地图…'
                          : (source.volume
                              ? source.volume.solid
                                ? '分层 · 去流体'
                                : '分层地形'
                              : '仅地表') +
                            (source.objects ? ' · ' + source.objects.all.length + ' 个落点' : ' · 无物件表')
                        : '参考地形'}
              </small>
              {s.beaconSite && <small>斜纹为缺测区 · 原址按视频推算</small>}
            </div>
            <button title="使用帮助" className="help glass" onClick={() => dialog('帮助')}>
              ?
            </button>
          </main>
        </div>
      </div>

      {drawer === '规划助手' && (
        <Workbench
          key={p.key + room}
          project={p}
          s={s}
          map={map}
          room={room}
          initial={tab}
          message={message}
          start={outline ? mid(outline) : selected ? { x: selected.x, z: selected.z } : atFocus()}
          region={outline}
          item={current?.id ?? id}
          blue={blue}
          library={library}
          source={source}
          undo={undo.current.length ? () => travel() : undefined}
          redo={redo.current.length ? () => travel(false) : undefined}
          edit={(fn, msg) => {
            edit(fn)
            setStage('规划')
            choose('选择')
            note(msg)
          }}
          terrain={() => dialog('初始地图')}
          close={() => dialog('')}
          visit={(pt, mode, rotation, sectionCut) => {
            setStage('规划')
            choose('选择')
            dialog('')
            setMode(mode === '3D 建造' && engine.current?.renderer ? mode : '俯视图')
            setCut(sectionCut ?? 128)
            requestAnimationFrame(() => engine.current?.reset(pt, false, rotation))
          }}
        />
      )}
      {drawer === '填挖图' && s.beaconSite && (
        <SitePanel
          s={s}
          start={pickedSite}
          locate={engine.current?.renderer ? previewWorks : undefined}
          close={() => dialog('')}
          measure={(key, h) =>
            edit((a) => {
              const marks = (a.beaconSite!.soundings ??= {})
              if (h === undefined) delete marks[key]
              else marks[key] = h
            })
          }
        />
      )}
      {drawer && drawer !== '规划助手' && drawer !== '填挖图' && (
        <div
          className="backdrop"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) dialog('')
          }}
        >
          <div
            role="dialog"
            aria-label={drawer}
            className={'dialog ' + (['施工手册', '地图', '初始地图'].includes(drawer) ? 'large' : '')}
          >
            <div className="dialogTitle between">
              <h2>
                {drawer === '地图'
                  ? '选择地图'
                  : drawer === '方案'
                    ? '我的方案'
                    : drawer === '分享'
                      ? '在手机查看'
                      : drawer === '蓝图'
                        ? '建筑蓝图'
                        : drawer === '校准'
                          ? '地形校准'
                          : drawer === '帮助'
                            ? '关于与操作指南'
                            : drawer}
              </h2>
              <Icon title="关闭" click={() => dialog('')}>
                <X />
              </Icon>
            </div>
            <div className="dialogBody">
              {(drawer === '地图' || drawer === '初始地图' || drawer === '方案') && (
                <input
                  type="file"
                  accept=".json"
                  ref={file}
                  hidden
                  onChange={async (e) => {
                    const f = e.target.files?.[0]
                    e.target.value = ''
                    if (!f) return
                    try {
                      const n = JSON.parse(await f.text())
                      checkProject(n)
                      if (drawer !== '方案' && !n.spaces.world.initial)
                        return note('请选择带初始地表的方案 JSON')
                      const project = { ...n, key: uid() }
                      if (n.spaces.world.initial && !n.spaces.world.beaconSite) openTerrain(project)
                      else openProject(project)
                    } catch {
                      note('无法导入，请选择有效的方案备份')
                    }
                  }}
                />
              )}
              {drawer === '初始地图' && (
                <TerrainPicker
                  current={p.map}
                  onCreate={openTerrain}
                  onImport={() => file.current?.click()}
                />
              )}
              {drawer === '地图' && (
                <>
                  <div className="terrainLinks">
                    <button className="btn primary" onClick={() => dialog('初始地图')}>
                      <MapIcon size={16} /> 游戏初始地图
                    </button>
                    <button className="link" onClick={() => file.current?.click()}>
                      <Upload size={15} /> 导入初始地表 JSON
                    </button>
                  </div>
                  <small>
                    下方为公开地图预设，约每 8 × 8 格采样一次。使用逐格高度请选择「游戏初始地图」。
                  </small>
                  <div className="maps">
                    {maps.map((m, i) => (
                      <button className={i === p.map ? 'on' : ''} key={m.slug} onClick={() => switchMap(i)}>
                        <TileMap map={i} />
                        <strong>
                          {names[i]}
                          {i === 6 ? ' · 796261941' : ''}
                        </strong>
                        <small>
                          {i > 4 ? '约 ' : ''}
                          {m.n * 8} × {m.n * 8} 格
                        </small>
                      </button>
                    ))}
                    <button
                      className="addCloud"
                      onClick={() => {
                        const n = create(6, false, true)
                        n.name = '我的云岛'
                        openProject(n)
                        dialog('校准')
                      }}
                    >
                      <ImagePlus />
                      从截图新建云岛
                    </button>
                  </div>
                  <div className="actions">
                    <a className="link" href={mapLink(p.map)} target="_blank" rel="noreferrer">
                      当前地图资料 ↗
                    </a>
                    <button className="btn" onClick={() => dialog('校准')}>
                      校准当前地图
                    </button>
                    <button className="btn primary" onClick={() => openProject(create(p.map))}>
                      {p.spaces.world.initial ? '从公开预设新建' : '从初始地形新建'}
                    </button>
                  </div>
                </>
              )}
              {drawer === '方案' && (
                <>
                  <label className="field">
                    方案名称
                    <input
                      value={p.name}
                      maxLength={40}
                      onChange={(e) => update({ ...p, name: e.target.value })}
                    />
                  </label>
                  <div className="actions">
                    <button className="btn" onClick={() => dialog('地图')}>
                      <FilePlus2 size={16} />
                      新方案
                    </button>
                    <button
                      className="btn"
                      onClick={() =>
                        openProject({ ...structuredClone(p), key: uid(), name: p.name + ' 副本' })
                      }
                    >
                      <Copy size={16} />
                      创建副本
                    </button>
                    <button className="btn" onClick={() => dialog('校准')}>
                      <ImagePlus size={16} />
                      校准
                    </button>
                  </div>
                  <h3>本机方案</h3>
                  {[p, ...all.filter((a) => a.key !== p.key)].map((a) => (
                    <button key={a.key} className="lineBtn" onClick={() => openProject(a)}>
                      <span>
                        {a.name} {a.demo ? '· 示例' : ''}
                      </span>
                      <small>
                        {names[a.map]}　{a.key === p.key ? '当前' : '打开'}
                      </small>
                    </button>
                  ))}
                  <div className="actions">
                    <button className="link" onClick={() => openProject(create(0, true))}>
                      新建河畔示例
                    </button>
                    <button className="btn" onClick={() => file.current?.click()}>
                      <Upload size={15} />
                      导入 JSON
                    </button>
                    <button className="btn primary" onClick={() => save(p.name + '.json', JSON.stringify(p))}>
                      <Download size={15} />
                      导出备份
                    </button>
                  </div>
                  <p className="hint">
                    方案与校准图保存在此浏览器的本地数据库中。清除网站数据或更换浏览器前请导出备份。
                    {p.demo ? '当前为可编辑示例，场地和植被为示范布置。选择新方案可从原始区域开始。' : ''}
                  </p>
                </>
              )}
              {drawer === '校准' && (
                <>
                  <p className="hint">
                    上传北向俯视地图，调节底图，让它与场地重合。用实际格数校准比例，再用「地形 →
                    实测」录入确认过的标高和地表。截图只保存在本机。
                  </p>
                  <input
                    ref={pic}
                    hidden
                    type="file"
                    accept="image/png,image/webp,image/jpeg"
                    onChange={(e) => loadPhoto(e.target.files?.[0])}
                  />
                  <div className="actions">
                    <button className="btn primary" onClick={() => pic.current?.click()}>
                      <ImagePlus size={17} />
                      {photo ? '更换截图' : '导入截图'}
                    </button>
                    <button
                      className="btn"
                      onClick={() => {
                        view('俯视图')
                        setStage('现状')
                        choose('地形')
                        setTerrain('实测')
                        setID(1002)
                        dialog('')
                      }}
                    >
                      实测地形
                    </button>
                  </div>
                  {photo && (
                    <>
                      <div className="photoBox">
                        <img src={photo.url} alt="校准截图" />
                      </div>
                      <label className="field">
                        透明度
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.01}
                          value={photo.alpha}
                          onChange={(e) => patchImage({ alpha: +e.target.value })}
                        />
                      </label>
                      <div className="row">
                        <label className="field">
                          起点 X
                          <input
                            type="number"
                            value={photo.x}
                            onChange={(e) => patchImage({ x: +e.target.value })}
                          />
                        </label>
                        <label className="field">
                          起点 {s.initial ? 'Y' : 'Z'}
                          <input
                            type="number"
                            value={photo.z}
                            onChange={(e) => patchImage({ z: +e.target.value })}
                          />
                        </label>
                      </div>
                      <label className="field">
                        每像素格数
                        <input
                          type="number"
                          min=".001"
                          step=".001"
                          value={photo.scale}
                          onChange={(e) => patchImage({ scale: Math.max(0.001, +e.target.value) })}
                        />
                      </label>
                      <div className="row">
                        <button
                          className="btn"
                          onClick={() => {
                            setMark([])
                            setCalibrating(true)
                            choose('选择')
                            setMode('俯视图')
                            setStage('现状')
                            dialog('')
                          }}
                        >
                          点选两个地标
                        </button>
                        实际距离{' '}
                        <input
                          type="number"
                          aria-label="实测距离"
                          min="1"
                          max="725"
                          value={real}
                          onChange={(e) => setReal(Math.min(725, +e.target.value))}
                        />{' '}
                        格
                      </div>
                      {mark.length === 2 && (
                        <button
                          className="btn primary wide"
                          onClick={() => {
                            const [a, b] = mark,
                              r = real / Math.hypot(a.x - b.x, a.z - b.z)
                            if (!isFinite(r) || r <= 0) return note('请重新点选两个不同地标并填写正数')
                            patchImage({
                              scale: photo.scale * r,
                              x: a.x - (a.x - photo.x) * r,
                              z: a.z - (a.z - photo.z) * r,
                            })
                            setMark([])
                            dialog('')
                          }}
                        >
                          固定第一个点并校准比例
                        </button>
                      )}
                      <button
                        className="lineBtn"
                        onClick={() =>
                          edit((a) => {
                            delete a.photo
                          })
                        }
                      >
                        移除截图
                      </button>
                    </>
                  )}
                  {(inside || p.blank) && (
                    <div className="row">
                      范围 {numericRange(s.width, (n) => resize('width', n))} ×{' '}
                      {numericRange(s.depth, (n) => resize('depth', n))} 格
                    </div>
                  )}
                  <button
                    className="lineBtn"
                    onClick={() => {
                      const a = atFocus()
                      edit((v) => (v.origin = a))
                      dialog('')
                    }}
                  >
                    将当前视图中心设为施工原点
                  </button>
                </>
              )}
              {drawer === '蓝图' && (
                <>
                  <p className="hint">
                    选择蓝图后，在俯视图点选左上角放置。支持旋转和镜像，地块覆盖会更新规划地形。
                  </p>
                  {!inside && (
                    <button className="btn primary" onClick={() => assistant()}>
                      智能选址 · 试算挖填
                    </button>
                  )}
                  {templates.map((t, i) => (
                    <button
                      key={i}
                      className="scheme"
                      onClick={() => {
                        if (inside) return note('请先回到城镇')
                        setBlue(i)
                        setRotation(0)
                        setStage('规划')
                        setMode('俯视图')
                        setTool('蓝图')
                        dialog('')
                      }}
                    >
                      <div className={'schemeThumb style' + i}>
                        <Thumb id={[1409, 1977, 1544, 1830, 457][i]} />
                      </div>
                      <div>
                        <h3>
                          {t.name}　<small>{t.style}</small>
                        </h3>
                        <p>{t.info}</p>
                        <small>
                          {t.w} × {t.d} 格
                        </small>
                      </div>
                      <ChevronRight size={18} />
                    </button>
                  ))}
                  <button className="btn primary wide" disabled={loadingSite} onClick={newBeaconSite}>
                    <MapPin size={16} />{' '}
                    {loadingSite ? '正在核对初始海床…' : '在暗沉沉海边新建灯塔餐厅原址方案'}
                  </button>
                  <button className="btn wide" onClick={() => openProject(createBeacon())}>
                    打开可编辑的海角灯塔餐厅示例
                  </button>
                  <button className="btn wide" onClick={() => openProject(createGiftHouse())}>
                    打开可编辑的圣诞礼盒屋示例
                  </button>
                  <button className="btn wide" onClick={() => openProject(create(0, true))}>
                    打开可编辑的河畔小屋示例
                  </button>
                </>
              )}
              {drawer === '施工手册' && (
                <Handbook
                  data={guide}
                  change={(k, v) => update({ ...p, stock: { ...p.stock, [k]: v } })}
                  toggle={toggle}
                  share={() => dialog('分享')}
                  jump={(i) => {
                    const a = guide.issues[i]
                    goRoom(a.space)
                    setMode('俯视图')
                    dialog('')
                    requestAnimationFrame(() => engine.current!.reset(a))
                  }}
                />
              )}
              {drawer === '分享' && (
                <div className="share">
                  <p>手机与电脑连接同一 Wi-Fi，即可查看当前方案的图纸与备料清单，同步勾选施工进度。</p>
                  {sharing ? (
                    <>
                      {qr && <img src={qr} alt="施工手册二维码" />}
                      <a target="_blank" rel="noreferrer" href={sharing}>
                        {sharing}
                      </a>
                      <button className="btn" onClick={stopSharing}>
                        关闭局域网分享
                      </button>
                    </>
                  ) : (
                    <button className="btn primary" onClick={startSharing}>
                      <QrCode size={16} />
                      开启临时分享
                    </button>
                  )}
                  <small>
                    仅限持有链接的设备，8 小时后或切换方案时失效。电脑和服务需保持运行。校准截图不参与分享。
                  </small>
                  <button className="link" onClick={() => window.print()}>
                    <Printer size={18} />
                    打印完整施工手册 / 另存 PDF
                  </button>
                </div>
              )}
              {drawer === '帮助' && (
                <>
                  <h3>从一块地开始</h3>
                  <p>
                    点击顶栏「初始地图」选择区域和地表版本。新建后点选原始物件可标记保留或拆除。「清场预览」临时隐去草木和散件，保留基础设施。「建设完成」显示规划结果，可用「前后对比」在同一机位查看差异。
                  </p>
                  <p>
                    左上角切换地图，从初始地形新建自己的方案。用「现状」录入已有建筑，再切到「规划」开始建设。点选地块可设定施工地标。俯视图红十字为中心参考点，橙点为施工原点，深绿点为已实测地块。全图模式下点右侧定位键回到原点。
                  </p>
                  <h3>规划助手</h3>
                  <p>
                    点左上角绿色按钮，选蓝图后比较推荐地块的挖填成本。点「核对该地块物件」标出想保留的树，
                    返回选址时会重新计算。也可在主画布框选后点「规划此区」试摆栖息地或更换建筑风格。
                  </p>
                  <p>
                    在「分层剖面」拖动高度或点按剖面，框选后标记挖空、引水或铺设。步道和线路可在
                    「电力交通」查看和删除。标记跟随方案保存，施工手册单列待核。
                  </p>
                  <h3>鼠标和快捷键</h3>
                  <p>
                    拖动旋转，右键或 Shift 拖动平移，滚轮缩放。1–8 切换工具，R 旋转，M 镜像，F 回到原点，G
                    切换网格。漫游时用 WASD 行走，拖动环视，Esc
                    退出。右侧相机可以选择街景和鸟瞰，也能临时载入截图做分屏对照。
                  </p>
                  <p>
                    选择建材后，点选表面叠放。铺路用「地形 →
                    铺面」。框选可复制一层或多层建筑，先在右侧楼层工具调整显示范围。带独立室内的套组可点选进入，室内尺寸默认
                    10 × 8，需校准。
                  </p>
                  <h3>参考资料与精度</h3>
                  <p>
                    非官方个人规划工具。区域图为测绘参考，3D
                    原始物件优先使用按外观匹配的本机模型，地表材质用同名图标近似。地形和栖息地参考本机 v2.0.1
                    资料， 未核尺寸按单格占位。入住、环境和交通需在游戏中确认。
                  </p>
                  <div className="links">
                    {[
                      ['Xzonn 中文数据库 · CC BY-NC-SA 4.0', 'https://pokopia.xzonn.top/'],
                      ['套组与特长 · 52Poké', 'https://wiki.52poke.com/wiki/物品列表（Pokopia）/套组'],
                      ['Serebii 区域图', 'https://www.serebii.net/pokemonpokopia/locations.shtml'],
                      ['区域高度参考 · 101Leafy', 'https://pokopia.mtwildwood.net/zh-hans/map/'],
                      ['云岛 · GameWith', mapLink(6)],
                      ['官方 3.0.0 更新说明', 'https://www.pocoapokemon.jp/tc/news/230/'],
                    ].map(([k, v]) => (
                      <a className="link" key={k} href={v} target="_blank" rel="noreferrer">
                        {k} ↗
                      </a>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
      {message && drawer !== '规划助手' && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
      {sharedPrint && <PrintHandbook g={guide} />}
    </IconSet.Provider>
  )
}
function inZone(a: Pt, b: Zone) {
  return a.x >= b.x && a.z >= b.z && a.x < b.x + b.w && a.z < b.z + b.d
}
function numericRange(n: number, fn: (v: number) => void) {
  return (
    <input
      type="number"
      min={1}
      max={512}
      defaultValue={n}
      onBlur={(e) => fn(Math.min(512, Math.max(1, Math.round(+e.target.value))))}
    />
  )
}
const root = createRoot(document.getElementById('root')!)
if (location.pathname.startsWith('/s/')) root.render(<Mobile />)
else
  load()
    .catch((): Project[] => [])
    .then(async (a) => {
      if (requestSite && !a.some((p) => p.key === siteKey)) {
        try {
          a.push({ ...(await loadBeaconSite()), key: siteKey })
        } catch (e) {
          root.render(
            <div className="hint">
              无法打开灯塔原址。{e instanceof Error ? e.message : '请核对本机初始地图。'}{' '}
              <a href="/">返回规划器</a>
            </div>,
          )
          return
        }
      }
      root.render(<App initial={a} />)
    })
