# Letters inbox

A small Cloudflare Worker that takes feedback and letters from the offline reader app and
keeps them in a D1 database until the papers' scheduled runs read them.

- `POST /letters` with `{"paper": "weekday"|"weekend", "key": "...", "id": "...", "edition": "YYYY-MM-DD", "at": "...", "fields": [["label", "answer"], ...]}`
- The key is checked against `WEEKDAY_KEY_SHA256` / `WEEKEND_KEY_SHA256`. The keys themselves are only in the app's sealed settings (`node tools/pack.mjs config`).
- At most 60 letters a day per paper. A resent letter (same id) is kept once.
- Reading (scheduled runs, with the Cloudflare connector): `SELECT id, edition, written, fields FROM letters WHERE paper = 'weekend' AND handled = 0 ORDER BY received`, then `UPDATE letters SET handled = 1 WHERE id IN (...)`.

Deploys from this folder: in Cloudflare, Workers, Create, import this repository, root directory `worker`.
