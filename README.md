# QuranTrack

Keep a journal of Quran recitation sessions, assign memorisation and revision portions, and review recurring mistakes. An account can listen in one session and recite in another.

## Run privately on a laptop

This is a local development setup, not a hardened internet service. It uses Docker, not a hosted Supabase account. Install Node.js 22.12+ with npm and a current Docker Engine or Docker Desktop with Linux containers. Use a trusted machine and a local Docker context. The first launch needs internet access for packages and images.

**Prerequisite:** obtain permission for a compatible reader pack and collect its [required notices](READER-NOTICES.md). The repository contains only checksums, not the reader pack. No public provider of the exact combined pack has been verified. From a clean checkout, choose one:

```sh
npm run assets -- /path/to/pack /path/to/notices.txt
# Or download from a trusted, authorized HTTPS directory at installation time:
npm run assets -- "$READER_BASE_URL" /path/to/notices.txt
```

The base directory must serve the following relative paths without redirects or credentials. This is a static directory, not a QUL page or a Quran API:

- `fonts/qpc/QCF_P001.woff2` through `QCF_P604.woff2`
- `quran-data/v1/pages/001.json` through `604.json`
- `quran-data/v1/surahs/001.json` through `114.json` and `quran-data/v1/surahs.json`

Optionally append a third argument pointing to an extracted QPC V2 WOFF2 directory. Fonts are then matched locally by content, not filename, and only the JSON files are fetched from the base. The installer rejects missing or changed files before moving them into `public/`, refuses existing packs, and copies the supplied notices unchanged to `public/reader-notices.txt` (linked from Settings). Review permission before hosting or sharing the build. Do not commit installed files.

Run `node scripts/assets.mjs` to check the pack against the expected checksum. The checksum verifies compatibility, not redistribution rights. Do not commit these files or publish a build containing them without permission.

From the project directory:

```sh
npm ci && npm run local
```

On older PowerShell, run the two commands on separate lines. The launcher checks the pack and SQL, starts local Postgres, Auth, REST and the API gateway, applies pending migrations, then serves the app at `http://127.0.0.1:5173`. Create a new email/password account. Local signups do not need an email inbox. Hosted accounts do not carry over. Local email delivery and OAuth are not configured.

Keep ports 5173, 57421 and 57422 free. Do not expose or forward them. Use Ctrl+C to stop the frontend, then `npx supabase stop` from this directory to stop the containers and retain data. Start again with `npm run local`. Do not reset or discard Docker volumes if you need the records. Keep independent encrypted backups before upgrades.

## Bring your own hosted Supabase

Use a new, empty Supabase project (Postgres 17). Run `supabase/migrations/20260101000000_baseline.sql` once in its SQL editor. Do not apply it over existing tables. Configure Auth for email/password, the intended site URL and allowed redirects. Use verified email addresses for public deployments.

Copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to your own project URL and public client key. Never use an admin key in a frontend. Supply the reference pack as above. Run `npm ci`, `npm run check`, then `npm run build`. Serve `dist/` over HTTPS with SPA fallback to `index.html`. Only distribute assets you have rights to serve. The hosted path is separate from `npm run local`.

## Checks

`npm test` runs the frontend logic tests. On a disposable local stack, `node scripts/smoke-local.mjs` creates three synthetic accounts and a session and checks access boundaries, joins and timing. It leaves those fixtures in that local database. Never use real student data for testing. Report bugs with synthetic examples only; report security concerns privately.

Run the access-control suite on a disposable local install (bash):

```sh
docker exec -i supabase_db_qurantrack-local psql -U postgres -X -v ON_ERROR_STOP=1 < tests/access.sql
```

Success ends in `ROLLBACK`; the fixtures are temporary.

## Preparing a source-only release

Run `node scripts/check-source.mjs` after staging. It checks the Git index for unexpected public assets, binary files and common credential patterns. It is not a complete secret scan. Export only a reviewed snapshot into a new repository; do not publish preparation history or `dist/`. Vite copies everything under `public/` into the build, including any locally supplied reader files.

A checkout without a reader pack can run `npm ci`, `npm test` and `npm run build` for code review. This does not produce a working reader. `npm run local` deliberately checks for the exact pack before starting Docker.

## License

QuranTrack’s original code and documentation are available under the [MIT License](LICENSE). Third-party dependencies retain their own licenses. The separately supplied Quran reference pack (text, layout data and fonts) is not included or licensed under this grant.
