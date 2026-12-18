const { chromium } = require('playwright')
const AxeBuilder = require('@axe-core/playwright').default
const test = require('node:test'),
  assert = require('node:assert/strict')
let browser, context, page
const errors = []
const click = async (action, id) =>
  page
    .locator('[data-do="' + action + '"]' + (id ? '[data-id="' + id + '"]' : '') + ':visible')
    .first()
    .click()
const go = (id) => click('go', id)
const input = (name, v) => page.locator('dialog [name="' + name + '"]').fill(v)
const submit = async () => {
  await page.locator('dialog [type=submit]').last().click()
  await page.waitForFunction(() => !document.body.hasAttribute('aria-busy'))
  const error = await page.locator('dialog [role=alert]').allTextContents()
  assert(!error.some((x) => x), error.join())
}
const login = async (role) => {
  await click('switch')
  await page.selectOption('[name=role]', role)
  await page.click('form [type=submit]')
  await page.waitForSelector('#rail')
}
test.before(async () => {
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    args: ['--no-sandbox'],
  })
  context = await browser.newContext()
  page = await context.newPage()
  page.setDefaultTimeout(4500)
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto(process.env.STAGE_URL || 'http://localhost:3000')
  await page.waitForSelector('meta[name=synthetic]', { state: 'attached' })
  await page.waitForSelector('.balance')
})
test.after(async () => {
  console.log('Runtime errors', errors)
  await browser.close()
  assert.deepEqual(errors, [])
})
test('desktop, Chromebook, phone, keyboard, color modes and accessibility', async () => {
  for (const width of [1440, 1366, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 840 })
    await page.waitForTimeout(240)
    assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth), String(width))
    if (width < 1041) {
      await click('menu')
      await page.keyboard.press('Escape')
      await page.waitForTimeout(220)
      assert(!(await page.locator('#rail').isVisible()))
    }
  }
  await page.setViewportSize({ width: 1300, height: 860 })
  await page.waitForTimeout(400)
  await click('transfer')
  await page.keyboard.press('Escape')
  assert(!(await page.locator('dialog').isVisible()))
  await click('theme')
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark')
  await click('theme')
  await page.waitForTimeout(350)
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze()
  assert.deepEqual(
    result.violations.map((v) => [v.id, v.nodes.map((n) => n.target)]),
    [],
  )
})
test('member navigation, transaction detail, transfer, store checkout, refund and preferences', async () => {
  for (const id of [
    'accounts',
    'payments',
    'goals',
    'learn',
    'cards',
    'insights',
    'settings',
    'support',
    'activity',
  ])
    await go(id)
  await page.fill('[name=search]', 'café')
  assert.equal(await page.locator('.transaction').count(), 1)
  await click('tx')
  await click('close')
  await go('overview')
  await click('transfer')
  await input('amount', '2.00')
  await submit()
  await page.waitForSelector('.receipt')
  await click('close')
  await go('shop')
  await click('add')
  await click('cart')
  await submit()
  await page.waitForSelector('.receipt')
  await click('close')
  await click('refund')
  await submit()
  await go('settings')
  await click('mode')
  await page.selectOption('[name=theme]', 'contrast')
  await submit()
  assert.equal(await page.locator('html').getAttribute('data-theme'), 'contrast')
  await click('theme')
})
test('staff menus, cash workflow, card print, discounts, coach and owner pages', async () => {
  await login('banker')
  await click('open')
  await input('amount', '100')
  await submit()
  await click('deposit')
  await input('amount', '12.50')
  await input('note', 'Field trip')
  await submit()
  await click('close')
  await click('issue')
  await page.locator('[name=members]').last().check()
  await submit()
  await page.waitForSelector('.physical svg')
  await click('close')
  for (const role of ['admin', 'store', 'dev']) {
    await login(role)
    const targets = await page
      .locator('#rail [data-do=go]')
      .evaluateAll((nodes) => nodes.map((x) => x.dataset.id))
    for (const id of targets) {
      await go(id)
      await page.waitForSelector('#rail [aria-current][data-id="' + id + '"]')
      assert(await page.locator('#content section').count(), role + id)
      await page.setViewportSize({ width: 360, height: 740 })
      await page.waitForTimeout(280)
      assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth), role + id)
      await page.setViewportSize({ width: 1300, height: 860 })
    }
  }
})
test('monthly statement, transaction CSV, coach response and ledger search', async () => {
  await login('member')
  await go('accounts')
  await click('statement')
  await submit()
  await page.getByText('Posted credits').waitFor()
  await page.evaluate(() => {
    window.print = () => {
      window.paper = document.querySelector('#paper').innerText
    }
  })
  await click('print')
  assert.match(await page.evaluate(() => window.paper), /Monthly statement/)
  await click('close')
  await go('activity')
  const download = page.waitForEvent('download')
  await click('csv')
  assert.match((await download).suggestedFilename(), /\.csv$/)
  await go('support')
  await click('ticket')
  await input('title', 'Portal question')
  await input('message', 'Where can I find my card?')
  await submit()
  await click('close')
  await login('admin')
  await go('support')
  await click('thread')
  await input('message', 'Use Cards in the sidebar.')
  await submit()
  await login('dev')
  await go('logs')
  await page.fill('[name=logSearch]', 'system')
  await click('snapshot')
  await submit()
  await page.waitForFunction(
    () => document.querySelectorAll('#content section')[2].querySelectorAll('.item').length >= 2,
  )
})
test('offline navigation excludes account and API data', async () => {
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.waitForSelector('.balance')
  await context.setOffline(true)
  await page.reload()
  await page.getByText('You’re offline').waitFor()
  assert(
    await page.evaluate(async () => {
      for (const name of await caches.keys())
        if ((await (await caches.open(name)).keys()).some((r) => r.url.includes('gateway'))) return false
      return true
    }),
  )
  await context.setOffline(false)
})
