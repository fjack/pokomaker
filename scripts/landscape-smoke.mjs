import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import { chromium } from 'playwright'
import { PNG } from 'pngjs'
const origin = 'http://127.0.0.1:' + (process.env.TEST_PORT || 5199)
const server = spawn(process.execPath, ['server.mjs'], {
  env: { ...process.env, PORT: new URL(origin).port },
})
const ready = once(server.stdout, 'data')
server.stderr.pipe(process.stderr)
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1360, height: 825 } })
const errors = []
page.setDefaultTimeout(25000)
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (/模型不可用|WebGL.*(INVALID|ERROR)|shader error/i.test(m.text())) errors.push(m.text().slice(0, 140))
})
const button = (name) => page.getByRole('button', { name, exact: true }).first()
const tap = (name) => button(name).click()
const coords = page.locator('.coords')
const settle = () =>
  page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))),
  )
async function shot(name) {
  await settle()
  await page.screenshot({ path: '.cache/landscape-' + name + '.png' })
}
async function create(i, solid = false) {
  await tap('初始地图')
  await page.locator('.terrainList button').nth(i).click()
  if (solid) await tap('去除流体')
  await tap('新建方案')
  await coords.getByText(/分层地形|分层 · 去流体|仅地表/).waitFor()
  await page.locator('.toast').waitFor({ state: 'hidden' })
  await settle()
}
async function snapshot() {
  await settle()
  return PNG.sync.read(await page.locator('.canvas canvas').first().screenshot())
}
function difference(a, b, left, right) {
  let pixels = 0
  for (let y = 165; y < 495; y++)
    for (let x = left; x < right; x++) {
      const k = 4 * (y * a.width + x)
      if (
        Math.abs(a.data[k] - b.data[k]) +
          Math.abs(a.data[k + 1] - b.data[k + 1]) +
          Math.abs(a.data[k + 2] - b.data[k + 2]) >
        55
      )
        pixels++
    }
  return pixels
}
try {
  await ready
  fs.mkdirSync('.cache', { recursive: true })
  await page.goto(origin)
  await create(0)
  await shot('wasteland')
  if (await button('清场预览').isEnabled()) {
    const original = await snapshot()
    await tap('清场预览')
    const cleared = await snapshot()
    assert.ok(difference(original, cleared, 50, 910) > 1000)
    await tap('游戏原貌')
    await settle()
    await page.mouse.click(953, 419)
    const card = page.locator('.selectedCard')
    await card.getByText(/荒野的宝可梦中心/).waitFor()
    assert.match(await card.innerText(), /8 × 6/)
    if (fs.existsSync('pokopia-assets/models/388887c0.glb')) assert.match(await card.innerText(), /本机模型/)
    await tap('标为保留')
    await card.getByText(/已标记保留/).waitFor()
    await tap('标为拆除')
    await card.getByText(/已标记拆除/).waitFor()
    await tap('取消选择')
    await tap('建设完成')
    const removed = await snapshot()
    assert.ok(difference(removed, original, 500, 850) > 10000)
    await tap('前后对比')
    const divider = page.getByLabel('建设前后分隔线')
    await divider.focus()
    await divider.press('End')
    const before = await snapshot()
    await divider.press('Home')
    const after = await snapshot()
    assert.ok(difference(before, after, 500, 850) > 10000)
    await divider.fill('62')
    await shot('split')
    await tap('关闭前后对比')
    await page.keyboard.press('Control+z')
    await settle()
    assert.ok(difference(await snapshot(), removed, 500, 850) > 10000)
    await tap('框选')
    await page.mouse.move(716, 300)
    await page.mouse.down()
    await page.mouse.move(1060, 544, { steps: 4 })
    await page.mouse.up()
    assert.match(await page.locator('.areaCosts').innerText(), /保留 1/)
    await tap('选择')
    console.log(
      '3D model selection, preserved footprint, clearing, undo, split viewport and box summary passed',
    )
  }
  if ((await coords.innerText()).includes('分层地形')) {
    await tap('规划助手')
    await tap('分层剖面')
    const panel = page.locator('dialog.design')
    await panel.getByLabel('顶面 Z', { exact: true }).fill('31')
    await tap('在 3D 查看 Z 31 以下')
    await shot('cut')
    await tap('剖切与楼层')
    await page.getByText(/最高显示层 Z 31/).waitFor()
    await tap('显示全部')
    await tap('剖切与楼层')
  }
  for (let i = 1; i < 6; i++) {
    await create(i)
    await shot('map' + i)
    console.log(i, await coords.innerText())
  }
  await create(5, true)
  if ((await coords.innerText()).includes('分层')) assert.match(await coords.innerText(), /去流体/)
  await shot('seabed')
  await page.route('**/api/design/volume/*', async (r) => {
    const res = await r.fetch()
    return r.fulfill({ response: res, json: { ...(await res.json()), fingerprints: [] } })
  })
  await create(0)
  assert.match(await coords.innerText(), /仅地表/)
  assert.deepEqual(errors, [])
  console.log('Six regions, cutaway, solid variant and mismatched-volume fallback passed')
} catch (e) {
  console.error(errors, (await page.locator('body').innerText()).slice(-380))
  await shot('failed')
  throw e
} finally {
  await browser.close()
  server.kill()
}
