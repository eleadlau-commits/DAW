// Seed to song: the first, general method, offered through the `methods` slot as data. The
// first time the app opens it also makes a sample room so there's something to try.
//
// Saved data: 'sample' (once) → the sample room has been made on this device.

import { Feature } from 'folio';
import { SEED_TO_SONG, stageOf } from './method.js';
import { makeSample } from './sample.js';

export default class SeedToSong extends Feature {
  start() {
    this.add('methods', { ...SEED_TO_SONG, stageOf });
    const material = this.use('material');
    this.on('app:ready', () => {
      this.storage.once('sample', () => {
        if (!material.rooms().length) makeSample(material).catch(() => {});
      });
    });
  }
}
