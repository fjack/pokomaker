import type { Project, Layer } from './world'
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
export function checkProject(p: Project) {
  const n = (x: number, max = 1024) => Number.isInteger(x) && Math.abs(x) <= max
  function validate(l: Layer) {
    return (
      Array.isArray(l.items) &&
      l.items.every(
        (b) =>
          !!catalog[b.id] &&
          n(b.r, 3) &&
          b.r >= 0 &&
          n(b.x) &&
          n(b.y, 128) &&
          n(b.z) &&
          (!b.tint || /^#[0-9a-f]{6}$/i.test(b.tint)),
      ) &&
      Object.entries(l.ground).every(
        ([k, b]) => /^\d+,\d+$/.test(k) && n(b.h, 128) && (b.id === 0 || !!catalog[b.id]),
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
