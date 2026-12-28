import { isBeaconPlot } from './beaconSite'
import { checkDesign } from './design/data'
import type { Project, Layer, Space } from './world'
import { catalog } from './catalog'

let conn: Promise<IDBDatabase> | undefined
function db() {
  return (conn ??= new Promise((ok, fail) => {
    const req = indexedDB.open('pokopia-builds', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('projects', { keyPath: 'key' })
    req.onsuccess = () => ok(req.result)
    req.onerror = () => fail(req.error)
  }))
}
export async function load() {
  const c = await db()
  return new Promise<Project[]>((ok, fail) => {
    const req = c.transaction('projects').objectStore('projects').getAll()
    req.onsuccess = () => ok(req.result)
    req.onerror = () => fail(req.error)
  })
}
export async function persist(p: Project) {
  const c = await db()
  return new Promise<void>((ok, fail) => {
    const tx = c.transaction('projects', 'readwrite')
    tx.objectStore('projects').put(p)
    tx.oncomplete = () => ok()
    tx.onabort = () => fail(tx.error)
  })
}
function validateInitial({ initial: t, width, depth }: Space) {
  if (t === undefined) return true
  if (
    !t || t.format !== 'xyz-v1' || !Number.isInteger(t.datum) || t.datum < 1 || t.datum > 127 ||
    !Array.isArray(t.rows) || t.rows.length !== depth || !t.materials || typeof t.materials !== 'object'
  ) return false
  for (const [key, v] of Object.entries(t.materials)) {
    if (!/^[1-9]\d{0,3}$/.test(key) || +key >= 2047 || !v || typeof v.name !== 'string' ||
        v.name.length > 100 || !Number.isInteger(v.id) || (v.id !== 0 && catalog[v.id]?.cat !== '方块'))
      return false
  }
  for (const row of t.rows) {
    if (typeof row !== 'string' || row.length !== width * 5 || !/^[a-f0-9]+$/.test(row)) return false
    for (let i = 0; i < row.length; i += 5) {
      const value = parseInt(row.slice(i, i + 5), 16)
      if (value && (value < 4096 || value >= 128 * 4096 || !t.materials[value & 4095])) return false
    }
  }
  return true
}
function validBeaconSite(s: Space, p: Project) {
  const a = s.beaconSite
  if (a === undefined) return true
  if (!a || !s.initial || p.map !== 1 || s.width !== 272 || s.depth !== 272) return false
  const validHeight = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 127
  const cells = (data: unknown, check: (v: unknown) => boolean) =>
    !!data && typeof data === 'object' && !Array.isArray(data) &&
    Object.entries(data).every(([k, v]) => {
      const [x, z] = k.split(',').map(Number)
      return /^\d+,\d+$/.test(k) && isBeaconPlot(x, z) && k === x + ',' + z && check(v)
    })
  const gaps = (v: unknown) =>
    Array.isArray(v) && v.length <= 128 && new Set(v).size === v.length && v.every(validHeight)
  return (
    cells(a.beds, validHeight) &&
    (a.gaps === undefined || cells(a.gaps, gaps)) &&
    (a.soundings === undefined || cells(a.soundings, validHeight))
  )
}
export function checkProject(p: Project) {
  const n = (x: number, max = 1024) => Number.isInteger(x) && Math.abs(x) <= max
  function validate(l: Layer) {
    return (
      Array.isArray(l.items) &&
      l.items.every(
        (b) =>
          Number.isInteger(b.id) &&
          !!catalog[b.id] &&
          n(b.r, 3) &&
          b.r >= 0 &&
          n(b.x) &&
          n(b.y, 128) &&
          n(b.z) &&
          (!b.tint || /^#[0-9a-f]{6}$/i.test(b.tint)),
      ) &&
      Object.entries(l.ground).every(
        ([k, b]) =>
          /^\d+,\d+$/.test(k) && n(b.h, 128) && (b.sourceName===undefined || (typeof b.sourceName==='string' && b.sourceName.length<=100)) && (b.id === 0 || (Number.isInteger(b.id) && !!catalog[b.id])),
      )
    )
  }
  if (
    p.version !== 1 ||
    !n(p.map, 6) ||
    p.map < 0 ||
    typeof p.name !== 'string' ||
    !p.spaces.world ||
    !p.stock ||
    !Array.isArray(p.done)
  )
    throw Error()
  for (const s of Object.values(p.spaces)) {
    if (
      !n(s.width, 512) ||
      s.width < 1 ||
      !n(s.depth, 512) ||
      s.depth < 1 ||
      !n(s.origin.x) ||
      !n(s.origin.z) ||
      (s.beacon !== undefined && (!s.beacon || !n(s.beacon.x) || !n(s.beacon.z))) ||
      (s.winter !== undefined && typeof s.winter !== 'boolean') ||
      !validateInitial(s) ||
      !validBeaconSite(s, p) ||
      !checkDesign(s) ||
      (s.initial && (s !== p.spaces.world || p.blank)) ||
      !validate(s.base) ||
      !validate(s.plan) ||
      !Array.isArray(s.zones) ||
      !s.zones.every((z) => typeof z.name === 'string' && n(z.x) && n(z.z) && n(z.d) && n(z.w)) ||
      (s.photo && !/^data:image\/(png|jpeg|webp);base64,/.test(s.photo.url))
    )
      throw Error()
  }
}
export async function local(route: string, g?: unknown) {
  const res = await fetch(
    '/api/' + route,
    g ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(g) } : {},
  )
  const json = await res.json()
  if (!res.ok) throw Error(json.error || '无法连接本地服务')
  return json
}
