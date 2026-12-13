// Recorder: voice memos from the microphone. Offers the `recorder` service:
//   record() → Promise<{ blob, seconds } | null>   (null if the person closed it without keeping)
//   available → whether this browser can record at all.
// Saved data: none.

import { Feature, ui } from 'folio';
import { pickType, clock, BITRATE, MAX_SECONDS } from './pick.js';

const { el } = ui;

export default class Recorder extends Feature {
  start() {
    this.provide('recorder', {
      get available() { return !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder); },
      record: () => this.record(),
    });
  }

  record() {
    return new Promise((resolve) => {
      let result = null;
      let stream = null; let rec = null; let ctx = null; let raf = 0; let tick = 0;
      let chunks = []; let started = 0; let take = null;
      const stopAll = () => {
        cancelAnimationFrame(raf); clearInterval(tick);
        if (rec && rec.state !== 'inactive') try { rec.stop(); } catch { /* already stopped */ }
        stream?.getTracks().forEach((t) => t.stop());
        ctx?.close().catch(() => {});
        stream = null; ctx = null;
      };
      const d = ui.dialog({ title: 'Voice memo', size: 'box', className: 'rec-dialog', onClose: () => {
        stopAll();
        if (take?.url) URL.revokeObjectURL(take.url);
        d.element.remove();
        resolve(result);
      } });
      const time = el('div', { class: 'rec-time', 'aria-live': 'off' }, '0:00');
      const bars = Array.from({ length: 24 }, () => el('i'));
      const level = el('div', { class: 'rec-level', 'aria-hidden': 'true' }, bars);
      const big = el('button', { type: 'button', class: 'rec-big', 'aria-label': 'Start recording', onclick: () => (rec && rec.state === 'recording' ? stop() : begin()) }, el('span'));
      const status = el('p', { class: 'rec-status' }, 'Tap to record');
      const after = el('div', { class: 'rec-after', hidden: true });
      const error = ui.errorBox();
      d.setContent(el('div', { class: 'rec' }, time, level, big, status, error, after));
      d.open();

      const begin = async () => {
        error.show(null);
        after.hidden = true;
        if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
          error.show('This browser can\'t record. Record in your phone\'s voice memo app, then use Audio file.');
          return;
        }
        // The player sets iPhones to 'playback' (heard with the silent switch on); the microphone
        // needs the browser's own choice back.
        try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch { /* older browsers */ }
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } });
        } catch (e) {
          error.show(e?.name === 'NotAllowedError'
            ? 'The microphone is blocked. Allow it for this site in the browser\'s settings, then try again.'
            : 'No microphone was found.');
          return;
        }
        const type = pickType((t) => MediaRecorder.isTypeSupported(t));
        try {
          rec = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: BITRATE } : { audioBitsPerSecond: BITRATE });
        } catch {
          rec = new MediaRecorder(stream);
        }
        chunks = [];
        rec.ondataavailable = (e) => { if (e.data?.size) chunks.push(e.data); };
        rec.onstop = () => finish(rec.mimeType || type || 'audio/webm');
        rec.start(1000);
        started = performance.now();
        big.classList.add('on');
        big.setAttribute('aria-label', 'Stop recording');
        status.textContent = 'Recording. Tap to stop';
        tick = setInterval(() => {
          const ms = performance.now() - started;
          time.textContent = clock(ms);
          if (ms / 1000 >= MAX_SECONDS) stop();
        }, 250);
        meter();
      };

      const meter = () => {
        try {
          ctx = new (window.AudioContext || window.webkitAudioContext)();
          const an = ctx.createAnalyser();
          an.fftSize = 512;
          ctx.createMediaStreamSource(stream).connect(an);
          const data = new Uint8Array(an.fftSize);
          let i = 0;
          const draw = () => {
            an.getByteTimeDomainData(data);
            let peak = 0;
            for (const v of data) peak = Math.max(peak, Math.abs(v - 128));
            bars[i % bars.length].style.height = `${Math.max(6, Math.min(100, peak * 1.1))}%`;
            bars.forEach((b, j) => b.classList.toggle('now', j === i % bars.length));
            i++;
            raf = requestAnimationFrame(draw);
          };
          draw();
        } catch { /* no level, still records */ }
      };

      const stop = () => {
        big.classList.remove('on');
        big.setAttribute('aria-label', 'Record again');
        status.textContent = 'Saving…';
        const seconds = (performance.now() - started) / 1000;
        take = { seconds };
        stopAll();
      };

      const finish = (type) => {
        const blob = new Blob(chunks, { type: type.split(';')[0] });
        take = { ...take, blob, url: URL.createObjectURL(blob) };
        status.textContent = 'Tap to record again';
        const audio = el('audio', { controls: true, src: take.url });
        after.replaceChildren(audio, el('div', { class: 'row rec-buttons' },
          el('button', { type: 'button', class: 'btn', onclick: () => { URL.revokeObjectURL(take.url); take = null; after.hidden = true; time.textContent = '0:00'; status.textContent = 'Tap to record'; } }, 'Discard'),
          el('button', { type: 'button', class: 'btn primary', onclick: () => { result = { blob: take.blob, seconds: take.seconds }; d.close(); } }, 'Keep memo')));
        after.hidden = false;
      };
    });
  }
}
