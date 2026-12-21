# Believe in Them — Website

Source for **believeinthem.org**, the website for **Believe in Them Halfway House Ministry** (Louisville, Corozal District, Belize).

It is a static site (plain HTML, CSS and JavaScript — no framework, no dependencies) hosted on GitHub Pages. A tiny build script copies
the CMS content into the HTML pages automatically on every push. Day-to-day text, photo and document updates are made through a
browser-based Content Manager (CMS) at `believeinthem.org/admin`, so most edits never require touching code.

## How it fits together

| Piece | What it does | Where it lives |
|---|---|---|
| Website pages | HTML pages whose editable text is written in by the build script (nothing is fetched in the browser). Clean URLs: each page is a folder with an `index.html` (`about/index.html` is served at `/about/`); home is the root `index.html` | `index.html` and `*/index.html` |
| Content files | All editable text, image paths, lists and switches — the single source of truth | `assets/content/*.json` |
| Build script | Writes the content files into the HTML pages (`node scripts/build.js`) | `scripts/build.js` |
| Content Manager | Decap CMS — form-based editor that commits straight to this repo | `admin/` → `believeinthem.org/admin` |
| CMS login proxy | Cloudflare Worker that completes GitHub OAuth for the CMS | `worker/index.js` (deployed on Cloudflare, not part of the site) |
| Hosting | GitHub Pages. On every push to `main` the workflow builds the pages, commits updated HTML, then deploys | `.github/workflows/static.yml` |
| Domain | Registered at Namecheap; A records + `www` CNAME point to GitHub Pages; custom domain set in Settings → Pages | Namecheap → Advanced DNS |
| Contact form and housing application | FormSubmit (formsubmit.co, free, no account): both send to the Email in Site Settings → Contact Information (bitministrybz@gmail.com). Each address is activated once by clicking the link in FormSubmit's first email. EmailJS is used instead only if its IDs are filled in. | `assets/js/main.js` (`sendByEmail`) |
| Error page | `404.html` is shown for any missing URL | repo root |

## Editing with the CMS (no coding needed)
1. Go to `https://believeinthem.org/admin/` and click **Login with GitHub** (the account needs write access to this repo).
2. Pick a section on the left, edit, watch the preview.
3. Click **Publish → Publish now**. A second commit ("Build pages from CMS content") follows within a minute; the live site updates in 1–2 minutes (hard-refresh: Ctrl+Shift+R).

| Section | What you can change |
|---|---|
| Site Settings | logo, menu links (with their drop-down links), Donate button, contact person/phone/email, **bank and EMMC donation details** (used on the Ways to Give page AND the donation pop-up), footer (including the Privacy Policy and Terms of Use links), contact-form service |
| Homepage | top section and photo, question band, mission (with a link to the Our Mission page), What We Provide cards, story preview, quote, How You Can Help, Ways to Give cards, closing call to action |
| Our Story | story paragraphs and photo, belief quote, mission + What We Provide list, board heading and button (the members themselves are edited on Our Board), Looking Ahead |
| About Us | who we are, photo, Registered NGO box, Learn more cards, closing call to action |
| Our Mission | mission statement, What it means cards, Why it matters, What guides us, Our vision |
| Our Board | board members: name, role, photo and short bio (also shown on Our Story) |
| Our Programs | the overview page (with its Entrepreneurship section, linking to the Entrepreneurship page), and the four program pages (Prison Ministry, Residential, Skills and Work Training, Family Reconnection), which share the same sections: intro with photo, cards, numbered steps, icon list, text + quote, board members, photos, closing buttons. Switch any section off with **Show this section?** |
| Admissions | the Admissions page (who we serve, how to apply, house policies and full house rules, disclaimers, FAQ) and the **Application page**: every question of the online form (add, change, reorder or remove questions and sections; answer types include Yes / No with a details box). The PDF application is drawn from the same questions automatically, with the logo. |
| Entrepreneurship (what our men make; the old Our Products page) | intro, and each product area (Agriculture, Woodworking, Masonry): text, highlights, contact button and photo gallery; add more areas with **Add Product Areas** |
| Events & Gallery | events (upcoming or past, date, place, description, their own photos) and the general photo gallery |
| Get Involved | intro, Ways to Help cards, Offer Work, a Project or a Contract, Give in Kind, Opportunities (open positions), closing call to action |
| Resource Center | downloadable documents (upload a PDF) and visiting trainers and counselors |
| Privacy & Terms | the Privacy Policy and Terms of Use pages |
| Ways to Give | intro, Sponsor a Resident (cost of care and giving levels), bank / EMMC / pledge option text, EMMC steps, What your gift helps do, vision photo + text |
| Contact | intro, message box, office hours, map place, closing call to action |

Buttons that say things like "Order custom furniture" or "Offer your skills" open the contact form with the right reason already picked. The reason must match one of the Reasons for Contact in Site Settings.

Tips: use **Add …** for new items, **X** to delete, arrows/drag to reorder; press Enter twice for a new paragraph; use the **Show …?** switches to hide a section instead of deleting it; double-check bank/account numbers.

### Photo sizes
| Use | Recommended size |
|---|---|
| Homepage top photo | ~1600 × 1200 px (4:3), JPG under 500 KB |
| Story / vision photos | ~1600 × 1000 px, JPG under 500 KB |
| Board member photo | portrait or square head-and-shoulders, at least 600 px wide, JPG under 300 KB (shown in a circle) |
| Gallery photos (products, events) | ~1600 × 1200 px (4:3), JPG under 500 KB |
| Documents (Resource Center) | PDF under 5 MB |
| Logo icon | SVG or PNG with transparent background, ~200 px |

Photos are shrunk automatically in the browser (max 1600 px), and the deploy workflow also shrinks any new photo pushed with git.

## Design
Colours come from the logo: slate (#333f46) house, terracotta and sage leaves, cream paper, and the red heart (#b93a2e) for Donate buttons.
Headings use Playfair Display, body text uses Lato (Google Fonts). All styles are in `assets/css/main.css`, which the CMS preview also loads.
Icons are simple line drawings in `assets/images/icons/` (editors choose them from a drop-down).

## Project structure
```
index.html (/)   about/ (About Us)   our-story/   mission/   board/   programs/ (+ residential/, prison-ministry/, skills-training/, family/)   admissions/   apply/   entrepreneurship/   products/ (redirects to entrepreneurship/)   events/   get-involved/   give/   resources/
gallery/   partners/   contact/   privacy/   terms/   each folder holds that page's index.html        404.html   error page
give.html, contact.html   tiny redirect pages so the old addresses keep working        robots.txt, sitemap.xml (generated)
scripts/build.js       writes JSON into the pages        scripts/validate-cms.py   consistency check
admin/                 Decap CMS (index.html, config.yml, image-compress.js, preview-templates.js)
assets/content/*.json  the content      assets/css/main.css   assets/js/main.js   assets/images/
.github/workflows/     static.yml (shrink photos + build + deploy)
worker/                Cloudflare Worker source (CMS login) — reference copy
```

## Page addresses (clean URLs)
Links in the CMS are written as page addresses: `/` for home, `/about/`, `/give/#bank` and so on. Old-style links such as `give.html` are converted automatically, so nothing breaks if someone types one. Photo and file paths are written from the site root too (`/assets/...`). The build script and `main.js` turn every link and path into one relative to the page (`../assets/...` inside a folder), so the site works both at believeinthem.org and in a sub-folder such as `bitministrybz-cmd.github.io/BIT/`. Only the 404 page needs the real domain to show its styles.
To add a page: create `newpage/index.html`, add `'newpage/index.html'` to `PAGES` in `scripts/build.js`, a JSON file and a CMS collection.

## How pages get their content
`assets/content/*.json` → `scripts/build.js` → the HTML between marker comments.
* Inline: `<!--cms:hero.title-->text<!--/cms-->` is replaced with that JSON value (escaped).
* Block: `<!--cms-block:name-->…<!--/cms-block:name-->` is replaced by the function of the same name in `BLOCKS` in `scripts/build.js`.
Do not edit between markers by hand. The build is idempotent and all-or-nothing: if a JSON file is invalid or a marker is broken, the build fails, nothing is touched and the live site stays as it was.
Rollback: every Publish is a git commit — `git revert <commit>` and push.

## Local development (needs Node 18+; Windows PowerShell)
```powershell
node scripts/build.js            # write pages        (or: npm run build)
node scripts/build.js --check    # exit 1 if stale    (or: npm run check)
py scripts/validate-cms.py       # config/JSON/HTML consistency (pip install pyyaml)
py -m http.server 8000           # then open http://localhost:8000 (pages at /about/, /give/ ...)
npx decap-server                 # (second terminal) edit locally at http://localhost:8000/admin/ with no GitHub login
```
Pull before editing locally (`git pull`): the CMS and the build workflow both commit to `main`.

## Accounts & access
| Service | Used for | Owner |
|---|---|---|
| GitHub — bitministrybz-cmd/BIT | code, hosting, CMS login (editors need write access) | |
| Cloudflare — Worker `believeinthem-decap-proxy` | GitHub OAuth for the CMS (holds client id/secret) | |
| GitHub OAuth App | what the Worker authenticates against; callback = `<worker>/callback` | |
| EmailJS | contact-form delivery (restrict allowed origins to the domain) | |
| Namecheap | domain + DNS records pointing at GitHub Pages | |

Never commit private keys or the OAuth client secret.

## Troubleshooting
| Problem | Check |
|---|---|
| Can't log in to the CMS | account has write access; Worker running; `ALLOWED_ORIGINS` includes the site origin; OAuth App callback URL correct |
| Published but site didn't change | Actions tab: wait for green check (a newer run may cancel an older one), hard-refresh |
| Failed build (red X) | open the run; `BUILD FAILED: …` names the JSON file or marker; fix it — the live site is unaffected |
| Photo looks cropped | wrong shape for that slot — see photo sizes |
| Contact form or application not arriving | FormSubmit: was the "Activate Form" email clicked? Check spam. The address used is Site Settings → Contact Information → Email (changing it needs a new activation). |
| Domain not working / HTTPS greyed out | DNS A records + www CNAME at Namecheap; Settings → Pages DNS check |

Built by Kismet Code Digital.
