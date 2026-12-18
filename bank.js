const $ = (s) => document.querySelector(s)
const app = $('#app'),
  modal = $('#dialog'),
  stage = !!$('meta[name=synthetic]')
const api = stage ? './gateway' : 'https://rirmnmcsdwtbtjpaopnb.supabase.co/functions/v1/renaissance'
const publishable = 'sb_publishable_b6jW-diuUtfYd_waKpO7OQ_Z39bfdPi'
const icon = (name, size = 20) =>
  name
    ? `<svg width="${size}" height="${size}" class="icon" aria-hidden="true"><use href="./assets/icons.svg#${name}"/></svg>`
    : ''
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const fmt = (v, opts) =>
  new Date(v).toLocaleDateString('en-US', opts || { month: 'short', day: 'numeric', year: 'numeric' })
const today = () => new Date().toISOString().slice(0, 10)
const money = (v) => Number(v || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD' })
const asCents = (x) => Math.round(Number(x || 0) * 100)
const cash = (v) => money(v / 100)
const badge = (name, tone = 'blue') => `<span class="badge ${tone}">${icon(name, 20)}</span>`
const btn = (action, label, glyph = '', cls = 'button', id = '') =>
  `<button type="button" class="${cls}" data-do="${action}" data-id="${esc(id)}">${icon(glyph, 18)}${esc(label)}</button>`
const ib = (action, glyph, title, id = '') =>
  `<button type="button" data-do="${action}" data-id="${esc(id)}" class="icon-button" aria-label="${esc(title)}" title="${esc(title)}">${icon(glyph, 21)}</button>`
const link = (target, label) =>
  `<button class="link" data-do="go" data-id="${target}">${label} ${icon('chevron-right', 16)}</button>`
const empty = (s) => `<p class="empty">${esc(s)}</p>`
const row = (a, b = '', cls = '') => `<div class="row ${cls}">${a}${b}</div>`
const stack = (...a) => `<div class="stack">${a.join('')}</div>`
const group = (...a) => `<div class="group">${a.join('')}</div>`
const card = (title, body, tools = '', cls = '') =>
  `<section class="panel ${cls}">${title ? row(`<h2>${esc(title)}</h2>`, tools, 'heading') : ''}${body}</section>`
const brand = `<div class="brand"><img src="assets/accu.svg" alt="" width="48"><div>All Club<small>CREDIT UNION</small></div></div>`
const opts = (pairs, value = '') =>
  Object.entries(pairs)
    .map(
      ([k, v]) => `<option value="${esc(k)}" ${String(value) === k ? 'selected' : ''}>${esc(v)}</option>`,
    )
    .join('')
const select = (name, title, options, value) =>
  `<label>${esc(title)}<select name="${name}" required>${opts(options, value)}</select></label>`
const field = (name, title, type = 'text', value = '', extra = 'required') =>
  `<label>${esc(title)}<input type="${type}" name="${name}" value="${esc(value)}" ${extra} maxlength="300"></label>`
const tick = (name, title, on) =>
  `<label class="check"><input type="checkbox" name="${name}" ${on ? 'checked' : ''}>${esc(title)}</label>`
const amount = (title = 'Amount ($)', v = '', min = '0.01') =>
  field('amount', title, 'number', v, `required step="0.01" min="${min}" inputmode="decimal"`)
const pin = (name = 'pin', title = 'New PIN') =>
  field(
    name,
    title,
    'password',
    '',
    'required inputmode="numeric" pattern="[0-9]{4,6}" autocomplete="new-password"',
  )
const hidden = (name, v) => `<input type="hidden" name="${name}" value="${esc(v)}">`
const source = (title = 'From', v = 'checking') =>
  select('from', title, { checking: 'Checking', savings: 'Savings' }, v)
const memberInput = () =>
  field('member', 'Member number', 'text', '', 'required placeholder="Enter account number"')
const submit = (label) => `<button class="button primary" type="submit">${esc(label)}</button>`
const rights = (f) => s.rights?.includes(f)
const available = (a, fn) => (a?.length ? a.map(fn).join('') : empty('Nothing here yet.'))
const find = (list, id) => list?.find((x) => String(x.id) === id)
const roleNames = {
  member: 'Member',
  banker: 'Teller',
  admin: 'Coach',
  store: 'Seller',
  dev: 'Developer',
}
let sessionTimer,
  lastRead = 0
let s = {},
  m = {},
  token = '',
  campuses = { main: 'Main Campus', west: 'West Campus' },
  page = 'overview',
  busy = false,
  conceal = false,
  period = 30,
  filter = '',
  offset = 0,
  account = '',
  search = '',
  cart = {},
  discount = null,
  health = null,
  staffModule,
  noticeTimer,
  epoch = 0,
  retry,
  theme = 'light'
try {
  theme = localStorage.getItem('accu-mode') || theme
} catch {}
function setTheme(t) {
  theme = t
  document.documentElement.dataset.theme = t
  try {
    localStorage.setItem('accu-mode', t)
  } catch {}
}
setTheme(theme)
function toast(message) {
  clearTimeout(noticeTimer)
  $('#toast').textContent = message
  noticeTimer = setTimeout(() => ($('#toast').textContent = ''), 4800)
}
function reset() {
  clearTimeout(sessionTimer)
  app.classList.remove('expanded')
  epoch++
  token = ''
  s = {}
  m = {}
  health = null
  cart = {}
  discount = retry = null
  search = filter = account = ''
  offset = 0
  modal.close()
  modal.innerHTML = ''
  $('#paper').replaceChildren()
  app.replaceChildren()
}
async function call(body) {
  if (!navigator.onLine) throw Error('You are offline. Reconnect before continuing.')
  let r
  try {
    r = await fetch(api, {
      method: 'POST',
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(15000),
      headers: {
        'content-type': 'application/json',
        ...(stage ? {} : { apikey: publishable }),
        ...(token ? { 'x-accu-session': token } : {}),
      },
      body: JSON.stringify(body),
    })
    const result = await r.json()
    if (r.ok) return result
    throw Object.assign(Error(result.error || 'Request rejected.'), { status: r.status })
  } catch (e) {
    if (e.status && e.status < 500) throw e
    throw Object.assign(
      Error(
        body.id
          ? 'Unconfirmed. Check activity or retry the same request.'
          : 'Could not reach campus banking. Try again shortly.',
      ),
      { uncertain: true },
    )
  }
}
function adopt(result) {
  lastRead = Date.now()
  if (result.token) {
    token = result.token
    clearTimeout(sessionTimer)
    sessionTimer = setTimeout(
      () => {
        login()
        toast('Session ended. Please sign in again.')
      },
      45 * 60 * 1000,
    )
  }
  const { token: ignored, print, receipt, ...rest } = result
  s = rest
  m = s.member || {}
  campuses = s.campuses
}
function login() {
  reset()
  app.innerHTML = `<main class="signin" id="content"><section class="welcome">${brand}<div><h1>Campus banking</h1><p>All Club Credit Union · School banking simulation</p></div></section>
 <section class="loginbox"><h2>${stage ? 'Explore the simulation' : 'Sign in'}</h2>
 <form data-op="${stage ? 'demo' : 'login'}">${select('campus', 'Campus', campuses)}${select('role', 'Portal', roleNames)}
 ${stage ? '<p>Isolated preview with sample accounts. All changes stay in staging.</p>' : `<div class="stack" id="creds">${credentials('member')}</div>`}
 <div role="alert"></div>${submit(stage ? 'Enter preview' : 'Sign in')}</form>
 ${stage ? '' : '<p><a href="./classic.html">Classic campus services</a></p>'}
 <small>School use only. Never enter real financial details.</small></section></main>`
}
function credentials(role) {
  return (
    (role === 'member'
      ? field('username', 'Member number', 'text', '', 'required autocomplete="off"')
      : field(
          'username',
          'Username',
          'text',
          role === 'dev' ? 'dev' : '',
          ['store', 'banker'].includes(role)
            ? 'autocomplete="off" placeholder="Leave blank for shared access"'
            : 'required autocomplete="username"',
        )) +
    (role === 'dev'
      ? field('secret', 'Password', 'password', '', 'required autocomplete="current-password"')
      : pin('secret', 'PIN'))
  )
}
const menu = {
  overview: ['Overview', 'layout-dashboard'],
  accounts: ['Accounts', 'wallet'],
  activity: ['Transactions', 'arrow-left-right'],
  payments: ['Payments', 'send'],
  cards: ['Cards', 'credit-card'],
  goals: ['Savings goals', 'target'],
  insights: ['Spending', 'chart-pie'],
  shop: ['School store', 'shopping-bag'],
  learn: ['Learning hub', 'graduation-cap'],
  support: ['Help & support', 'headset'],
  settings: ['Settings', 'settings'],
  alerts: ['Notifications', 'bell'],
  desk: ['Workstation', 'layout-dashboard'],
  people: ['Members', 'users'],
  drawer: ['Cash drawer', 'banknote'],
  reports: ['Reports', 'file-text'],
  classes: ['Classrooms', 'graduation-cap'],
  sales: ['Orders', 'shopping-bag'],
  catalog: ['Inventory', 'package'],
  admin: ['Command center', 'shield-check'],
  logs: ['System activity', 'activity'],
  announcements: ['Announcements', 'megaphone'],
}
function navList() {
  if (s.role === 'member')
    return [
      ['Banking', ['overview', 'accounts', 'activity', 'payments', 'cards']],
      ['Tools', ['goals', 'insights', 'shop', 'learn']],
    ]
  const dev = s.role === 'dev'
  return [
    [
      'Workspaces',
      [
        'desk',
        ...(s.members ? ['people'] : []),
        ...(rights('cash') || rights('approve') ? ['drawer'] : []),
        ...(rights('teach') ? ['classes'] : []),
        ...(rights('sell') ? ['sales', 'catalog'] : []),
        ...(rights('announce') ? ['announcements'] : []),
        'reports',
      ],
    ],
    ...(dev ? [['System', ['admin', 'logs']]] : []),
  ]
}
function nav(key) {
  const [title, name] = menu[key]
  return `<button data-do="go" data-id="${key}" ${page === key ? 'aria-current="page"' : ''}>${icon(name)}${title}</button>`
}
const avatar = () =>
  esc(
    s.name
      .split(/\s+/)
      .slice(0, 2)
      .map((x) => x[0])
      .join('')
      .toUpperCase(),
  )
function render() {
  const dev = s.role === 'dev',
    member = s.role === 'member'
  const title =
    page === 'overview'
      ? `Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, ${esc((m.nickname || s.name).split(' ')[0])}`
      : menu[page][0]
  const view = views[page] || (() => staffModule.view(ctx()))
  app.classList.remove('expanded')
  app.innerHTML = `<button class="veil" tabindex="-1" aria-label="Close navigation" data-do="menu"></button>
 <aside id="rail">${brand}<nav aria-label="Banking">${navList()
   .map(([label, keys]) => `<h2>${label}</h2>${keys.map(nav).join('')}`)
   .join('')}</nav>
 <nav class="foot" aria-label="Preferences">${member || rights('support') ? nav('support') : ''}${nav('settings')}
 <button data-do="logout">${icon('log-out')}Sign out</button></nav>
 <div class="simulation">${icon('shield-check', 17)}School banking simulation</div></aside>
 <div class="workspace">
 <header><div class="group">${ib('menu', 'menu', 'Menu')}<button class="campus" data-do="campus">${icon('landmark', 21)}<img class="mobile-mark" src="assets/accu.svg" alt="All Club"><span>${esc(campuses[s.campus])}<small>School simulation</small></span>${icon('chevron-down', 16)}</button></div>
 <div class="controls">${stage ? btn('switch', 'Preview', '', 'preview') : ''}${ib('theme', theme === 'dark' ? 'sun' : 'moon', 'Change appearance')}
 <div class="bell ${m.notifications?.some((x) => !x.read) ? 'unread' : ''}">${ib('alerts', 'bell', 'Notifications')}</div>
 <button class="profile" data-do="profile"><span class="avatar">${avatar()}</span><span>${esc(s.name)}<small>${roleNames[s.role]}</small></span>${icon('chevron-down', 16)}</button>
 </div></header>
 <main id="content" tabindex="-1"><div class="title"><h1>${title}</h1>${row(icon('calendar-days', 17), fmt(new Date(), { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }), 'date')}</div>
 ${view()}</main></div>`
  document.title = menu[page][0] + ' · All Club Credit Union'
}
function go(target) {
  page = target
  offset = 0
  search = filter = account = ''
  modal.close()
  render()
  scrollTo(0, 0)
  $('#content').focus({ preventScroll: true })
}
const txs = () => m.transactions || []
const show = (v) => (conceal ? '••••••' : money(v))
const total = () => cash(asCents(m.checking) + asCents(m.savings))
const typeOf = (t) => t.category || 'Other'
function overview() {
  return `<div class="dashboard"><section class="balance">
 <div class="total"><div class="group">Total balance ${ib('hide', conceal ? 'eye-off' : 'eye', conceal ? 'Show balances' : 'Hide balances')}</div>
 <strong>${conceal ? '••••••' : total()}</strong></div>
 <div class="wallets">${['checking', 'savings'].map((w, j) => `<button data-do="account" data-id="${w}">${badge(j ? 'piggy-bank' : 'wallet', 'glass')}<span>${j ? 'Savings' : 'Checking'}<b>${show(m[w])}</b></span></button>`).join('')}</div>
 </section>${card(
   'Quick actions',
   `<div class="quick">${[
     ['transfer', 'arrow-left-right', 'Transfer', 'blue'],
     ['send', 'send', 'Send money', 'wine'],
     ['bill', 'receipt-text', 'Pay a bill', 'teal'],
     ['mycard', 'credit-card', 'My card', 'purple'],
   ]
     .map(([id, g, l, t]) => `<button data-do="${id}">${badge(g, t)}${l}</button>`)
     .join('')}</div>`,
   '',
   'quickpanel',
 )}
 <div class="stack">${card('Recent transactions', transactions(txs().slice(0, 6)), link('activity', 'View all'), 'recent')}
 ${card('Savings goals', goals(true), link('goals', 'View all'))}</div>
 <div class="stack">${spending()}${card('Upcoming payments', scheduled(), link('payments', 'View all'))}</div></div>`
}
function transactions(arr) {
  return available(arr, (t, j) => {
    const [glyph, tone] =
      t.amount > 0
        ? ['arrow-down-left', 'teal']
        : t.type === 'Transfer'
          ? ['arrow-left-right', 'blue']
          : {
              'Food & drink': ['coffee', 'peach'],
              Shopping: ['shopping-bag', 'purple'],
              Activities: ['volleyball', 'blue'],
              Bills: ['receipt-text', 'wine'],
            }[typeOf(t)] || ['arrow-up-right', 'silver']
    return `<button class="item transaction" data-do="tx" data-id="${esc(t.id ?? txs().indexOf(t))}">${badge(glyph, tone)}<span class="grow"><b>${esc(t.note || t.type)}</b><small>${esc(t.account || t.type)}</small></span><span class="txdate">${esc(fmt(t.date, { month: 'short', day: 'numeric' }))}</span><b class="amount ${t.amount > 0 ? 'positive' : ''}">${t.amount > 0 ? '+' : '−'}${show(Math.abs(t.amount))}</b></button>`
  })
}
const hues = ['#173d72', '#a32e52', '#5c96cc', '#67b6ae', '#ad8838', '#8567c5']
function expenses() {
  return Object.entries(m.spend?.[period] || {}).sort((a, b) => b[1] - a[1])
}
function spending() {
  const data = expenses(),
    sum = data.reduce((n, [, x]) => n + x, 0)
  let pos = 0
  const arcs = data
    .map(([name, n], j) => {
      const pct = (100 * n) / sum
      const out = `<circle cx="60" cy="60" r="51" stroke="${hues[j]}" stroke-width="14" pathLength="100" stroke-dasharray="${Math.max(0.1, pct - 0.7)} 100" stroke-dashoffset="${-pos}"><title>${esc(name)} · ${Math.round(pct)}%</title></circle>`
      pos += pct
      return out
    })
    .join('')
  const body = `<div class="ring"><svg viewBox="0 0 120 120" fill="none" aria-hidden="true">${arcs || '<circle cx="60" cy="60" r="51" stroke="var(--line)" stroke-width="14"/>'}</svg><div><b>${conceal ? '••••' : cash(sum)}</b><small>Total spent</small></div></div>
 <div class="legend">${data.map(([name, n], j) => `<button data-do="category" data-id="${esc(name)}"><i style="background:${hues[j]}"></i>${esc(name)}<b>${conceal ? '••••' : cash(n)}</b></button>`).join('') || empty('No spending in this period.')}</div>`
  return card(
    'Spending',
    body,
    `<select class="period" aria-label="Spending period" name="period">${opts({ 7: 'Last 7 days', 30: 'Last 30 days', 90: 'Last 90 days' }, period)}</select>`,
    'spending',
  )
}
function goals(short = false) {
  return available(
    (m.goals || []).slice(0, short ? 2 : undefined),
    (g) =>
      `<div class="item">${badge(/trip/i.test(g.name) ? 'bus' : 'laptop', 'purple')}<div class="grow">${row(`<b>${esc(g.name)}</b>`, `<small>${show(g.saved)} / ${show(g.target)}</small>`)}<progress aria-label="${esc(g.name)}" value="${Number(g.saved)}" max="${Number(g.target)}"></progress></div>${!short && g.saved < g.target ? ib('save', 'plus', 'Add savings', g.id) : ''}</div>`,
  )
}
const scheduled = (all = false) =>
  available(
    m.bills?.filter((b) => all || b.status === 'Scheduled'),
    (b) =>
      row(
        `<div><b>${esc(b.title)}</b><small>${esc(b.date)} · ${esc(b.status)}</small></div>`,
        group(
          cash(b.cents),
          b.status === 'Scheduled' ? ib('cancelBill', 'x', 'Cancel payment', b.id) : '',
        ),
        'item',
      ),
  )
async function readHistory(limit = Infinity) {
  const member = m,
    rev = s.revision
  while (member.transactions?.length < Math.min(member.historyCount, limit)) {
    const { rows } = await call({ op: 'history', start: member.transactions.length, revision: rev })
    if (member !== m || !rows.length) throw Error('Account changed. Refresh and try again.')
    member.transactions.push(...rows)
  }
}
function filtered() {
  return txs().filter(
    (t) =>
      (!account || t.account === account) &&
      (!filter || typeOf(t) === filter) &&
      [t.note, t.type, t.amount, t.date].join(' ').toLowerCase().includes(search.toLowerCase()),
  )
}
function records() {
  const list = filtered()
  return (
    transactions(list.slice(offset, offset + 12)) +
    row(
      offset ? btn('prev', 'Previous') : '',
      offset + 12 < list.length || txs().length < m.historyCount ? btn('next', 'Next') : '',
    )
  )
}
const printTools = () =>
  group(ib('csv', 'download', 'Export CSV'), ib('print', 'printer', 'Print or save as PDF'))
function accounts() {
  return stack(
    `<div class="two">${['checking', 'savings'].map((w) => card(w === 'checking' ? 'Checking' : 'Savings', `<h2 class="big">${show(m[w])}</h2><p>Available · Current ${show(m[w])}</p><p>Member ${esc(s.account)}</p>` + btn('account', 'Transactions', 'arrow-right', 'button', w), badge(w === 'checking' ? 'wallet' : 'piggy-bank'))).join('')}</div>`,
    card(
      'Account services',
      group(
        btn('transfer', 'Transfer', 'arrow-left-right', 'button primary'),
        btn('withdraw', 'Withdraw', 'banknote-arrow-up'),
        btn('statement', 'Monthly statement', 'file-text'),
      ),
    ),
    card('Pending payments', scheduled()),
  )
}
function cardView() {
  const active = s.cards.find((x) => ['active', 'issued'].includes(x.status))
  const name = m.design || 'Navy'
  return (
    `<div class="two">${card(
      'Virtual debit card',
      `<div class="debit ${esc(name)}">${row('<b>ALL CLUB</b>', icon('credit-card', 26))}<strong>ACCU　••••　${esc(active?.last4 || '—')}</strong>${row(esc(m.name), 'SIMULATION')}</div>
 <p>${active?.status === 'issued' ? 'Awaiting activation' : !active ? 'No active card' : m.cardFrozen ? 'Locked' : 'Active'} · School use only</p>` +
        group(
          active?.status === 'issued'
            ? btn('activate', 'Activate card', 'check', 'button primary')
            : active
              ? btn('lock', m.cardFrozen ? 'Unlock card' : 'Lock card', 'lock-keyhole', 'button primary')
              : '',
          btn('design', 'Design', 'palette'),
        ),
    )}
 ${card('Card controls', stack(`<p>Daily spending limit · ${cash(m.limit ?? 25000)}<br>Daily purchases · ${m.countLimit ?? 10}</p>`, btn('limits', 'Change limits', 'settings'), m.replacement ? '<p>Replacement requested</p>' : btn('replace', 'Request replacement', 'credit-card'), active ? btn('lost', 'Report lost or stolen', 'shield-alert', 'button danger') : ''))}</div>` +
    card('Card transactions', transactions(txs().filter((t) => t.type === 'Card purchase')))
  )
}
function store() {
  const categories = Object.fromEntries(s.products.map((p) => [p.category, p.category]))
  return stack(
    card(
      'Campus catalog',
      row(
        select('category', 'Category', { '': 'All categories', ...categories }, filter),
        btn(
          'cart',
          'Cart (' + Object.values(cart).reduce((a, x) => a + x, 0) + ')',
          'shopping-cart',
          'button primary',
        ),
      ),
    ),
    `<div class="catalog">${available(
      s.products.filter((p) => !filter || p.category === filter),
      (p) =>
        card(
          p.title,
          `<div class="product ${esc(p.image)}">${icon({ shirt: 'shirt', book: 'notebook-pen', bottle: 'bottle-wine', pencil: 'pencil' }[p.image], 68)}</div><p>${esc(p.category)} · ${p.stock} left</p>` +
            row(
              `<b>${cash(p.price)}</b>`,
              p.stock ? btn('add', 'Add', 'plus', 'button', p.id) : 'Sold out',
            ),
        ),
    )}</div>`,
    card('Orders', orders()),
  )
}
function orders() {
  return available(s.orders, (o) =>
    row(
      `<div><b>${o.items.map((x) => esc(x.title) + ' × ' + x.qty).join(', ')}</b><small>${fmt(o.date)} · ${esc(o.status)} · ${cash(o.total)}</small></div>`,
      group(
        ib('orderReceipt', 'receipt-text', 'Order receipt', o.id),
        s.role === 'member'
          ? ['Ordered', 'Fulfilled'].includes(o.status)
            ? btn('refund', 'Request refund', '', 'button', o.id)
            : ''
          : o.status === 'Ordered'
            ? btn('fulfill', 'Fulfill', '', 'button', o.id)
            : o.status === 'Refund requested'
              ? btn('approveRefund', 'Refund', '', 'button', o.id)
              : '',
      ),
      'item',
    ),
  )
}
const views = {
  overview,
  accounts,
  cards: cardView,
  shop: store,
  activity: () =>
    card(
      'Account activity',
      group(
        field('search', 'Search', 'search', search, 'placeholder="Name or amount"'),
        select(
          'account',
          'Account',
          { '': 'All accounts', checking: 'Checking', savings: 'Savings' },
          account,
        ),
        select(
          'filter',
          'Category',
          { '': 'All categories', ...Object.fromEntries(txs().map((t) => [typeOf(t), typeOf(t)])) },
          filter,
        ),
      ) + `<div id="records">${records()}</div>`,
      printTools(),
    ),
  goals: () => card('My goals', goals(), btn('goal', 'New goal', 'plus', 'button primary')),
  payments: () =>
    stack(
      card(
        'Move money',
        group(
          btn('send', 'Send money', 'send', 'button primary'),
          btn('transfer', 'Transfer', 'arrow-left-right'),
          btn('bill', 'Pay a bill', 'receipt-text'),
        ),
      ),
      card('Scheduled payments', scheduled(true)),
      card(
        'Recent payments',
        transactions(
          txs()
            .filter((t) => ['Bill', 'Payment', 'Member Payment'].includes(t.type))
            .slice(0, 20),
        ),
      ),
    ),
  insights: () =>
    `<div class="two">${spending()}${card('Monthly budget', budget(), btn('budget', 'Set budget', 'plus'))}</div>`,
  learn: () =>
    stack(
      card(
        'Money lesson',
        `<p>${asCents(m.savings) < asCents(m.checking) ? 'Try moving 10% of your checking balance (' + cash(Math.round(asCents(m.checking) / 10)) + ') to savings. Setting money aside first can help cover unexpected costs.' : 'You have at least as much in savings as in checking. Pick a savings goal and divide the remaining amount by the number of weeks until you need it.'}</p>` +
          btn('quiz', 'Check your knowledge', 'graduation-cap'),
      ),
      card(
        'Assignments & challenges',
        available(s.classes, (g) =>
          row(
            `<div><b>${esc(g.title)}</b><p>${esc(g.task)}</p><small>Save ${cash(g.target)} · ${asCents(m.savings) >= g.target ? 'Target reached' : 'Keep saving'}</small></div>`,
            m.assignments?.[g.id] ? 'Completed' : btn('complete', 'Mark done', '', 'button', g.id),
            'item',
          ),
        ),
      ),
    ),
  support: () =>
    stack(
      card(
        'Support tickets',
        available(s.tickets, (t) =>
          row(
            `<div><b>${esc(t.title)}</b><small>${esc(t.id)} · ${esc(t.status)} · ${esc(t.assigned || 'Unassigned')}</small></div>`,
            btn('thread', 'Open', 'messages-square', 'button', t.id),
            'item',
          ),
        ),
        s.member ? btn('ticket', 'New ticket', 'plus', 'button primary') : '',
      ),
      card(
        'The Pack',
        '<p>Open The Pack here and sign in separately. Keep account details and PINs private. If chat is unavailable, use a campus ticket above.</p>' +
          btn('pack', 'Open The Pack', 'messages-square'),
      ),
    ),
  alerts: () =>
    stack(
      card(
        'Campus announcements',
        available(s.announcements, (a) => `<p>${esc(a.message)}</p>`),
      ),
      s.member
        ? card(
            'Notifications',
            available(m.notifications, (n) =>
              row(
                `<div><b>${esc(n.message || n.msg || n.text)}</b><small>${fmt(n.date)} · ${n.read ? 'Read' : 'Unread'}</small></div>`,
                icon(n.read ? 'check-check' : 'bell'),
                'item',
              ),
            ),
            btn('read', 'Mark all read'),
          )
        : '',
    ),
  settings: () =>
    stack(
      card(
        'Profile',
        `<p>${esc(s.name)} · ${roleNames[s.role]} · ${esc(campuses[s.campus])}</p>` +
          group(
            s.member
              ? btn('preferences', 'Edit preferences', 'settings') + btn('pin', 'Change PIN', 'key-round')
              : '',
            btn('logout', 'Sign out', 'log-out'),
          ),
      ),
      card(
        'Appearance & app',
        group(
          btn('mode', 'Appearance', 'contrast'),
          btn('install', 'Install instructions', 'smartphone'),
          btn('refresh', 'Refresh', 'refresh-cw'),
        ),
      ),
      card(
        'All Club Credit Union',
        '<p>School banking simulation · Project Renaissance 2.0.0 · Goldtide</p>' +
          (stage
            ? '<p>Staging · Sample accounts only</p>'
            : '<a href="./classic.html">Classic services, scanner & rewards</a>'),
      ),
    ),
}
function budget() {
  const spent = m.monthCents || 0
  return m.budget
    ? `<p>${cash(spent)} of ${cash(m.budget)} spent this month</p><progress aria-label="Budget used" value="${spent}" max="${m.budget}"></progress><h2>${cash(m.budget - spent)} remaining</h2>`
    : empty('Set a monthly spending target to track how much you have left.')
}

function dialog(title, body, wide = false) {
  modal.classList.toggle('wide', wide)
  modal.innerHTML =
    row(`<h2 id="dialog-title">${esc(title)}</h2>`, ib('close', 'x', 'Close'), 'heading') + body
  if (!modal.open) modal.showModal()
}
function form(op, title, body = '', label = 'Confirm') {
  dialog(
    title,
    `<form data-op="${op}">${body || '<p>Confirm this change to the school simulation.</p>'}<div role="alert"></div>${group(btn('close', 'Cancel'), submit(label))}</form>`,
  )
}
function receipt(title, body, extras = '') {
  dialog(
    title,
    `<div class="receipt">${body}<p>All Club · School banking simulation</p></div>` +
      group(btn('print', 'Print / PDF', 'printer'), extras),
  )
}
function printable(title, body) {
  $('#paper').innerHTML =
    brand +
    `<h1>${esc(title)}</h1><p>${esc(campuses[s.campus])} · ${fmt(new Date())} · School banking simulation</p>` +
    body
  window.print()
  $('#paper').replaceChildren()
}
function exportCSV(rows) {
  const keys = [...new Set(rows.flatMap(Object.keys))]
  const cell = (v) => {
    let value = String(v ?? '')
    if (typeof v === 'string' && /^\s*[=+\-@]/.test(value)) value = "'" + value
    return '"' + value.replaceAll('"', '""') + '"'
  }
  const csv = [keys, ...rows.map((r) => keys.map((k) => r[k]))]
    .map((r) => r.map(cell).join(','))
    .join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  a.download = 'All-Club-' + page + '-' + today() + '.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
function basket() {
  const lines = Object.entries(cart)
    .filter(([id, n]) => n > 0 && find(s.products, id))
    .map(([id, qty]) => ({ id, qty }))
  const total = Math.round(
    (lines.reduce((v, l) => v + find(s.products, l.id).price * l.qty, 0) *
      (100 - (discount?.percent || 0))) /
      100,
  )
  return { lines, total }
}
function openCart() {
  const { lines, total } = basket()
  dialog(
    'Shopping cart',
    available(lines, (l) =>
      row(
        `<div><b>${esc(find(s.products, l.id).title)}</b><small>${cash(find(s.products, l.id).price)} each</small></div>`,
        group(ib('remove', 'minus', 'Remove one', l.id), l.qty, ib('more', 'plus', 'Add one', l.id)),
        'item',
      ),
    ) +
      (lines.length
        ? `<form data-op="quote">${group(field('code', 'Discount code', 'text', discount?.code || ''), submit('Apply'))}<div role="alert"></div></form>
 <form data-op="order"><p>Checking · ${discount ? discount.percent + '% discount · ' : ''}Total <b>${cash(total)}</b></p><div role="alert"></div>${submit('Pay ' + cash(total))}</form>`
        : ''),
  )
}
function ctx() {
  return {
    s,
    page,
    health,
    esc,
    fmt,
    group,
    row,
    stack,
    card,
    field,
    select,
    hidden,
    tick,
    amount,
    memberInput,
    source,
    pin,
    form,
    btn,
    ib,
    icon,
    rights,
    available,
    money,
    cash,
    orders,
    printTools,
    exportCSV,
    find,
    dialog,
    printable,
    call,
    toast,
    go,
  }
}
function action(a, id, b) {
  const t = find(txs(), id) || txs()[Number(id)]
  switch (a) {
    case 'close':
      modal.close()
      return
    case 'menu':
      app.classList.toggle('expanded')
      if (app.classList.contains('expanded')) $('#rail nav button').focus()
      else $('header button').focus()
      return
    case 'go':
      return go(id)
    case 'logout':
    case 'switch':
    case 'campus': {
      if (a === 'campus')
        return dialog(
          'Select campus',
          '<p>Changing campuses signs you out.</p>' +
            Object.entries(campuses)
              .map(([k, v]) => btn('choose', v, k === s.campus ? 'check' : 'landmark', 'item', k))
              .join(''),
        )
      call({ op: 'logout' }).catch(() => {})
      return login()
    }
    case 'choose': {
      const role = s.role
      action('logout')
      $('[name=campus]').value = id
      $('[name=role]').value = role
      if (!stage) $('#creds').innerHTML = credentials(role)
      else return run({ op: 'demo', role, campus: id })
      return
    }
    case 'profile':
      return dialog(
        s.name,
        stack(
          btn('go', 'Settings', 'settings', 'button', 'settings'),
          btn('logout', 'Sign out', 'log-out'),
        ),
      )
    case 'alerts':
      return go('alerts')
    case 'theme':
      setTheme(theme === 'light' ? 'dark' : 'light')
      return render()
    case 'mode':
      return form(
        'mode',
        'Appearance',
        select('theme', 'Color mode', { light: 'Light', dark: 'Dark', contrast: 'High contrast' }, theme),
        'Apply',
      )
    case 'install':
      return dialog(
        'Install All Club',
        '<p>In Chrome or Edge, open the browser menu and choose Install or Add to Home screen. On iPhone or iPad, use Safari’s Share menu and select Add to Home Screen.</p><p>A connection is required to sign in or make a payment.</p>',
      )
    case 'refresh':
      return run({ op: 'state' })
    case 'hide':
      conceal = !conceal
      return render()
    case 'account':
    case 'category':
      go('activity')
      if (a === 'account') account = id
      else filter = id
      return render()
    case 'next':
    case 'prev':
      offset += a === 'next' ? 12 : -12
      $('#records').innerHTML = records()
      return
    case 'csv':
      return s.member ? exportCSV(filtered()) : staffModule.action(a, id, ctx())
    case 'print':
      return printable(
        modal.open ? $('#dialog-title').textContent : menu[page][0],
        modal.open
          ? modal.querySelector('.receipt').outerHTML
          : page === 'activity'
            ? transactions(filtered())
            : $('#content').innerHTML,
      )
    case 'statement':
      return form(
        'statement',
        'Monthly statement',
        field(
          'month',
          'Statement month',
          'month',
          today().slice(0, 7),
          `required max="${today().slice(0, 7)}"`,
        ),
        'View statement',
      )
    case 'tx':
      return receipt(
        'Transaction details',
        `<h2>${money(t.amount)}</h2><p>${esc(t.note || t.type)}</p><p>${esc(t.account)} · ${esc(t.type)} · Posted</p><p>${esc(fmt(t.date))} · Ref ${esc(t.ref || t.id)}</p>`,
        t.id ? btn('dispute', 'Dispute', 'shield-alert', 'button', t.id) : '',
      )
    case 'transfer':
      return form(
        a,
        'Transfer money',
        source('Move from') +
          `<p id="destination">To savings · ${show(m.checking)} available</p>` +
          amount(),
        'Transfer',
      )
    case 'send':
      return form(
        a,
        'Send money',
        memberInput() +
          source() +
          amount() +
          field('note', 'Note (optional)', 'text', '', '') +
          '<small>Use the recipient’s exact member number, including for other campuses.</small>',
        'Send payment',
      )
    case 'withdraw':
      return form(a, 'ATM withdrawal', source() + amount())
    case 'bill':
      return form(
        a,
        'Pay a bill',
        field('title', 'Payee') +
          source() +
          amount() +
          field('date', 'Payment date', 'date', today(), `required min="${today()}"`) +
          '<small>Today’s payment posts now. Future payments await the school’s processing run. Dates use UTC.</small>',
        'Save payment',
      )
    case 'cancelBill':
      return form(a, 'Cancel scheduled payment?', hidden('bill', id))
    case 'goal':
      return form(
        a,
        'New savings goal',
        field('title', 'Goal name') + amount('Target ($)'),
        'Create goal',
      )
    case 'save':
      return form(
        a,
        'Add to ' + find(m.goals, id).name,
        hidden('goal', id) + amount() + '<small>Moves funds from savings into the goal.</small>',
      )
    case 'budget':
      return form(a, 'Monthly budget', amount('Monthly spending limit ($)'), 'Save budget')
    case 'mycard':
      return go('cards')
    case 'design':
      return form(
        a,
        'Card design',
        select(
          'design',
          'Choose a finish',
          { Navy: 'Midnight navy', Burgundy: 'Burgundy', Silver: 'Silver' },
          m.design,
        ),
      )
    case 'limits':
      return form(
        a,
        'Daily limits',
        amount('Spending limit ($)', (m.limit ?? 25000) / 100) +
          field('count', 'Maximum purchases', 'number', m.countLimit ?? 10, 'min="1" max="100" required'),
      )
    case 'lock':
    case 'activate':
    case 'replace':
    case 'lost':
      return form(
        a,
        {
          lock: m.cardFrozen ? 'Unlock this card?' : 'Lock this card?',
          activate: 'Activate your new card?',
          lost: 'Revoke all cards and request replacement?',
          replace: 'Request a replacement?',
        }[a],
      )
    case 'add':
    case 'more':
    case 'remove':
      cart[id] = Math.max(
        0,
        Math.min(find(s.products, id).stock, (cart[id] || 0) + (a === 'remove' ? -1 : 1)),
      )
      if (a === 'add') {
        render()
        toast('Cart updated.')
      } else {
        render()
        openCart()
      }
      return
    case 'cart':
      return openCart()
    case 'orderReceipt': {
      const o = find(s.orders, id)
      return receipt(
        'Order receipt',
        `<p>${fmt(o.date)} · ${esc(o.status)}</p>${o.items.map((x) => row(esc(x.title) + ' × ' + x.qty, cash(x.qty * x.price), 'item')).join('')}<b>Total paid · ${cash(o.total)}</b><p>Order ${esc(o.id)}</p>`,
      )
    }
    case 'refund':
    case 'fulfill':
    case 'approveRefund':
      return form(
        a,
        {
          refund: 'Request refund?',
          fulfill: 'Mark order fulfilled?',
          approveRefund: 'Refund order and restore stock?',
        }[a],
        hidden('order', id) + `<p>${cash(find(s.orders, id).total)} · ${esc(id)}</p>`,
      )
    case 'preferences':
      return form(
        a,
        'Preferences',
        field('nickname', 'Preferred first name', 'text', m.nickname || '', '') +
          tick('activity', 'Activity reminders', m.preferences?.activity !== false) +
          tick('browser', 'Browser alerts on this device', m.preferences?.browser),
      )
    case 'pin':
      return form(
        a,
        'Change PIN',
        pin('old', 'Current PIN') +
          pin() +
          pin('confirm', 'Confirm new PIN') +
          '<small>You will need to sign in again.</small>',
      )
    case 'read':
      return run({ op: a })
    case 'quiz':
      return form(
        a,
        'Budget practice',
        select('answer', 'You save $12 a week. How long to reach $60?', {
          3: '3 weeks',
          5: '5 weeks',
          7: '7 weeks',
        }),
        'Check answer',
      )
    case 'complete':
      return form(a, 'Mark assignment complete?', hidden('group', id))
    case 'ticket':
    case 'dispute':
      return form(
        'ticket',
        id ? 'Dispute transaction' : 'New ticket',
        (id ? hidden('transaction', id) : field('title', 'Subject')) +
          field('message', 'What happened?') +
          '<small>Never include passwords, PINs or card codes.</small>',
        'Submit ticket',
      )
    case 'thread': {
      const item = find(s.tickets, id)
      return dialog(
        item.title,
        available(
          item.messages,
          (x) => `<p><b>${esc(x.from)}</b> · ${fmt(x.date)}<br>${esc(x.message)}</p>`,
        ) +
          (item.status === 'Closed'
            ? '<p>Closed</p>'
            : `<form data-op="reply">${hidden('ticket', id)}${field('message', 'Reply')}<div role="alert"></div>${submit('Send reply')}</form>` +
              (rights('support')
                ? group(
                    btn('claim', 'Assign to me', '', 'button', id),
                    btn('resolve', 'Close ticket', '', 'button', id),
                  )
                : '')),
      )
    }
    case 'claim':
    case 'resolve':
      return form(a, a === 'claim' ? 'Assign ticket?' : 'Close ticket?', hidden('ticket', id))
    case 'pack':
      return dialog(
        'The Pack',
        '<p>Use your separate Pack account. If sign-in or chat is unavailable, close this window and use a campus ticket.</p><iframe title="The Pack" sandbox="allow-scripts allow-same-origin allow-forms" referrerpolicy="no-referrer" src="https://thepack-app.github.io/"></iframe>',
        true,
      )
    case 'retry':
      return retry ? run(retry) : null
    case 'reload':
      return location.reload()
    default:
      return staffModule?.action(a, id, ctx())
  }
}
function reportError(e, form) {
  if (e.status === 401 && token) login()
  const target = form?.isConnected ? form.querySelector('[role=alert]') : null
  if (target) target.textContent = e.message
  else toast(e.message)
}
async function run(data, form) {
  if (busy) return
  if (data.op === 'mode') {
    setTheme(data.theme)
    modal.close()
    render()
    return
  }
  if (data.op === 'quiz')
    return dialog(
      'Budget practice',
      data.answer === '5'
        ? '<p>Correct. Five weeks at $12 gives you $60.</p>'
        : '<p>Divide the goal by the weekly savings. $60 ÷ $12 = 5 weeks.</p>',
    )
  if (data.op === 'search') {
    const current = epoch
    try {
      const result = await call(data)
      if (current === epoch)
        dialog(
          'Organization search',
          available(result.matches, (x) =>
            row(
              '<div><b>' + esc(x.title) + '</b><small>' + esc(x.reference) + '</small></div>',
              esc(x.kind) + ' · ' + esc(campuses[x.scope] || x.scope),
              'item',
            ),
          ),
        )
    } catch (e) {
      reportError(e, form)
    }
    return
  }
  if (data.op === 'statement') {
    const entries = txs().filter((t) => t.date?.slice(0, 7) === data.month)
    const credits = entries.filter((t) => t.amount > 0).reduce((n, t) => n + asCents(t.amount), 0)
    const debits = entries.filter((t) => t.amount < 0).reduce((n, t) => n - asCents(t.amount), 0)
    const summary =
      row('Posted credits', cash(credits), 'item') +
      row('Posted debits', cash(debits), 'item') +
      row('Net change', cash(credits - debits), 'item')
    return receipt(
      'Monthly statement',
      `<p>${esc(s.name)} · ${esc(s.account)} · ${esc(data.month)}</p>` + summary + transactions(entries),
    )
  }
  const auth = ['login', 'demo'].includes(data.op)
  if (!auth && data.op !== 'state' && !data.id) data.id = crypto.randomUUID()
  if (data.op === 'pin') {
    if (data.confirm !== data.pin) return reportError(Error('PINs do not match.'), form)
    delete data.confirm
  }
  if (data.op === 'preferences' && data.browser) {
    if (!('Notification' in window) || (await Notification.requestPermission()) !== 'granted')
      return reportError(Error('Allow browser notifications or clear the checkbox.'), form)
  }
  if (data.op === 'order' && !data.cart) {
    const { lines, total } = basket()
    Object.assign(data, { cart: lines, total, code: discount?.code || '' })
  }
  const current = epoch
  busy = true
  document.body.setAttribute('aria-busy', 'true')
  try {
    const result = await call(data)
    if (current !== epoch) return
    if (result.reauth) {
      login()
      toast('Saved. Please sign in again.')
      return
    }
    const previous = m.notifications?.[0]?.id
    if (result.role !== 'member') staffModule ??= await import('./workstation.js')
    if (current !== epoch) return
    adopt(result)
    if (!auth && s.member && ['cards', 'activity', 'payments'].includes(page)) await readHistory()
    if (current !== epoch) return
    if (auth) page = s.role === 'member' ? 'overview' : 'desk'
    if (data.op === 'order') {
      cart = {}
      discount = null
    }
    retry = null
    modal.close()
    if (page === 'logs' || page === 'admin') health = await call({ op: 'health' })
    if (current !== epoch) return
    render()
    if (data.op === 'quote') {
      discount = { code: data.code, percent: result.receipt.percent }
      openCart()
      return
    }
    if (result.print) {
      dialog(
        'Print issued cards',
        `<div class="receipt sheet">${result.print.map((x) => `<div class="physical">${brand}<b>${esc(x.name)}</b>${window.allclubBarcode(x.token)}<small>School simulation only · Keep private</small></div>`).join('')}</div><p>Codes appear once. Print now and keep them private.</p>` +
          btn('print', 'Print / PDF', 'printer'),
      )
      return
    }
    if (
      !auth &&
      m.preferences?.browser &&
      (m.preferences.activity !== false || m.notifications?.[0]?.type === 'Security') &&
      'Notification' in window &&
      Notification.permission === 'granted' &&
      m.notifications?.[0]?.id !== previous
    ) {
      try {
        new Notification('All Club', { body: 'You have a new campus banking notification.' })
      } catch {}
    }
    if (result.receipt) {
      const r = result.receipt
      if (r.verified)
        return receipt('Card verified', '<p>Active card confirmed for ' + esc(r.verified) + '</p>')
      if (r.total != null || r.ticket || r.member)
        return receipt(
          result.repeated ? 'Previously confirmed' : 'Confirmed',
          `<h2>${r.total != null ? money(r.total) : esc(r.ticket || r.member)}</h2><p>${esc(r.op)} · ${fmt(r.date)}</p><small>Ref ${esc(r.id)}</small>`,
        )
      toast(result.repeated ? 'Already confirmed.' : 'Changes saved.')
    } else if (!auth) toast('Up to date.')
  } catch (e) {
    if (current !== epoch) return
    if (e.uncertain && data.id && !data.pin && data.op !== 'verify') {
      retry = data
      dialog(
        'Confirmation unavailable',
        '<p>Review your account activity before submitting another payment. A retry uses this same request number.</p>' +
          group(btn('retry', 'Retry safely', 'refresh-cw'), btn('close', 'Close')),
      )
    } else reportError(e, form)
  } finally {
    busy = false
    document.body.removeAttribute('aria-busy')
  }
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-do]')
  if (!b || busy) return
  try {
    const { do: a, id } = b.dataset
    if (
      s.member &&
      ((a === 'go' && ['activity', 'cards', 'payments'].includes(id)) ||
        ['statement', 'category', 'account'].includes(a)) &&
      txs().length < m.historyCount
    ) {
      busy = true
      document.body.setAttribute('aria-busy', 'true')
      try {
        await readHistory()
      } finally {
        busy = false
        document.body.removeAttribute('aria-busy')
      }
    }
    if (a === 'go' && ['admin', 'logs'].includes(id)) {
      const pending = epoch
      const report = await call({ op: 'health' })
      if (pending !== epoch) return
      health = report
    }
    await action(a, id, b)
  } catch (err) {
    reportError(err)
  }
})
document.addEventListener('submit', (e) => {
  e.preventDefault()
  const f = e.target,
    fd = new FormData(f),
    data = Object.fromEntries(fd)
  for (const el of f.querySelectorAll('input[type=checkbox]'))
    data[el.name] = el.name === 'members' ? fd.getAll('members') : el.checked
  for (const el of f.querySelectorAll('input[type=password]')) el.value = ''
  run({ ...data, op: f.dataset.op }, f)
})
document.addEventListener('change', ({ target: t }) => {
  if (t.name === 'role' && $('#creds')) $('#creds').innerHTML = credentials(t.value)
  if (t.name === 'period') {
    period = Number(t.value)
    render()
  }
  if (t.name === 'category' && t.tagName === 'SELECT') {
    filter = t.value
    render()
  }
  if (t.name === 'from' && $('#destination'))
    $('#destination').textContent =
      'To ' + (t.value === 'checking' ? 'savings' : 'checking') + ' · ' + show(m[t.value]) + ' available'
  if (t.name === 'account' || t.name === 'filter') {
    if (t.name === 'account') account = t.value
    else filter = t.value
    offset = 0
    $('#records').innerHTML = records()
  }
})
document.addEventListener('input', ({ target: t }) => {
  if (t.name === 'search') {
    search = t.value
    offset = 0
    $('#records').innerHTML = records()
  }
  if (t.name === 'logSearch')
    for (const x of document.querySelectorAll('#content .item'))
      x.hidden = !x.textContent.toLowerCase().includes(t.value.toLowerCase())
  if (t.name === 'rosterSearch')
    for (const x of document.querySelectorAll('[data-person]'))
      x.hidden = !x.textContent.toLowerCase().includes(t.value.toLowerCase())
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && app.classList.contains('expanded')) action('menu')
})
modal.addEventListener('close', () => {
  if (!modal.open) {
    modal.replaceChildren()
    retry = null
  }
})
function network() {
  const n = $('#network')
  n.hidden = navigator.onLine
  n.textContent = navigator.onLine ? '' : 'Offline · Changes require a connection.'
}
window.addEventListener('online', network)
window.addEventListener('offline', network)
network()
document.addEventListener('visibilitychange', () => {
  if (
    !document.hidden &&
    token &&
    !busy &&
    !modal.open &&
    navigator.onLine &&
    Date.now() - lastRead > 60000
  )
    run({ op: 'state' })
})
window.addEventListener('pagehide', () => {
  if (token) login()
})
if ('serviceWorker' in navigator) {
  navigator.serviceWorker
    .register('./sw.js')
    .then((reg) => {
      reg.onupdatefound = () => {
        const worker = reg.installing
        worker.onstatechange = () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller)
            dialog(
              'Update available',
              '<p>Finish your work, then close all All Club tabs and reopen to update.</p>',
            )
        }
      }
    })
    .catch(() => {})
}
try {
  if (stage) await run({ op: 'demo', role: 'member', campus: 'main' })
  else campuses = (await call({ op: 'public' })).campuses
} catch {
  toast('Service unavailable. Use classic services while V2 is offline.')
}
if (!token) login()
