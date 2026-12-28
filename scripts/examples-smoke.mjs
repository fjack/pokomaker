import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'

const port = Number(process.env.TEST_PORT || 5201)
assert.ok(Number.isInteger(port) && port > 0 && port <= 65535, 'Invalid TEST_PORT')
const origin = 'http://127.0.0.1:' + port
const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: port } })
server.stderr.pipe(process.stderr)
let browser, page
const errors = []
const button = (name, root = page) => root.getByRole('button', { name, exact: true })
async function open(example, name) {
  await page.goto(origin + '/?example=' + example)
  await page.locator('.project').getByText(name, { exact: true }).waitFor()
  await page.locator('.modes .active', { hasText: '3D 建造' }).waitFor()
  await page.locator('.canvas > canvas').first().waitFor()
}

// Compare the middle of the viewport so a different button state alone cannot pass.
async function snapshot() {
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
  const { x, y, width, height } = await page.locator('.canvas > canvas').first().boundingBox()
  const clip = { x: x + width / 2 - 180, y: y + height / 2 - 140, width: 360, height: 280 }
  const { data } = PNG.sync.read(await page.screenshot({ clip }))
  const colors = new Set()
  for (let i = 0; i < data.length; i += 32) colors.add(data.readUInt32BE(i))
  assert.ok(colors.size > 30, 'Expected a rendered 3D scene')
  return data
}
function changed(a, b) {
  let n = 0
  for (let i = 0; i < a.length; i += 4)
    if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 60) n++
  return n > 1500
}

async function exportRows(panel, scope, count) {
  const [download] = await Promise.all([page.waitForEvent('download'), button('CSV', panel).click()])
  assert.equal(download.suggestedFilename(), '灯塔原址-' + scope + '填挖.csv')
  const text = await readFile(await download.path(), 'utf8')
  const [header, ...rows] = text.trim().split(/\r?\n/)
  assert.match(header, /^地图X向东,地图Y向南,/)
  assert.equal(rows.length, count)
  const plotted = await panel.locator('[data-cell]').evaluateAll((els) => els.map((el) => el.dataset.cell))
  assert.deepEqual(rows.map((r) => r.split(',', 2).join(',')).sort(), plotted.sort())
  return rows.find((r) => r.startsWith('35,115,')).split(',')
}

try {
  const [ready] = await Promise.race([once(server.stdout, 'data'), once(server, 'exit')])
  assert.ok(ready?.toString().includes(origin), 'Loopback server did not start on ' + origin)
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
  page = await browser.newPage({ viewport: { width: 1440, height: 960 } })
  page.setDefaultTimeout(20000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (/WebGL.*(INVALID|ERROR)|shader error/i.test(m.text())) errors.push(m.text().slice(0, 140))
  })
  await open('gift', '圣诞礼盒屋')
  await snapshot()
  await open('beacon', '海角灯塔餐厅')
  const views = page.locator('[aria-label="灯塔餐厅视角"]')
  const seen = []
  for (const name of ['地基', '餐厅', '餐台', '外梯', '灯室', '全景']) {
    await button(name, views).click()
    const frame = await snapshot()
    assert.ok(seen.every((other) => changed(frame, other)), 'Duplicate 3D view: ' + name)
    seen.push(frame)
  }
  console.log('Gift house and six lighthouse camera views passed')

  const site = '灯塔餐厅 · 西岸码头'
  await open('beacon-site', site)
  assert.equal(await button('建设完成').getAttribute('aria-pressed'), 'true')
  const built = await snapshot()
  await open('beacon-site&view=grade', site)
  await page.locator('.siteLegend').waitFor()
  assert.equal(await button('填挖预览').getAttribute('aria-pressed'), 'true')
  assert.ok(changed(built, await snapshot()), 'Grading preview should hide the building')
  await open('beacon-site&view=works', site)
  const panel = page.getByRole('dialog', { name: '灯塔原址填挖图' })
  const tap = (name) => button(name, panel).click()
  const trial = panel.locator('.quayTrial strong')
  await tap('缺测试算')
  assert.equal(await trial.innerText(), '待测 402 格约补 2022 块')
  const unknown = ['', '32', '待测', '', '', '', '']
  assert.deepEqual((await exportRows(panel, '全场', 756)).slice(7, 14), unknown)
  await tap('只看房基')
  assert.equal(await trial.innerText(), '待测 82 格约补 246 块')
  await panel.getByLabel('假设水深').press('ArrowRight')
  assert.equal(await trial.innerText(), '待测 82 格约补 328 块')
  assert.deepEqual((await exportRows(panel, '房基', 207)).slice(7, 14), unknown)
  await tap('塔基')
  const measurement = panel.getByLabel('实测顶面 Z')
  await measurement.fill('128')
  assert.ok(await button('记入方案', panel).isDisabled())
  await measurement.fill('29')
  await tap('记入方案')
  await panel.getByText(/实测 1 格/).waitFor()
  const measured = await exportRows(panel, '房基', 207)
  assert.deepEqual(measured.slice(7, 11), ['29', '32', '填海', '3'])
  assert.equal(measured[15], '现场录入')
  await tap('重置')
  await panel.getByText(/初始地图估算/).waitFor()
  assert.deepEqual((await exportRows(panel, '房基', 207)).slice(7, 14), unknown)
  await tap('3D 定位')
  await page.locator('.siteLegend').waitFor()
  assert.deepEqual(errors, [])
  console.log('Quay, grading, earthwork trials, both CSV scopes, measurement and reset passed')
} catch (error) {
  console.error(errors)
  await page?.screenshot({ path: '.cache/examples-failed.png', timeout: 3000 }).catch(() => {})
  throw error
} finally {
  server.kill()
  await browser?.close()
}
