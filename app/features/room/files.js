// Adding pictures and audio files to a room. Big photos are made smaller first, so a room stays
// light to keep and to share.

import { ui } from 'folio';

const MAX_SIDE = 1600;

export async function shrink(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 400_000) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 1_500_000) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
    return blob || file;
  } catch {
    return file;
  }
}

export async function addPicture(room, roomId) {
  const file = await ui.filePicker('image/*').pick();
  if (!file) return;
  const blob = await shrink(file);
  const spot = room.current?.t === 0 ? room.webSpot() : {};
  await room.m.addItem(roomId, { kind: 'picture', text: '', ...spot }, blob);
}

export async function addAudioFile(room, roomId) {
  const file = await ui.filePicker('audio/*').pick();
  if (!file) return;
  if (file.size > 25_000_000) return room.toast('That recording is too big (over 25 MB). Trim it first.');
  const seconds = await duration(file);
  const spot = room.current?.t === 0 ? room.webSpot() : {};
  await room.m.addItem(roomId, { kind: 'memo', text: file.name.replace(/\.[a-z0-9]+$/i, ''), seconds, ...spot }, file);
}

function duration(blob) {
  return new Promise((resolve) => {
    const a = new Audio();
    const url = URL.createObjectURL(blob);
    const done = (v) => { URL.revokeObjectURL(url); resolve(v); };
    a.preload = 'metadata';
    a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? a.duration : undefined);
    a.onerror = () => done(undefined);
    setTimeout(() => done(undefined), 4000);
    a.src = url;
  });
}
