// Print a single-space Pokomaker build from a JSON backup, using the planner's
// own dimensions, bill and rotations. A sibling PNG or WebP supplies an optional cover.
// npm run guide:beacon -- --png
// Pass --png to export the detail plates at 300 dpi with pdftoppm.
// Notes can specify origin [u,v], plot [left,top,w,d] relative to the project
// origin, and zoom views [firstY,lastY,minU,minV,maxU,maxV,optionalPass].
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, existsSync, mkdirSync } from 'node:fs'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { chromium } from 'playwright'
import { book, totals } from '../src/book.ts'
import { catalog, paintName, size } from '../src/catalog.ts'
import { checkProject } from '../src/store.ts'

const [model, notes, output] = process.argv.slice(2).filter((a) => a !== '--png')
if (!model) throw Error('请指定项目 JSON 文件')
const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const project = read(model)
checkProject(project)
const config = notes ? read(notes) : {}
const filename = output || 'output/pdf/' + basename(model, '.json') + '-逐层施工图.pdf'
const asset = (path) => resolve(dirname(notes || model), path)
function imageData(path) {
  const type = extname(path).toLowerCase() === '.webp' ? 'webp' : 'png'
  return 'data:image/' + type + ';base64,' + readFileSync(path).toString('base64')
}
const preview = config.image
  ? asset(config.image)
  : ['.png', '.webp']
      .map((ext) => join(dirname(model), basename(model, extname(model)) + ext))
      .find((path) => existsSync(path))
const thumb = preview && existsSync(preview) ? imageData(preview) : ''
const guide = book(project)
const world = project.spaces.world
assert.deepEqual(guide.issues, [], '请先在规划器内解决模型提示')
assert(
  guide.pages.every((p) => p.space === 'world' && p.vertical === 'Y'),
  '仅支持世界空间的 Y 轴施工图',
)
const items = guide.pages.filter((p) => p.step > 0).flatMap((p) => p.items)
assert(items.length && items.length === guide.total, '逐层放置数与成品总数不符')
const byCount = (a, b) => b.count - a.count || a.id - b.id
const key = (b) => b.id + (b.tint || '')
const materials = totals(items).sort(byCount)
const label = new Map(materials.map((b, i) => [key(b), i + 1]))
const color = (b) => b.tint || catalog[b.id].color
const nick = (b) => catalog[b.id].name + (b.tint ? ' · ' + paintName(b.tint) : '')
const number = (n) => n.toLocaleString('en-US')
const escape = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
const sequence = (n) => Array.from({ length: n }, (_, i) => i)
const group = (entries, n) => sequence(Math.ceil(entries.length / n)).map((i) => entries.slice(i * n, i * n + n))
const total = (a) => a.reduce((n, b) => n + b.count, 0)
for (const b of guide.bill) {
  const variants = materials.filter((v) => v.id === b.id)
  assert.equal(total(variants), b.count, catalog[b.id].name)
  assert.deepEqual(
    Object.fromEntries(variants.filter((v) => v.tint).map((v) => [v.tint, v.count])),
    guide.colors[b.id] || {},
    '分色用量不符 ' + b.id,
  )
}

// All plans share one coordinate system. A larger, user-specified rectangle can
// include paths, an unchanged yard, or scenery outside the edited geometry.
const { x: ox, z: oz } = world.origin
const min = (get) => items.reduce((v, b) => Math.min(v, get(b)), Infinity)
const max = (get) => items.reduce((v, b) => Math.max(v, get(b)), -Infinity)
const [left, top, width, depth] = config.plot || [
  min((b) => b.x) - ox,
  min((b) => b.z) - oz,
  max((b) => b.x + size(b.id, b.r)[0]) - min((b) => b.x),
  max((b) => b.z + size(b.id, b.r)[2]) - min((b) => b.z),
]
const col = (b) => b.x - ox - left + 1
const row = (b) => b.z - oz - top + 1
const [u0, v0] = config.origin || [1 - left, 1 - top]
const low = min((b) => b.y)
const high = max((b) => b.y + size(b.id, b.r)[1]) - 1
const levels = sequence(high - low + 1).map((i) => i + low)
const layers = levels.map((y) => {
  const layer = items.filter((b) => b.y === y)
  const carry = items.filter((b) => b.y < y && b.y + size(b.id, b.r)[1] > y)
  const variants = totals(layer).sort((a, b) => label.get(key(a)) - label.get(key(b)))
  const cells = new Map()
  for (const b of [...layer, ...carry]) {
    const [w, , d] = size(b.id, b.r)
    assert(
      col(b) >= 1 && row(b) >= 1 && col(b) + w - 1 <= width && row(b) + d - 1 <= depth,
      '放置位置超出施工图范围',
    )
    for (let x = col(b); x < col(b) + w; x++)
      for (let z = row(b); z < row(b) + d; z++) {
        const k = [x, z].join(',')
        assert(!cells.has(k), '重叠占位 Y ' + y + ' ' + k)
        cells.set(k, b)
      }
  }
  return { y, layer, carry, variants, cells }
})
for (const b of materials) {
  const printed = layers.flatMap((q) => q.variants).filter((v) => key(b) === key(v))
  assert.equal(total(printed), b.count, '逐层图例不符 ' + nick(b))
}

const box = (x, y, w, h, fill, extra = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${extra}/>`
const word = (x, y, text, c = '#254d54', s = 11) =>
  `<text x="${x}" y="${y}" text-anchor="middle" font-weight="600" fill="${c}" font-size="${s}">${escape(text)}</text>`
const line = (x, y, dx, dy, c, w) => `<path d="M${x} ${y}l${dx} ${dy}" stroke="${c}" stroke-width="${w}"/>`
function ink(b) {
  const [r, g, a] = color(b)
    .slice(1)
    .match(/../g)
    .map((h) => Math.pow(parseInt(h, 16) / 255, 2.2))
  return 0.2126 * r + 0.7152 * g + 0.0722 * a < 0.21 ? '#fff' : '#0b2024'
}
function grid({ layer = [], carry = [], variants = [], y, pass, terrain }) {
  const step = 28
  const focus = config.views?.find(
    ([from, to, , , , , part]) => from <= y && to >= y && (!part || part === pass + 1),
  )
  const [, , u1, v1, u2, v2] = focus || [0, 0, left + u0, top + v0, left + u0 + width - 1, top + v0 + depth - 1]
  const c = (b) => b.x - ox + u0 - u1 + 1,
    r = (b) => b.z - oz + v0 - v1 + 1
  const nx = u2 - u1 + 1,
    nz = v2 - v1 + 1
  const fits = (b) => {
    const [w, , d] = size(b.id, b.r)
    return c(b) > 0 && r(b) > 0 && c(b) + w <= nx + 1 && r(b) + d <= nz + 1
  }
  assert(layer.every(fits), 'Y ' + y + ' 超出局部放大范围')
  carry = carry.filter(fits)
  const W = (nx + 2) * step,
    D = (nz + 2) * step
  const height = terrain ? 161 : 178 - Math.ceil(variants.length / 3) * 8
  let out = `<svg class="grid" style="max-height:${height}mm" viewBox="0 0 ${W} ${D}" xmlns="http://www.w3.org/2000/svg">`
  if (terrain) {
    for (const i of sequence(nx))
      for (const j of sequence(nz)) {
        const ground = world.plan.ground[[ox + left + i, oz + top + j].join(',')]
        const [fill] = terrain.colors[ground.id]
        const x = (i + 1) * step,
          z = (j + 1) * step
        out += box(x, z, step, step, fill)
        if (ground.id !== 0) out += word(x + 14, z + 19, ground.h, ground.h < 0 ? '#a33616' : '#14343e', 15)
      }
  }
  for (const b of [...layer, ...carry]) {
    const [w, , d] = size(b.id, b.r)
    out += box(step * c(b), step * r(b), step * w, step * d, carry.includes(b) ? '#d9e0e3' : color(b))
  }
  for (const vertical of [true, false]) {
    const span = vertical ? nx : nz
    for (let i = 0; i <= span; i++) {
      const p = (i + 1) * step
      const coord = (vertical ? u1 : v1) + i - 1
      const major = (coord + (config.origin ? 1 : 0)) % 5 === 0 || !i || i === span
      out += line(
        vertical ? p : step,
        vertical ? step : p,
        vertical ? 0 : step * nx,
        vertical ? step * nz : 0,
        major ? '#37535b' : '#79949c',
        major ? 1.15 : 0.55,
      )
      if (i > 0)
        for (const side of [0, 1])
          out += word(
            vertical ? p - 14 : side ? W - 14 : 14,
            (vertical ? (side ? D - 14 : 14) : p - 14) + 4.4,
            coord,
            coord % 5 === 0 ? '#b64129' : '#415d65',
            13,
          )
    }
  }
  for (const b of carry) {
    const [w, , d] = size(b.id, b.r)
    for (let i = 0; i < w; i++)
      for (let j = 0; j < d; j++)
        out += word((c(b) + i + 0.5) * step, (r(b) + j + 0.5) * step + 6, '·', '#5f737b', 22)
  }
  for (const b of layer) {
    const [w, , d] = size(b.id, b.r)
    const x = c(b) * step,
      z = r(b) * step
    if (w * d > 1)
      out += box(x + 1, z + 1, w * step - 2, d * step - 2, color(b), 'stroke="#113c43" stroke-width="1.8"')
    const arrow = ['建筑', '家具', '套组'].includes(catalog[b.id].cat) ? '↓←↑→'[b.r] : ''
    const code = label.get(key(b)) + arrow
    out += word(
      x + (w * step) / 2,
      z + (d * step) / 2 + 4.5,
      code,
      ink(b),
      code.length > 3 ? 10 : code.length > 2 ? 11.8 : 14,
    )
  }
  return out + '</svg>'
}

// Orthographic occupancy projected from the south, with one square per voxel.
function elevation() {
  let out = `<svg class="front" viewBox="0 0 ${width * 20} ${layers.length * 20}" xmlns="http://www.w3.org/2000/svg">`
  for (const { cells, y } of layers)
    for (let x = 1; x <= width; x++)
      for (let z = depth; z > 0; z--) {
        const b = cells.get(x + ',' + z)
        if (!b) continue
        out += box(
          20 * (x - 1),
          20 * (high - y),
          20,
          20,
          color(b),
          'stroke="#254a55" stroke-opacity=".3" stroke-width=".6"',
        )
        break
      }
  return out + '</svg>'
}

const pages = [],
  links = []
function mark(title) {
  if (title)
    links.push(
      `<a href="#sheet${pages.length + 1}">${escape(title)} <b>${String(pages.length + 1).padStart(2, '0')}</b></a>`,
    )
}
const add = (section, title, body) => pages.push({ section, title, body })
const tag = (b) => `<em style="background:${color(b)};color:${ink(b)}">${label.get(key(b))}</em>`
const note = (s) => (s ? '<aside>' + escape(s) + '</aside>' : '')
const source =
  config.source && /^https?:\/\//i.test(config.source.url)
    ? `<p class="credit">参考视频　<a href="${escape(config.source.url)}">${escape(config.source.title)}</a></p>`
    : ''
const anchor =
  left <= 0 && top <= 0 && 1 - left <= width && 1 - top <= depth
    ? `规划器原点在（${u0}, ${v0}）。`
    : `左上角在规划器 X ${ox + left}、Z ${oz + top}。`
const defaultIntro = `从西北角开始，向右数 ${width} 列、向下数 ${depth} 行。左上角是第 1 列、第 1 行。`
const disclaimer = '按模型估算。开工前在游戏里复核地形、可放置高度、支撑条件和配色。'
const deck = `<div class="deck">${width} × ${depth} 格　 /　Y ${low} 至 Y ${high}　 /　${guide.bill.length} 种物品　 /　${number(guide.total)} 件</div>`
add(
  '施工总览',
  escape(project.name),
  `${deck}
  ${thumb ? '<img class="hero" src="' + thumb + '">' : elevation() + '<p class="credit">正面视角的占格示意，含跨层物件。</p>'}
  <div class="intro"><div><h2>${escape(config.startTitle || '先定西北角')}</h2><p>${escape(config.start || defaultIntro)}${anchor}</p></div>
  <div><h2>${escape(config.heading || '逐层向上搭')}</h2><p>${escape(config.intro || '沿用规划器的 Y 高度，按页逐层放置。每种物品和颜色都有固定的图号。图纸上方朝北，下方朝南。')}</p></div></div>
  ${note(config.limit || disclaimer)}${source}`,
)

// A detail plate can reconstruct a source diagram at a different scale.
// The mask covers only this part of the site and adds nothing to the bill.
for (const detail of config.details || []) {
  mark(detail.short)
  const { rows, symbols, annotations = [], frames = [] } = detail
  const [startU, startV] = detail.origin || [0, 0]
  const w = rows[0].length,
    d = rows.length,
    step = 32
  const markup = new Map(annotations.map(([x, z, text]) => [[x, z].join(','), text]))
  const W = (w + 2) * step,
    D = (d + 2) * step
  let map = `<svg class="grid" viewBox="0 0 ${W} ${D}" xmlns="http://www.w3.org/2000/svg">`
  for (const x of sequence(w))
    for (const z of sequence(d)) {
      assert.equal(rows[z].length, w)
      const k = rows[z][x],
        spec = symbols[k]
      const a = (x + 1) * step,
        b = (z + 1) * step
      map += box(a, b, step, step, spec?.color || '#fff', 'stroke="#a0b5bc" stroke-width=".6"')
      const name = markup.get([x + startU, z + startV].join(',')) || spec?.symbol
      if (name) map += word(a + 16, b + 21, name, spec?.ink || '#223d4a', name.length > 1 ? 13 : 15)
      if (spec?.id) {
        const floor = layers.find((p) => p.y === (spec.y ?? detail.height))
        const placed = floor?.cells.get([x + startU - left - u0 + 1, z + startV - top - v0 + 1].join(','))
        assert.equal(placed?.id, spec.id, '放样与模型不符 (' + (x + startU) + ', ' + (z + startV) + ')')
      }
    }
  for (const [x, z, a, b] of frames)
    map += box(
      (x + 1) * step,
      (z + 1) * step,
      a * step,
      b * step,
      'none',
      'stroke="#185c66" stroke-width="2.5" stroke-dasharray="6 4"',
    )
  for (const side of [0, 1]) {
    for (const i of sequence(w))
      map += word(
        (i + 1.5) * step,
        side ? D - 10 : 22,
        i + startU,
        (i + startU) % 5 === 0 ? '#b64129' : '#345157',
        15,
      )
    for (const i of sequence(d))
      map += word(
        side ? W - 16 : 16,
        (i + 1.5) * step + 5,
        i + startV,
        (i + startV) % 5 === 0 ? '#b64129' : '#345157',
        15,
      )
  }
  const codes = Object.entries(symbols)
    .map(([k, s]) => {
      const n = rows.join('').split(k).length - 1
      const more = s.includes ? rows.join('').split(s.includes).length - 1 : 0
      if (s.count) assert.equal(n + more, s.count, s.name)
      return s.name
        ? `<div><em style="background:${s.color};color:${s.ink || '#223d4a'}">${escape(s.symbol)}</em>
    ${escape(s.name)}${detail.hideCounts ? '' : '<b>× ' + (n + more) + '</b>'}</div>`
        : ''
    })
    .join('')
  add(
    detail.label,
    escape(detail.title),
    `<div class="deck">${escape(detail.sub)}</div>
    ${map}</svg><div class="legend">${codes}</div>
    <h2>${escape(detail.heading)}</h2><p>${escape(detail.text)}</p>${note(detail.note)}`,
  )
}

if (config.location) {
  mark('原址')
  const location = asset(config.location.path)
  const image = existsSync(location) ? imageData(location) : ''
  if (!image) console.warn('未找到定位图，保留文字说明', location)
  const { title, caption, text, note: warning } = config.location
  add(
    '原址比对',
    escape(title),
    `<div class="deck">${escape(caption)}</div>
    ${image ? '<img class="hero" src="' + image + '">' : ''}
    ${text.map(([heading, tip]) => '<h2>' + escape(heading) + '</h2><p>' + escape(tip) + '</p>').join('')}
    ${note(warning)}`,
  )
}

if (config.steps?.length) {
  mark('工序')
  add(
    '工序与定位',
    escape(config.process || '搭建顺序'),
    `
    <div class="deck">正面投影　 /　每小格代表 1 格占位　 /　从下向上读高度</div>
    ${elevation()}
    <div class="stages">${config.steps
      .map(
        ([t, s], i) => `
    <div><b>${String(i + 1).padStart(2, '0')}</b><div><h3>${escape(t)}</h3><p>${escape(s)}</p></div></div>`,
      )
      .join('')}</div>
    ${note(config.check)}`,
  )
}

if (config.terrain) {
  mark('地形')
  const terrain = config.terrain
  const legend = Object.values(terrain.colors)
    .map(([fill, name]) => `<div><em style="background:${fill}">　</em>${escape(name)}</div>`)
    .join('')
  add(
    '地形准备',
    escape(terrain.title),
    `
    <div class="deck">${escape(terrain.sub)}</div>
    ${grid({ terrain })}
    <div class="legend">${legend}</div>
    ${note(terrain.note)}`,
  )
}

const credit = '物品与配方资料　Xzonn《宝可梦 Pokopia》中文资料库　·　pokopia.xzonn.top　·　CC BY-NC-SA 4.0'
const materialPages = group(guide.bill, Math.ceil(guide.bill.length / Math.ceil(guide.bill.length / 29)))
mark('备料')
for (const [i, rows] of materialPages.entries()) {
  const last = i === materialPages.length - 1
  const raw = Object.entries(guide.raw)
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => '<span>' + escape(k) + ' <b>' + number(v) + '</b></span>')
    .join('　')
  const row = rows
    .map((b) => {
      const options = materials
        .filter((v) => v.id === b.id)
        .map((v) => `<span>${tag(v)}${v.tint ? escape(paintName(v.tint)) : '原色'} × ${number(v.count)}</span>`)
        .join('　')
      return `<tr><td>${b.id}</td><td>${escape(catalog[b.id].name)}${catalog[b.id].proxy ? '（占位）' : ''}</td>
    <td><b>${number(b.count)}</b></td><td>${b.times || (b.short ? '另备' : '已有')}</td><td>${options}</td></tr>`
    })
    .join('')
  add(
    '备料　 /　' + (i + 1) + '　/　' + materialPages.length,
    '成品与配色',
    `
    <div class="deck">全案 ${guide.bill.length} 种、${number(guide.total)} 件　 /　色块内为图号，同一物品换色后分开编号</div>
    <table class="${rows.length > 25 ? 'compact' : ''}"><thead><tr><th>物品 ID</th><th>成品</th><th>件数</th><th>制作批数</th><th>图号与各色件数</th></tr></thead>
    <tbody>${row}</tbody></table>
    ${last && raw ? '<h2>制作所需的直接原料</h2><p class="raw">' + raw + '</p>' : ''}
    <p class="credit">制作批数按规划器中的成品缺口和单批产量计算。另备项无配方记录。未计染料和临时支撑。<br>${credit}</p>`,
  )
}

const defaults = {
  '-1': ['地表铺装', '按图替换最上面一层地表。空白处沿用原地面。'],
  0: ['地面起步', '先在四角做标记，再对照加粗的五格分界线定位。'],
}
for (const [i, q] of layers.entries()) {
  const { y, layer, variants, carry } = q
  if (!i) mark('逐层图')
  mark(config.shortcuts?.[y])
  const [title, help] =
    config.layers?.[y] ||
    defaults[y] ||
    (layer.length
      ? ['本层放置图', '对齐下方结构。每五格有一条加粗分界线。']
      : ['上层净空', '本层不放新物件，保留下方物件所需的高度。'])
  // Separate crowded layers into passes with distinct, non-overlapping bills.
  const blocksFirst = (a, b) => Number(catalog[b.id].cat === '方块') - Number(catalog[a.id].cat === '方块')
  const passes =
    variants.length > 15
      ? group(variants.sort(blocksFirst), Math.ceil(variants.length / Math.ceil(variants.length / 15)))
      : [variants]
  if (Array.isArray(help)) assert.equal(help.length, passes.length, 'Y ' + y + ' 的步骤说明数量不符')
  const occupied = [...carry]
  for (const [pass, products] of passes.entries()) {
    const subset = layer.filter((b) => products.some((v) => key(v) === key(b)))
    const legend = products
      .map((b) => `<div>${tag(b)}${escape(nick(b))}<b>× ${number(b.count)}</b></div>`)
      .join('')
    const part = passes.length > 1 ? `　·　第 ${pass + 1} / ${passes.length} 步` : ''
    add(
      `逐层图　 /　${i + 1}　/　${levels.length}`,
      `<strong>Y ${y}</strong>　${escape(title)}${part}`,
      `<div class="deck">${escape(config.axis || '西北角起算　 /　向右数列，向下数行　 /　粗线每 5 格一条')}<b style="float:right">${escape(config.direction || '北 ↑')}</b></div>
      ${grid({ layer: subset, carry: occupied, variants: products, y, pass })}
      <div class="keys">数字为图号　·　箭头指示朝向或斜面低边　·　灰点为此前已占格　·　空白处不新增</div>
      <h2>${part ? '本步' : '本层'}放置 ${number(subset.length)} 件${part ? '<small>　 /　本层合计 ' + layer.length + ' 件</small>' : carry.length ? '<small>　 /　另有 ' + carry.length + ' 件由下层延伸</small>' : ''}</h2>
      <div class="legend">${legend}</div>${note(Array.isArray(help) ? help[pass] : help)}`,
    )
    occupied.push(...subset)
  }
  assert.equal(occupied.length, carry.length + layer.length)
}

pages[0].body += '<nav>' + links.join('') + '</nav>'
const html = `<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><title>${escape(project.name)} · 逐层施工图</title>
<style>
@page{size:210mm 297mm;margin:0}
*{box-sizing:border-box}
body{margin:0;font:10pt 'PingFang SC','Noto Sans CJK SC',sans-serif;color:#173940;-webkit-print-color-adjust:exact;print-color-adjust:exact}
section{position:relative;width:210mm;height:296.8mm;padding:12mm 13mm;break-after:page}
section:last-child{break-after:auto}
header,footer{color:#426069;font-size:9pt;line-height:7mm;border-bottom:.4mm solid #195765;padding-bottom:1.5mm}
header b{font:700 13pt Arial;color:#0e6b6c}header span,footer b{float:right}
footer{border-bottom:none;border-top:.25mm solid #b7cbcc;position:absolute;bottom:8mm;left:13mm;right:13mm;padding-top:1.5mm;padding-bottom:0}
h1{font-size:21pt;margin:5mm 0 2mm;line-height:11mm;font-weight:700}
strong{color:#ae492e;font:700 20pt Arial}
h2{font-size:12pt;margin:5mm 0 1.7mm;color:#0d5255}
h3{margin:0 0 .6mm;font-size:11pt}
small{font-weight:400;color:#536f75;font-size:9pt}
p{margin:0;line-height:1.77}
a{color:#0f666a;text-underline-offset:.7mm}
nav{display:grid;grid-template-columns:repeat(7,1fr);gap:2mm 3mm;border-top:.25mm solid #b7cbcc;padding-top:3mm;margin-top:4mm;font-size:9.5pt}
nav a{text-decoration:none;white-space:nowrap}
nav b{color:#ae492e}
.intro{display:grid;grid-template-columns:1fr 1fr;gap:9mm}
.hero{display:block;margin:auto;width:100%;max-height:137mm;object-fit:contain}
.front{height:76mm;margin:auto;max-width:100%}
.stages>div{display:grid;grid-template-columns:12mm auto;border-top:.2mm solid #b7cbcc;padding-top:2mm;margin-top:3mm}
.stages b{color:#ae492e;font:700 15pt Arial}
.stages p{font-size:9.5pt}
.deck,.keys{font-size:9.5pt;color:#405f66;line-height:5.6mm;margin:0 0 4mm}
.keys{margin:2mm 0 0;font-size:8.7pt}
aside{margin:5mm 0 0;background:#f7f3e8;border-left:1.1mm solid #c48346;font-size:10pt;line-height:6.4mm;padding:3.2mm 4.4mm}
table{border-collapse:collapse;width:100%;font-size:9pt;line-height:6.4mm;text-align:left}
.compact{line-height:5.4mm}
td,th{padding:0 1.5mm;border-bottom:.2mm solid #e3ebea}
td span,.raw span{white-space:nowrap}
th{height:7mm;background:#1b515b;color:white}
td:nth-child(1){color:#53747c;width:18mm}
td:nth-child(2){width:38mm}
td:nth-child(3){width:17mm}
td:nth-child(4){width:22mm}
tr:nth-child(even){background:#f3f7f6}
.raw{line-height:6mm;font-size:9.2pt}
.credit{font-size:8.5pt;color:#46686d;margin-top:4mm;line-height:5.5mm}
svg{display:block;font-family:Arial,'PingFang SC',sans-serif}
.grid{width:100%;max-height:158mm}
.legend{display:grid;grid-template-columns:repeat(3,1fr);gap:1.25mm 4mm}
.legend div{display:flex;align-items:center;line-height:6.6mm;white-space:nowrap;font-size:9pt}
.legend b{margin-left:auto;font-size:9pt}
em{font:700 9pt Arial;line-height:4.3mm;display:inline-block;width:7.2mm;text-align:center;margin-right:1.5mm;border:.2mm solid #123d4333;border-radius:.7mm}
</style>
${pages
  .map(
    (
      { section, title, body },
      i,
    ) => `<section id="sheet${i + 1}"><header><a href="#sheet1" style="text-decoration:none"><b>pokomaker</b></a>　 /　${escape(project.name)}<span>${escape(section)}</span></header>
<h1>${title}</h1>${body}
<footer>Pokopia　·　非官方施工图　 /　按规划器模型计数<b>${String(i + 1).padStart(2, '0')}　 /　${pages.length}</b></footer></section>`,
  )
  .join('')}</html>`

mkdirSync(dirname(filename), { recursive: true })
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  await page.emulateMedia({ media: 'print' })
  // Keep the same full-em spacing while avoiding empty Type 3 CJK space
  // glyphs on macOS when a page is rasterized by Poppler.
  await page.setContent(html.replaceAll('\u3000', '\u2003'))
  await page.evaluate(() => document.fonts.ready)
  const bad = await page.evaluate(() => {
    const problems = []
    for (const [i, sheet] of document.querySelectorAll('section').entries()) {
      const footer = sheet.querySelector('footer')
      const gap =
        footer.getBoundingClientRect().top - footer.previousElementSibling.getBoundingClientRect().bottom
      if (gap < 8) problems.push([i + 1, '页脚间距', gap])
      for (const node of sheet.querySelectorAll('.legend div, td, h1, header, .keys, img')) {
        if (node.scrollWidth > node.clientWidth + 1 || node.naturalWidth === 0)
          problems.push([i + 1, node.innerText || node.nodeName])
      }
    }
    return problems
  })
  assert.deepEqual(bad, [], '检查图例与页脚边距')
  await page.pdf({ path: filename, printBackground: true, preferCSSPageSize: true, tagged: true })
  console.log(filename, {
    pages: pages.length,
    width,
    depth,
    low,
    high,
    items: guide.total,
    products: guide.bill.length,
    variants: materials.length,
    carry: layers.map((l) => l.carry.length),
  })
} finally {
  await browser.close()
}

if (process.argv.includes('--png')) {
  for (const [i, detail] of (config.details || []).entries()) {
    const name = basename(model, '.json') + '-' + basename(detail.short || String(i + 2))
    const page = String(i + 2)
    execFileSync('pdftoppm', [
      '-f',
      page,
      '-l',
      page,
      '-r',
      '300',
      '-singlefile',
      '-png',
      filename,
      join(dirname(filename), name),
    ])
  }
}
