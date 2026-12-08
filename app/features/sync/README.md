# Shared songs

Firebase sign-in (Google, or email and password with a verified email) and Firestore sync for songs
shared between people.

- **Share this song** (people icon on an open room): add your partner's email. They sign in with
  that email and the song appears for them; changes go both ways within a second or two.
- **Storage:** `rooms/{roomId}` (the room, `members`, `owner`) with `items`, `links`, `comments` and `media` (every take, picture and finished track) under
  it. Files are cut into parts of 900 KB (`media/{id}/parts/{n}`), so the free Spark plan works (Cloud
  Storage now needs the Blaze plan).
- **Merging** (`plan.js`): newest `updated` wins per item; something gone on the server that this
  device had seen there was deleted by the other person; something never on the server is new here.
- **Deleting** a shared song: its owner deletes it for everyone; anyone else leaves it.
- **Setup:** put the project's config in `config.js` (or paste it in Settings → Shared songs), turn on
  Google and Email/Password sign-in, create Firestore, and publish `RULES.md`. For Google sign-in on
  the website, add the site's domain (e.g. `eleadlau-commits.github.io`) under Authentication →
  Settings → Authorised domains.
- The Firebase SDK (compat 13.4.0, Apache-2.0) is in `vendor/`, loaded only once sync is set up.

Saved data: `config` (a pasted config), `known` (`{ roomId: [ids seen on the server] }`).
