const assert = require('node:assert/strict');
const test = require('node:test');
const vm = require('node:vm');
const path = require('node:path');
const fs = require('node:fs');
const source = fs.readFileSync(path.join(__dirname, '..', 'allclub-scanner.js'), 'utf8');

test('reopening the scanner returns focus to the original trigger and stops stale camera streams', async () => {
 const cameraRequests = [];
 const listeners = {};
 const classes = new Set();
 const doc = { activeElement: null, addEventListener: (type, fn) => { listeners[type] = fn; } };
 const control = name => ({ name, isConnected: true, focus() { doc.activeElement = this; } });
 const trigger = control('Scan card');
 const closeButton = control('Close scanner');
 const overlay = {
  contains: control => control === closeButton,
  classList: { add: name => classes.add(name), remove: name => classes.delete(name) },
  querySelector: () => closeButton,
 };
 const video = {};
 const status = {};
 const nodes = { 'scan-overlay': overlay, 'scan-video': video, 'scan-status': status };
 doc.getElementById = id => nodes[id];
 const window = { addEventListener() {} };
 const navigator = { mediaDevices: { getUserMedia: () => new Promise(resolve => cameraRequests.push(resolve)) } };
 vm.runInNewContext(source, { window, document: doc, navigator, clearTimeout, cancelAnimationFrame() {} });
 trigger.focus();
 const first = window.openBarcodeScanner('student');
 assert.equal(doc.activeElement, closeButton);
 const second = window.openBarcodeScanner('student');
 assert.ok(classes.has('active'));
 listeners.keydown({ key: 'Escape', preventDefault() {} });
 assert.equal(doc.activeElement, trigger);
 assert.equal(classes.has('active'), false);
 let stopped = 0;
 for (const resolve of cameraRequests) resolve({ getTracks: () => [{ stop: () => stopped++ }] });
 await Promise.all([first, second]);
 assert.equal(stopped, 2);
});
