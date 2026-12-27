# the-308

An offline reader that works as an installed app on a phone or computer. The app is in `docs/`.

Issues in `docs/data/` are encrypted. `docs/index.json` holds only dates, file sizes and public keys, so adding an issue never needs an unlock code.

Add an issue (Node 20+):

    node tools/pack.mjs add docs weekday 2026-01-31 path/to/folder

Use `weekday` or `weekend`. The folder needs an `index.html`, and can have `video/index.html`, `video/audio/voice.mp3` and `video/audio/music.mp3`. Then commit and push.
After changing the app's own files, run `node tools/pack.mjs stamp docs`.

Feedback and letters: in the app, the forms hand the answers to the app, which keeps them in an outbox and sends them to the letters inbox in `worker/` (a Cloudflare Worker) as soon as there is signal. The inbox address and each paper's key come from that paper's sealed settings, so they are never in the public files:

    node tools/pack.mjs config docs weekday settings.json   # settings.json: {"url": "https://.../letters", "key": "..."}
    node tools/pack.mjs config docs weekend settings.json

Keep settings.json outside the repository. The worker keeps only each key's sha256.
