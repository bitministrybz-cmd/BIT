# Build notes: how this site and its editor were built

A precise record of how believeinthem.org and its editing system ended up (December 2026), written so
the same system can be rebuilt from scratch on a new site. Everything here is free: GitHub Pages,
GitHub Actions, Decap CMS, a Cloudflare Worker on the free plan and FormSubmit. There are no paid
services and no extra accounts beyond GitHub and Cloudflare.

---

## 1. The architecture in one picture

```
assets/content/*.json   (all words, photo paths, lists: the ONE source of truth)
        │
        ├── edited in /admin (Decap CMS form editor: photos, lists, links, settings)
        ├── edited on the live page itself ("Edit this page": words only)
        ▼
GitHub commit to main ──► GitHub Actions (static.yml, queued one at a time)
                              1. roll back to a snapshot (only if asked)
                              2. shrink new photos (ImageMagick)
                              3. node scripts/build.js writes the JSON into the HTML, commits it
                              4. deploy to GitHub Pages
                              5. tag a dated snapshot  site-YYYY-MM-DD-HHMM (Belize time)
```

There is no server and no database. Every save is a git commit, so every version is kept forever.

---

## 2. Clean URLs (the "short URLs")

The site was first built as `about.html`, `give.html`, … and then switched to short addresses
(`/about/`, `/give/`) in the commit "Switch to clean URLs".

* **How:** every page is a folder with an `index.html` (`about/index.html` is served at `/about/`).
  GitHub Pages serves a folder's `index.html` automatically, so no server rules are needed. Home
  stays at the root `index.html`.
* **build.js:** `PAGES` keys are `'about/index.html'` etc. `pageUrl(page)` turns a key into its
  address (`/about/`) for canonical tags and `sitemap.xml`. `href()` converts old-style links typed in
  the CMS (`give.html#bank` → `/give/#bank`; `OLD_PAGES` maps renamed pages such as
  `about.html` → `/our-story/`).
* **main.js:** `SITE_ROOT` / `fromRoot()` / `cleanHref()` turn root paths into full addresses, so the
  site also works in a sub-folder (`username.github.io/BIT/`).
* **Relative paths inside pages:** a page one folder deep uses `../assets/...`. build.js sets `UP`
  (`'../'` per folder level) and `asset()` writes photo paths relative to the page.
* **Old addresses keep working:** tiny redirect pages that are NOT built by build.js:
  `give.html`, `contact.html` (→ `/give/`, `/contact/`) and `products/index.html` (→ `/entrepreneurship/`
  after the page was renamed). Each one has `<meta name="robots" content="noindex">`, a canonical
  link, `<meta http-equiv="refresh" content="0; url=...">` and
  `location.replace(newUrl + location.hash)` so `#section` links survive.
* **To add a page:** create `newpage/index.html` with the marker comments, add it to `PAGES`, add
  `assets/content/newpage.json`, and add a CMS collection in `admin/config.yml`.

---

## 3. Content markers (how words get from JSON into the HTML)

* Inline slot: `<!--cms:hero.heading-->It all began<!--/cms-->`. build.js replaces the text between
  the markers with the escaped JSON value. The markers stay in the published HTML.
* Block: `<!--cms-block:story-chapters-->…<!--/cms-block:story-chapters-->`. A function in
  `BLOCKS` renders repeated markup (cards, lists, galleries) from the JSON.
* `hide: [['key', '#selector']]` hides a section when its content is empty.
* `node scripts/build.js --check` exits 1 if pages are stale; `py scripts/validate-cms.py` checks that
  config.yml, the JSON files and the HTML slots agree.

---

## 4. CMS login (Decap + Cloudflare Worker + GitHub OAuth): the order that worked

1. **Cloudflare Worker** (free): create the worker `believeinthem-decap-proxy`, paste
   `worker/index.js`, deploy. This gives the URL
   `https://believeinthem-decap-proxy.<account>.workers.dev`. It has two routes: `/auth` and `/callback`.
2. **GitHub OAuth App** (under the repo owner's account: Settings > Developer settings > OAuth Apps >
   New): name "Believe in Them CMS", homepage `https://believeinthem.org`, callback
   `<worker URL>/callback`. Leave token expiry off.
3. **Worker variables:** `GITHUB_CLIENT_ID` (text), `ALLOWED_ORIGINS` =
   `https://believeinthem.org,https://www.believeinthem.org` (text), optional `OAUTH_SCOPE` = `repo,user`.
4. **admin/config.yml:** `backend: { name: github, repo: owner/REPO, branch: main, base_url: <worker URL>, auth_endpoint: /auth }`.
   Put the client id in `worker/wrangler.toml` for reference (never the secret). Push.
5. **Client secret (last):** generate it on the OAuth app page and add it to the worker as
   `GITHUB_CLIENT_SECRET` with type **Secret**, then "Deploy". The site owner does this step
   themselves; Claude never reads, types or repeats the secret.
6. **Test:** open `/admin/`, log in, check that the collections list appears.
7. **Give someone access:** add their GitHub account under the repo's Settings > Collaborators. Only
   collaborators can log in and save. Decap refuses other accounts, and GitHub refuses their saves.

---

## 5. The editor's look (/admin)

* **Branded login** (`admin/index.html`): a `<style>` block (cream background, red pill button) and a
  small script with a `MutationObserver` that finds Decap's "Login with GitHub" button, renames it
  "Log in", and adds a "Believe in Them" heading, a welcome line and a help line. Decap itself is untouched.
* **One column, no preview:** `editor: { preview: false }` at the top level of config.yml. The site
  owner did not want the side-by-side preview.
* **View Live opens the right page:** every file entry in config.yml has `preview_path: "our-story/"`
  and so on. Without it, View Live always opened the homepage.
* Field hints in plain language on every field.

---

## 6. Editing on the live page ("Edit this page", IPVM-style)

This is what the site owner really wanted: you're on the real page, click Edit, type over the words and save.

* **Who sees it:** `main.js` checks `localStorage['decap-cms-user']`, which Decap writes after a
  login on the same domain. If it's there, an "Edit this page" button is added at the bottom left.
  Visitors never get it, and `inline-edit.js` is only downloaded when the button is clicked.
* **Which file:** build.js writes `<meta name="cms-data" content="assets/content/about.json">`
  and `<meta name="cms-entry" content="about/entries/about">` into every page head. `cmsEntry()`
  reads admin/config.yml to find each file's collection and entry name.
* **Which field (automatic, the clever part):** while a block renders, build.js wraps the page's
  JSON in a `Proxy` (`track()`) that remembers the path of every text value read (for example
  `story.chapters[0].heading`). When `esc()` prints one of those values as page text, it wraps it in
  `<!--cms:path-->…<!--/cms-->`. `attr()` uses `rawEsc()`, so attributes are never wrapped. Step 2 of
  `buildPage` then fills every slot again from the JSON, so a wrong path would show up as changed
  text. The check that was run: the output with the markers stripped was identical to the old pages
  on all 27 files. Blocks `head`, `site-data` and `visibility` are not tracked. Result: about 1,150
  editable pieces on 23 pages, with no hand tagging.
* **In the browser** (`assets/js/inline-edit.js`): finds each `<!--cms:path-->` comment pair, wraps
  the text in a `span.bit-edit-slot`, makes it `contenteditable="plaintext-only"` and shows a dark
  bar with Save / Cancel / History / "Photos and lists: full editor". Enter finishes a box. Clicks on
  links inside editable text are blocked. Slots inside `select/option/textarea/title/script` are skipped.
* **Save:** GET `api.github.com/repos/OWNER/REPO/contents/<file>?ref=main` with the Decap token, set
  the changed paths, then PUT with the file's `sha`. On a 409/422 conflict it fetches again and
  retries (up to 3 times). The saved JSON is `JSON.stringify(data, null, 2) + '\n'` in UTF-8 base64.
  Empty boxes are refused.
* **Messages:** 401 "login expired", 403/404 "your account is not allowed".
* **"Going live" / "Live now":** after a save or restore, `watchLive()` fetches the PUBLISHED copy of
  the page's JSON (`/assets/content/x.json?t=<now>`, which Pages serves because the whole repo is
  deployed) every 5 s, and turns the note green ("Live now… took N seconds") once it holds the saved
  values. After 2 minutes it says "still publishing"; after 6 minutes it calmly says the change is
  saved and will appear on its own. Editors never need to look at GitHub.

* **Rules of the homepage film (Justine, 2026-12-21):** (1) on every slide the WORDS come in first,
  then the photos (CSS: `.film-slide.text-in { --lead: 1.2s }`; cards only show on `.is-on.text-in`,
  each card's delay is `--d + --lead`; tested on all slides, playing and paused, phone and desktop,
  including slides made in the slideshow editor). (2) It must keep flowing: when paused with the
  pause button, stepping with the arrows still brings in the words, then the photos, and the leaves
  keep falling (the slide just doesn't advance). (3) Falling leaves: 4 in front (original) plus 12
  (6 on phones) down the left and right edges on a canvas behind the photos and words
  (`.film-fx-back`, z-index 1), and a second leaf branch at the bottom left (`.film-slide::after`).

---

## 7. Versioning

* **Per page (History in the editing bar):** lists `GET /commits?path=<file>&sha=main` with the date,
  who, and the message. "What changed" loads the file at the commit and at its parent and shows each
  changed text Before/After. **Restore** PUTs the old file content as a NEW commit ("Restore Our Story
  to the version from …"). It never rewrites history, so a restore can itself be restored.
* **Whole site:** after every deploy, the workflow tags `site-YYYY-MM-DD-HHMM` (Belize time). Rolling
  back: Actions > Build and deploy to Pages > Run workflow > `restore_to` = a tag name. The step
  restores every file except `.github` from the tag (`git rm --cached`, `git checkout TAG -- .`,
  `git clean`), commits "Roll the whole site back to snapshot …" and pushes, then the same run builds
  and deploys. See ROLLBACK.md.

---

## 8. Publishing workflow (.github/workflows/static.yml)

* `concurrency: { group: pages, cancel-in-progress: false }`: publishes queue one at a time instead
  of crashing into each other. A run that was only waiting can show "Cancelled" when a newer one
  replaces it; that's expected, because the newer run includes the change.
* The build step commits "Build pages from CMS content" and pushes. If main moved meanwhile, it
  fetches, resets and rebuilds (up to 5 tries), then always deploys from the newest content.
  Commits by the workflow token don't start the workflow again.
* **Fast text saves:** the photo step compares against the last `site-*` snapshot (so photos
  from a skipped run are still caught) and only installs ImageMagick when a photo actually changed.
  Ubuntu runners no longer ship ImageMagick, and installing it took 8 to 27 s per run.
  GOTCHA: on one run `apt-get update` alone took 5 min 20 s, so a photo save took 6 minutes to go
  live. `scripts/needs-shrink.js` (plain node, reads JPEG/PNG sizes) now lists only photos over 1600 px
  or 500 KB; photos from "Edit this page" are already shrunk in the browser, so the install is skipped.
* **Saves seconds apart are safe (tested live: 23 save+restore pairs 4 s apart, 0 failures):** each
  save is its own commit; GitHub keeps one run going and one waiting and marks older waiting runs
  grey "Cancelled" (a skip, not a failure). The newest run builds from the newest content, so every
  change ends up live. Two Pages deployments at once is what made other sites fail; that is why
  the queue exists. Use the same `cancel-in-progress: false` on every site.
* An artifact name per attempt (`github-pages-${{ github.run_attempt }}`) makes "Re-run" work.

---

## 9. Photos

* **In the editor:** `admin/image-compress.js` catches the file input's `change` event in the
  capture phase, resizes to 1600 px on the longest side (JPEG quality 0.82; PNGs with transparency
  stay PNG; files under 400 KB, SVG and GIF are skipped), and fires the change again with the smaller
  file. GOTCHA: it first checked the input's `accept` attribute, which missed the main **Media**
  page's Upload button. It now checks the files' own type. Tested: a 14 MB 4000×3000 photo landed as
  1600×1200, 0.7 MB.
* **In the workflow (safety net):** `scripts/compress-images.sh` shrinks any new or changed
  jpg/png (1600 px, quality 82, metadata removed; logos skipped) and the build step commits it.
* **Gallery tiles show the whole photo:** `object-fit: contain`, and the leftover space is filled
  by a blurred copy of the same photo (`::before` with `background: var(--photo)`; build.js sets
  `style="--photo:url(...)"`). GOTCHA: a `url()` inside a CSS variable is resolved relative to the
  STYLESHEET (assets/css/), not the page, so build.js writes `../../assets/...`.

---

## 10. Forms (FormSubmit, free, no account)

* `fetch('https://formsubmit.co/ajax/' + email, { method: 'POST', JSON body with _template: 'table', _captcha: 'false', _subject, ...fields })`.
* The address comes from `site.json → contact.email` (bitministrybz@gmail.com for now).
* The very first submission sends an activation email to that inbox. Someone must click it once,
  or nothing is delivered.
* The application form is built from `apply.json` (questions editable in the CMS). The PDF version is
  drawn in the browser with jsPDF from the same questions plus the letterhead logo.

---

## 11. Gotchas we hit (read these first)

* **Stale cached styles broke the live header:** browsers kept the old main.css with the new HTML.
  Fix: build.js adds `?v=<content hash>` to main.css and main.js on every build.
* **Crowded header:** 7 top-level items plus Donate only fit above about 1080 px. The phone-style
  menu now starts at 1080 px (`max-width: 1080px` / `min-width: 1081px` in main.css, and `> 1080` in
  main.js). Check 1024 / 1081 / 1366 / 1920 after any menu change.
* **innerText saves CAPITALS:** labels styled with `text-transform: uppercase` came back uppercase.
  Read `textContent` instead.
* **HTTPS certificate:** right after the custom domain is set, https shows a certificate error for
  a while. GitHub issues the certificate on its own, so wait for it.
* **Windows git and the _mockups folder:** the local folder has an untracked `_mockups` folder.
  Never `git add -A` alone; use `git add -A -- . ':!_mockups'`. In PowerShell the pathspec must be
  in single quotes as written.
* **Remote file tools can't write into `.github\`:** the first workflow file was put at the root
  and moved with a PowerShell command. A session running on the owner's own computer can edit it directly.
* **Browser for setup:** the Claude desktop app's built-in browser is NOT the owner's Chrome. For
  steps that need their signed-in Chrome (GitHub, Cloudflare), use a Remote Control session on their
  computer with the Claude in Chrome extension; it shows a Connect confirmation. When the owner
  says "connect me to the browser", send that confirmation straight away.
* **Sending files to the owner's computer while Remote Control runs:** the folder tools pause, and
  instructions can't carry HTML. Push the files to a working branch and have the session run
  `git fetch origin <branch>` and `git checkout FETCH_HEAD -- <files>`, then `node scripts/build.js`.
* **Workflow-token pushes don't trigger workflows,** which is why the roll back deploys in the same run.

---

## 12. Daily commands (PowerShell, in the site folder)

```
git pull
node scripts/build.js
git add -A -- . ':!_mockups'
git commit -m "What changed"
git push origin main
```
