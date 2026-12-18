// The presentation layer is isolated from the campus forms and their authorization handlers.
;(() => {
  'use strict'
  const host = document.getElementById('screen-member')
  const refresh = window.refreshMemberUI
  if (!host?.attachShadow || !refresh) return
  let root,
    surface,
    m,
    period = 30,
    conceal = false,
    lastOverview = ''
  const tab = (id) => document.querySelector('#member-tabs [data-tab="m-' + id + '"]')
  const query = (selector) => root.querySelector(selector)
  const available = (a, fn) => (a?.length ? a.map(fn).join('') : empty('Nothing here yet.'))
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
      .map(([k, v]) => `<option value="${esc(k)}" ${String(value) === k ? 'selected' : ''}>${esc(v)}</option>`)
      .join('')
  let entries = []
  const txs = () => entries
  const show = (v) => (conceal ? '••••••' : money(v))
  const total = () => cash(asCents(m.checking) + asCents(m.savings))
  const typeOf = (t) => {
    const type = String(t.type || '')
    if (/withdraw/i.test(type)) return 'Withdrawals'
    if (/bill/i.test(type)) return 'Bills'
    if (/payment|sent/i.test(type)) return 'Payments'
    if (/purchase|shop|store|order/i.test(type)) return 'Shopping'
    if (/loan/i.test(type)) return 'Loans'
    return 'Other'
  }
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
     ['bill', 'receipt-text', 'Bill planner', 'teal'],
     ['mycard', 'credit-card', 'My card', 'purple'],
   ]
     .map(([id, g, l, t]) => `<button data-do="${id}">${badge(g, t)}${l}</button>`)
     .join('')}</div>`,
   '',
   'quickpanel',
 )}
 <div class="stack">${card('Recent transactions', transactions(txs().slice(0, 6)), link('history', 'View all'), 'recent')}
 ${card('Savings goals', goals(true), link('goals', 'View all'))}</div>
 <div class="stack">${spending()}${card('Upcoming payments', scheduled(), link('bills', 'View all'))}</div></div>`
  }
  function transactions(arr) {
    return available(arr, (t) => {
      const [glyph, tone] =
        t.amount > 0
          ? ['arrow-down-left', 'teal']
          : t.type === 'Transfer'
            ? ['arrow-left-right', 'blue']
            : {
                Withdrawals: ['banknote', 'peach'],
                Shopping: ['shopping-bag', 'purple'],
                Payments: ['send', 'blue'],
                Bills: ['receipt-text', 'wine'],
              }[typeOf(t)] || ['arrow-up-right', 'silver']
      return `<button class="item transaction" data-do="tx" data-id="${txs().indexOf(t)}">${badge(glyph, tone)}<span class="grow"><b>${esc(t.note || t.type)}</b><small>${esc(t.account || t.type)}</small></span><span class="txdate">${esc(fmt(t.date, { month: 'short', day: 'numeric' }))}</span><b class="amount ${t.amount > 0 ? 'positive' : ''}">${t.amount > 0 ? '+' : '−'}${show(Math.abs(t.amount))}</b></button>`
    })
  }
  const hues = ['#173d72', '#a32e52', '#5c96cc', '#67b6ae', '#ad8838', '#8567c5']

  function outflows() {
    const cutoff = new Date()
    cutoff.setHours(0, 0, 0, 0)
    cutoff.setDate(cutoff.getDate() - period + 1)
    return txs().filter(
      (t) => t.amount < 0 && !/transfer|goal|adjustment/i.test(t.type) && new Date(t.date) >= cutoff,
    )
  }
  function expenses() {
    const sums = new Map()
    for (const t of outflows()) {
      const key = typeOf(t)
      sums.set(key, (sums.get(key) || 0) + asCents(-t.amount))
    }
    return [...sums.entries()].sort((a, b) => b[1] - a[1])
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

  function scheduled() {
    const bills = (m.v5Bills || [])
      .filter((b) => b.active)
      .sort((a, b) => String(a.due).localeCompare(String(b.due)))
    if (!bills.length) return empty('No upcoming bills.')
    return available(bills.slice(0, 3), (b) =>
      row(
        badge('calendar', 'blue') +
          '<div class="grow"><b>' +
          esc(b.name) +
          '</b><small>' +
          esc(b.due) +
          '</small></div>',
        '<b>' + show(b.amount) + '</b>',
        'item',
      ),
    )
  }
  const navigation = {
    home: ['Overview', 'layout-dashboard'],
    transact: ['Banking', 'arrow-left-right'],
    history: ['Transactions', 'history'],
    payments: ['Pay members', 'send'],
    card: ['My card', 'credit-card'],
    goals: ['Savings goals', 'target'],
    insights: ['Insights', 'chart-pie'],
    rewards: ['Rewards', 'gift'],
    v5: ['Club Lab', 'store'],
    notifs: ['Alerts', 'bell'],
    settings: ['Settings', 'settings'],
  }
  function nav(id) {
    const [label, glyph] = navigation[id]
    return btn('go', label, glyph, 'nav-item', id)
  }
  function mount() {
    const shell = document.createElement('template')
    shell.innerHTML =
      '<link rel="stylesheet" href="./overview.css?v=renaissance">' +
      '<div class="surface" data-theme="light">' +
      '<button class="veil" tabindex="-1" aria-label="Close navigation" data-do="menu"></button>' +
      '<aside id="rail">' +
      brand +
      '<nav aria-label="Banking"><h2>Banking</h2>' +
      ['home', 'transact', 'history', 'payments', 'card'].map(nav).join('') +
      '<h2>Explore</h2>' +
      ['goals', 'insights', 'rewards', 'v5'].map(nav).join('') +
      '</nav>' +
      '<nav class="foot" aria-label="Account">' +
      nav('notifs') +
      nav('settings') +
      btn('logout', 'Sign out', 'log-out', 'nav-item') +
      '</nav>' +
      '<div class="simulation">' +
      icon('shield-check', 17) +
      'School banking simulation</div></aside>' +
      '<div class="workspace"><header><div class="group">' +
      ib('menu', 'menu', 'Menu') +
      '<div class="campus">' +
      icon('landmark', 21) +
      '<img class="mobile-mark" src="assets/accu.svg" alt="All Club"><span>' +
      esc(CAMPUS_NAME) +
      '<small>School simulation</small></span></div></div>' +
      '<div class="controls">' +
      ib('theme', 'moon', 'Appearance') +
      '<div class="bell">' +
      ib('go', 'bell', 'Notifications', 'notifs') +
      '</div>' +
      '<button class="profile" data-do="go" data-id="settings" aria-label="Member settings"><span class="avatar"></span><span class="name"></span>' +
      icon('chevron-right', 16) +
      '</button>' +
      '</div></header><main id="content" tabindex="-1"><div id="summary"></div>' +
      '<slot name="bank-pages"></slot></main></div><dialog aria-labelledby="detail-title"></dialog></div>'
    host.querySelectorAll(':scope > .tab-panel').forEach((panel) => (panel.slot = 'bank-pages'))
    root = host.attachShadow({ mode: 'open' })
    root.append(shell.content)
    surface = query('.surface')
    host.dataset.shell = 'true'
    query('header [data-do=menu]').setAttribute('aria-controls', 'rail')
    root.addEventListener('click', handleClick)
    root.addEventListener('change', (e) => {
      if (e.target.matches('.period')) {
        period = Number(e.target.value)
        sync()
        query('.period')?.focus({ preventScroll: true })
      }
    })
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && surface.classList.contains('expanded')) toggleMenu(false)
    })
    const narrow = window.matchMedia('(max-width:1040px)')
    narrow.addEventListener('change', () => toggleMenu(false))
    try {
      setTheme(localStorage.getItem('accu-appearance'))
    } catch {}
  }
  function setTheme(value) {
    const theme = ['dark', 'contrast'].includes(value) ? value : 'light'
    surface.dataset.theme = theme
    query('[data-do=theme]').innerHTML = icon({ dark: 'moon', contrast: 'contrast', light: 'sun' }[theme], 21)
  }
  function toggleMenu(open) {
    surface.classList.toggle('expanded', open)
    query('.workspace').inert = open
    const button = query('header [data-do=menu]')
    button.setAttribute('aria-expanded', String(open))
    if (open) query('#rail [aria-current]')?.focus()
    else button.focus({ preventScroll: true })
  }
  function sync() {
    const page = document.querySelector('#member-tabs .tab.active')?.dataset.tab?.slice(2) || 'home'
    for (const button of root.querySelectorAll('nav [data-id]')) {
      if (button.dataset.id === page) button.setAttribute('aria-current', 'page')
      else button.removeAttribute('aria-current')
    }
    const name = String(m.name || 'Member').trim()
    query('.name').innerHTML = esc(name) + '<small>Member</small>'
    query('.avatar').textContent = name
      .split(/\s+/)
      .slice(0, 2)
      .map((x) => x[0])
      .join('')
      .toUpperCase()
    query('.bell').classList.toggle('unread', Boolean(m.notifications?.some((x) => !x.read)))
    const summary = query('#summary')
    summary.hidden = page !== 'home'
    if (page !== 'home') return
    const now = new Date()
    const title =
      'Good ' +
      (now.getHours() < 12 ? 'morning' : now.getHours() < 18 ? 'afternoon' : 'evening') +
      ', ' +
      esc(String(m.nickname || name).split(' ')[0])
    const date = fmt(now, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })
    const status = m.locked ? 'Account locked' : m.cardFrozen ? 'Card frozen' : ''
    const html =
      '<div class="title"><h1>' +
      title +
      '</h1>' +
      row(icon('calendar-days', 17), date, 'date') +
      '</div>' +
      (status ? '<strong role="status">' + status + '</strong>' : '') +
      overview()
    if (lastOverview !== html) {
      lastOverview = html
      summary.innerHTML = html
    }
  }
  function go(page, focus) {
    const target = tab(page)
    if (!target) return
    target.click()
    query('#content').focus({ preventScroll: true })
    window.scrollTo(0, 0)
    if (focus) {
      const field = document.getElementById(focus)
      field?.scrollIntoView({ block: 'center' })
      field?.focus({ preventScroll: true })
    }
  }
  function showDialog(title, body) {
    const dialog = query('dialog')
    dialog.innerHTML =
      row('<h2 id="detail-title">' + esc(title) + '</h2>', ib('close', 'x', 'Close'), 'heading') + body
    if (!dialog.open) dialog.showModal()
  }
  function handleClick(event) {
    const button = event.target.closest('button[data-do]')
    if (!button || button.getRootNode() !== root) return
    const { do: action, id } = button.dataset
    const dialog = query('dialog')
    if (action === 'menu') return toggleMenu(!surface.classList.contains('expanded'))
    if (surface.classList.contains('expanded')) toggleMenu(false)
    switch (action) {
      case 'logout':
        return window.logout()
      case 'close':
        return dialog.close()
      case 'theme':
        return showDialog(
          'Appearance',
          stack(
            ...['Light', 'Dark', 'High contrast'].map((label, i) =>
              btn(
                'appearance',
                label,
                ['sun', 'moon', 'contrast'][i],
                'button',
                ['light', 'dark', 'contrast'][i],
              ),
            ),
          ),
        )
      case 'appearance':
        setTheme(id)
        try {
          localStorage.setItem('accu-appearance', id)
        } catch {}
        return dialog.close()
      case 'go':
        if (id === 'bills') return go('v5', 'v5-bill-name')
        return go(id)
      case 'transfer':
        return go('transact', 'tr-from')
      case 'send':
        return go('payments', 'pay-member')
      case 'mycard':
        return go('card')
      case 'bill':
        return go('v5', 'v5-bill-name')
      case 'account':
        document.getElementById('tx-account-filter').value = id
        document.getElementById('tx-range').value = 'all'
        document.getElementById('tx-search').value = ''
        go('history')
        return window.renderDetailedTransactions()
      case 'hide':
        conceal = !conceal
        host.toggleAttribute('data-concealed', conceal)
        sync()
        return query('[data-do=hide]').focus({ preventScroll: true })
      case 'category':
        return showDialog(id, transactions(outflows().filter((t) => typeOf(t) === id)))
      case 'tx': {
        const t = txs()[Number(id)]
        if (!t) return
        return showDialog(
          'Transaction details',
          stack(
            ...[
              ['Description', t.note || t.type],
              ['Type', t.type],
              ['Date', fmt(t.date)],
              ['Account', t.account],
              ['Amount', show(t.amount)],
            ].map(([k, v]) => row('<span>' + k + '</span>', '<b>' + esc(v) + '</b>', 'item')),
          ),
        )
      }
    }
  }
  // Let the existing app populate and authorize every member panel before rendering the overview.
  window.refreshMemberUI = function (...args) {
    const result = refresh.apply(this, args)
    if (currentUser?.role === 'member' && host.classList.contains('active') && getMember()) {
      m = getMember()
      entries = (m.transactions || []).filter((t) => t.account !== 'points')
      if (!root) mount()
      sync()
    }
    return result
  }
  document.querySelectorAll('.ac-signin .login-wrap').forEach((form) => {
    form.addEventListener('keydown', (event) => {
      if (
        event.key !== 'Enter' ||
        event.isComposing ||
        !event.target.matches('#a-user, #m-acc, input[type=password]')
      )
        return
      event.preventDefault()
      if (event.target.type !== 'password') form.querySelector('input[type=password]')?.focus()
      else form.querySelector('button:not(.secondary)')?.click()
    })
  })
  document.querySelectorAll('.screen:not(#screen-member) .tabs .tab[data-tab]').forEach((item) => {
    item.tabIndex = 0
    item.setAttribute('role', 'button')
    item.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        item.click()
      }
    })
  })
})()
