// Shared songs: Firebase sign-in and Firestore sync for rooms shared between people.
//
// - Account (the menu's Account row and the top-right button): sign in with Google, or with an
//   email and password (verified by email before sharing works).
// - Share (on an open room's top bar): add your partner's email. The room is then kept the same
//   on both devices; recordings and pictures are stored in Firestore in parts (plan.js CHUNK),
//   so the free Spark plan is enough.
// - Settings → Shared songs: the Firebase project to use (config.js, or pasted here).
//
// Saved data: 'config' → a pasted firebaseConfig; 'known' → { roomId: [ids seen on the server] }.
// The Firebase SDK (compat build 13.4.0, Apache-2.0) is in vendor/, loaded only when needed.

import { Feature, ui } from 'folio';
import { FIREBASE_CONFIG } from './config.js';
import { KINDS, mediaIds, readConfig, merge, diff, chunks, lower, isEmail, same } from './plan.js';
import { RULES } from './rules.js';

const { el } = ui;
const SDK = ['firebase-app-compat.js', 'firebase-auth-compat.js', 'firebase-firestore-compat.js'];

export default class Sync extends Feature {
  start() {
    this.m = this.use('material');
    this.config = this.storage.get('config', null) || FIREBASE_CONFIG;
    this.known = this.storage.get('known', {});
    this.user = null;
    this.status = this.config ? 'Connecting…' : 'Not set up';
    this.rooms = new Map(); // roomId → { doc, items: Map, links: Map, media: Map, loaded: Set, unsub: [] }
    this.applying = false;
    this.timers = new Map();

    this.add('account', { name: () => this.user?.email || null, open: () => this.openAccount() });
    this.add('header.status', { order: 50, text: () => (this.user ? (this.rooms.size ? `${this.rooms.size} shared` : '') : '') });
    this.add('settings', { id: 'sync', title: 'Shared songs', order: 40, render: () => this.settings() });
    this.add('room.tools', { id: 'share', label: 'Share this song', icon: 'people', order: 10, onClick: (id) => this.openShare(id) });
    this.on('material:changed', ({ room }) => { this.changed(room); this.albumShare(room); });
    // Albums: Home shares a whole album (every song in it) through here.
    this.provide('sync', { shareMany: (roomIds, title) => this.openShareMany(roomIds, title) });
    this.on('app:ready', () => { if (this.config) this.connect().catch((e) => this.fail(e)); });
  }

  // ---- Firebase ----

  async connect() {
    if (this.fb) return this.fb;
    for (const file of SDK) await ui.loadScript(new URL(`./vendor/${file}`, import.meta.url).href);
    const firebase = window.firebase;
    const app = firebase.apps.length ? firebase.app() : firebase.initializeApp(this.config);
    const db = app.firestore();
    try { db.settings({ ignoreUndefinedProperties: true, merge: true }); } catch { /* settings already applied */ }
    this.fb = { firebase, app, auth: app.auth(), db };
    this.fb.auth.onAuthStateChanged((user) => this.signedIn(user));
    this.fb.auth.getRedirectResult?.().catch((e) => this.fail(e));
    return this.fb;
  }

  fail(e) {
    const text = e?.code === 'auth/popup-blocked' ? 'The sign-in window was blocked. Allow pop-ups for this site.'
      : e?.code === 'auth/invalid-credential' || e?.code === 'auth/wrong-password' ? 'That email and password don\'t match.'
        : e?.code === 'auth/email-already-in-use' ? 'There\'s already an account with that email. Sign in instead.'
          : e?.code === 'auth/weak-password' ? 'Choose a password of at least 6 characters.'
            : e?.code === 'permission-denied' ? 'Firebase refused: check the Firestore rules (Settings → Shared songs).'
              : e?.message || String(e);
    this.status = text;
    this.toast(text);
    this.refresh();
  }

  get me() { return lower(this.user?.email); }
  get verified() { return !!this.user && (this.user.emailVerified || this.user.providerData?.some((p) => p.providerId === 'google.com')); }

  signedIn(user) {
    this.user = user;
    for (const r of this.rooms.values()) r.unsub.forEach((u) => u());
    this.rooms.clear();
    this.roomsUnsub?.();
    this.status = user ? `Signed in as ${user.email}` : 'Not signed in';
    if (user && this.verified) this.listen();
    this.refresh();
  }

  // Every room this person is a member of, and everything in each.
  listen() {
    const { db } = this.fb;
    this.roomsUnsub = db.collection('rooms').where('members', 'array-contains', this.me).onSnapshot((snap) => {
      const seen = new Set();
      for (const doc of snap.docs) {
        seen.add(doc.id);
        let r = this.rooms.get(doc.id);
        if (!r) {
          r = { doc: null, items: new Map(), links: new Map(), comments: new Map(), media: new Map(), loaded: new Set(), unsub: [] };
          this.rooms.set(doc.id, r);
          for (const kind of [...KINDS, 'media']) {
            r.unsub.push(doc.ref.collection(kind).onSnapshot((s) => {
              r[kind] = new Map(s.docs.map((d) => [d.id, { ...d.data(), id: d.id }]));
              r.loaded.add(kind);
              this.reconcile(doc.id);
            }, (e) => this.fail(e)));
          }
        }
        r.doc = { ...doc.data(), id: doc.id };
        this.reconcile(doc.id);
      }
      for (const [id, r] of this.rooms) if (!seen.has(id)) { r.unsub.forEach((u) => u()); this.rooms.delete(id); }
      this.refresh();
    }, (e) => this.fail(e));
  }

  // The server's state into this device's, then this device's back to the server.
  async reconcile(roomId) {
    const r = this.rooms.get(roomId);
    if (!r?.doc || r.loaded.size < KINDS.length + 1) return;
    // One at a time per room; a change that arrives meanwhile runs once more afterwards.
    if (r.busy) { r.again = true; return; }
    r.busy = true;
    try { await this.reconcileNow(roomId, r); } catch (e) { this.fail(e); } finally { r.busy = false; }
    if (r.again) { r.again = false; this.reconcile(roomId); }
  }

  async reconcileNow(roomId, r) {
    const known = new Set(this.known[roomId] || []);
    const local = this.m.snapshot(roomId);
    const { members, owner, ...roomFields } = r.doc;
    const merged = merge(local, { room: roomFields, items: r.items, links: r.links, comments: r.comments }, known);
    merged.room.id = roomId;
    if (!local || !same(local, merged)) {
      this.applying = true;
      try { this.m.adopt(merged); } finally { this.applying = false; }
    }
    await this.pullMedia(roomId, merged, r);
    await this.push(roomId);
  }

  remember(roomId, r) {
    this.known[roomId] = KINDS.flatMap((k) => [...r[k].keys()]);
    this.storage.set('known', this.known);
  }

  changed(roomId) {
    if (this.applying || !roomId || !this.rooms.has(roomId)) return;
    clearTimeout(this.timers.get(roomId));
    this.timers.set(roomId, setTimeout(() => this.push(roomId).catch((e) => this.fail(e)), 700));
  }

  async push(roomId) {
    const r = this.rooms.get(roomId);
    if (!r?.doc || !this.fb) return;
    const local = this.m.snapshot(roomId);
    const ref = this.fb.db.collection('rooms').doc(roomId);
    if (!local) return this.leave(roomId, r);
    const { members, owner } = r.doc;
    const server = { room: r.doc, items: r.items, links: r.links, comments: r.comments };
    const { writes, deletes } = diff(server, local, { members, owner });
    await this.pushMedia(roomId, local, r);
    if (!writes.length && !deletes.length) { this.remember(roomId, r); return; }
    const ops = [...writes.map(([path, data]) => ({ path, data })), ...deletes.map((path) => ({ path }))];
    const at = (path) => (path ? ref.collection(path.split('/')[0]).doc(path.split('/')[1]) : ref);
    for (let i = 0; i < ops.length; i += 400) {
      const batch = this.fb.db.batch();
      for (const op of ops.slice(i, i + 400)) if (op.data) batch.set(at(op.path), op.data); else batch.delete(at(op.path));
      await batch.commit();
    }
    // What was just written is now on the server as far as this device is concerned.
    for (const kind of KINDS) for (const x of local[kind] || []) r[kind].set(x.id, x);
    for (const p of deletes) r[p.split('/')[0]].delete(p.split('/')[1]);
    this.remember(roomId, r);
  }

  // A shared room deleted on this device: the owner deletes it for everyone; anyone else leaves it.
  async leave(roomId, r) {
    const ref = this.fb.db.collection('rooms').doc(roomId);
    r.unsub.forEach((u) => u());
    this.rooms.delete(roomId);
    delete this.known[roomId];
    this.storage.set('known', this.known);
    if (r.doc.owner !== this.me) {
      await ref.update({ members: this.fb.firebase.firestore.FieldValue.arrayRemove(this.me) });
      return;
    }
    for (const kind of KINDS) for (const id of r[kind].keys()) await ref.collection(kind).doc(id).delete();
    for (const id of r.media.keys()) {
      const parts = await ref.collection('media').doc(id).collection('parts').get();
      for (const p of parts.docs) await p.ref.delete();
      await ref.collection('media').doc(id).delete();
    }
    await ref.delete();
  }

  async pushMedia(roomId, state, r) {
    const ref = this.fb.db.collection('rooms').doc(roomId);
    for (const id of mediaIds(state)) {
      if (r.media.has(id)) continue;
      const blob = await this.m.mediaBlob(id);
      if (!blob) continue;
      const parts = chunks(new Uint8Array(await blob.arrayBuffer()));
      const mref = ref.collection('media').doc(id);
      for (let i = 0; i < parts.length; i++) {
        await mref.collection('parts').doc(String(i)).set({ data: this.fb.firebase.firestore.Blob.fromUint8Array(parts[i]) });
      }
      const meta = { mime: blob.type || '', size: blob.size, parts: parts.length };
      await mref.set(meta);
      r.media.set(id, { ...meta, id });
    }
  }

  async pullMedia(roomId, state, r) {
    const ref = this.fb.db.collection('rooms').doc(roomId);
    let got = 0;
    for (const id of mediaIds(state)) {
      if (!r.media.has(id) || await this.m.mediaBlob(id)) continue;
      const meta = r.media.get(id);
      const parts = await ref.collection('media').doc(id).collection('parts').get();
      const sorted = parts.docs.sort((a, b) => Number(a.id) - Number(b.id)).map((d) => d.data().data.toUint8Array());
      if (sorted.length < (meta.parts || 1)) continue; // still uploading
      await this.m.putMedia(id, new Blob(sorted, { type: meta.mime || '' }));
      got++;
    }
    if (got) this.m.save(roomId);
  }

  // ---- Sharing ----

  async share(roomId, email, { quiet = false } = {}) {
    const local = this.m.snapshot(roomId);
    if (!local) return;
    const ref = this.fb.db.collection('rooms').doc(roomId);
    const r = this.rooms.get(roomId);
    const add = (Array.isArray(email) ? email : [email]).map(lower);
    const members = [...new Set([...(r?.doc?.members || [this.me]), ...add])];
    if (!r) {
      // First share: the room goes up whole, owned by whoever shared it.
      await ref.set({ ...diff({ room: null }, local).writes[0][1], members, owner: this.me });
    } else {
      await ref.update({ members });
    }
    if (!quiet) this.toast(`Shared with ${add.join(', ')}.`);
  }

  // A song put in an album that is shared goes to the same people (the album's songs carry the
  // album: see home/albums.js). Runs once per song per session.
  albumShare(roomId) {
    if (!roomId || this.applying || !this.user || !this.verified || this.rooms.has(roomId)) return;
    const album = this.m.room(roomId)?.album?.id;
    if (!album) return;
    this.albumTried ||= new Set();
    if (this.albumTried.has(roomId)) return;
    const members = new Set();
    for (const r of this.m.rooms()) if (r.id !== roomId && r.album?.id === album) for (const e of this.rooms.get(r.id)?.doc?.members || []) members.add(e);
    members.delete(this.me);
    if (!members.size) return;
    this.albumTried.add(roomId);
    this.share(roomId, [...members], { quiet: true }).catch((e) => this.fail(e));
  }

  async unshare(roomId, email) {
    const ref = this.fb.db.collection('rooms').doc(roomId);
    await ref.update({ members: this.fb.firebase.firestore.FieldValue.arrayRemove(lower(email)) });
  }

  // ---- Screens ----

  needSetup() {
    const d = ui.dialog({ title: 'Shared songs', size: 'box', onClose: () => d.element.remove() });
    d.setContent(ui.hint('Sharing needs a Firebase project. Paste its config in Settings → Shared songs.'),
      el('div', { class: 'row sync-buttons' }, el('button', { type: 'button', class: 'btn primary', onclick: () => { d.close(); this.app.shell.openSettings(); } }, 'Open Settings')));
    d.open();
  }

  async openAccount() {
    if (!this.config) return this.needSetup();
    try { await this.connect(); } catch (e) { return this.fail(e); }
    const d = ui.dialog({ title: 'Account', size: 'box', className: 'sync-account', onClose: () => d.element.remove() });
    const error = ui.errorBox();
    const draw = () => {
      if (this.user) {
        d.setContent(
          el('p', {}, 'Signed in as ', el('b', {}, this.user.email)),
          this.verified ? ui.hint(`${this.rooms.size} shared song${this.rooms.size === 1 ? '' : 's'}.`)
            : el('div', { class: 'stack' }, ui.hint('Check your email and open the link Firebase sent, then come back and press I\'ve verified.'),
              el('div', { class: 'row sync-buttons' },
                el('button', { type: 'button', class: 'btn', onclick: () => this.user.sendEmailVerification().then(() => this.toast('Sent again.'), (e) => this.fail(e)) }, 'Send again'),
                el('button', { type: 'button', class: 'btn primary', onclick: async () => { await this.user.reload(); this.signedIn(this.fb.auth.currentUser); draw(); } }, 'I\'ve verified'))),
          el('div', { class: 'row sync-buttons' }, el('button', { type: 'button', class: 'btn', onclick: () => this.fb.auth.signOut().then(draw) }, 'Sign out')));
        return;
      }
      const email = el('input', { type: 'email', class: 'field', id: 'sync-email', autocomplete: 'email', placeholder: 'Email' });
      const pass = el('input', { type: 'password', class: 'field', id: 'sync-pass', autocomplete: 'current-password', placeholder: 'Password (6 or more characters)' });
      const run = async (fn) => { error.show(null); try { await fn(); draw(); } catch (e) { this.fail(e); error.show(this.status); } };
      d.setContent(
        ui.hint('Sign in to share songs with your partner. Your songs on this device stay here either way.'),
        el('button', { type: 'button', class: 'btn primary block', onclick: () => run(() => this.google()) }, 'Continue with Google'),
        el('p', { class: 'label' }, 'Or with email'), email, pass, error,
        el('div', { class: 'row sync-buttons' },
          el('button', { type: 'button', class: 'btn', onclick: () => run(async () => {
            const cred = await this.fb.auth.createUserWithEmailAndPassword(email.value.trim(), pass.value);
            await cred.user.sendEmailVerification();
            this.toast('Account made. Check your email to verify it.');
          }) }, 'Create account'),
          el('button', { type: 'button', class: 'btn primary', onclick: () => run(() => this.fb.auth.signInWithEmailAndPassword(email.value.trim(), pass.value)) }, 'Sign in')));
    };
    draw();
    d.open();
  }

  async google() {
    const provider = new this.fb.firebase.auth.GoogleAuthProvider();
    if (this.native) return this.fb.auth.signInWithRedirect(provider);
    return this.fb.auth.signInWithPopup(provider);
  }

  async openShare(roomId) {
    if (!this.config) return this.needSetup();
    if (!this.user || !this.verified) return this.openAccount();
    const d = ui.dialog({ title: 'Share this song', size: 'box', className: 'sync-share', onClose: () => d.element.remove() });
    const error = ui.errorBox();
    const draw = () => {
      const r = this.rooms.get(roomId);
      const members = r?.doc?.members || [];
      const input = el('input', { type: 'email', class: 'field', id: 'sync-share-email', placeholder: 'Your partner\'s email', autocomplete: 'email' });
      const go = async () => {
        error.show(null);
        if (!isEmail(input.value)) return error.show('That doesn\'t look like an email address.');
        try { await this.share(roomId, input.value); setTimeout(draw, 600); } catch (e) { this.fail(e); error.show(this.status); }
      };
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      d.setContent(
        members.length ? el('div', { class: 'sync-members' }, members.map((m) => el('div', { class: 'sync-member' },
          el('span', {}, m, m === r.doc.owner ? el('small', {}, ' (owner)') : null),
          m !== this.me && this.me === r.doc.owner ? el('button', { type: 'button', class: 'link-btn', onclick: () => this.unshare(roomId, m).then(() => setTimeout(draw, 600), (e) => this.fail(e)) }, 'Remove') : null)))
          : ui.hint('Only you can see this song. Add your partner\'s email and you\'ll both see every memo, lyric and picture in it, on any device.'),
        input, error,
        el('div', { class: 'row sync-buttons' }, el('button', { type: 'button', class: 'btn primary', onclick: go }, members.length ? 'Add' : 'Share')),
        ui.hint('They sign in to Briktion with that email to see it.', { small: true }));
    };
    draw();
    d.open();
  }

  // Shares every song of an album with one email; songs added to the album later follow on their own.
  async openShareMany(roomIds, title) {
    if (!this.config) return this.needSetup();
    if (!this.user || !this.verified) return this.openAccount();
    const d = ui.dialog({ title: 'Share the album', size: 'box', className: 'sync-share', onClose: () => d.element.remove() });
    const error = ui.errorBox();
    const draw = () => {
      const members = new Set();
      for (const id of roomIds) for (const e of this.rooms.get(id)?.doc?.members || []) members.add(e);
      members.delete(this.me);
      const input = el('input', { type: 'email', class: 'field', id: 'sync-share-email', placeholder: 'Their email', autocomplete: 'email' });
      const go = async () => {
        error.show(null);
        if (!isEmail(input.value)) return error.show('That doesn\'t look like an email address.');
        try {
          for (const id of roomIds) await this.share(id, input.value, { quiet: true });
          this.toast(`"${title}" shared with ${input.value.trim()}.`);
          setTimeout(draw, 600);
        } catch (e) { this.fail(e); error.show(this.status); }
      };
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      d.setContent(
        members.size ? el('div', { class: 'sync-members' }, [...members].map((m) => el('div', { class: 'sync-member' }, el('span', {}, m))))
          : ui.hint(`Add an email and every song in "${title}" (${roomIds.length}) is shared with them, cover and all. Songs you add to the album later are shared too.`),
        input, error,
        el('div', { class: 'row sync-buttons' }, el('button', { type: 'button', class: 'btn primary', onclick: go }, members.size ? 'Add' : 'Share')),
        ui.hint('They sign in with that email to see it.', { small: true }));
    };
    draw();
    d.open();
  }

  settings() {
    const box = el('textarea', { class: 'field sync-config', id: 'sync-config', rows: '6', spellcheck: 'false', placeholder: 'Paste the firebaseConfig block from Firebase console → Project settings → Your apps' });
    if (this.config) box.value = JSON.stringify(this.config, null, 2);
    const error = ui.errorBox();
    return el('div', { class: 'stack sync-settings' },
      el('p', { class: 'hint' }, this.status),
      box, error,
      el('div', { class: 'row sync-buttons' },
        el('button', { type: 'button', class: 'btn', onclick: async () => {
          try { await navigator.clipboard.writeText(RULES); this.toast('Rules copied. Paste them in Firestore → Rules.'); } catch { this.toast('Couldn\'t copy.'); }
        } }, 'Copy Firestore rules'),
        el('button', { type: 'button', class: 'btn primary', onclick: () => {
          const config = readConfig(box.value);
          if (!config) return error.show('That doesn\'t look like a firebaseConfig: it needs apiKey, projectId and appId.');
          this.storage.set('config', config);
          this.toast('Saved. Briktion will reload to connect.');
          setTimeout(() => location.reload(), 800);
        } }, 'Save')),
      ui.hint('These values are safe to share: what protects your songs is sign-in and the Firestore rules.', { small: true }));
  }
}
