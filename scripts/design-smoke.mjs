import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import assert from 'node:assert/strict'
const origin = 'http://127.0.0.1:' + (process.env.TEST_PORT || 5198)
const server = spawn(process.execPath, ['server.mjs'], {
  env: { ...process.env, PORT: new URL(origin).port },
})
const ready = once(server.stdout, 'data')
server.stderr.pipe(process.stderr)
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
const errors = []
page.setDefaultTimeout(12000)
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.log(e.stack)
})
page.on('console', (m) => {
  if (m.text().includes('本地模型不可用')) errors.push(m.text())
})
const button = (name) => page.getByRole('button', { name, exact: typeof name === 'string' }).first()
const tap = (name) => button(name).click()
const d = page.locator('dialog.design')
const field = (label) => d.getByLabel(label, { exact: true })
const side = () => d.locator('.d-side').innerText()
const open = () => tap('规划助手')
const close = () => tap('关闭规划助手')
const project = async () => {
  await page.locator('.project small').getByText('已保存').waitFor({ state: 'attached' })
  return page.evaluate(
    () =>
      new Promise((ok, fail) => {
        const r = indexedDB.open('pokopia-builds')
        r.onsuccess = () => {
          const q = r.result.transaction('projects').objectStore('projects').get(localStorage.lastProject)
          q.onsuccess = () => ok(q.result)
          q.onerror = fail
        }
      }),
  )
}
const state = async () => (await project()).spaces.world
async function shot(name) {
  await page.waitForTimeout(180)
  await page.screenshot({ path: '.cache/design-' + name + '.png' })
}
try {
  fs.mkdirSync('.cache', { recursive: true })
  await ready
  const lib = await (await page.request.get(origin + '/api/design/library')).json()
  const models = lib.models.includes('216fdf65')
  const objects = (await page.request.get(origin + '/api/design/objects/0')).ok()
  const volume = (await page.request.get(origin + '/api/design/volume/0')).ok()
  assert.equal((await page.request.get(origin + '/api/design/objects/6')).status(), 404)
  assert.equal((await page.request.get(origin + '/api/design/model/other')).status(), 404)
  assert.equal((await page.request.post(origin + '/api/design/library')).status(), 405)
  // Count real GPU draws for the tiled roof instead of relying on HTTP success.
  await page.addInitScript(() => {
    window.roofDraws = 0
    const original = WebGL2RenderingContext.prototype.drawElementsInstanced
    WebGL2RenderingContext.prototype.drawElementsInstanced = function (...args) {
      if (args[1] === 402 && args[4] > 20) window.roofDraws++
      return original.apply(this, args)
    }
  })
  await page.goto(origin)
  await open()
  await tap('入住检查')
  assert.match(await side(), /基础检查通过/)
  await d.getByText('切换门内外侧').click()
  assert.match(await side(), /围墙未闭合/)
  await tap('道路规划')
  assert.match(await side(), /预计可步行/)
  await tap('保存步道建议与中心')
  assert.equal((await state()).design.lines[0].kind, '步道')
  await tap('环境')
  await tap('湿润度')
  await tap('温度')
  await tap('电力交通')
  await tap('缆车')
  await tap('添加节点')
  await field('X').fill('157')
  await tap('添加节点')
  await tap('保存缆车线路')
  assert.equal((await state()).design.lines[1].points.length, 2)
  await tap('撤销上一步')
  assert.equal((await state()).design.lines.length, 1)
  await tap('重做上一步')
  assert.equal((await state()).design.lines.length, 2)
  await tap('铁轨')
  await field('X').fill('121')
  await field('Z').fill('62')
  await tap('添加节点')
  await field('X').fill('124')
  await tap('添加节点')
  await tap('保存铁轨线路')
  await tap(/沿线放置铁轨/)
  assert.equal((await state()).plan.items.filter((b) => b.id === 1463).length, 4)
  console.log('Door flood, path, environment, cable, rail, undo and redo passed')
  if (models) {
    await tap('外观')
    await field('外观物品').selectOption('1409')
    const expected = page.waitForResponse((r) => r.url().endsWith('/model/216fdf65'))
    await tap(/关联 216fdf65/)
    assert.equal((await expected).status(), 200)
    await tap('前往 3D 查看')
    await page.waitForFunction(() => window.roofDraws > 0)
    await shot('model')
    await open()
    await tap('外观')
    await field('外观物品').selectOption('1409')
    await tap('恢复基础外观')
    assert.equal((await state()).design.finishes[1409], undefined)
    console.log('Local textured mesh, GPU instancing and restore passed')
  }
  await tap('风格')
  await tap('滨海街区')
  await tap('原有布局')
  assert.ok(await button('应用风格并查看 3D').isDisabled())
  await tap('预览换装')
  await tap('应用风格并查看 3D')
  assert.ok((await state()).plan.items.some((b) => b.id === 454))
  await open()
  await tap('栖息地')
  await field('栖息地').selectOption('3')
  await d.locator('.d-map canvas').click({ position: { x: 736, y: 455 } })
  await shot('habitat')
  await tap(/标注栖息地/)
  assert.ok((await state()).zones.some((v) => v.name === '栖息地 · 绿色的草丛'))
  console.log('Set-based style and habitat placement passed')
  await tap('初始地图')
  await tap('新建方案')
  await open()
  await d.getByText(/累计高差 149 格/).waitFor()
  if (objects) await d.getByText(/物件落点/).waitFor()
  assert.match(await side(), /挖 70 格 · 填 79 格/)
  await tap('左上角')
  assert.match(await side(), /累计高差 497 格/)
  await tap('贴合地形')
  await shot('siting')
  if (objects) {
    await tap('核对该地块物件')
    await d.locator('.d-choice select').first().selectOption('保留')
    assert.equal((await state()).design.flags[0].action, '保留')
    await tap('撤销上一步')
    await d.locator('.d-choice select').first().selectOption('拆除')
    assert.equal((await state()).design.flags[0].action, '拆除')
  }
  if (volume) {
    await tap('分层剖面')
    await field('X').fill('135')
    await field('Y').fill('119')
    await field('顶面 Z').fill('31')
    await tap('应用到 Z 31')
    await tap('切换方向')
    await shot('slice')
    assert.deepEqual((await state()).design.voxels, [{ x: 135, z: 119, y: 30, id: -1 }])
  }
  await tap('智能选址')
  await d.getByText(/累计高差 149 格/).waitFor()
  await tap('应用蓝图并查看 3D')
  const saved = await state()
  assert.equal(Object.keys(saved.plan.ground).length, 480)
  assert.deepEqual(saved.base.items, [])
  await shot('blueprint')
  await page.reload()
  assert.deepEqual((await state()).design, saved.design)
  await tap('施工手册')
  if (volume || objects)
    await page
      .locator('.dialog')
      .getByText(/规划标记 ·/)
      .waitFor()
  const [csv] = await Promise.all([page.waitForEvent('download'), tap('导出 CSV')])
  if (volume) assert.match(fs.readFileSync(await csv.path(), 'utf8'), /挖空 × 1.*135.*119.*31/)
  await tap('关闭')
  await page.locator('.project button').click()
  const [backup] = await Promise.all([page.waitForEvent('download'), tap('导出备份')])
  await page
    .locator('input[type=file]')
    .setInputFiles({
      name: 'design.json',
      mimeType: 'application/json',
      buffer: fs.readFileSync(await backup.path()),
    })
  await page.locator('.dialog').waitFor({ state: 'hidden' })
  assert.deepEqual((await state()).design, saved.design)
  console.log('Geographic site comparison, persisted layers, CSV and JSON transfer passed', {
    objects,
    volume,
    models,
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.reload()
  await shot('small')
  await open()
  await tap('栖息地')
  await shot('small-garden')
  await tap('风格')
  assert.equal(await d.evaluate((el) => el.scrollWidth <= el.clientWidth), true)
  await close()
  await page.route('**/api/design/**', (r) => r.fulfill({ status: 404, json: {} }))
  await page.reload()
  await open()
  await tap('分层剖面')
  await d.getByText(/本机缺少分层/).waitFor()
  await tap('外观')
  await d.getByText(/未提供模型/).waitFor()
  await tap('智能选址')
  await d.locator('.d-choice').first().waitFor()
  assert.deepEqual(errors, [])
  console.log('Small screen and missing optional assets passed')
} catch (e) {
  console.log((await page.locator('body').innerText()).slice(-560))
  await shot('failure')
  throw e
} finally {
  await browser.close()
  server.kill()
}
