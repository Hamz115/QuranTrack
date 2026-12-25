# QuranTrack

**[Open QuranTrack](https://qurantrack.hamzas.world/)** · [About the app](https://hamzas.world/apps/quran-track/) · [Run it on your own computer](#run-locally)

QuranTrack helps teachers and students track Quran recitation. Choose a passage, follow along on the Mushaf page and mark the exact word, letter or harakah that needs another try. At the next lesson, open the reciter’s report to see which mistakes came up more than once.

Use the [online app](https://qurantrack.hamzas.world/) without installing anything, or download the complete ZIP to run your own copy. Local accounts and lesson records stay separate from the online app.

[Teach your first session](#teach-your-first-session) · [Release notes](#release-notes)

![A completed Al-Mulk lesson with a saved note and a marked word](docs/images/classroom.png)

## What you can do

| During a lesson | In QuranTrack |
| --- | --- |
| Plan what to hear | Combine **Hifz** for new memorization, **Sabqi** for recent work and **Manzil** for longer-term review. Pick ranges by page, surah or juz. |
| Teach a group | Give everyone the same passage or set a different range for each reciter. Select the person reading before you mark a word. |
| Give precise feedback | Mark a whole word, a letter or a harakah. Record another occurrence when the same mistake happens again. |
| Prepare the next lesson | Open **Reports** for a reciter and compare **Sessions**, **Mistakes** and **Performance**. Look under **Repeated Mistakes** for words to revisit. |
| Practise on your own | Review your own recitations in **Mistakes** or jump to a page in **Quran Reader**. On a phone, find both under **More**. |

<details>
<summary>See the lesson planner and session history</summary>

![Choose a Hifz range](docs/images/plan.png)

![Review a completed lesson](docs/images/sessions.png)

</details>

## Run locally

Use the [complete release ZIP](https://github.com/Hamz115/QuranTrack/releases/latest/download/QuranTrack-complete.zip) for the walkthrough. It includes the reader fonts and Quran data. A source-only checkout needs those assets separately.

Install Node.js 22.12 or later and start Docker with Linux containers. Extract the ZIP, open a terminal in the extracted folder containing `package.json` and run these commands in order.

```sh
npm ci
npm run local
```

Once startup finishes, open http://127.0.0.1:5173 in your browser. Local accounts are separate from hosted accounts and require no email confirmation.

Keep ports 5173, 57421 and 57422 free. Do not expose or forward them. Use Ctrl+C to stop the frontend, then `npx supabase stop` from this directory to stop the containers and retain data. Start again with `npm run local`. Do not reset or discard Docker volumes if you need the records. Keep independent encrypted backups before upgrades.

## Teach your first session

In this example, a listener hears a reciter read all four ayahs of Surah 112. You’ll record a practice mistake on the first ayah and check it from both accounts.

### 1. Create two accounts

Open the same local app in two browser profiles so each person can stay signed in. Choose **Create account** in each profile. Enter a first and last name, an email address, a username and a password of at least eight characters. Confirm the password and select **CREATE ACCOUNT**.

For a local demonstration, use `listener@example.com` with username `demo_listener` and `reciter@example.com` with username `demo_reciter`. These are example identities. If your installation requires email confirmation, use two addresses you can verify.

The person who starts a session is its listener. You can also recite in sessions someone else starts. If the guided tour opens, choose **Skip tour** before continuing. Practice marks made inside the tour are temporary.

### 2. Add the reciter

In the listener’s profile, open **Contacts** and choose **Add Contact**. Enter the reciter’s registered email under **Reciter’s email** and select **Find account**. Check the name and email, then choose **Add contact**. The reciter should now appear in **Contacts**.

### 3. Start a Hifz session

1. Open **Sessions**, select **Listening** and choose **New Session**.
2. Under **Choose your reciters**, check **Session Date**, select the reciter and choose **Next: Choose Portions**.
3. Under **Build the recitation plan**, switch on **Hifz**. Leave **Sabqi** and **Manzil** off for this lesson.
4. Select **By Surah**. Search for `112` and set both **From Surah** and **To Surah** to **112** (Al-Ikhlaas). Set **From ayah** to **1** and **To ayah** to **4**.
5. Choose **Start Session**. Check the reciter’s name and look for Surah 112 on page 604.

**Shortcut for next time.** Select the reciter in **Contacts** and choose **New Session** to open the plan directly. Choose **Back** if you need to change the date or selection.

### 4. Mark one mistake

As the listener, tap or click the first word of ayah 1. Only words inside the assigned range can be marked. The numbered ayah markers are excluded. Check that the popup shows `112:1` and `Word 1`, then select **Whole Word**. The popup closes and the word is highlighted.

Open the same word again to check its count. Choose **Close** to leave it at one. If the reciter makes the same mistake again, choose **Mark again · +1**. For a more precise correction on an unmarked word, select an individual character under **Letters** or **Harakat**.

### 5. End the session and review

Wait for the mark to finish saving. In the session header, choose **End session**, then **Confirm end**. On a phone, open **Details** first. Look for **Ended** beside the session time. Your saved marks remain available. Choose **Resume session** if you need to mark another word.

- **Listener** — Close **Details** if it’s open and use the back arrow to return to **Sessions**. Open **Contacts**, select the reciter and choose **View Report**. In **Mistakes**, look for **Al-Ikhlas** under **Mistakes by Surah**. That’s Surah 112, spelled Al-Ikhlaas in the picker.
- **Reciter** — Open **Sessions** and select **Reciting** to find the lesson. Open **Mistakes** from the main navigation to review your own marks.

## Release notes

- **Self-hosted web release.** The complete ZIP bundles the 604 page fonts, 604 page data files, 114 surah files and the surah index. Use the complete archive when setting up a reader for the first time.
- **Session history.** Switch between **Listening** and **Reciting**. Filter by person, date range or section to find an earlier lesson.
- **Corrections.** **Mark again · +1** counts another occurrence. **Delete** removes every occurrence of that particular mistake across sessions once confirmed. Check the count before confirming.

## Source checkout only

This is a local development setup, not a hardened internet service. It uses Docker, not a hosted Supabase account. Install Node.js 22.12+ with npm and a current Docker Engine or Docker Desktop with Linux containers. Use a trusted machine and a local Docker context. The first launch needs internet access for packages and images.

Point the launcher at a compatible local reader pack or an authorized HTTPS directory on first run. The launcher installs and verifies the files automatically. Subsequent launches use the local copy.

```sh
npm ci
QURANTRACK_ASSETS=/path/to/pack npm run local
```

Alternatively, place the pack in `public/` or run `npm run assets -- /path/to/pack` before launching. In PowerShell set `$env:QURANTRACK_ASSETS` to the folder path before `npm run local`. The repository includes checksums but no public download endpoint for the combined pack.

The base directory must serve the following relative paths without redirects or credentials. This is a static directory, not a QUL page or a Quran API:

- `fonts/qpc/QCF_P001.woff2` through `QCF_P604.woff2`
- `quran-data/v1/pages/001.json` through `604.json`
- `quran-data/v1/surahs/001.json` through `114.json` and `quran-data/v1/surahs.json`

`npm run assets -- <source> [extra-credits.txt] [woff2-directory]` also accepts separately extracted fonts, matched by content. The installer rejects changed files, never overwrites an existing pack and preserves local `reader-notices.txt` if present. Otherwise it uses [built-in credits](READER-NOTICES.md). Include any additional required credits for your source.

Run `node scripts/assets.mjs` to check the pack against the expected checksum. The checksum verifies compatibility, not redistribution rights. Do not commit these files or publish a build containing them without permission.

From the project directory:

```sh
npm ci && npm run local
```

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
