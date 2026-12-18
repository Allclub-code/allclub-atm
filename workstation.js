// Loaded only after an authorized staff login. The server rechecks every grant.
const options = { banker: 'Teller', admin: 'Coach', store: 'Seller' }
const features = {
  bank: 'Bank maintenance',
  campus: 'Campus maintenance',
  namedOnly: 'Require named staff',
  transfers: 'Pause transfers',
  payments: 'Pause payments',
  deposits: 'Pause deposits',
  withdrawals: 'Pause withdrawals',
  tellerWithdrawals: 'Pause teller withdrawals',
  payroll: 'Pause rewards',
  cards: 'Pause card controls',
  bills: 'Pause bills',
  marketplace: 'Pause checkout',
  store: 'Pause store charges',
}
const permissions = {
  banker: ['cash', 'create', 'reset', 'issue', 'notes'],
  admin: ['teach', 'reward', 'approve', 'create', 'reset', 'issue', 'support', 'announce'],
  store: ['sell'],
}
const groupBy = (list, fn) => Object.fromEntries((list || []).map((x) => [x.id, fn(x)]))
function summary(s) {
  const orders = (s.orders || []).filter((x) => x.status !== 'Refunded')
  return [
    ...(s.members ? [['Members', s.members.length]] : []),
    ...(s.orders
      ? [
          ['Orders', orders.length],
          ['Net sales', '$' + (orders.reduce((n, x) => n + x.total, 0) / 100).toFixed(2)],
        ]
      : []),
    ...(s.classes ? [['Classes', s.classes.length]] : []),
    ...(s.tickets ? [['Open tickets', s.tickets.filter((x) => x.status !== 'Closed').length]] : []),
    ...(s.movements ? [['Teller entries', s.movements.length]] : []),
  ]
}
function reportRows(s) {
  return [
    ...(s.totals || []).map((x) => ({ report: 'Campus', ...x })),
    ...(s.members || []).map(({ id, name, status, checking, savings }) => ({
      report: 'Members',
      id,
      name,
      status,
      checking,
      savings,
    })),
    ...(s.movements || []).map(({ id, kind, n, w, member, date, actor, note }) => ({
      report: 'Movements',
      id,
      kind,
      cents: n,
      account: w,
      member,
      date,
      actor,
      note,
    })),
    ...(s.drawers || []).map((x) => ({ report: 'Drawer cents', ...x })),
    ...(s.orders || []).map(({ id, member, total, status, date }) => ({
      report: 'Sales',
      id,
      member,
      cents: total,
      status,
      date,
    })),
    ...(s.products || []).map((x) => ({ report: 'Inventory cents', ...x })),
    ...(s.classes || []).map((x) => ({
      report: 'Classes',
      id: x.id,
      name: x.title,
      roster: x.roster.length,
      attendance: x.attendance.length,
      completed: x.roster.filter((id) => s.members?.find((a) => a.id === id)?.assignments?.[x.id]).length,
    })),
    ...(s.audit || []).map((x) => ({ report: 'Audit', ...x })),
  ]
}
export function view(ctx) {
  const {
    s,
    page,
    health: h,
    esc,
    fmt,
    group,
    row,
    stack,
    card,
    field,
    btn,
    ib,
    rights,
    available,
    money,
    cash,
    orders,
    printTools,
  } = ctx
  const dev = s.role === 'dev',
    cashier = rights('cash'),
    approve = rights('approve')
  const drawer = s.drawers?.find((x) => x.actor === s.actor && !x.closed)
  const stat = (title, n) => card(title, `<h2 class="big">${esc(n)}</h2>`)
  const metrics = `<div class="metrics">${summary(s)
    .map((a) => stat(...a))
    .join('')}</div>`
  const item = (title, subtitle, tools = '') =>
    row(`<div class="grow"><b>${esc(title)}</b><small>${esc(subtitle)}</small></div>`, tools, 'item')
  const launch = group(
    cashier
      ? btn('verify', 'Verify card', 'badge-check') +
          btn('deposit', 'Deposit', 'banknote-arrow-down', 'button primary') +
          btn('cashOut', 'Withdraw', 'banknote-arrow-up') +
          btn('staffTransfer', 'Transfer', 'arrow-left-right') +
          btn('bulk', 'Bulk deposit', 'coins') +
          btn(drawer ? 'closeTill' : 'open', drawer ? 'Close drawer' : 'Open drawer', 'wallet')
      : '',
    rights('create') ? btn('create', 'New member', 'user-round-plus') : '',
    rights('issue') ? btn('issue', 'Issue cards', 'credit-card') : '',
    rights('teach') ? btn('class', 'New class', 'graduation-cap') : '',
    rights('reward') ? btn('reward', 'Pay rewards', 'gift') : '',
    rights('sell')
      ? btn('product', 'Add product', 'plus') + btn('go', 'Orders', 'shopping-bag', 'button', 'sales')
      : '',
    rights('announce') ? btn('announce', 'Announce', 'megaphone') : '',
  )
  const approvals = () =>
    card(
      'Reversal requests',
      available(s.requests, (x) => {
        const a = s.movements.find((t) => t.id === x.entry)
        return item(
          x.status + ' · ' + x.note,
          [a?.member, cash(a?.n), x.actor].join(' · '),
          approve && x.actor !== s.actor && x.status === 'Pending'
            ? group(
                btn('approve', 'Approve', '', 'button', x.id),
                btn('decline', 'Decline', '', 'button', x.id),
              )
            : '',
        )
      }),
    )
  const movements = () =>
    card(
      'Teller activity',
      available(s.movements, (x) =>
        item(
          x.kind + ' · ' + cash(x.n),
          fmt(x.date) + ' · ' + x.member + ' · ' + x.note,
          group(
            ib('voucher', 'receipt-text', 'Receipt', x.id),
            cashier && x.actor === s.actor && ['deposit', 'bulk', 'cashOut'].includes(x.kind)
              ? btn('reverse', 'Reverse', '', 'button', x.id)
              : '',
          ),
        ),
      ),
    )
  const drawers = () =>
    card(
      'Reconciliation',
      available(s.drawers, (x) =>
        item(
          x.actor + ' · ' + fmt(x.opened),
          x.closed ? 'Closed · Counted ' + cash(x.counted) + ' · Variance ' + cash(x.variance) : 'Open',
          `<b>Expected ${cash(x.expected)}</b>`,
        ),
      ),
    )
  const sales = () => card('Orders', orders())
  const campuses = () =>
    card(
      'Organization balances',
      available(s.totals, (x) =>
        item(
          x.name,
          x.count + ' members',
          group('Checking ' + money(x.checking), 'Savings ' + money(x.savings)),
        ),
      ),
    )
  const inventory = () =>
    card(
      'Inventory',
      available(s.products, (x) =>
        item(
          x.title + ' · ' + cash(x.price),
          x.category + ' · ' + x.stock + ' in stock · ' + (x.active ? 'Available' : 'Paused'),
          btn('product', 'Edit', '', 'button', x.id),
        ),
      ),
      btn('product', 'Add product', 'plus'),
    )
  const classes = () =>
    card(
      'Classes & clubs',
      available(s.classes, (x) =>
        item(
          x.title,
          x.task +
            ' · Goal ' +
            cash(x.target) +
            ' · ' +
            x.roster.length +
            ' students · ' +
            x.attendance.length +
            ' sessions',
          group(
            btn('roster', 'View', '', 'button', x.id),
            btn('attendance', 'Attendance', '', 'button', x.id),
          ),
        ),
      ),
      btn('class', 'New class', 'plus'),
    )
  const people = () =>
    card(
      'Campus directory',
      field('rosterSearch', 'Find a member', 'search', '', 'placeholder="Name or number"') +
        available(
          s.members,
          (x) =>
            `<div data-person>${item(x.name, x.id + ' · ' + x.status + (x.cards?.[0] ? ' · Card ' + (x.cardFrozen ? 'locked' : x.cards[0].status) : ''), group(x.checking != null ? `<b>${money(x.checking)} checking</b>` : '', btn('person', 'View', '', 'button', x.id)))}</div>`,
        ),
      rights('create') ? btn('create', 'Create', 'plus') : '',
    )
  switch (page) {
    case 'desk':
      return stack(
        card(s.campuses[s.campus] + ' services', launch, ib('refresh', 'refresh-cw', 'Refresh')),
        metrics,
        s.members ? people() : sales(),
        cashier ? movements() : approve ? approvals() : '',
      )
    case 'people':
      return stack(card('Member services', launch), people())
    case 'drawer':
      return stack(
        card(
          drawer ? 'Open · ' + cash(drawer.expected) : 'Cash management',
          cashier ? launch : 'Review teller requests and closing totals.',
          printTools(),
        ),
        approvals(),
        drawers(),
        movements(),
      )
    case 'sales':
      return stack(metrics, sales())
    case 'catalog':
      return stack(
        inventory(),
        card(
          'Discounts',
          available(s.discounts, (x) =>
            item(x.code, x.percent + '% · ' + (x.active ? 'Active' : 'Paused')),
          ),
          btn('discount', 'Set discount', 'ticket-percent'),
        ),
      )
    case 'classes':
      return stack(card('Learning tools', launch), classes())
    case 'announcements':
      return card(
        'Campus announcements',
        available(s.announcements, (x) => item(x.message, fmt(x.date))),
        btn('announce', 'Post', 'megaphone'),
      )
    case 'reports':
      return stack(
        card('Campus summary', metrics, printTools()),
        dev ? campuses() : '',
        s.drawers ? drawers() + movements() : '',
        s.orders ? inventory() + sales() : '',
        s.classes ? classes() : '',
        s.members ? people() : '',
      )
    case 'admin':
      return stack(
        card(
          'Administration',
          group(
            btn('search', 'Global search', 'search'),
            btn('staff', 'New staff', 'users'),
            btn('campusNew', 'New campus', 'landmark'),
            btn('control', 'Service controls', 'settings'),
            btn('payDue', 'Process due payments', 'calendar-days'),
            btn('go', 'Diagnostics', 'activity', 'button', 'logs'),
          ),
        ),
        campuses(),
        card(
          'Campus access',
          available(
            [
              ...s.staff,
              ...(!s.controls.namedOnly
                ? [
                    { role: 'store', user: 'store', enabled: true },
                    { role: 'banker', user: 'banker', enabled: true },
                  ]
                : []),
            ],
            (x) =>
              item(
                x.user + ' · ' + options[x.role],
                x.enabled
                  ? permissions[x.role]
                      .filter((f) => s.grants[x.role + ':' + x.user]?.[f] !== false)
                      .join(', ')
                  : 'Disabled',
                group(
                  btn('permission', 'Edit grants', '', 'button', x.role + ':' + x.user),
                  s.staff.includes(x)
                    ? btn(
                        'staffAccess',
                        x.enabled ? 'Disable' : 'Enable',
                        '',
                        'button',
                        x.role + ':' + x.user,
                      )
                    : '',
                ),
              ),
          ),
        ),
        card(
          'Service controls',
          Object.entries(features)
            .map(([k, v]) =>
              item(
                v,
                (
                  k === 'bank'
                    ? s.controls.locked
                    : k === 'campus'
                      ? s.controls.local
                      : k === 'namedOnly'
                        ? s.controls.namedOnly
                        : s.controls.flags[k] === false
                )
                  ? 'On'
                  : 'Off',
              ),
            )
            .join(''),
        ),
      )
    case 'logs':
      return stack(
        card(
          'Search activity',
          field(
            'logSearch',
            'Search journals, sessions and events',
            'search',
            '',
            'placeholder="Enter an actor, event or reference"',
          ),
        ),
        card(
          'Ledger health',
          `<p>${h.active ? 'Active' : 'Pending'} · ${h.entries} journals · ${h.imbalances} imbalances</p><p>Unreconciled accounts · ${esc(h.mismatches.join(', ') || 'None')}</p><p>Project Renaissance 2.0.0 · Revision ${s.revision}</p>`,
          group(ib('refresh', 'refresh-cw', 'Refresh'), printTools()),
        ),
        card(
          'Recovery snapshots',
          available(h.snapshots, (x) =>
            item('Revision ' + x.revision, new Date(x.created).toLocaleString()),
          ),
          btn('snapshot', 'Create snapshot', 'download'),
        ),
        card(
          'Sessions',
          available(h.sessions, (x) =>
            item(
              x.actor,
              'Expires ' + new Date(x.expires).toLocaleString(),
              btn('revoke', 'Revoke', '', 'button', x.id),
            ),
          ),
        ),
        card(
          'Security events',
          available(h.events, (x) =>
            item(x.event, x.actor + ' · ' + x.scope + ' · ' + new Date(x.created).toLocaleString()),
          ),
        ),
        card(
          'Journal',
          available(h.journal, (x) =>
            item(x.operation + ' · ' + x.actor, x.scope + ' · ' + x.id, 'v' + x.revision),
          ),
        ),
        card(
          'Audit',
          available(s.audit, (x) => item(x.action, x.actor + ' · ' + fmt(x.date))),
        ),
      )
  }
}
export function action(a, id, ctx) {
  const {
    s,
    health,
    esc,
    fmt,
    group,
    row,
    stack,
    field,
    select,
    hidden,
    tick,
    amount,
    source,
    pin,
    form,
    btn,
    rights,
    available,
    money,
    cash,
    exportCSV,
    find,
    dialog,
    memberInput,
  } = ctx
  const people = (s.members || []).filter((x) => x.status === 'Active')
  const option = groupBy(people, (x) => x.name + ' · ' + x.id)
  const member = () => select('member', 'Member', option, id)
  const groupEntry = find(s.classes, id)
  const roster = (entries = people) =>
    `<fieldset><legend>Choose members</legend>${available(entries, (x) => `<label class="check"><input type="checkbox" name="members" value="${esc(x.id)}">${esc(x.name)} · ${esc(x.id)}</label>`)}</fieldset>`
  const m = find(s.members, id)
  const note = field('note', 'Reason')
  switch (a) {
    case 'csv':
      return exportCSV(
        ctx.page === 'logs' ? [...health.journal, ...health.events, ...s.audit] : reportRows(s),
      )
    case 'open':
    case 'closeTill':
      return form(
        a === 'open' ? 'open' : 'close',
        a === 'open' ? 'Open drawer' : 'Close and reconcile',
        amount(a === 'open' ? 'Opening cash ($)' : 'Counted cash ($)', '', '0'),
      )
    case 'deposit':
    case 'cashOut':
    case 'bulk':
    case 'reward':
      return form(
        a,
        { deposit: 'Deposit', cashOut: 'Withdrawal', bulk: 'Bulk deposit', reward: 'Student rewards' }[a],
        (['bulk', 'reward'].includes(a) ? roster() : member()) +
          source('Account') +
          amount('Amount per member ($)') +
          note,
      )
    case 'verify':
      return form(
        a,
        'Verify a physical card',
        member() + field('code', 'Scan card code', 'password', '', 'required autocomplete="off"'),
        'Verify',
      )
    case 'staffTransfer':
      return form(
        a,
        'Member transfer',
        member() + source() + field('recipient', 'Recipient number') + amount() + note,
      )
    case 'voucher': {
      const x = find(s.movements, id)
      return dialog(
        'Teller receipt',
        `<div class="receipt"><h2>${cash(x.n)}</h2><p>${esc(x.kind)} · ${fmt(x.date)} · ${esc(x.member)} · ${esc(x.w)}</p><p>${esc(x.note)}</p><p>Ref ${esc(x.ref)}</p></div>` +
          btn('print', 'Print / PDF', 'printer'),
      )
    }
    case 'reverse':
      return form(a, 'Request a reversal', hidden('entry', id) + note)
    case 'approve':
    case 'decline':
      return form(
        a,
        a === 'approve' ? 'Approve reversal?' : 'Decline reversal?',
        hidden('request', id) + `<p>Request ${esc(id)}</p>`,
      )
    case 'create':
      return form(
        a,
        'New member',
        field('title', 'Display name') +
          pin('pin', 'Initial PIN') +
          '<small>Both accounts open with zero balances.</small>',
      )
    case 'search':
      return form(
        a,
        'Organization search',
        field('term', 'Member, reference, ticket, product or order'),
        'Search',
      )
    case 'cardStatus': {
      const [key, card] = JSON.parse(id)
      const record = find(find(s.members, key).cards, card)
      return form(
        a,
        'Change card status',
        hidden('member', key) +
          hidden('card', card) +
          '<p>' +
          esc(key) +
          ' · ' +
          esc(record.status) +
          '</p>' +
          tick('revoke', 'Permanently revoke this card instead', false),
        record.status === 'active' ? 'Confirm lock or revocation' : 'Confirm unlock or revocation',
      )
    }
    case 'person':
      return dialog(
        m.name,
        stack(
          `<p>${esc(m.id)} · ${esc(m.status)}</p>`,
          m.checking != null ? row('Checking ' + money(m.checking), 'Savings ' + money(m.savings)) : '',
          group(
            rights('cash')
              ? btn('deposit', 'Deposit', '', 'button', id) + btn('cashOut', 'Withdraw', '', 'button', id)
              : '',
            rights('notes') ? btn('note', 'Note', '', 'button', id) : '',
            rights('reset') ? btn('reset', 'Reset PIN', '', 'button', id) : '',
            s.role === 'dev' ? btn('manage', 'Manage', '', 'button', id) : '',
          ),
          ...(m.cards || []).map((x) =>
            row(
              esc('Card · ' + (x.last4 || x.id.slice(-4)) + ' · ' + x.status),
              s.role === 'dev' && ['active', 'paused'].includes(x.status)
                ? btn('cardStatus', 'Status', '', 'button', JSON.stringify([id, x.id]))
                : '',
            ),
          ),
          ...(m.notes || []).map((x) => `<p>${esc(x.note)} · ${fmt(x.date)}</p>`),
        ),
      )
    case 'note':
      return form(a, 'Staff note', hidden('member', id) + field('note', 'Note'))
    case 'reset':
      return form(a, 'Reset PIN for ' + m.name, hidden('member', id) + pin())
    case 'manage':
      return form(
        a,
        'Manage ' + m.name,
        hidden('member', id) +
          select('mode', 'Action', {
            rename: 'Rename',
            card: 'Toggle card lock',
            lock: 'Suspend and lock',
            unlock: 'Restore access',
            archive: 'Archive member',
            restore: 'Restore from archive',
          }) +
          field('title', 'Name for rename', 'text', m.name, '') +
          '<small>Locking or archiving ends access. History and balances stay intact.</small>',
        'Confirm change',
      )
    case 'issue':
      return form(
        a,
        'Issue replacement cards',
        roster() + '<p>Existing cards will stop working. Print new cards immediately after issuance.</p>',
        'Issue & print',
      )
    case 'class':
      return form(
        a,
        'Class or club',
        field('title', 'Class name') +
          field('task', 'Financial assignment') +
          amount('Savings challenge ($)') +
          roster(),
      )
    case 'attendance':
      return form(
        a,
        'Record attendance',
        hidden('group', id) + roster(people.filter((x) => groupEntry.roster.includes(x.id))),
      )
    case 'roster':
      return dialog(
        groupEntry.title,
        available(groupEntry.roster, (k) => {
          const student = find(s.members, k)
          return row(
            esc(student?.name || k),
            `<small>${groupEntry.attendance.filter((x) => x.members.includes(k)).length} attended · ${student?.assignments?.[id] ? 'Completed' : 'Assigned'}</small>`,
            'item',
          )
        }),
      )
    case 'announce':
      return form(a, 'Campus announcement', field('message', 'Message'), 'Post to campus')
    case 'product': {
      const p = find(s.products, id) || {}
      return form(
        a,
        id ? 'Edit product' : 'New product',
        hidden('product', id) +
          field('title', 'Product', 'text', p.title) +
          field('category', 'Category', 'text', p.category) +
          amount('Price ($)', p.price ? p.price / 100 : '') +
          field('stock', 'Quantity', 'number', p.stock ?? 0, 'required min="0"') +
          select(
            'image',
            'Illustration',
            { shirt: 'Apparel', book: 'Notebook', bottle: 'Bottle', pencil: 'Pencil' },
            p.image,
          ) +
          tick('active', 'Available', p.active !== false),
      )
    }
    case 'discount':
      return form(
        a,
        'Set discount',
        field('code', 'Code') +
          field('percent', 'Percentage', 'number', '', 'min="1" max="90" required') +
          tick('active', 'Available', true),
      )
    case 'staff':
      return form(
        a,
        'Register staff',
        select('role', 'Role', options) + field('user', 'Username') + pin('pin', 'Staff PIN'),
      )
    case 'campusNew':
      return form(
        'campus',
        'Add campus',
        field('code', 'Lowercase campus code') + field('title', 'Campus name'),
      )
    case 'staffAccess': {
      const [role, user] = id.split(':')
      return form(
        a,
        'Change staff access?',
        hidden('role', role) +
          hidden('user', user) +
          '<p>Toggle access for ' +
          esc(user) +
          ' on every assigned campus.</p>',
      )
    }
    case 'permission': {
      const [role, user] = id.split(':')
      return form(
        a,
        'Edit access · ' + user,
        hidden('role', role) +
          hidden('user', user) +
          select('feature', 'Permission', Object.fromEntries(permissions[role].map((k) => [k, k]))) +
          tick('enabled', 'Allow this permission', false),
        'Confirm permission',
      )
    }
    case 'control':
      return form(
        a,
        'Service controls',
        select('feature', 'Control', features) + tick('enabled', 'Turn selected control on', false),
        'Confirm change',
      )
    case 'payDue':
      return form(
        a,
        'Process due payments?',
        '<p>Post all due simulated bills for this campus. Insufficient funds will mark payments as failed.</p>',
      )
    case 'snapshot':
      return form(
        a,
        'Save a recovery snapshot?',
        '<p>Store a protected copy in this database. Recovery requires a separate owner review.</p>',
      )
    case 'revoke':
      return form(a, 'End this session?', hidden('session', id))
  }
}
