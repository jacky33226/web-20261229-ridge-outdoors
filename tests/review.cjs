// Regression cases for the December 29 review. No persistent Chrome profile is used.
const assert = require('node:assert/strict')
const { chromium } = require('playwright')
const axe = require('axe-core')
const url = process.argv[2] || 'http://127.0.0.1:49168/'
const key = 'ridge-outdoors-20261229-v1'
const act = (p, key, root = '') =>
  p
    .locator(root + ' [data-act="' + key + '"]:visible')
    .first()
    .click()
const snapshot = (p) => p.evaluate((key) => JSON.parse(localStorage.getItem(key)), key)
const badge = async (p, n) =>
  p.waitForFunction((n) => document.querySelector('#counter')?.textContent === String(n), n)
const open = async (p) => {
  await p.goto(url, { timeout: 30000 })
  await p.locator('.grid').waitFor()
}
const warning = async (p, root) => {
  const el = p.locator(root + ' [role=alert]:visible')
  assert.equal(await el.count(), 1, 'missing persistent storage warning in ' + root)
  assert.match(await el.innerText(), /重新整理/)
  assert.ok(await el.getByRole('button', { name: /重試/ }).isVisible())
  await p.waitForFunction(() => !document.querySelector('#toast.show'))
  assert.ok(await el.isVisible())
  assert.ok(
    await el.evaluate(
      (e) => e.getBoundingClientRect().bottom <= innerHeight && e.scrollWidth <= e.clientWidth + 1,
    ),
  )
}
async function sync(a, b) {
  await act(a, 'quick:chair')
  await act(b, 'fav:flask')
  await Promise.all([a.reload(), b.reload()])
  for (const p of [a, b]) await p.locator('[data-act="fav:flask"][aria-pressed=true]').waitFor()
  for (const p of [a, b]) {
    const saved = await snapshot(p)
    assert.equal(saved.bag.chair, 1, 'Grove was lost when the other tab saved Drift')
    assert.deepEqual(saved.fav, ['flask'])
    await badge(p, 1)
    assert.equal(await p.locator('[data-act="fav:flask"]').getAttribute('aria-pressed'), 'true')
  }
  await Promise.all([act(a, 'quick:tent'), act(b, 'quick:flask')])
  await Promise.all([badge(a, 3), badge(b, 3)])
  await act(b, 'bag', 'header')
  await act(a, 'quick:lantern')
  await b.locator('dialog [data-act="remove:lantern"]').waitFor()
  await act(b, 'close')
  await Promise.all([act(a, 'quick:chair'), act(b, 'quick:chair')])
  await Promise.all([badge(a, 6), badge(b, 6)])
  await a.reload()
  assert.deepEqual((await snapshot(a)).bag, { chair: 3, tent: 1, flask: 1, lantern: 1 })
}
// Force navigation while writes are queued. The holder must survive both reloads.
async function interrupted(a, b) {
  const holder = await a.context().newPage()
  await open(holder)
  await holder.evaluate(
    (key) =>
      new Promise((ready) => {
        navigator.locks.request(
          key,
          () =>
            new Promise((release) => {
              window.release = release
              ready()
            }),
        )
      }),
    key,
  )
  try {
    await Promise.all([act(a, 'quick:chair'), act(b, 'fav:flask')])
    await Promise.all([a, b].map((p) => p.reload({ waitUntil: 'commit' })))
  } finally {
    await holder.evaluate(() => window.release())
    await holder.close()
  }
  for (const p of [a, b]) {
    await badge(p, 1)
    await p.locator('[data-act="fav:flask"][aria-pressed=true]').waitFor()
    const data = await snapshot(p)
    assert.deepEqual(data.bag, { chair: 1 })
    assert.deepEqual(data.fav, ['flask'])
    assert.equal(await p.evaluate((key) => sessionStorage.getItem(key + ':in-flight'), key), null)
  }
}
async function legacy(a, b) {
  const old = {
    lang: 1,
    bag: { chair: 2 },
    fav: ['tent'],
    pack: [
      { id: 'flask', done: true },
      { text: '手套', done: false },
    ],
    orders: [{ date: 123456789, method: 'pickup', bag: { cook: 1 } }],
  }
  await a.evaluate(({ key, old }) => localStorage.setItem(key, JSON.stringify(old)), { key, old })
  await a.reload()
  await act(a, 'quick:daypack')
  await badge(a, 3)
  await badge(b, 3)
  assert.deepEqual(await snapshot(a), { ...old, bag: { chair: 2, daypack: 1 } })
  await act(b, 'list', 'header')
  assert.equal(await b.locator('.checkrow input').first().isChecked(), true)
  assert.match(await b.locator('.checkrow').last().innerText(), /手套/)
}
async function quota(a, b) {
  await a.setViewportSize({ width: 320, height: 740 })
  await a.evaluate(() => {
    const original = Storage.prototype.setItem
    window.restoreWrites = () => {
      Storage.prototype.setItem = original
    }
    Storage.prototype.setItem = function () {
      throw new DOMException('Full', 'QuotaExceededError')
    }
  })
  await act(a, 'quick:chair')
  await badge(a, 1)
  assert.doesNotMatch(await a.locator('#toast').innerText(), /已加入購物袋/)
  await warning(a, 'header')
  await act(a, 'bag', 'header')
  await warning(a, 'dialog')
  await act(a, 'checkout')
  await warning(a, 'dialog')
  await act(a, 'confirm')
  await a.locator('.receipt').waitFor()
  await warning(a, 'dialog')
  const receipt = await a.locator('.receipt .flex b').first().innerText()
  await act(a, 'retry', 'dialog')
  await a.evaluate(() => navigator.locks.request('ridge-outdoors-20261229-v1', () => {}))
  await warning(a, 'dialog')
  await act(b, 'quick:flask')
  await badge(b, 1)
  await a.evaluate(() => window.restoreWrites())
  await act(a, 'retry', 'dialog')
  await a.locator('dialog [role=alert]').waitFor({ state: 'hidden' })
  await a.reload()
  await badge(a, 1)
  await act(a, 'history', 'footer')
  assert.equal(await a.locator('.receipt').count(), 1)
  assert.equal(await a.locator('.receipt .flex b').first().innerText(), receipt)
  const data = await snapshot(a)
  assert.equal(data.orders.length, 1)
  assert.deepEqual(data.orders[0].bag, { chair: 1 })
  assert.deepEqual(data.bag, { flask: 1 })
}
async function draft(a, b) {
  await act(a, 'list', 'header')
  await act(a, 'preset:hike')
  await a.locator('.checkrow').nth(1).waitFor()
  const input = a.locator('#custom input')
  const box = a.locator('.checkrow input').first()
  await input.fill('防風外套')
  await box.check()
  await a.locator('progress[value="1"]').waitFor()
  assert.equal(await input.inputValue(), '防風外套')
  await box.uncheck()
  await a.locator('progress[value="0"]').waitFor()
  assert.equal(await input.inputValue(), '防風外套')
  await act(a, 'unpack:1')
  await a.locator('.checkrow').nth(1).waitFor({ state: 'detached' })
  assert.equal(await input.inputValue(), '防風外套')
  await act(b, 'list', 'header')
  await act(b, 'preset:night')
  await a.locator('.checkrow').nth(3).waitFor()
  assert.equal(await input.inputValue(), '防風外套')
  await input.press('Enter')
  await a.getByText('防風外套', { exact: false }).first().waitFor()
  assert.equal(await input.inputValue(), '')
  await a.reload()
  assert.equal((await snapshot(a)).pack.filter((r) => r.text === '防風外套').length, 1)
}
async function labels(a) {
  await a.addScriptTag({ content: axe.source })
  for (const [index, label] of ['繁中', 'EN', '日本語'].entries()) {
    if (index) {
      await act(a, 'drop:lang-menu')
      await act(a, 'lang:' + index, '#lang-menu')
    }
    const trigger = a.locator('[data-act="drop:lang-menu"]')
    await trigger.filter({ hasText: label }).waitFor()
    assert.equal(await trigger.innerText(), label)
    const failures = await a.evaluate(async () =>
      (
        await window.axe.run(document, {
          runOnly: { type: 'rule', values: ['label-content-name-mismatch'] },
        })
      ).violations.flatMap((v) => v.nodes.map((n) => n.target)),
    )
    assert.deepEqual(failures, [], label + ' axe label-content-name-mismatch')
    assert.ok((await trigger.getAttribute('aria-label')).includes(label))
  }
}
;(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  try {
    for (const test of [sync, interrupted, legacy, quota, draft, labels]) {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        reducedMotion: 'reduce',
      })
      context.setDefaultTimeout(4000)
      const pages = await Promise.all([context.newPage(), context.newPage()])
      const errors = []
      for (const p of pages) p.on('pageerror', (e) => errors.push(e.message))
      try {
        await Promise.all(pages.map(open))
        await test(...pages)
        assert.deepEqual(errors, [])
        console.log('PASS', test.name)
      } catch (err) {
        console.error('FAIL', test.name, err.message.slice(0, 500), errors)
        process.exitCode = 1
      } finally {
        await context.close()
      }
    }
  } finally {
    await browser.close()
  }
})().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
