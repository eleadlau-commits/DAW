// The method, as data. A method is only a description: the room reads it to decide what to
// suggest. Changing a room's method never touches its material.

export const SEED_TO_SONG = {
  id: 'seed-to-song',
  name: 'Seed to song',
  about: 'The general method. Throw in anything that sparks: a hummed idea, a phrase, a photo. Grow the best sparks into lines and parts, then lay recordings on the time scale and hang the words on their moments until the song stands.',
  order: 10,
  markers: ['Intro', 'Verse', 'Chorus'],
  suggest: ['Intro', 'Verse', 'Pre-chorus', 'Chorus', 'Post-chorus', 'Bridge', 'Middle 8', 'Instrumental', 'Outro', 'Hook', 'Riff'],
  kinds: ['memo', 'lyrics', 'words', 'picture'],
  stages: [
    { id: 'gather', name: 'Gather', hint: 'Throw in anything that sparks: hum a memo, jot words, add a photo. Don\'t sort yet.' },
    { id: 'grow', name: 'Grow', hint: 'Pick a spark and grow it (Grow from it, in the panel), so a hummed idea becomes a lyric line or a photo becomes words. Stack takes; try alternative versions of a line.' },
    { id: 'shape', name: 'Shape', hint: 'Give everything a fate: lay recordings in a lane under the time scale, hang lyrics on a moment by their pin, or bin them. What fed a placed piece counts as feeding the song.' },
    { id: 'song', name: 'Song', hint: 'Nothing is undecided. Play it through, record a full take and set it as the finished track.' },
  ],
  prompts: {
    memo: 'Hum the idea before it goes',
    lyrics: 'A line, a verse, a chorus',
    words: 'A theme, a feeling, a note to self',
    picture: 'A photo or image that sets the mood',
  },
};

// Which stage a room is in, read from its material. Advisory only: it suggests, never gates.
export function stageOf({ total, placed, grown, undecided = total - placed }) {
  if (total < 3) return 'gather';
  if (grown === 0 && placed === 0) return 'grow';
  if (undecided > 0) return 'shape';
  return 'song';
}
