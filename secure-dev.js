/* Developer console backed by the server-authorized session. */
'use strict';

const secDev = window.allclubAPI;
let initialized;
let signingOut = false;

window.retrieve = () => secDev.call('state');

window.drawAuth = function (failure = '') {
 const area = $('auth-content');
 if (failure || initialized === undefined) {
  area.innerHTML = '<p class="error" role="alert">' + esc(failure || 'Secure connection unavailable.') + '</p><button class="btn primary w100" onclick="refreshCloud(true)">Retry secure connection</button>';
  return;
 }
 if (!initialized) {
  area.innerHTML = '<div class="notice">First-time setup requires the owner setup key from Supabase.</div><form onsubmit="setupDeveloper(event)" autocomplete="off"><label for="dev-admin-pin">Owner setup key</label><input id="dev-admin-pin" type="password" required autocomplete="off"><label for="dev-new-password">New master password (12+ characters)</label><input id="dev-new-password" type="password" minlength="12" maxlength="256" required autocomplete="off"><label for="dev-confirm-password">Confirm password</label><input id="dev-confirm-password" type="password" required autocomplete="off"><p class="error" id="auth-error" role="alert"></p><button class="btn primary w100">Initialize dev</button></form>';
  return;
 }
 area.innerHTML = '<form onsubmit="loginDeveloper(event)" autocomplete="off"><label for="dev-username">Username</label><input id="dev-username" value="dev" autocomplete="off" required><label for="dev-password">Master password</label><input id="dev-password" type="password" maxlength="256" autocomplete="off" required><p class="error" id="auth-error" role="alert"></p><button class="btn primary w100">Access developer console</button></form><p class="fieldhint">Server-verified sign-in.</p>';
};

function clearDevSession() {
 DEV = false;
 DB = null;
 REV = 0;
 SESSION_HASH = '';
 PAGE = 'overview';
 closeAccount();
 $('account-form').reset();
 SELECTED.clear();
 DEV_BULK_SELECTED.clear();
 v5LastPrint = null;
 $('page-content').replaceChildren();
 for (const input of document.querySelectorAll('input[type=password]')) input.value = '';
 screen(false);
}

function adoptDevState(result) {
 if (!result.data || !Number.isSafeInteger(result.version)) throw Error('The secure bank returned an incomplete state. Sync again.');
 DB = result.data;
 REV = result.version;
 lastFetch = Date.now();
 setStatus('Secure server · v' + REV, true);
}

window.refreshCloud = async function (manual = false) {
 if (busy || signingOut) return;
 if (!manual && (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) || (!secDev.active() && initialized !== undefined))) return;
 busy = true;
 try {
  if (!secDev.active()) {
   const result = await secDev.call('public');
   if (typeof result.initialized !== 'boolean') throw Error('The secure bank returned an incomplete setup status.');
   initialized = result.initialized;
   screen(false);
   drawAuth();
   setStatus('Secure gateway online', true);
   return;
  }
  const result = await retrieve();
  const changed = REV !== result.version;
  adoptDevState(result);
  if (changed || manual) render();
  if (manual) notify('Secure sync complete');
 } catch (error) {
  if (error.code === 'SESSION_CHANGED') return;
  if (error.status === 401 || error.status === 403) {
   secDev.clear();
   clearDevSession();
   drawAuth();
   authError(error.message);
  } else if (!DEV) {
   drawAuth(error.message);
  }
  setStatus('Connection unavailable', false);
  if (manual) notify(error.message, true);
 } finally {
  busy = false;
 }
};

async function secDevLogin(op, payload) {
 if (busy || signingOut) return;
 busy = true;
 try {
  const result = await secDev.call(op, payload);
  if (!result.token || result.user?.role !== 'dev') throw Error('The secure bank returned an incomplete sign-in response.');
  adoptDevState(result);
  secDev.set(result.token);
  initialized = true;
  for (const input of document.querySelectorAll('input[type=password]')) input.value = '';
  DEV = true;
  SESSION_HASH = '';
  PAGE = 'overview';
  screen(true);
  render();
  notify('Welcome, dev');
 } catch (error) {
  if (error.code !== 'SESSION_CHANGED') authError(error.message);
 } finally {
  busy = false;
 }
}

window.setupDeveloper = function (event) {
 event.preventDefault();
 const password = $('dev-new-password').value;
 if (password !== $('dev-confirm-password').value) return authError('Passwords do not match.');
 return secDevLogin('setup', { role: 'dev', username: 'dev', setupKey: $('dev-admin-pin').value, secret: password });
};

window.loginDeveloper = function (event) {
 event.preventDefault();
 return secDevLogin('login', { role: 'dev', username: $('dev-username').value.trim().toLowerCase(), secret: $('dev-password').value });
};

window.commit = async function (mutator) {
 if (!DEV || !secDev.active()) throw Error('Developer sign-in required.');
 if (busy || signingOut) throw Error('Another action is running.');
 busy = true;
 try {
  const remote = await retrieve();
  const next = copy(remote.data);
  const changes = mutator(next) || {};
  next.updatedAt = new Date().toISOString();
  if (changes.action) audit(next, changes.action, changes.details || '', changes.campus || 'all', changes.target || '', changes.severity || 'normal', changes.actor || 'dev');
  const result = await secDev.call('devSave', { version: remote.version, data: next });
  adoptDevState(result);
  return changes;
 } catch (error) {
  if (error.status === 401 || error.status === 403) {
   secDev.clear();
   clearDevSession();
   drawAuth();
   authError(error.message);
  } else if (error.uncertain) {
   setStatus('Unconfirmed change · sync before retrying', false);
  }
  throw error;
 } finally {
  busy = false;
 }
};

window.devLogout = async () => {
 if (signingOut) return;
 signingOut = true;
 const pending = secDev.logout();
 clearDevSession();
 drawAuth();
 setStatus('Signing out…', true);
 try {
  await pending;
  setStatus('Signed out', true);
 } catch {
  setStatus('Signed out locally', false);
  notify('The server could not confirm session revocation.', true);
 } finally {
  signingOut = false;
 }
};

window.changeDevPassword = async function (event) {
 event.preventDefault();
 if (busy || signingOut) return;
 const old = $('dev-current').value;
 const secret = $('dev-next').value;
 if (secret !== $('dev-next-again').value || secret.length < 12 || secret.length > 256) return notify('Use matching passwords of 12–256 characters.', true);
 busy = true;
 try {
  await secDev.call('changeDevPassword', { old, secret });
  secDev.clear();
  clearDevSession();
  drawAuth();
  setStatus('Signed out', true);
  notify('Password changed. Sign in again.');
 } catch (error) {
  if (error.code !== 'SESSION_CHANGED') notify(error.message, true);
 } finally {
  busy = false;
 }
};
