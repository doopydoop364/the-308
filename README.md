# the-308

An offline reader that works as an installed app on a phone or computer. The app is in `docs/`.

Issues in `docs/data/` are encrypted. `docs/index.json` holds only dates, file sizes and a public key, so adding an issue never needs the unlock code.

Add an issue (Node 20+):

    node tools/pack.mjs add docs weekday 2026-01-31 path/to/folder

Use `weekday` or `weekend`. The folder needs an `index.html`, and can have `video/index.html`, `video/audio/voice.mp3` and `video/audio/music.mp3`. Then commit and push.
After changing the app's own files, run `node tools/pack.mjs stamp docs`.
