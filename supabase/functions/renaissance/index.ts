import { createBank, handler, hash, runBilling } from './bank.mjs'
const url = Deno.env.get('SUPABASE_URL')!
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
async function call(name: string, params: unknown) {
  const r = await fetch(url + '/rest/v1/rpc/' + name, {
    method: 'POST',
    headers: { 'content-type': 'application/json', apikey: key, authorization: 'Bearer ' + key },
    body: JSON.stringify(params),
  })
  if (!r.ok) throw new Error('Database operation failed')
  return r.json()
}
const db = {
  rpc: (task: string, p: unknown) => call('renaissance_server', { task, p }),
  check: (p_pin: string, p_hash: string) => call('allclub_v6_pin_check', { p_pin, p_hash }),
  pin: (p_pin: string) => call('allclub_v6_pin_hash', { p_pin }),
  async rate(key: string, p_max: number, p_seconds: number) {
    if (!(await call('allclub_v6_rate', { p_key: await hash(key), p_max, p_seconds })))
      throw Object.assign(new Error('Too many attempts. Please wait before retrying.'), { status: 429 })
  },
}
Deno.serve(
  handler(createBank(db), Deno.env.get('ACCU_ORIGIN') || 'https://allclub-code.github.io', {
    secret: Deno.env.get('ACCU_JOB_SECRET'),
    run: () => runBilling(db),
  }),
)
