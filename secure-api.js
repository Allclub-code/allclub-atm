/* All Club V6: public key identifies the project, not the user. Session stays in memory. */
(() => {
 const endpoint='https://rirmnmcsdwtbtjpaopnb.supabase.co/functions/v1/allclub-secure';
 const publicKey='sb_publishable_b6jW-diuUtfYd_waKpO7OQ_Z39bfdPi';
 const timeoutMs = 12000;
 const uncertainOperations = new Set(['action', 'devSave', 'changeDevPassword', 'setup']);
 let session = '';
 let revision = 0;

 function setSession(token) {
  session = String(token || '');
  revision += 1;
 }

 function transportError(op, message) {
  if (uncertainOperations.has(op)) {
   return Object.assign(new Error('The secure bank did not confirm this change. Check the current state before trying again.'), { uncertain: true });
  }
  return new Error(message);
 }

 async function request(op, data, token) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
   const headers = { 'Content-Type': 'application/json', apikey: publicKey };
   if (token) headers['x-allclub-session'] = token;
   let response;
   try {
    response = await fetch(endpoint, {
     method: 'POST', cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
     headers, body: JSON.stringify({ ...data, op }), signal: controller.signal,
    });
   } catch {
    throw transportError(op, controller.signal.aborted ? 'The secure bank took too long to respond.' : 'Could not reach the secure bank. Check your connection.');
   }

   let result;
   try {
    result = await response.json();
   } catch {
    throw transportError(op, 'The secure bank returned an invalid response.');
   }
   if (response.status >= 500 && uncertainOperations.has(op)) throw transportError(op);
   if (!response.ok) {
    const message = result?.error || result?.message;
    throw Object.assign(new Error(typeof message === 'string' ? message : 'Request rejected by the secure bank.'), { status: response.status, code: result?.code });
   }
   if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw transportError(op, 'The secure bank returned an invalid response.');
   }
   return result;
  } finally {
   clearTimeout(timeout);
  }
 }

 function assertCurrent(expected) {
  if (expected !== revision) throw Object.assign(new Error('The session changed.'), { code: 'SESSION_CHANGED' });
 }

 window.allclubAPI = {
  async call(op, data = {}) {
   const expected = revision;
   try {
    const result = await request(op, data, session);
    assertCurrent(expected);
    return result;
   } catch (error) {
    assertCurrent(expected);
    throw error;
   }
  },
  set: setSession,
  clear() { setSession(''); },
  active() { return Boolean(session); },
  async logout() {
   const token = session;
   setSession('');
   if (token) await request('logout', {}, token);
  },
 };
 // Clear insecure caches left by earlier editions. No new credentials or member data are cached.
 try{for(const k of ['allclub_cu_v2','allclub_base'])localStorage.removeItem(k);}catch(_){}
})();

// Legacy PIN changes must not use unmasked browser prompts.
window.requestClubPin = function (subject) {
 return new Promise(resolve => {
  const box = document.createElement('dialog')
  box.setAttribute('aria-label','Reset PIN')
  box.innerHTML = '<form method="dialog"><label><span></span><input type="password" inputmode="numeric" autocomplete="new-password" minlength="4" maxlength="6" pattern="[0-9]{4,6}" autofocus required></label><button value="ok">Reset PIN</button><button value="cancel" formnovalidate>Cancel</button></form>'
  box.querySelector('span').textContent = 'New 4–6 digit PIN for '+subject
  box.addEventListener('close',()=>{
   const input=box.querySelector('input')
   const result=box.returnValue==='ok'?input.value:null
   input.value=''
   box.remove()
   resolve(result)
  },{once:true})
  document.body.append(box)
  box.showModal()
 })
}
