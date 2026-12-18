/* Shared Code 128 scanner for both campuses. */
(() => {
 'use strict';

 const validCode = /^(?:AC5-[0-9A-F]{24}|(?:ACC)?[0-9]{1,15})$/i;
 const readyMessage = 'Point at the entire Code 128 barcode.';
 let active = null;
 let loadingZXing;

 function loadZXing() {
  if (window.ZXing?.BrowserMultiFormatReader) return Promise.resolve(window.ZXing);
  if (!loadingZXing) {
   loadingZXing = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js';
    script.async = true;
    script.integrity = 'sha384-BzBxP10ZE72aitqj5UMmUsbKFliP/DZqA8Wq+BNNhlIJDGoEd1tpkMYXOg9+n6sB';
    script.crossOrigin = 'anonymous';
    script.onload = () => {
     if (window.ZXing?.BrowserMultiFormatReader) resolve(window.ZXing);
     else reject(Error('Barcode library unavailable.'));
    };
    script.onerror = () => reject(Error('Could not load barcode library.'));
    document.head.appendChild(script);
   }).catch(error => {
    loadingZXing = undefined;
    throw error;
   });
  }
  return loadingZXing;
 }

 function closeScanner(restoreFocus = true) {
  const scan = active;
  if (!scan) return;
  active = null;
  cancelAnimationFrame(scan.frame);
  clearTimeout(scan.retry);
  try { scan.reader?.reset(); } catch { /* Camera tracks still need closing. */ }
  scan.stream?.getTracks().forEach(track => track.stop());
  scan.video.srcObject = null;
  scan.overlay.classList.remove('active');
  if (restoreFocus && scan.trigger?.isConnected) scan.trigger.focus();
 }

 function showUnavailable(scan) {
  if (active !== scan) return;
  closeScanner();
  window.toast('Camera scanning unavailable. Use a USB or Bluetooth barcode scanner, or type the code.', true);
 }

 async function verify(scan, raw) {
  const code = String(raw || '').trim();
  if (active !== scan || scan.verifying || !validCode.test(code)) return;
  scan.verifying = true;
  scan.status.textContent = 'Barcode detected. Checking…';
  try {
   const ok = await window.scanMember(scan.role, code);
   if (active !== scan) return;
   if (ok) {
    closeScanner();
    return;
   }
   scan.status.textContent = 'Card was not accepted. Try again.';
  } catch {
   if (active !== scan) return;
   scan.status.textContent = 'Could not verify the card. Try again.';
  }
  scan.retry = setTimeout(() => {
   if (active !== scan) return;
   scan.verifying = false;
   scan.status.textContent = readyMessage;
   if (scan.detector) scan.frame = requestAnimationFrame(() => scanFrame(scan));
  }, 1400);
 }

 async function useFallback(scan) {
  const ZXing = await loadZXing();
  if (active !== scan) return;
  const hints = new Map([
   [ZXing.DecodeHintType.POSSIBLE_FORMATS, [ZXing.BarcodeFormat.CODE_128]],
   [ZXing.DecodeHintType.TRY_HARDER, true],
  ]);
  scan.detector = null;
  scan.reader = new ZXing.BrowserMultiFormatReader(hints, 350);
  scan.status.textContent = readyMessage;
  await scan.reader.decodeFromVideoElementContinuously(scan.video, result => {
   if (result) void verify(scan, result.getText?.() || result.text);
  });
 }

 async function scanFrame(scan) {
  if (active !== scan) return;
  if (scan.video.readyState >= 2) {
   try {
    const codes = await scan.detector.detect(scan.video);
    await verify(scan, codes.find(code => validCode.test(code.rawValue?.trim()))?.rawValue);
   } catch {
    if (active === scan) await useFallback(scan).catch(() => showUnavailable(scan));
    return;
   }
  }
  if (active === scan && !scan.verifying) scan.frame = requestAnimationFrame(() => scanFrame(scan));
 }

 window.openBarcodeScanner = async role => {
  const overlay = document.getElementById('scan-overlay');
  const video = document.getElementById('scan-video');
  const status = document.getElementById('scan-status');
  if (!overlay || !video || !status) return;

  const focused = document.activeElement;
  // Keep the original trigger when a second open happens inside the dialog.
  const trigger = active && overlay.contains(focused) ? active.trigger : focused;
  closeScanner(false);
  const scan = { role, overlay, video, status, trigger, verifying: false };
  active = scan;
  overlay.classList.add('active');
  overlay.querySelector('button')?.focus();
  status.textContent = 'Starting camera…';
  try {
   const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
   });
   if (active !== scan) {
    stream.getTracks().forEach(track => track.stop());
    return;
   }

   scan.stream = stream;
   video.setAttribute('playsinline', '');
   video.setAttribute('webkit-playsinline', '');
   video.muted = true;
   video.autoplay = true;
   video.srcObject = stream;
   await video.play();
   if (active !== scan) return;

   try {
    const formats = await window.BarcodeDetector?.getSupportedFormats?.();
    if (active === scan && formats?.includes('code_128')) scan.detector = new window.BarcodeDetector({ formats: ['code_128'] });
   } catch { /* A missing or unsupported detector uses the fallback. */ }
   if (active !== scan) return;
   if (scan.detector) {
    status.textContent = readyMessage;
    scan.frame = requestAnimationFrame(() => scanFrame(scan));
   } else {
    await useFallback(scan);
   }
  } catch {
   showUnavailable(scan);
  }
 };

 window.closeBarcodeScanner = () => closeScanner();
 window.addEventListener('pagehide', () => closeScanner(false));
 document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && active) {
   event.preventDefault();
   closeScanner();
  }
 });
})();
