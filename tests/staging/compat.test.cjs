const { chromium } = require('playwright')
const test = require('node:test'),
  assert = require('node:assert/strict')
const { join } = require('node:path')
test('GitHub Pages subpath, production login, classic campus entry points and masked PIN reset', async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    args: ['--no-sandbox'],
  })
  try {
    const page = await browser.newPage({ serviceWorkers: 'block' })
    page.setDefaultTimeout(3000)
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    const base = 'https://allclub-code.github.io/allclub-atm/'
    const tasks = []
    await page.route('**/*', async (route) => {
      const req = route.request()
      if (req.url().startsWith(base)) {
        const path = new URL(req.url()).pathname.slice('/allclub-atm/'.length) || 'index.html'
        return route.fulfill({ path: join(__dirname, '../..', path) })
      }
      if (req.url().includes('.supabase.co/functions/v1/')) {
        const body = req.postDataJSON()
        tasks.push(body.op)
        return route.fulfill({
          json: {
            initialized: true,
            bankLocked: false,
            campuses:
              body.op === 'public' && req.url().endsWith('renaissance')
                ? { main: 'Main Campus', west: 'West Campus' }
                : { main: false, west: false },
          },
        })
      }
      return route.abort()
    })
    await page.goto(base)
    await page.locator('form[data-op=login]').waitFor()
    assert.equal(await page.locator('[name=secret]').getAttribute('type'), 'password')
    assert.equal(await page.locator('meta[name=synthetic]').count(), 0)
    for (const path of ['classic.html', 'main-campus.html', 'west-campus.html', 'dev.html']) {
      await page.goto(base + path)
      if (path.includes('campus')) await page.locator('#screen-role.active').waitFor()
      if (path === 'dev.html') await page.locator('#dev-password').waitFor()
      await page.evaluate(() => {
        window.requestClubPin('Synthetic')
      })
      await page.locator('dialog input[type=password]').waitFor()
      await page.keyboard.press('Escape')
      await page.waitForFunction(() => !document.querySelector('dialog[open]'))
    }
    assert(tasks.length >= 5)
    assert.deepEqual([...new Set(tasks)], ['public'])
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
  }
})
