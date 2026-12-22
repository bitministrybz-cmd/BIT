#!/usr/bin/env node
/**
 * build.js — bakes the CMS content (assets/content/*.json) into the HTML pages.
 *
 * believeinthem.org. The ENGINE (bottom of the file) should not need edits.
 * To change what a page shows, edit PAGES and BLOCKS.
 *
 * WHY THIS EXISTS
 *   The Content Manager (/admin) only ever edits the JSON files. This script
 *   copies that content into the .html files so that:
 *     - the page arrives with the correct text on the very first frame
 *       (no "old text, then new text" flash),
 *     - search engines and link previews see the real content, and
 *     - the HTML in GitHub always matches what was published in the CMS.
 *
 * HOW IT WORKS
 *   The HTML files contain marker comments. Everything between a pair of
 *   markers is generated; everything outside is hand-written and untouched.
 *
 *     Text slot (inline):   <!--cms:hero.title-->Some text<!--/cms-->
 *         Replaced with the JSON value at that path (HTML-escaped).
 *         Optional filter:  <!--cms:pledge.verseText|quote-->  (wraps in "quotes")
 *
 *     Block (own lines):    <!--cms-block:sponsor-tiers-->
 *                           ...generated markup...
 *                           <!--/cms-block:sponsor-tiers-->
 *         Replaced with the markup produced by the matching function in BLOCKS.
 *
 *   Running it twice gives identical output (idempotent), and it keeps each
 *   file's existing line endings, so it never creates noise in git diffs.
 *
 * USAGE
 *   node scripts/build.js           write the pages
 *   node scripts/build.js --check   change nothing; exit 1 if any page is stale
 *
 * No dependencies — plain Node 18+. In production this runs automatically in
 * .github/workflows/static.yml after every push (including CMS publishes).
 */
'use strict';

const fs = require('fs');
const path = require('path');
const BIT_DATE = require('../assets/js/event-date.js'); // one shared date reader (page, editor, admin, build)

const ROOT = path.resolve(__dirname, '..');
const CHECK_ONLY = process.argv.includes('--check');

/* ------------------------------------------------------------------ */
/* Which JSON feeds which page, and what each page must contain        */
/* ------------------------------------------------------------------ */
/* RULES
 *  - `data`   = name of the JSON file in assets/content/ (without .json)
 *  - `blocks` = EVERY <!--cms-block:NAME--> that must exist in that HTML file.
 *               The build FAILS if one is missing, so a typo can never ship silently.
 *  - `hide`   = [JSON key, CSS selector] pairs. When json[key].show === false the
 *               selector is hidden with CSS (used for on/off switches in the CMS).
 *  - Every page also gets COMMON blocks (head + site-data) so SEO tags and the
 *    site-wide settings (phone, email, donate info, nav, footer) are baked in.
 */
const COMMON = ['head', 'site-data', 'visibility'];

// Shared by the program pages (Residential, Prison Ministry, Skills and Work Training, Family Reconnection).
const PROGRAM_BLOCKS = [...COMMON, 'prog-intro-paragraphs', 'prog-intro-photo', 'prog-cards', 'prog-steps', 'prog-list', 'prog-more-paragraphs',
	'prog-team', 'prog-photos', 'prog-cta-buttons'];
const PROGRAM_HIDE = [['cards', '#cards-section'], ['steps', '#steps-section'], ['list', '#list-section'], ['more', '#more-section'],
	['team', '#team-section'], ['photos', '#photos-section']];

const PAGES = {
	'index.html': {
		data: 'home',
		blocks: [...COMMON, 'home-hero-buttons', 'home-hero-image', 'home-mission-link', 'provide-cards', 'home-story-image', 'home-story-link',
			'help-list', 'give-cards', 'home-cta-button'],
		hide: [['question', '#question-section'], ['quote', '#quote-section'], ['give', '#give-section']]
	},
	'our-story/index.html': {
		data: 'about',
		blocks: [...COMMON, 'story-chapters', 'journey-steps', 'provide-list', 'about-vision-button'],
		hide: [['belief', '#belief-section'], ['journey', '#journey'], ['vision', '#vision-section']]
	},
	'give/index.html': {
		data: 'give',
		blocks: [...COMMON, 'care-levels', 'bank-details', 'online-steps', 'online-designation', 'pledge-contacts', 'more-methods', 'impact-list', 'give-vision-image'],
		hide: [['care', '#care-section'], ['impact', '#impact-section'], ['vision', '#vision-section']]
	},
	'contact/index.html': {
		data: 'contact',
		blocks: [...COMMON, 'contact-cards', 'hours-rows', 'map-embed', 'contact-help-button'],
		hide: [['hours', '#hours-section'], ['map', '#map-section']]
	},
	'about/index.html': {
		data: 'aboutus',
		blocks: [...COMMON, 'aboutus-paragraphs', 'aboutus-image', 'explore-cards', 'cta-button'],
		hide: [['registered', '#registered-card']]
	},
	'mission/index.html': {
		data: 'mission',
		blocks: [...COMMON, 'meaning-cards', 'why-paragraphs', 'values-list', 'mission-vision-button'],
		hide: [['why', '#why-section'], ['values', '#values-section'], ['vision', '#vision-section']]
	},
	'board/index.html': {
		data: 'board',
		blocks: [...COMMON, 'board-cards', 'hearts-paragraphs', 'hearts-photo', 'cta-button'],
		hide: [['hearts', '#hearts-section']]
	},
	'entrepreneurship/index.html': {
		data: 'products',
		blocks: [...COMMON, 'product-jump', 'promise-cards', 'product-areas', 'creative-initiative', 'cta-button'],
		hide: [['promise', '#promise'], ['creativeInitiative', '#creative-initiative']]
	},
	'events/index.html': {
		data: 'events',
		blocks: [...COMMON, 'event-list', 'events-gallery', 'events-gallery-link', 'cta-button'],
		hide: [['gallery', '#gallery-section']]
	},
	'resources/index.html': {
		data: 'resources',
		blocks: [...COMMON, 'video-list', 'book-list', 'link-list', 'resource-downloads', 'trainer-list', 'trainers-button', 'cta-button'],
		hide: [['videos', '#videos'], ['books', '#books'], ['links', '#links'], ['trainers', '#trainers-section']]
	},
	'get-involved/index.html': {
		data: 'involved',
		blocks: [...COMMON, 'involved-paragraphs', 'ways-cards', 'work-paragraphs', 'work-list', 'work-button', 'action-groups', 'inkind-paragraphs', 'inkind-list', 'inkind-image', 'inkind-button',
			'opportunity-list', 'cta-button'],
		hide: [['work', '#work'], ['action', '#in-action'], ['inkind', '#in-kind'], ['opportunities', '#opportunities']]
	},
	'gallery/index.html': {
		data: 'gallery',
		blocks: [...COMMON, 'photo-categories', 'cta-button'],
		hide: [['photos', '#photos']]
	},
	'partners/index.html': {
		data: 'partners',
		blocks: [...COMMON, 'partner-groups', 'cta-button'],
		hide: []
	},
	'privacy/index.html': {
		data: 'privacy',
		blocks: [...COMMON, 'legal-sections'],
		hide: []
	},
	'disclaimer/index.html': {
		data: 'disclaimer',
		blocks: [...COMMON, 'disc-emergency', 'legal-sections'],
		hide: []
	},
	'terms/index.html': {
		data: 'terms',
		blocks: [...COMMON, 'legal-sections'],
		hide: []
	},
	'programs/index.html': {
		data: 'programs',
		blocks: [...COMMON, 'programs-intro-paragraphs', 'programs-cards', 'programs-work-link', 'ent-paragraphs', 'ent-routes', 'ent-steps', 'ent-button',
			'programs-free-list', 'not-list', 'not-link', 'prog-cta-buttons'],
		hide: [['entrepreneurship', '#entrepreneurship'], ['free', '#free-section'], ['not', '#not-section']]
	},
	// The program pages share one layout (same HTML, same CMS fields, their own JSON file).
	'programs/residential/index.html': { data: 'residential', blocks: PROGRAM_BLOCKS, hide: PROGRAM_HIDE },
	'programs/prison-ministry/index.html': { data: 'prison', blocks: PROGRAM_BLOCKS, hide: PROGRAM_HIDE },
	'programs/skills-training/index.html': { data: 'skills', blocks: PROGRAM_BLOCKS, hide: PROGRAM_HIDE },
	'programs/family/index.html': { data: 'family', blocks: PROGRAM_BLOCKS, hide: PROGRAM_HIDE },
	'admissions/index.html': {
		data: 'admissions',
		blocks: [...COMMON, 'adm-hero-buttons', 'adm-serve-yes', 'adm-serve-no', 'adm-men-note', 'adm-steps', 'adm-behalf-paragraphs', 'adm-expect-list',
			'adm-forbid-list', 'adm-rules', 'adm-disclaimers', 'adm-faq', 'prog-cta-buttons'],
		hide: [['behalf', '#behalf-section'], ['policies', '#policies'], ['faq', '#faq']]
	},
	'apply/index.html': {
		data: 'apply',
		blocks: [...COMMON, 'apply-notice', 'apply-paper-button', 'apply-contact', 'apply-settings', 'apply-form', 'apply-success-button'],
		hide: []
	},
	// The error page only needs the site-wide settings baked in (header/footer/modals).
	'404.html': {
		data: 'site',
		blocks: ['site-data'],
		hide: []
	}
	// Add a page = add an entry here + a JSON file + a collection in admin/config.yml
	// + the markers in the HTML. See README.md ("How pages get their content").
};

/* ------------------------------------------------------------------ */
/* Small helpers                                                       */
/* ------------------------------------------------------------------ */

// Text inside an element: only & < > need escaping.
const rawEsc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// In-page editing (assets/js/inline-edit.js): while a block renders, every text value read from the
// page's JSON is remembered with its path. When esc() prints one of those values as page text, it is
// wrapped in <!--cms:path-->...<!--/cms-->, so the live page knows which JSON field each piece of text is.
// Step 2 of buildPage then re-fills every such slot from the JSON, so a wrong path could never go unnoticed.
let recent = null; // value -> path, for values read since the last esc()
// Photos: every photo path read while a block renders (value -> [paths, in reading order]), so the
// <img> tags of the block can be marked data-cms-img="path" (photos can then be changed on the page).
let photosSeen = null;
const PHOTO_RE = /\.(jpe?g|png|webp|gif|avif)$/i;
const track = (obj, base) => new Proxy(obj, {
	get(target, key) {
		const v = target[key];
		if (key === '__cmsPath') return base; // lets a block name the list it is drawing (galleries)
		if (typeof key !== 'string' || recent === null) return v;
		const p = Array.isArray(target) ? (/^\d+$/.test(key) ? `${base}[${key}]` : null) : (base ? `${base}.${key}` : key);
		if (p === null) return v;
		if (typeof v === 'string') {
			if (v.trim()) recent.set(v, p);
			if (photosSeen && PHOTO_RE.test(v.trim())) {
				const list = photosSeen.get(v.trim()) || [];
				if (!list.includes(p)) list.push(p);
				photosSeen.set(v.trim(), list);
			}
			return v;
		}
		return v && typeof v === 'object' ? track(v, p) : v;
	}
});
const esc = (s) => {
	const out = rawEsc(s);
	if (recent === null || typeof s !== 'string') return out;
	const p = recent.get(s);
	recent.clear();
	return p ? `<!--cms:${p}-->${out}<!--/cms-->` : out;
};
// Inside a "double-quoted" attribute: quotes too.
const attr = (s) => rawEsc(s).replace(/"/g, '&quot;');
// JSON safe to drop inside <script type="application/json">.
const jsonForScript = (o) => JSON.stringify(o)
	.replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

function getPath(obj, p) {
	return p.replace(/\[(\d+)\]/g, '.$1').split('.')
		.reduce((o, k) => (o === undefined || o === null ? undefined : o[k]), obj);
}

function readJson(name) {
	const file = path.join(ROOT, 'assets', 'content', name + '.json');
	let raw;
	try { raw = fs.readFileSync(file, 'utf8'); }
	catch (e) { throw new Error(`Missing content file assets/content/${name}.json`); }
	try { return JSON.parse(raw); }
	catch (e) { throw new Error(`assets/content/${name}.json is not valid JSON: ${e.message}`); }
}

// CLEAN URLS. Every page is a folder with an index.html (about/index.html is served at /about/),
// which is how GitHub Pages gives extensionless addresses. Home stays at the root (/).
const pageUrl = (page) => '/' + page.replace(/index\.html$/, '');

// Links and paths in the CMS are written from the site root ("/give/#bank", "/assets/x.jpg").
// In the built page they are written relative to that page ("../give/#bank" inside about/), so
// the site works both at believeinthem.org and in a sub-folder such as github.io/BIT/.
// UP is set by buildPage for the page being built: "" for root pages, "../" one folder down.
let UP = '';
const rel = (v) => (/^\/(?!\/)/.test(v) ? (UP + v.slice(1)) || './' : v);

// Links typed in the CMS the old way still work: "give.html#bank" becomes "/give/#bank".
const OLD_PAGES = { 'index.html': '/', 'about-us.html': '/about/', 'about.html': '/our-story/' };
const href = (h) => {
	const v = String(h || '').trim();
	const m = v.match(/^\/?([a-z0-9-]+\.html)(#.*)?$/i);
	if (!m) return rel(v);
	const file = m[1].toLowerCase();
	return rel((OLD_PAGES[file] || '/' + file.replace(/\.html$/, '') + '/') + (m[2] || ''));
};
// Photo and file paths: "assets/x.jpg" and "/assets/x.jpg" both become "../assets/x.jpg" inside a folder.
const asset = (p) => { const v = String(p || '').trim(); return rel(/^assets\//.test(v) ? '/' + v : v); };

// Which CMS entry edits each content file: "assets/content/about.json" -> "about/entries/about".
// Read from admin/config.yml (file collections), so the "Edit this page" button opens the right editor.
let CMS_ENTRIES = null;
function cmsEntry(dataName) {
	if (!CMS_ENTRIES) {
		CMS_ENTRIES = {};
		let collection = null, file = null;
		const lines = fs.readFileSync(path.join(ROOT, 'admin', 'config.yml'), 'utf8').split(/\r?\n/);
		for (const line of lines) {
			let m;
			if ((m = line.match(/^  - name: "([\w-]+)"/))) { collection = m[1]; file = null; }
			else if ((m = line.match(/^      - file: "assets\/content\/([\w-]+)\.json"/))) file = m[1];
			else if (file && (m = line.match(/^        name: "([\w-]+)"/))) { CMS_ENTRIES[file] = `${collection}/entries/${m[1]}`; file = null; }
		}
	}
	return CMS_ENTRIES[dataName] || '';
}

const siteDomain = () => { try { return fs.readFileSync(path.join(ROOT, 'CNAME'), 'utf8').trim(); } catch (e) { return ''; } };

const needArray = (value, label) => {
	if (!Array.isArray(value)) throw new Error(`"${label}" must be a list in the content file`);
	return value;
};

/* ------------------------------------------------------------------ */
/* Markup builders                                                     */
/* ------------------------------------------------------------------ */

// Line icons live in assets/images/icons/<name>.svg. Editors pick the name from a drop-down.
const ICONS = ['house', 'heart', 'tools', 'people', 'sprout', 'bed', 'bank', 'globe', 'handshake', 'phone', 'mail', 'pin', 'calendar', 'flame', 'book', 'play'];
const icon = (name) => `<img class="icon" src="${UP}assets/images/icons/${ICONS.includes(name) ? name : 'heart'}.svg" alt="" width="44" height="44">`;

// A button-style link. Returns '' when the label or link is empty, so the CMS can hide a button by clearing it.
const button = (label, link, cls, suffix = '') => (label && link)
	? `<a class="${cls}" href="${attr(href(link))}">${esc(label)}${suffix}</a>` : '';

// The homepage story film: the logo video, then one scene per entry in film.scenes
// (2 photos = side by side, 3 = a row, 4 or more = a collage with the verse),
// then every board member together, then the end of the logo video.
// Photos use data-src: main.js loads each scene just before it plays.
// Width / height of a JPG or PNG in the repo, so the film can show every photo whole (never cropped).
const photoRatio = (src) => {
	try {
		const b = fs.readFileSync(path.join(ROOT, String(src).replace(/^\//, '')));
		if (b[0] === 0x89 && b.toString('ascii', 1, 4) === 'PNG') return +(b.readUInt32BE(16) / b.readUInt32BE(20)).toFixed(4);
		for (let i = 2; i < b.length - 9;) {
			if (b[i] !== 0xff) { i++; continue; }
			const m = b[i + 1];
			if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return +(b.readUInt16BE(i + 7) / b.readUInt16BE(i + 5)).toFixed(4);
			i += 2 + b.readUInt16BE(i + 2);
		}
	} catch (e) { /* missing or unreadable: fall back below */ }
	return 1.3333;
};

const heroFilm = (f, board) => {
	const video = f.video ? attr(asset(f.video)) : '';
	const text = (o, cls) => [
		`\t\t<div class="film-story">`,
		o.label ? `\t\t\t<span class="film-k">${esc(o.label)}</span>` : '',
		o.heading ? `\t\t\t<span class="film-t">${esc(o.heading)}</span>` : '',
		o.text ? `\t\t\t<span class="film-b">${esc(o.text)}</span>` : '',
		o.verse ? `\t\t\t<span class="film-v">${esc(o.verse)}${o.verseRef ? `<cite>${esc(o.verseRef)}</cite>` : ''}</span>` : '',
		'\t\t</div>'
	].filter(Boolean);
	const out = [`<div class="hero-film" data-hero-film tabindex="0" role="region" aria-roledescription="slideshow" aria-label="${attr(f.description || 'Our story in photos')}">`];
	if (video) out.push('\t<div class="film-slide film-video film-intro" data-dur="11000">', `\t\t<video src="${video}" muted playsinline preload="auto" aria-hidden="true"></video>`, `\t\t<video class="film-vbg" src="${video}" muted playsinline preload="auto" aria-hidden="true"></video>`, '\t</div>');
	let duo = 0;
	needArray(f.scenes, 'film.scenes').forEach((sc, i) => {
		const photos = needArray(sc.photos, `film.scenes[${i}].photos`).filter((p) => p && p.image);
		const n = photos.length;
		const layout = n >= 4 ? 'film-grow' : n === 3 ? 'film-trio' : `film-duo${duo++ % 2 ? ' flip' : ''}`;
		const look = (sc.big ? ' is-big' : '') + (sc.frame === 'border' ? ' frame-border' : '');
		out.push(`\t<div class="film-slide ${layout}${look}" data-dur="${n >= 4 ? 15000 : 10500}" aria-hidden="true">`, '\t\t<div class="film-photos">');
		photos.forEach((p, k) => out.push(`\t\t\t<div class="film-card fc${k + 1}" data-ar="${photoRatio(p.image)}"><img data-src="${attr(asset(p.image))}" alt="${attr(p.alt || '')}"${p.pos ? ` style="object-position:${attr(p.pos)}"` : ''}></div>`));
		out.push('\t\t</div>', ...text(sc), '\t</div>');
	});
	const b = f.board || {};
	const members = (board && Array.isArray(board.members) ? board.members : []).filter((m) => m && m.name);
	// last scene: the founding members photo from the Our Board page, whole, with every board member's name under it
	const hearts = (board && board.hearts) || {};
	if (b.show !== false && (hearts.photo || members.length)) {
		out.push('\t<div class="film-slide film-board" data-dur="11500" aria-hidden="true">', ...text(b), '\t\t<div class="film-founders">');
		if (hearts.photo) out.push(`\t\t\t<div class="film-founders-frame" style="aspect-ratio:${photoRatio(hearts.photo)};--fr:${photoRatio(hearts.photo)}"><img data-src="${attr(asset(hearts.photo))}" alt="${attr(hearts.photoAlt || '')}"></div>`);
		if (members.length) out.push(`\t\t\t<p class="film-names">${members.map((m) => `<span>${esc(m.name)}${m.role ? `<small>${esc(m.role)}</small>` : ''}</span>`).join('')}</p>`);
		out.push('\t\t</div>', '\t</div>');
	}
	if (video) out.push('\t<div class="film-slide film-video film-outro" data-dur="9000" aria-hidden="true">', `\t\t<video data-src="${video}" muted playsinline preload="none" aria-hidden="true"></video>`, `\t\t<video class="film-vbg" data-src="${video}" muted playsinline preload="none" aria-hidden="true"></video>`, '\t</div>');
	out.push(
		'\t<div class="film-leak" aria-hidden="true"></div>',
		'\t<canvas class="film-fx" aria-hidden="true"></canvas>',
		'\t<button type="button" class="film-ctl film-prev" aria-label="Previous scene"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.4 5.4 14 4l-8 8 8 8 1.4-1.4L8.8 12z"/></svg></button>',
		'\t<button type="button" class="film-ctl film-next" aria-label="Next scene"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.6 5.4 10 4l8 8-8 8-1.4-1.4 6.6-6.6z"/></svg></button>',
		'\t<button type="button" class="film-ctl film-play" aria-label="Pause"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg></button>',
		'\t<div class="film-bar" aria-hidden="true"><i></i></div>',
		'</div>');
	return out;
};

// <figure> with photo + optional caption, from an object with image / imageAlt / imageCaption keys.
// Collapses to nothing on the public site when there is no image; still renders (empty, via
// data-cms-opt) in Edit Mode so the photo can be added. Needs the field's own JSON path (e.g.
// "vision.image") since o is a plain object here, not read through the build-time tracking proxy.
const figure = (o, cls, lazy, path) => {
	if (!o) return [];
	const empty = !o.image;
	if (empty && !path) return []; // no path given: caller doesn't support adding the photo in Edit Mode
	return [[
		`<figure class="${cls}${empty ? ' is-empty' : ''}" data-cms-opt>`,
		empty
			? `\t<img alt="" hidden data-cms-img="${attr(path)}">`
			: `\t<img src="${attr(asset(o.image))}" alt="${attr(o.imageAlt || '')}"${lazy ? ' loading="lazy"' : ''}>`,
		o.imageCaption ? `\t<figcaption>${esc(o.imageCaption)}</figcaption>` : '',
		'</figure>'
	].filter(Boolean).join('\n')];
};

// List items with a small icon each (How You Can Help / What your gift helps do).
// repeatable: pass the list's own JSON path (e.g. "impact.items") to make it an in-page add/remove
// list (data-cms-item + a plain data-cms attribute on the text, since the icon itself stays
// CMS-only — a dropdown, not page-editable text). Omit it to keep the original, simpler markup.
const iconList = (list, label, repeatable) => needArray(list, label).map((it, i) =>
	repeatable
		? `<li data-cms-item>${icon(it.icon)}<span data-cms="${attr(repeatable)}[${i}].text">${rawEsc(it.text)}</span></li>`
		: `<li>${icon(it.icon)}<span>${esc(it.text)}</span></li>`);

// Phone/email lines for the pledge contact (from site.json -> contact).
const tel = (p) => String(p || '').replace(/[^\d+]/g, '');
const contactLines = (c) => [
	c.person ? `<p class="contact-person">${esc(c.person)}</p>` : '',
	c.phone ? `<p>${icon('phone')}<a href="tel:${attr(tel(c.phone))}">${esc(c.phone)}</a></p>` : '',
	c.email ? `<p>${icon('mail')}<a href="mailto:${attr(c.email)}">${esc(c.email)}</a></p>` : ''
].filter(Boolean);

// Paragraph list ([{ text }]) -> <p> tags; the first one can be the larger "lead" paragraph.
// With links on, [words](https://address) inside a paragraph becomes a link (the editor on the page keeps it).
const mdLinks = (html) => html.replace(/\[([^\]<>]+)\]\((https?:\/\/[^)\s"<>]+)\)/g, (m, t, u) => `<a class="text-link" href="${u.replace(/&amp;/g, '&amp;')}" target="_blank" rel="noopener" data-md-link>${t}</a>`);
const paragraphs = (list, label, leadFirst, links) => needArray(list, label)
	.map((p, i) => { const h = esc(p.text); return `<p${leadFirst && i === 0 ? ' class="lead"' : ''}>${links ? mdLinks(h) : h}</p>`; });

// Card with icon, title, text and an optional "Learn more →" link (same look as the Ways to Give cards).
const linkCards = (list, label) => needArray(list, label).map((c) => [
	'<article class="give-card">',
	`\t${icon(c.icon)}`,
	`\t<h3>${esc(c.title)}</h3>`,
	c.text ? `\t<p>${esc(c.text)}</p>` : '',
	c.link ? `\t<a class="text-link" href="${attr(href(c.link))}">${esc(c.linkLabel || 'Learn more')} →</a>` : '',
	'</article>'
].filter(Boolean).join('\n'));

// A button that goes to a link, or (with no link) opens the Contact pop-up with a reason already picked.
const contactButton = (label, link, reason, cls) => {
	if (!label) return '';
	if (link) return `<a class="${cls}" href="${attr(href(link))}">${esc(label)}</a>`;
	return `<button type="button" class="${cls}" data-open="contact"${reason ? ` data-reason="${attr(reason)}"` : ''} aria-haspopup="dialog">${esc(label)}</button>`;
};

// "Woodworking & More" -> "woodworking-more" (used for #anchors).
// "How you can help" box under a product area: what to donate, and a button that opens
// The 11-character video ID from any usual YouTube address (watch?v=, youtu.be/, shorts/, embed/, live/).
const youtubeId = (u) => { const m = String(u || '').match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/); return m ? m[1] : ''; };
const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'section';

// Photo grid. Photos open in a larger view (lightbox in main.js). An item without a photo
// shows a soft "photo coming soon" tile, so a gallery can be laid out before the photos arrive.
// Gallery tiles show the WHOLE photo (never cropped, whatever its shape). The space around a tall or
// wide photo is filled with a soft, blurred copy of the same photo (CSS .gallery-item a::before).
// The url is written relative to assets/css/main.css, because that is where the browser resolves it.
const photoFill = (src) => {
	const v = String(src || '').trim();
	const u = /^(https?:)?\/\//.test(v) ? v : '../../' + v.replace(/^\//, '');
	return ` style="--photo:url(${attr(JSON.stringify(u))})"`;
};
const gallery = (list, fallbackIcon, group) => {
	const items = Array.isArray(list) ? list : [];
	if (!items.length) return [];
	return [[
		`<div class="gallery"${items.__cmsPath ? ` data-cms-list="${attr(items.__cmsPath)}" data-cms-key="image"` : ''}>`,
		...items.map((g) => (g.image
			? [
				'\t<figure class="gallery-item">',
				`\t\t<a href="${attr(asset(g.image))}" data-lightbox="${attr(group)}"${g.caption ? ` data-caption="${attr(g.caption)}"` : ''}${photoFill(g.image)}>`,
				`\t\t\t<img src="${attr(asset(g.image))}" alt="${attr(g.alt || g.caption || '')}" loading="lazy">`,
				'\t\t</a>',
				g.caption ? `\t\t<figcaption>${esc(g.caption)}</figcaption>` : '',
				'\t</figure>'
			]
			: [
				'\t<figure class="gallery-item is-placeholder">',
				`\t\t<div class="gallery-placeholder">${icon(fallbackIcon)}</div>`,
				g.caption ? `\t\t<figcaption>${esc(g.caption)}</figcaption>` : '',
				'\t</figure>'
			]).filter(Boolean).join('\n')),
		'</div>'
	].join('\n')];
};

// Plain text with blank lines between paragraphs and "- " bullet lines -> <p> and <ul> (always escaped).
const richText = (text) => String(text || '').replace(/\r\n/g, '\n').split(/\n\s*\n/).map((chunk) => {
	const lines = chunk.split('\n').map((l) => l.trim()).filter(Boolean);
	if (!lines.length) return '';
	if (lines.every((l) => /^[-*•]\s+/.test(l))) {
		return ['<ul>', ...lines.map((l) => `\t<li>${esc(l.replace(/^[-*•]\s+/, ''))}</li>`), '</ul>'].join('\n');
	}
	return `<p>${esc(lines.join(' '))}</p>`;
}).filter(Boolean);

const initials = (name) => String(name || '').replace(/^(mr|mrs|ms|dr|pastor)\.?\s+/i, '')
	.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');

/* ------------------------------------------------------------------ */
/* Blocks. Each returns an array of markup chunks, or null to leave    */
/* the existing markup in place. ctx = { d: this page's JSON,           */
/* all: loader for OTHER json files, page }                             */
/* ------------------------------------------------------------------ */

const BLOCKS = {
	// <title>, meta description and social-share tags — from the "seo" field.
	head({ d, page }) {
		if (!d.seo || !d.seo.title) return null;
		const out = [];
		if (d.seo.description) out.push(`<meta name="description" content="${attr(d.seo.description)}">`);
		out.push(`<title>${esc(d.seo.title)}</title>`);
		out.push(`<meta property="og:title" content="${attr(d.seo.title)}">`);
		if (d.seo.description) out.push(`<meta property="og:description" content="${attr(d.seo.description)}">`);
		out.push('<meta property="og:type" content="website">');
		const entry = cmsEntry(PAGES[page].data);
		if (entry) out.push(`<meta name="cms-entry" content="${attr(entry)}">`);
		if (entry) out.push(`<meta name="cms-data" content="assets/content/${attr(PAGES[page].data)}.json">`);
		const domain = siteDomain();
		if (domain) {
			out.push(`<link rel="canonical" href="https://${domain}${pageUrl(page)}">`);
			out.push(`<meta property="og:image" content="https://${domain}/assets/images/photos/first-house.jpg">`);
		}
		return out;
	},

	// Site-wide settings (nav labels, footer text, phone/email, donate details).
	// Baked into EVERY page so main.js can render the header/footer/modals from
	// CMS-editable data instead of hard-coded strings.
	'site-data'({ all }) {
		return [`<script type="application/json" id="site-data">${jsonForScript(all('site'))}</script>`];
	},

	// Sections the CMS can switch off ("show: false") are hidden with CSS.
	visibility({ d, page }) {
		const selectors = PAGES[page].hide
			.filter(([key]) => d[key] && d[key].show === false)
			.map(([, selector]) => selector);
		if (!selectors.length) return [];
		return ['<style>', ...selectors.map((s) => `\t${s} { display: none !important; }`), '</style>'];
	},

	/* ----- Home ----- */
	'home-hero-buttons'({ d }) {
		const h = d.hero || {};
		return [
			button(h.primaryLabel, h.primaryLink, 'btn btn-primary'),
			button(h.secondaryLabel, h.secondaryLink, 'btn btn-outline')
		].filter(Boolean);
	},
	'home-hero-image'({ d, all }) {
		const f = d.film || {};
		if (f.show === false || !needArray(f.scenes, 'film.scenes').length) return figure(d.hero, 'hero-photo', false, 'hero.image');
		return heroFilm(f, all('board'));
	},
	'provide-cards'({ d }) {
		return needArray(d.provide && d.provide.items, 'provide.items').map((c) => [
			'<article class="pillar">',
			`\t${icon(c.icon)}`,
			`\t<h3>${esc(c.title)}</h3>`,
			c.text ? `\t<p>${esc(c.text)}</p>` : '',
			'</article>'
		].filter(Boolean).join('\n'));
	},
	'home-story-image'({ d }) { return figure(d.story, 'story-photo logo-photo', true, 'story.image'); },
	'home-story-link'({ d }) { return [button(d.story && d.story.linkLabel, d.story && d.story.link, 'text-link', ' →')].filter(Boolean); },
	'help-list'({ d }) { return iconList(d.help && d.help.items, 'help.items'); },
	'give-cards'({ d }) {
		return needArray(d.give && d.give.cards, 'give.cards').map((c) => [
			'<article class="give-card">',
			`\t${icon(c.icon)}`,
			`\t<h3>${esc(c.title)}</h3>`,
			`\t<p>${esc(c.text)}</p>`,
			c.link ? `\t<a class="text-link" href="${attr(href(c.link))}">${esc(c.linkLabel || 'Learn more')} →</a>` : '',
			'</article>'
		].filter(Boolean).join('\n'));
	},
	'home-cta-button'({ d }) { return [button(d.cta && d.cta.buttonLabel, d.cta && d.cta.buttonLink, 'btn btn-primary')].filter(Boolean); },

	/* ----- Our Story ----- */
	'story-chapters'({ d }) {
		return needArray(d.story && d.story.chapters, 'story.chapters').map((c, i) => [
			'<article class="chapter reveal">',
			`\t<span class="chapter-num" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span>`,
			'\t<div class="chapter-body">',
			c.label ? `\t\t<span class="label">${esc(c.label)}</span>` : '',
			`\t\t<h2>${esc(c.heading)}</h2>`,
			...paragraphs(c.paragraphs, `${c.heading || 'chapter'}: paragraphs`).map((x) => '\t\t' + x),
			'\t</div>',
			'</article>'
		].filter(Boolean).join('\n'));
	},
	'journey-steps'({ d }) {
		const j = d.journey || {};
		return needArray(j.steps, 'journey.steps').map((st, i) => [
			'<li class="journey-step reveal">',
			st.image ? '\t<figure class="journey-photo">' : '\t<figure class="journey-photo is-placeholder">',
			st.image
				? `\t\t<a href="${attr(asset(st.image))}" data-lightbox="journey"${st.caption ? ` data-caption="${attr(st.caption)}"` : ''}><img src="${attr(asset(st.image))}" alt="${attr(st.alt || st.caption || st.title || '')}" loading="lazy"></a>`
				: `\t\t<div class="gallery-placeholder">${icon('house')}</div>`,
			st.caption ? `\t\t<figcaption>${esc(st.caption)}</figcaption>` : '',
			'\t</figure>',
			'\t<div class="journey-text">',
			st.label ? `\t\t<span class="journey-label">${esc(st.label)}</span>` : '',
			`\t\t<h3>${esc(st.title)}</h3>`,
			st.text ? `\t\t<p>${esc(st.text)}</p>` : '',
			'\t</div>',
			'</li>'
		].filter(Boolean).join('\n'));
	},
	'provide-list'({ d }) {
		return needArray(d.mission && d.mission.provide, 'mission.provide').map((p, i) => `<li>${esc(p.item)}</li>`);
	},
	'about-vision-button'({ d }) { return [button(d.vision && d.vision.buttonLabel, d.vision && d.vision.buttonLink, 'btn btn-primary')].filter(Boolean); },

	/* ----- Ways to Give (bank + online details come from site.json, edited once in Site Settings) ----- */
	'bank-details'({ all }) {
		const g = all('site').donate || {};
		if (!g.bankAccountNumber) return ['<p class="muted">Bank details coming soon. Please contact us.</p>'];
		return [[
			'<dl class="bank-card">',
			`\t<div><dt>Bank</dt><dd>${esc(g.bankName)}</dd></div>`,
			`\t<div><dt>Account name</dt><dd>${esc(g.bankAccountName)}</dd></div>`,
			`\t<div><dt>Account number</dt><dd><span class="acct">${esc(g.bankAccountNumber)}</span> <button type="button" class="copy-btn" data-copy="${attr(g.bankAccountNumber)}">Copy</button></dd></div>`,
			'</dl>'
		].join('\n')];
	},
	'online-steps'({ d }) {
		return needArray(d.online && d.online.steps, 'online.steps').map((s, i) => `<li data-cms-item data-cms="online.steps[${i}].step">${rawEsc(s.step)}</li>`);
	},
	'online-designation'({ all }) {
		const g = all('site').donate || {};
		const out = [];
		if (g.onlineDesignation) out.push(`<p class="designation"><span>Designation</span><strong>${esc(g.onlineDesignation)}</strong></p>`);
		if (g.onlineUrl) out.push(`<a class="btn btn-primary" href="${attr(g.onlineUrl)}" target="_blank" rel="noopener">${esc(g.onlineButton || 'Give online')} ↗</a>`);
		return out;
	},
	'pledge-contacts'({ all }) { return contactLines(all('site').contact || {}); },
	// Any additional ways to give beyond Bank Transfer / Online / Pledge, added by an editor; empty by
	// default, so this changes nothing on the page until someone adds one. Same card shape as those
	// three (.give-option), kept separate from them so their own markup is never touched.
	'more-methods'({ d }) {
		const card = (m) => [
			'<div class="give-option" data-cms-item>',
			'\t<div>',
			m.label ? `\t\t<span class="label">${esc(m.label)}</span>` : '',
			`\t\t<h2>${esc(m.heading || '')}</h2>`,
			`\t\t<p>${esc(m.text || '')}</p>`,
			'\t</div>',
			m.note ? `\t<div class="give-panel">\n\t\t<p class="give-note">${esc(m.note)}</p>\n\t</div>` : '',
			'</div>'
		].filter(Boolean).join('\n');
		const out = needArray(d.moreMethods, 'moreMethods').map(card);
		// A hidden shape to clone when "+ Add a way to give" is used with zero items today (see
		// CMS-ENGINE.md). data-cms="<field>" (no array index — relKey() also accepts a bare key) is
		// what addCard() needs to wire each field as editable on the freshly-cloned card.
		out.push([
			'<div class="give-option" data-cms-item-template hidden>',
			'\t<div>',
			'\t\t<span class="label" data-cms="label"></span>',
			'\t\t<h2 data-cms="heading">New way to give</h2>',
			'\t\t<p data-cms="text"></p>',
			'\t</div>',
			'\t<div class="give-panel">',
			'\t\t<p class="give-note" data-cms="note"></p>',
			'\t</div>',
			'</div>'
		].join('\n'));
		return out;
	},
	'impact-list'({ d }) { return iconList(d.impact && d.impact.items, 'impact.items', 'impact.items'); },
	'give-vision-image'({ d }) { return figure(d.vision, 'vision-photo', true, 'vision.image'); },

	/* ----- Contact ----- */
	'contact-cards'({ d, all }) {
		const c = all('site').contact || {};
		const card = (ic, title, body) => ['<article class="contact-card">', `\t${icon(ic)}`, `\t<h3>${esc(title)}</h3>`, `\t${body}`, '</article>'].join('\n');
		const out = [];
		if (c.person) out.push(card('people', (d.details && d.details.personLabel) || 'Contact', `<p>${esc(c.person)}</p>`));
		if (c.phone) out.push(card('phone', 'Phone', `<p><a href="tel:${attr(tel(c.phone))}">${esc(c.phone)}</a></p>`));
		if (c.email) out.push(card('mail', 'Email', `<p><a href="mailto:${attr(c.email)}">${esc(c.email)}</a></p>`));
		if (c.address) out.push(card('pin', 'Location', `<p>${esc(c.address)}</p>`));
		return out;
	},
	'map-embed'({ d }) {
		const q = d.map && d.map.query;
		if (!q) return [];
		return [`<iframe title="Map of ${attr(q)}" src="https://www.google.com/maps?q=${encodeURIComponent(q)}&amp;output=embed" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe>`];
	},
	'contact-help-button'({ d }) { return [button(d.help && d.help.buttonLabel, d.help && d.help.buttonLink, 'btn btn-primary')].filter(Boolean); },
	'hours-rows'({ d }) {
		return needArray(d.hours && d.hours.rows, 'hours.rows').map((r) => `<div><dt>${esc(r.days)}</dt><dd>${esc(r.time)}</dd></div>`);
	},

	/* ----- Small additions to existing pages ----- */
	'home-mission-link'({ d }) { return [button(d.mission && d.mission.linkLabel, d.mission && d.mission.link, 'text-link', ' →')].filter(Boolean); },

	/* ----- Shared by the newer pages: the button in the dark closing band ("cta" in the JSON) ----- */
	'cta-button'({ d }) { return [button(d.cta && d.cta.buttonLabel, d.cta && d.cta.buttonLink, 'btn btn-primary')].filter(Boolean); },

	/* ----- About Us ----- */
	'aboutus-paragraphs'({ d }) { return paragraphs(d.intro && d.intro.paragraphs, 'intro.paragraphs', true); },
	'aboutus-image'({ d }) { return figure(d.intro, 'story-photo', true, 'intro.image'); },
	'explore-cards'({ d }) { return linkCards(d.explore && d.explore.cards, 'explore.cards'); },

	/* ----- Our Mission ----- */
	'meaning-cards'({ d }) {
		return needArray(d.meaning && d.meaning.items, 'meaning.items').map((c) => [
			'<article class="pillar">',
			`\t${icon(c.icon)}`,
			`\t<h3>${esc(c.title)}</h3>`,
			c.text ? `\t<p>${esc(c.text)}</p>` : '',
			'</article>'
		].filter(Boolean).join('\n'));
	},
	'why-paragraphs'({ d }) { return paragraphs(d.why && d.why.paragraphs, 'why.paragraphs', true); },
	'values-list'({ d }) { return iconList(d.values && d.values.items, 'values.items'); },
	'mission-vision-button'({ d }) { return [button(d.vision && d.vision.buttonLabel, d.vision && d.vision.buttonLink, 'btn btn-primary')].filter(Boolean); },

	/* ----- Our Board ----- */
	'hearts-paragraphs'({ d }) { return paragraphs(d.hearts && d.hearts.paragraphs, 'hearts.paragraphs', true); },
	'hearts-photo'({ d }) {
		const t = d.hearts || {};
		if (t.showPhoto === false) return []; // explicitly turned off here; the homepage film still uses the photo
		const empty = !t.photo;
		return [
			`<figure class="founders-photo${empty ? ' is-empty' : ''}" data-cms-opt>`,
			t.photoLabel ? `\t<span class="label">${esc(t.photoLabel)}</span>` : '',
			empty
				? `\t<div class="founders-frame"><img alt="" hidden data-cms-img="hearts.photo"></div>`
				: `\t<div class="founders-frame"><img src="${attr(asset(t.photo))}" alt="${attr(t.photoAlt || '')}" decoding="async" data-cms-img="hearts.photo"></div>`,
			'</figure>'
		].filter(Boolean);
	},
	'board-cards'({ d }) {
		const out = needArray(d.members, 'members').map((m, i) => [
			'<article class="board-card" data-cms-item>',
			`\t<div class="board-photo${m.photo ? '' : ' is-empty'}" data-cms-opt>`,
			m.photo
				? `\t\t<img src="${attr(asset(m.photo))}" alt="${attr(m.name)}" width="400" height="400" loading="lazy" data-cms-img="members[${i}].photo">`
				: `\t\t<img alt="" hidden data-cms-img="members[${i}].photo">`,
			'\t</div>',
			`\t<h3>${esc(m.name)}</h3>`,
			m.role ? `\t<p class="board-role">${esc(m.role)}</p>` : '',
			// Long bios: the first lines show, the rest opens in place with "Read full bio" (assets/js/main.js).
			m.bio ? `\t<div class="board-bio-wrap">\n\t\t<p class="board-bio">${esc(m.bio)}</p>\n\t</div>\n\t<button class="board-more" type="button" aria-haspopup="dialog" hidden>Read more →</button>` : '',
			'</article>'
		].filter(Boolean).join('\n'));
		out.push([
			'<article class="board-card" data-cms-item-template hidden>',
			'\t<div class="board-photo is-empty" data-cms-opt>',
			'\t\t<img alt="" hidden data-cms-img="photo">',
			'\t</div>',
			'\t<h3 data-cms="name">New board member</h3>',
			'\t<p class="board-role" data-cms="role"></p>',
			'\t<div class="board-bio-wrap">',
			'\t\t<p class="board-bio" data-cms="bio"></p>',
			'\t</div>',
			'</article>'
		].join('\n'));
		return out;
	},

	/* ----- Our Products ----- */
	'product-jump'({ d }) {
		return needArray(d.areas, 'areas').map((a) => [
			`<a class="pillar pillar-link" href="#${attr(slug(a.anchor || a.label))}">`,
			`\t${icon(a.icon)}`,
			`\t<h3>${esc(a.label)}</h3>`,
			a.summary ? `\t<p>${esc(a.summary)}</p>` : '',
			'\t<span class="text-link">See more ↓</span>',
			'</a>'
		].filter(Boolean).join('\n'));
	},
	'promise-cards'({ d }) {
		const out = needArray(d.promise && d.promise.cards, 'promise.cards').map((c) => [
			'<article class="pillar" data-cms-item>',
			`\t${icon(c.icon)}`,
			`\t<h3>${esc(c.title)}</h3>`,
			`\t<p>${esc(c.text)}</p>`,
			'</article>'
		].join('\n'));
		out.push([
			'<article class="pillar" data-cms-item-template hidden>',
			'\t<h3 data-cms="title">New card</h3>',
			'\t<p data-cms="text"></p>',
			'</article>'
		].join('\n'));
		return out;
	},
	'product-areas'({ d }) {
		const out = needArray(d.areas, 'areas').map((a, i) => {
			const id = slug(a.anchor || a.label);
			const h = a.help || {};
			const helpItems = needArray(h.items || [], `${a.label}: help items`);
			const pics = needArray(a.gallery || [], `${a.label}: gallery`).filter((g) => g.image).slice(0, 3);
			const main = a.photo && a.photo.image ? a.photo : null;
			const buttons = [
				contactButton(h.buttonLabel, '', h.reason, 'btn btn-primary'),
				contactButton(a.buttonLabel, '', a.reason, 'btn btn-outline')
			].filter(Boolean);
			return [
				`<section class="product-area${i % 2 ? ' flip bg-cream' : ''}" data-cms-item id="${attr(id)}">`,
				'\t<div class="pa-title">',
				`\t\t<span class="label">${esc(d.areaLabel || 'Our Products')}</span>`,
				`\t\t<h2>${esc(a.label)}</h2>`,
				a.summary ? `\t\t<p>${esc(a.summary)}</p>` : '',
				'\t</div>',
				'\t<div class="pa-main">',
				main
					? `\t\t<div class="pa-hero" data-cms-opt><img src="${attr(asset(main.image))}" alt="${attr(main.alt || '')}" loading="lazy" data-cms-img="areas[${i}].photo.image"></div>`
					: `\t\t<div class="pa-hero is-empty" data-cms-opt><img alt="" hidden data-cms-img="areas[${i}].photo.image"></div>`,
				'\t\t<div class="pa-text">',
				`\t\t\t<h3>${esc(a.heading)}</h3>`,
				...needArray(a.paragraphs || [], `${a.label}: paragraphs`).map((p) => `\t\t\t<p>${esc(p.text)}</p>`),
				helpItems.length ? [
					'\t\t\t<div class="donated-box help-box">',
					`\t\t\t\t<h4>${esc(h.heading || 'How you can help')}</h4>`,
					h.text ? `\t\t\t\t<p>${esc(h.text)}</p>` : '',
					'\t\t\t\t<ul class="provide-list">',
					...helpItems.map((x) => `\t\t\t\t\t<li>${esc(x.item)}</li>`),
					'\t\t\t\t</ul>',
					'\t\t\t</div>'
				].filter(Boolean).join('\n') : '',
				buttons.length ? `\t\t\t<div class="pa-buttons">${buttons.join('')}</div>` : '',
				'\t\t</div>',
				'\t</div>',
				pics.length ? [
					`\t<div class="pa-trio count-${pics.length}">`,
					...pics.map((g, k) => `\t\t<div class="pa-trio-item t${k + 1}"><img src="${attr(asset(g.image))}" alt="${attr(g.alt || '')}" loading="lazy"></div>`),
					'\t</div>'
				].join('\n') : '',
				'</section>'
			].filter(Boolean).join('\n');
		});
		out.push([
			'<section class="product-area" data-cms-item-template hidden>',
			'\t<div class="pa-title">',
			`\t\t<span class="label">${esc(d.areaLabel || 'Our Products')}</span>`,
			'\t\t<h2 data-cms="label">New product area</h2>',
			'\t\t<p data-cms="summary"></p>',
			'\t</div>',
			'\t<div class="pa-main">',
			// No photo slot here on purpose: a new area's photo lives at areas[i].photo.image, which the
			// flat new-card draft cannot write. It gets its own slot once the area has been saved.
			'\t\t<div class="pa-text">',
			'\t\t\t<h3 data-cms="heading">What we make here</h3>',
			'\t\t</div>',
			'\t</div>',
			'</section>'
		].join('\n'));
		return out;
	},
	/* The Creative Initiative overview and its photo strip. One general section, no item cards. With no
	   photos the strip is hidden on the live page (no dashed boxes) but still offers "+ Add a photo"
	   in edit mode, so the first photo can be put up straight from the page. */
	'creative-initiative'({ d }) {
		const c = d.creativeInitiative || {};
		if (c.show === false) return [];
		const photos = needArray(c.photos || [], 'creativeInitiative.photos');
		const shown = photos.filter((p) => p && p.image);
		const out = [
			'<div class="wrap">',
			'\t<div class="section-head center">',
			c.eyebrow ? `\t\t<span class="label">${esc(c.eyebrow)}</span>` : '',
			`\t\t<h2>${esc(c.heading || '')}</h2>`,
			`\t\t<p>${esc(c.body || '')}</p>`,
			'\t</div>',
			`\t<div class="gallery ci-strip${shown.length ? '' : ' is-empty'}" data-cms-list="creativeInitiative.photos" data-cms-key="image"${shown.length ? '' : ' data-cms-opt'}>`,
			...shown.map((g) => [
				'\t\t<figure class="gallery-item">',
				`\t\t\t<a href="${attr(asset(g.image))}" data-lightbox="creative"${g.caption ? ` data-caption="${attr(g.caption)}"` : ''}${photoFill(g.image)}>`,
				`\t\t\t\t<img src="${attr(asset(g.image))}" alt="${attr(g.alt || g.caption || '')}" loading="lazy"${g.pos ? ` style="object-position:${attr(g.pos)}"` : ''}>`,
				'\t\t\t</a>',
				g.caption ? `\t\t\t<figcaption>${esc(g.caption)}</figcaption>` : '',
				'\t\t</figure>'
			].filter(Boolean).join('\n')),
			'\t</div>',
			'</div>'
		].filter(Boolean);
		return [out.join('\n')];
	},

	/* ----- Events & Gallery ----- */
	'event-list'({ d }) {
		const ev = d.events || {};
		const items = needArray(ev.items, 'events.items');
		// The date is a calendar day. The Upcoming label shows only when that day is today or later; main.js
		// re-checks it in the visitor's browser so it drops off by itself the day after the event.
		const todayBz = BIT_DATE.today('America/Belize');
		const dateParts = (e) => {
			const iso = BIT_DATE.parse(e.date);
			const shown = BIT_DATE.isIso(e.date) ? BIT_DATE.format(iso) : (e.date || '');
			return { iso, shown };
		};
		const card = (e, i) => {
			const { iso, shown } = dateParts(e);
			return [
				`<article class="event-card" data-cms-item data-event-date="${attr(iso)}">`,
				'\t<div class="event-head">',
				'\t\t<div>',
				`\t\t\t<span class="tag" data-event-badge${BIT_DATE.isUpcoming(iso, todayBz) ? '' : ' hidden'}>Upcoming</span>`,
				`\t\t\t<h3>${esc(e.title || '')}</h3>`,
				'\t\t</div>',
				'\t\t<p class="event-meta">',
				`\t\t\t<span${e.date ? '' : ' class="is-empty"'}>${icon('calendar')}<span data-cms="events.items[${i}].date" data-cms-date data-iso="${attr(iso)}">${rawEsc(shown)}</span></span>`,
				e.location ? `\t\t\t<span>${icon('pin')}${esc(e.location)}</span>` : '',
				'\t\t</p>',
				'\t</div>',
				e.text ? `\t<p>${esc(e.text)}</p>` : '',
				(e.gallery && e.gallery.length) ? gallery(e.gallery, 'calendar', `event-${i + 1}`).map((g) => indentAll(g, '\t')).join('\n') : '',
				'</article>'
			].filter(Boolean).join('\n');
		};
		const out = items.map(card);
		// A hidden shape to clone when "+ Add Event" is used, including with zero events today (see
		// CMS-ENGINE.md). Sensible placeholders per the brief: TBD date, "To be announced" location.
		out.push([
			'<article class="event-card" data-cms-item-template data-event-date="" hidden>',
			'\t<div class="event-head">',
			'\t\t<div>',
			'\t\t\t<span class="tag" data-event-badge hidden>Upcoming</span>',
			'\t\t\t<h3 data-cms="title">New event</h3>',
			'\t\t</div>',
			'\t\t<p class="event-meta">',
			`\t\t\t<span>${icon('calendar')}<span data-cms="date" data-cms-date data-iso="">Pick a date</span></span>`,
			`\t\t\t<span>${icon('pin')}<span data-cms="location">To be announced</span></span>`,
			'\t\t</p>',
			'\t</div>',
			'\t<p data-cms="text"></p>',
			'</article>'
		].join('\n'));
		out.push(`<p class="empty-note" data-cms-empty-note${items.length ? ' hidden' : ''}>${esc(ev.emptyText || 'No events are posted right now.')}</p>`);
		return out;
	},
	'events-gallery'({ d }) { return gallery(d.gallery && d.gallery.photos, 'heart', 'gallery'); },

	/* ----- Resource Center ----- */
	// Documentaries: a YouTube link in the CMS becomes a poster with a play button. The video itself
	// (youtube-nocookie.com) only loads when someone presses play (main.js), which keeps the page fast
	// and stops YouTube tracking visitors who never watch. Without JavaScript the poster opens YouTube.
	'video-list'({ d }) {
		const v = d.videos || {};
		const out = needArray(v.items, 'videos.items').map((x, i) => {
			const id = youtubeId(x.youtube);
			const poster = x.poster ? asset(x.poster) : (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : '');
			const meta = [x.source, x.date].filter(Boolean).map(esc).join(' · ');
			const frame = id ? [
				`\t<a class="video-frame" href="https://www.youtube.com/watch?v=${attr(id)}" target="_blank" rel="noopener" data-video="${attr(id)}" data-title="${attr(x.title)}" aria-label="Play video: ${attr(x.title)}" data-cms-opt>`,
				`\t\t<img src="${attr(poster)}" alt="" loading="lazy" data-cms-img="videos.items[${i}].poster">`,
				'\t\t<span class="video-play" aria-hidden="true"></span>',
				'\t</a>'
			// No video and no poster: nothing shows publicly, but edit mode still offers the upload slot.
			] : [`\t<div class="video-frame gallery-placeholder is-empty" data-cms-opt><img alt="" hidden data-cms-img="videos.items[${i}].poster">${icon('play')}</div>`];
			return [
				'<article class="video-card" data-cms-item>',
				...frame,
				'\t<div class="video-body">',
				meta ? `\t\t<p class="video-meta">${meta}</p>` : '',
				`\t\t<h3>${esc(x.title)}</h3>`,
				x.text ? `\t\t<p>${esc(x.text)}</p>` : '',
				`\t\t<p class="video-url-edit" data-cms="videos.items[${i}].youtube">${rawEsc(x.youtube)}</p>`,
				id && v.watchLabel ? `\t\t<a class="text-link" href="https://www.youtube.com/watch?v=${attr(id)}" target="_blank" rel="noopener">${esc(v.watchLabel)} ↗</a>` : '',
				'\t</div>',
				'</article>'
			].filter(Boolean).join('\n');
		});
		out.push([
			'<article class="video-card" data-cms-item-template hidden>',
			'\t<div class="video-frame gallery-placeholder">' + icon('play') + '</div>',
			'\t<div class="video-body">',
			'\t\t<h3 data-cms="title">New documentary</h3>',
			'\t\t<p data-cms="text"></p>',
			'\t\t<p class="video-url-edit" data-cms="youtube"></p>',
			'\t</div>',
			'</article>'
		].join('\n'));
		return out;
	},
	'book-list'({ d }) {
		const out = needArray(d.books && d.books.items, 'books.items').map((b, i) => [
			'<article class="book-card" data-cms-item>',
			b.cover
				? `\t<a class="book-cover-link" href="${attr(asset(b.cover))}" data-lightbox="books" data-caption="${attr([b.title, b.subtitle].filter(Boolean).join(' '))}" data-cms-opt><img class="book-cover" src="${attr(asset(b.cover))}" alt="${attr(b.coverAlt || 'Cover of ' + (b.title || 'the book'))}" loading="lazy" data-cms-img="books.items[${i}].cover"></a>`
				: `\t<div class="book-cover book-cover-empty is-empty" aria-hidden="true" data-cms-opt><img alt="" hidden data-cms-img="books.items[${i}].cover">${icon('book')}</div>`,
			'\t<div>',
			`\t\t<h3>${esc(b.title)}</h3>`,
			b.subtitle ? `\t\t<p class="book-subtitle">${esc(b.subtitle)}</p>` : '',
			b.author ? `\t\t<p class="board-role">${esc(b.author)}</p>` : '',
			b.text ? `\t\t<p>${esc(b.text)}</p>` : '',
			b.link && b.buttonLabel ? `\t\t<a class="text-link" href="${attr(href(b.link))}" target="_blank" rel="noopener">${esc(b.buttonLabel)} ↗</a>` : '',
			'\t</div>',
			'</article>'
		].filter(Boolean).join('\n'));
		out.push([
			'<article class="book-card" data-cms-item-template hidden>',
			'\t<div class="book-cover book-cover-empty is-empty" aria-hidden="true" data-cms-opt><img alt="" hidden data-cms-img="cover">' + icon('book') + '</div>',
			'\t<div>',
			'\t\t<h3 data-cms="title">New book</h3>',
			'\t\t<p class="book-subtitle" data-cms="subtitle"></p>',
			'\t\t<p class="board-role" data-cms="author"></p>',
			'\t\t<p data-cms="text"></p>',
			'\t</div>',
			'</article>'
		].join('\n'));
		return out;
	},
	'link-list'({ d }) {
		const out = needArray(d.links && d.links.items, 'links.items').map((l, i) => {
			const empty = !l.logo;
			return [
				'<article class="give-card" data-cms-item>',
				`\t<div class="cms-opt-media${empty ? ' is-empty' : ''}" data-cms-opt>`,
				empty
					? `\t\t<img alt="" hidden data-cms-img="links.items[${i}].logo">`
					: `\t\t<img src="${attr(asset(l.logo))}" alt="${attr(l.logoAlt || '')}" loading="lazy">`,
				'\t</div>',
				`\t${icon(l.icon)}`,
				l.tag ? `\t<span class="tag tag-muted link-tag">${esc(l.tag)}</span>` : '',
				`\t<h3>${esc(l.title)}</h3>`,
				l.text ? `\t<p>${esc(l.text)}</p>` : '',
				l.url ? `\t<a class="text-link" href="${attr(href(l.url))}"${/^https?:/i.test(l.url) ? ' target="_blank" rel="noopener"' : ''}>${esc(l.linkLabel || 'Visit')} ${/^https?:/i.test(l.url) ? '↗' : '→'}</a>` : '',
				'</article>'
			].filter(Boolean).join('\n');
		});
		out.push([
			'<article class="give-card" data-cms-item-template hidden>',
			'\t<div class="cms-opt-media is-empty" data-cms-opt>',
			'\t\t<img alt="" hidden data-cms-img="logo">',
			'\t</div>',
			'\t<h3 data-cms="title">New link</h3>',
			'\t<p data-cms="text"></p>',
			'</article>'
		].join('\n'));
		return out;
	},
	'resource-downloads'({ d }) {
		const dl = d.downloads || {};
		const out = needArray(dl.items, 'downloads.items').map((r, i) => [
			'<article class="give-card" data-cms-item>',
			`\t${icon(r.icon)}`,
			`\t<h3>${esc(r.title)}</h3>`,
			r.text ? `\t<p>${esc(r.text)}</p>` : '',
			r.file
				? `\t<a class="text-link" href="${attr(asset(r.file))}" target="_blank" rel="noopener" data-cms-pdf="downloads.items[${i}].file">${esc(r.linkLabel || 'Download')} ↓</a>`
				: `\t<a class="text-link" href="" target="_blank" rel="noopener" hidden data-cms-pdf="downloads.items[${i}].file"></a>\n\t<span class="tag tag-muted card-tag">${esc(dl.comingSoon || 'Coming soon')}</span>`,
			'</article>'
		].filter(Boolean).join('\n'));
		out.push([
			'<article class="give-card" data-cms-item-template hidden>',
			'\t<h3 data-cms="title">New document</h3>',
			'\t<p data-cms="text"></p>',
			'\t<a class="text-link" href="" target="_blank" rel="noopener" hidden data-cms-pdf="file"></a>',
			`\t<span class="tag tag-muted card-tag">${esc(dl.comingSoon || 'Coming soon')}</span>`,
			'</article>'
		].join('\n'));
		return out;
	},
	'trainer-list'({ d }) {
		const out = needArray(d.trainers && d.trainers.people, 'trainers.people').map((p, i) => {
			const empty = !p.photo;
			return [
				'<article class="contact-card person-card" data-cms-item>',
				`\t<div class="cms-opt-media${empty ? ' is-empty' : ''}" data-cms-opt>`,
				empty
					? `\t\t<img alt="" hidden data-cms-img="trainers.people[${i}].photo">`
					: `\t\t<img src="${attr(asset(p.photo))}" alt="${attr(p.photoAlt || '')}" loading="lazy" style="object-position:var(--cms-focal,50% 50%)">`,
				'\t</div>',
				empty ? `\t<div class="member-initials" aria-hidden="true">${esc(initials(p.name).replace(/[^A-Z]/g, '') || '•')}</div>` : '',
				`\t<h3>${esc(p.name)}</h3>`,
				p.focus ? `\t<p class="board-role">${esc(p.focus)}</p>` : '',
				p.text ? `\t<p>${esc(p.text)}</p>` : '',
				'</article>'
			].filter(Boolean).join('\n');
		});
		out.push([
			'<article class="contact-card person-card" data-cms-item-template hidden>',
			'\t<div class="cms-opt-media is-empty" data-cms-opt>',
			'\t\t<img alt="" hidden data-cms-img="photo">',
			'\t</div>',
			'\t<div class="member-initials" aria-hidden="true">•</div>',
			'\t<h3 data-cms="name">New person</h3>',
			'\t<p class="board-role" data-cms="focus"></p>',
			'\t<p data-cms="text"></p>',
			'</article>'
		].join('\n'));
		return out;
	},
	'trainers-button'({ d }) { return [button(d.trainers && d.trainers.buttonLabel, d.trainers && d.trainers.buttonLink, 'btn btn-outline')].filter(Boolean); },

	/* ----- Get Involved ----- */
	'involved-paragraphs'({ d }) { return paragraphs(d.intro && d.intro.paragraphs, 'intro.paragraphs', true); },
	'ways-cards'({ d }) {
		return needArray(d.ways && d.ways.cards, 'ways.cards').map((c) => [
			`<article class="give-card" data-cms-item${c.anchor ? ` id="${attr(slug(c.anchor))}"` : ''}>`,
			`\t${icon(c.icon)}`,
			`\t<h3>${esc(c.title)}</h3>`,
			`\t<p>${esc(c.text)}</p>`,
			contactButton(c.buttonLabel, c.link, c.reason, 'btn btn-outline btn-small card-btn') ? `\t${contactButton(c.buttonLabel, c.link, c.reason, 'btn btn-outline btn-small card-btn')}` : '',
			'</article>'
		].filter(Boolean).join('\n'));
	},
	// Helping in action: one photo gallery per way to help, each with a "Join them" button
	// that opens the contact form with the matching reason picked.
	'action-groups'({ d }) {
		return needArray(d.action && d.action.groups, 'action.groups').map((g) => {
			const id = slug(g.anchor || g.title);
			const btn = contactButton(g.buttonLabel, g.link, g.reason, 'btn btn-outline btn-small');
			return [
				`<div class="action-group" data-cms-item id="${attr(id)}">`,
				'\t<div class="action-head">',
				`\t\t${icon(g.icon)}`,
				'\t\t<div>',
				`\t\t\t<h3>${esc(g.title)}</h3>`,
				g.text ? `\t\t\t<p>${esc(g.text)}</p>` : '',
				'\t\t</div>',
				btn ? `\t\t${btn}` : '',
				'\t</div>',
				...gallery(g.gallery, g.icon, id).map((x) => indentAll(x, '\t')),
				'</div>'
			].filter(Boolean).join('\n');
		});
	},
	'inkind-paragraphs'({ d }) { return paragraphs(d.inkind && d.inkind.paragraphs, 'inkind.paragraphs', true); },
	'inkind-list'({ d }) { return needArray(d.inkind && d.inkind.donated, 'inkind.donated').map((x, i) => `<li data-cms-item data-cms="inkind.donated[${i}].item">${rawEsc(x.item)}</li>`); },
	'inkind-image'({ d }) { return figure(d.inkind, 'story-photo', true, 'inkind.image'); },
	'inkind-button'({ d }) { return [contactButton(d.inkind && d.inkind.buttonLabel, '', d.inkind && d.inkind.reason, 'btn btn-primary')].filter(Boolean); },
	'opportunity-list'({ d }) {
		const o = d.opportunities || {};
		const items = needArray(o.items, 'opportunities.items');
		const card = (j) => [
			'<article class="opportunity" data-cms-item>',
			'\t<div>',
			j.type ? `\t\t<span class="tag">${esc(j.type)}</span>` : '',
			`\t\t<h3>${esc(j.title || '')}</h3>`,
			j.commitment ? `\t\t<p class="event-meta"><span>${icon('calendar')}${esc(j.commitment)}</span></p>` : '',
			j.text ? `\t\t<p>${esc(j.text)}</p>` : '',
			j.howToApply ? `\t\t<p class="muted"><strong>How to apply:</strong> ${esc(j.howToApply)}</p>` : '',
			'\t</div>',
			`\t${contactButton('Ask about this role', '', o.reason, 'btn btn-outline btn-small')}`,
			'</article>'
		].filter(Boolean).join('\n');
		const out = items.map(card);
		// A hidden shape to clone when "+ Add Opportunity" is used with zero current items (see
		// CMS-ENGINE.md). data-cms="<field>" (relKey() also accepts a bare key, no array index) is
		// what addCard() needs to wire each field as editable on the freshly-cloned card.
		out.push([
			'<article class="opportunity" data-cms-item-template hidden>',
			'\t<div>',
			'\t\t<span class="tag" data-cms="type"></span>',
			'\t\t<h3 data-cms="title">New opportunity</h3>',
			'\t\t<p class="event-meta"><span>' + icon('calendar') + '<span data-cms="commitment"></span></span></p>',
			'\t\t<p data-cms="text"></p>',
			'\t\t<p class="muted"><strong>How to apply:</strong> <span data-cms="howToApply"></span></p>',
			'\t</div>',
			'\t' + contactButton('Ask about this role', '', o.reason, 'btn btn-outline btn-small'),
			'</article>'
		].join('\n'));
		out.push([
			'<div class="message-box" data-cms-empty-note' + (items.length ? ' hidden' : '') + '>',
			`\t<p>${esc(o.emptyText || 'There are no open positions right now.')}</p>`,
			contactButton(o.buttonLabel, '', o.reason, 'btn btn-primary') ? `\t${contactButton(o.buttonLabel, '', o.reason, 'btn btn-primary')}` : '',
			'</div>'
		].filter(Boolean).join('\n'));
		return out;
	},

	/* ----- Gallery page ----- */
	// One group per category. All photos are in the page (so the photo viewer can step through
	// all of them); main.js shows three at a time, changes them every few seconds, and the
	// "View all" button opens the whole group. Without JavaScript every photo simply shows.
	'photo-categories'({ d }) {
		const ph = d.photos || {};
		const viewLabel = ph.viewGalleryLabel || 'View gallery';
		return needArray(ph.categories, 'photos.categories').map((c) => {
			const id = slug(c.anchor || c.title);
			const stages = needArray(c.stages || [], `${c.title || 'category'}: stages`);
			const list = needArray(c.photos || [], `${c.title || 'category'}: photos`);
			const all = stages.length ? stages.flatMap((st) => (st.photos || []).map((x) => ({ ...x, stage: st.title }))) : list;
			const real = all.filter((p) => p.image).length;
			let body;
			if (stages.length) {
				body = [[
					'<div class="story-strip">',
					...stages.map((st, i) => {
						const pics = (st.photos || []).filter((p) => p.image);
						return [
							`\t<article class="story-stage reveal" style="--i:${i}">`,
							`\t\t<div class="stage-photos"${pics.length > 1 ? ' data-crossfade' : ''}>`,
							...(pics.length ? pics.map((p, k) => [
								`\t\t\t<figure class="stage-photo${k === 0 ? ' is-active' : ''}">`,
								`\t\t\t\t<a href="${attr(asset(p.image))}" data-lightbox="${attr(id)}"${photoFill(p.image)}><img src="${attr(asset(p.image))}" alt="${attr(p.alt || p.caption || '')}" loading="lazy"></a>`,
								'\t\t\t</figure>'
							].filter(Boolean).join('\n')) : [`\t\t\t<div class="gallery-placeholder is-empty" data-cms-opt>${icon(c.icon)}</div>`]),
							'\t\t</div>',
							'\t\t<div class="stage-text">',
							`\t\t\t<span class="stage-num" aria-hidden="true">${i + 1}</span>`,
							st.label ? `\t\t\t<span class="stage-label">${esc(st.label)}</span>` : '',
							`\t\t\t<h4>${esc(st.title)}</h4>`,
							st.text ? `\t\t\t<p>${esc(st.text)}</p>` : '',
							'\t\t</div>',
							'\t</article>'
						].filter(Boolean).join('\n');
					}),
					'</div>'
				].join('\n')];
			} else {
				body = gallery(list, c.icon, id).map((x) => x.replace('<div class="gallery"', '<div class="gallery photo-rotator" data-rotator'));
			}
			return [
				`<div class="action-group photo-category${stages.length ? ' has-story' : ''}" data-cms-item id="${attr(id)}">`,
				'\t<div class="action-head">',
				`\t\t${icon(c.icon)}`,
				'\t\t<div>',
				`\t\t\t<h3>${esc(c.title)}</h3>`,
				c.text ? `\t\t\t<p>${esc(c.text)}</p>` : '',
				'\t\t</div>',
				real ? `\t\t<button type="button" class="btn btn-primary btn-small" data-gallery-open="${attr(id)}">${esc(viewLabel)} (${real})</button>` : '',
				'\t</div>',
				...body.map((x) => indentAll(x, '\t')),
				'</div>'
			].filter(Boolean).join('\n');
		});
	},
	'events-gallery-link'({ d }) { return [button(d.gallery && d.gallery.linkLabel, d.gallery && d.gallery.link, 'btn btn-outline')].filter(Boolean); },

	/* ----- Partners & Supporters ----- */
	// One section per group ("Ministry partners", "Churches", ...), alternating backgrounds.
	'partner-groups'({ d }) {
		return needArray(d.groups, 'groups').map((g, i) => [
			`<section class="section${i % 2 ? '' : ' bg-cream'}" data-cms-item${g.anchor ? ` id="${attr(slug(g.anchor))}"` : ''}>`,
			'\t<div class="wrap">',
			'\t\t<div class="section-head center">',
			g.label ? `\t\t\t<span class="label">${esc(g.label)}</span>` : '',
			g.heading ? `\t\t\t<h2>${esc(g.heading)}</h2>` : '',
			g.intro ? `\t\t\t<p>${esc(g.intro)}</p>` : '',
			'\t\t</div>',
			`\t\t<div class="partner-cards" data-cms-list="groups[${i}].partners" data-cms-item-label="partner">`,
			...needArray(g.partners || [], `${g.label || 'group'}: partners`).map((p, j) => indentAll([
				'<article class="contact-card partner-card" data-cms-item>',
				`\t<div class="partner-logo cms-opt-media${p.logo ? '' : ' is-empty'}" data-cms-opt>`,
				p.logo
					? `\t\t<img src="${attr(asset(p.logo))}" alt="${attr(p.logoAlt || p.name)}" loading="lazy">`
					: `\t\t<img alt="" hidden data-cms-img="groups[${i}].partners[${j}].logo">`,
				'\t</div>',
				`\t<h3>${esc(p.name)}</h3>`,
				p.note ? `\t<p class="board-role">${esc(p.note)}</p>` : '',
				p.text ? `\t<p>${esc(p.text)}</p>` : '',
				p.url ? `\t<a class="text-link" href="${attr(href(p.url))}"${/^https?:/i.test(p.url) ? ' target="_blank" rel="noopener"' : ''}>${esc(p.linkLabel || 'Visit')} ${/^https?:/i.test(p.url) ? '↗' : '→'}</a>` : '',
				'</article>'
			].filter(Boolean).join('\n'), '\t\t\t')),
			'\t\t</div>',
			'\t</div>',
			'</section>'
		].filter(Boolean).join('\n'));
	},

	/* ----- Privacy Policy / Terms of Use ----- */
	// Each section's text: a blank line starts a new paragraph; lines starting with "- " become a bulleted list.
	'legal-sections'({ d }) {
		return needArray(d.sections, 'sections').map((s) => [
			'<section class="legal-section">',
			`\t<h2>${esc(s.heading)}</h2>`,
			...richText(s.body).map((x) => indentAll(x, '\t')),
			'</section>'
		].join('\n'));
	},
	/* ----- Disclaimer page: emergency numbers box ----- */
	'disc-emergency'({ d }) {
		const e = d.emergency || {};
		if (e.show === false) return [];
		const items = needArray(e.items || [], 'emergency.items');
		return [[
			'<aside class="emergency-box" role="note">',
			`\t<h2>${esc(e.heading || '')}</h2>`,
			e.text ? `\t<p>${esc(e.text)}</p>` : '',
			'\t<ul class="emergency-list">',
			...items.map((x) => `\t\t<li><span>${esc(x.label)}</span> <a href="tel:${attr(String(x.number || '').replace(/[^0-9+]/g, ''))}">${esc(x.number)}</a></li>`),
			'\t</ul>',
			e.note ? `\t<p class="emergency-note">${esc(e.note)}</p>` : '',
			'</aside>'
		].filter(Boolean).join('\n')];
	},
	/* ----- Programs overview: what we are not ----- */
	'not-list'({ d }) { return needArray(d.not && d.not.items, 'not.items').map((x) => `<li>${esc(x.item)}</li>`); },
	'not-link'({ d }) { const n = d.not || {}; return [button(n.linkLabel, n.linkLink, 'text-link', ' →')].filter(Boolean); },
	/* ----- Get Involved: offer work, a project or a contract ----- */
	'work-paragraphs'({ d }) { return paragraphs(d.work && d.work.paragraphs, 'work.paragraphs', true); },
	'work-list'({ d }) { return needArray(d.work && d.work.items, 'work.items').map((x, i) => `<li data-cms-item data-cms="work.items[${i}].item">${rawEsc(x.item)}</li>`); },
	'work-button'({ d }) { const w = d.work || {}; return [contactButton(w.buttonLabel, '', w.reason, 'btn btn-primary')].filter(Boolean); },

	/* ----- Our Programs (overview page) ----- */
	'programs-intro-paragraphs'({ d }) { return paragraphs(d.intro && d.intro.paragraphs, 'intro.paragraphs', true); },
	// One card per program: photo on top (or a soft icon tile), title, text and a link to the program page.
	'programs-cards'({ d }) {
		return needArray(d.programs && d.programs.items, 'programs.items').map((c) => [
			`<a class="program-card" href="${attr(href(c.link))}">`,
			c.image
				? `\t<div class="program-photo"><img src="${attr(asset(c.image))}" alt="${attr(c.imageAlt || '')}" loading="lazy"></div>`
				: `\t<div class="program-photo is-placeholder"><div class="gallery-placeholder">${icon(c.icon)}</div></div>`,
			'\t<div class="program-body">',
			`\t\t${icon(c.icon)}`,
			`\t\t<h3>${esc(c.title)}</h3>`,
			c.text ? `\t\t<p>${esc(c.text)}</p>` : '',
			`\t\t<span class="text-link">${esc(c.linkLabel || 'Learn more')} →</span>`,
			'\t</div>',
			'</a>'
		].filter(Boolean).join('\n'));
	},
	'programs-work-link'({ d }) { const p = d.programs || {}; return [button(p.workLabel, p.workLink, 'text-link', ' →')].filter(Boolean); },
	// Entrepreneurship: a section on the overview page (what a man learns and takes part in), linking to Our Products.
	'ent-paragraphs'({ d }) { return paragraphs(d.entrepreneurship && d.entrepreneurship.paragraphs, 'entrepreneurship.paragraphs', true); },
	'ent-routes'({ d }) {
		return needArray(d.entrepreneurship && d.entrepreneurship.routes, 'entrepreneurship.routes').map((c) => [
			'<article class="pillar">',
			`\t${icon(c.icon)}`,
			`\t<h3>${esc(c.title)}</h3>`,
			c.text ? `\t<p>${esc(c.text)}</p>` : '',
			c.link ? `\t<a class="text-link" href="${attr(href(c.link))}">${esc(c.linkLabel || 'Learn more')} →</a>` : '',
			'</article>'
		].filter(Boolean).join('\n'));
	},
	'ent-steps'({ d }) {
		return needArray(d.entrepreneurship && d.entrepreneurship.steps, 'entrepreneurship.steps').map((s, i) => [
			'<li class="path-step">',
			`\t<span class="path-num" aria-hidden="true">${i + 1}</span>`,
			'\t<div>',
			`\t\t<h3>${esc(s.title)}</h3>`,
			s.text ? `\t\t<p>${esc(s.text)}</p>` : '',
			'\t</div>',
			'</li>'
		].filter(Boolean).join('\n'));
	},
	'ent-button'({ d }) { const e = d.entrepreneurship || {}; return [button(e.buttonLabel, e.buttonLink, 'btn btn-primary')].filter(Boolean); },
	'programs-free-list'({ d }) { return iconList(d.free && d.free.items, 'free.items'); },
	// Closing dark band on the program pages and Admissions: up to two buttons.
	'prog-cta-buttons'({ d }) {
		const c = d.cta || {};
		return [button(c.buttonLabel, c.buttonLink, 'btn btn-primary'), button(c.secondLabel, c.secondLink, 'btn btn-ghost')].filter(Boolean);
	},

	/* ----- Program pages (Residential, Prison Ministry, Skills and Work Training, Family Reconnection) ----- */
	'prog-intro-paragraphs'({ d }) { return paragraphs(d.intro && d.intro.paragraphs, 'intro.paragraphs', true); },
	'prog-intro-photo'({ d }) {
		const t = d.intro || {};
		if (!t.image) return [];
		return figure(t, 'story-photo', false);
	},
	'prog-cards'({ d }) {
		return needArray(d.cards && d.cards.items, 'cards.items').map((c) => [
			'<article class="pillar">',
			`\t${icon(c.icon)}`,
			`\t<h3>${esc(c.title)}</h3>`,
			c.text ? `\t<p>${esc(c.text)}</p>` : '',
			c.link ? `\t<a class="text-link" href="${attr(href(c.link))}">${esc(c.linkLabel || 'Learn more')} →</a>` : '',
			'</article>'
		].filter(Boolean).join('\n'));
	},
	// Numbered steps down the page: a day at the house, a prison visit, the road from prison to the house.
	'prog-steps'({ d }) {
		return needArray(d.steps && d.steps.items, 'steps.items').map((s, i) => [
			'<li class="path-step">',
			`\t<span class="path-num" aria-hidden="true">${esc(s.marker || String(i + 1))}</span>`,
			'\t<div>',
			`\t\t<h3>${esc(s.title)}</h3>`,
			s.text ? `\t\t<p>${esc(s.text)}</p>` : '',
			'\t</div>',
			'</li>'
		].filter(Boolean).join('\n'));
	},
	'prog-list'({ d }) { return iconList(d.list && d.list.items, 'list.items'); },
	'prog-more-paragraphs'({ d }) { return paragraphs(d.more && d.more.paragraphs, 'more.paragraphs', true, true); },
	// The people who carry the work: board members picked by name from the Our Board page.
	'prog-team'({ d, all }) {
		const t = d.team || {};
		const wanted = needArray(t.members || [], 'team.members').map((m) => String(m.name || '').trim().toLowerCase()).filter(Boolean);
		const board = (all('board').members || []).filter((m) => m && m.name);
		const people = wanted.length ? wanted.map((n) => board.find((m) => m.name.trim().toLowerCase() === n)).filter(Boolean) : board;
		return people.map((m) => [
			'<article class="board-card">',
			'\t<div class="board-photo">',
			m.photo
				? `\t\t<img src="${attr(asset(m.photo))}" alt="${attr(m.name)}" width="400" height="400" loading="lazy">`
				: `\t\t<div class="member-initials" aria-hidden="true">${esc(initials(m.name))}</div>`,
			'\t</div>',
			`\t<h3>${esc(m.name)}</h3>`,
			m.role ? `\t<p class="board-role">${esc(m.role)}</p>` : '',
			'</article>'
		].filter(Boolean).join('\n'));
	},
	'prog-photos'({ d }) { return gallery(d.photos && d.photos.items, 'heart', 'program'); },

	/* ----- Admissions ----- */
	'adm-hero-buttons'({ d }) {
		const h = d.hero || {};
		return [button(h.primaryLabel, h.primaryLink, 'btn btn-primary'), button(h.secondaryLabel, h.secondaryLink, 'btn btn-outline')].filter(Boolean);
	},
	'adm-serve-yes'({ d }) { return needArray(d.serve && d.serve.yes, 'serve.yes').map((x) => `<li>${esc(x.item)}</li>`); },
	// A soft box under the two lists, e.g. that the house is for men. Empty = no box.
	'adm-men-note'({ d }) { const n = d.serve && d.serve.menNote; return n ? [`<p class="soft-note">${esc(n)}</p>`] : []; },
	'adm-serve-no'({ d }) { return needArray(d.serve && d.serve.no, 'serve.no').map((x) => `<li>${esc(x.item)}</li>`); },
	'adm-steps'({ d }) {
		return needArray(d.steps && d.steps.items, 'steps.items').map((s, i) => [
			'<li class="path-step">',
			`\t<span class="path-num" aria-hidden="true">${i + 1}</span>`,
			'\t<div>',
			`\t\t<h3>${esc(s.title)}</h3>`,
			s.text ? `\t\t<p>${esc(s.text)}</p>` : '',
			'\t</div>',
			'</li>'
		].filter(Boolean).join('\n'));
	},
	'adm-behalf-paragraphs'({ d }) { return paragraphs(d.behalf && d.behalf.paragraphs, 'behalf.paragraphs', false); },
	'adm-expect-list'({ d }) { return needArray(d.policies && d.policies.expect, 'policies.expect').map((x) => `<li>${esc(x.item)}</li>`); },
	'adm-forbid-list'({ d }) { return needArray(d.policies && d.policies.forbid, 'policies.forbid').map((x) => `<li>${esc(x.item)}</li>`); },
	// The full house rules, one fold-out per topic. Text: blank line = new paragraph, "- " lines = bullets.
	'adm-rules'({ d }) {
		const out = needArray(d.policies && d.policies.rules, 'policies.rules').map((r, i) => [
			'<details class="fold" data-cms-item>',
			`\t<summary data-cms="policies.rules[${i}].heading">${rawEsc(r.heading)}</summary>`,
			`\t<div class="fold-body" data-cms-rich="policies.rules[${i}].body">`,
			...richText(r.body).map((x) => indentAll(x, '\t\t')),
			'\t</div>',
			'</details>'
		].join('\n'));
		out.push([
			'<details class="fold" data-cms-item-template hidden>',
			'\t<summary data-cms="heading">New rule</summary>',
			'\t<div class="fold-body" data-cms-rich="body">',
			'\t\t<p>Write the rule here.</p>',
			'\t</div>',
			'</details>'
		].join('\n'));
		return out;
	},
	'adm-disclaimers'({ d }) { return needArray(d.disclaimers && d.disclaimers.items, 'disclaimers.items').map((x) => `<li>${esc(x.text)}</li>`); },
	'adm-faq'({ d }) {
		const out = needArray(d.faq && d.faq.items, 'faq.items').map((q, i) => [
			'<details class="fold" data-cms-item>',
			`\t<summary data-cms="faq.items[${i}].question">${rawEsc(q.question)}</summary>`,
			`\t<div class="fold-body" data-cms-rich="faq.items[${i}].answer">`,
			...richText(q.answer).map((x) => indentAll(x, '\t\t')),
			'\t</div>',
			'</details>'
		].join('\n'));
		out.push([
			'<details class="fold" data-cms-item-template hidden>',
			'\t<summary data-cms="question">New question</summary>',
			'\t<div class="fold-body" data-cms-rich="answer">',
			'\t\t<p>Write the answer here.</p>',
			'\t</div>',
			'</details>'
		].join('\n'));
		return out;
	},

	/* ----- Application form ----- */
	'apply-notice'({ d }) { return needArray(d.notice && d.notice.items, 'notice.items').map((x) => `<li>${esc(x.text)}</li>`); },
	// "Download the application (PDF)": an uploaded PDF if there is one, otherwise main.js draws the PDF
	// from the questions on this page (so the paper form always asks the same questions as the online one).
	'apply-paper-button'({ d }) {
		const p = d.paper || {};
		const label = p.buttonLabel || 'Download the application (PDF)';
		if (p.file) return [`<a class="btn btn-outline" id="download" href="${attr(asset(p.file))}" download>${esc(label)} ↓</a>`];
		return [`<button type="button" class="btn btn-outline" id="download" data-make-pdf>${esc(label)} ↓</button>`];
	},
	// Words main.js needs while sending the form and drawing the PDF.
	'apply-settings'({ d }) {
		const f = d.form || {};
		return [`<script type="application/json" id="apply-settings">${jsonForScript({ subject: f.subject || 'New housing application', sendingLabel: f.sendingLabel || 'Sending…', errorText: f.errorText || '', pdf: d.pdf || {} })}</script>`];
	},
	'apply-success-button'({ d }) { return [button(d.success && d.success.buttonLabel, d.success && d.success.buttonLink, 'btn btn-primary')].filter(Boolean); },
	'apply-contact'({ all }) { return contactLines(all('site').contact || {}); },
	// The whole form is built from apply.json, so questions can be added, changed or removed in the CMS.
	// Each answer is sent under its question's words; main.js sends the form by email (FormSubmit)
	// and also builds the printable PDF from this same markup, so the two always ask the same questions.
	'apply-form'({ d }) {
		const f = d.form || {};
		const used = new Set();
		const nameFor = (label, section) => {
			let n = String(label || 'Answer').trim();
			if (used.has(n)) n = `${n} (${section})`;
			let k = 2; const base = n;
			while (used.has(n)) n = `${base} ${k++}`;
			used.add(n);
			return n;
		};
		const TYPES = ['text', 'email', 'tel', 'date', 'number', 'textarea', 'select', 'radio', 'checkboxes', 'yesno', 'agree'];
		return needArray(f.sections, 'form.sections').map((s, si) => {
			const sid = `s${si + 1}`;
			let when = '';
			const sw = String(s.showWhen || '').trim();
			if (sw.includes('=')) {
				const at = sw.lastIndexOf('=');
				when = ` data-show-when="${attr(sw.slice(0, at).trim())}" data-show-value="${attr(sw.slice(at + 1).trim())}"`;
			}
			const fields = needArray(s.fields || [], `${s.title || 'section'}: fields`).map((q, qi) => {
				const type = TYPES.includes(q.type) ? q.type : 'text';
				const id = `${sid}-q${qi + 1}`;
				const name = nameFor(q.label, s.title);
				const req = q.required ? ' required' : '';
				const star = q.required ? '<span class="req" aria-hidden="true">*</span>' : '';
				const hint = q.hint ? `<p class="field-hint" id="${id}-hint">${esc(q.hint)}</p>` : '';
				const desc = q.hint ? ` aria-describedby="${id}-hint"` : '';
				const opts = (q.options || []).map((o) => String((o && o.option) || o || '').trim()).filter(Boolean);
				const wide = q.width === 'half' && !['textarea', 'radio', 'checkboxes', 'yesno', 'agree'].includes(type) ? ' half' : '';
				const meta = `data-type="${type}" data-label="${attr(q.label)}"${q.required ? ' data-required' : ''}`;
				if (type === 'radio' || type === 'checkboxes' || type === 'yesno') {
					const kind = type === 'checkboxes' ? 'checkbox' : 'radio';
					const list = type === 'yesno' ? ['Yes', 'No'] : opts;
					const out = [
						`<fieldset class="form-field choice-field" ${meta}${q.details ? ` data-details="${attr(q.details)}"` : ''}>`,
						`\t<legend>${esc(q.label)}${star}</legend>`,
						hint ? `\t${hint}` : '',
						`\t<div class="choices${type === 'yesno' ? ' inline' : ''}">`,
						...list.map((o, oi) => `\t\t<label class="choice"><input type="${kind}" name="${attr(name)}" value="${attr(o)}"${kind === 'radio' && oi === 0 ? req : ''}${desc}> <span>${esc(o)}</span></label>`),
						'\t</div>'
					];
					if (q.details) {
						out.push(`\t<div class="details-box" hidden><label for="${id}-d">${esc(q.details)}</label><textarea id="${id}-d" name="${attr(nameFor(name + ': details', s.title))}" rows="3"></textarea></div>`);
					}
					out.push('</fieldset>');
					return out.filter(Boolean).join('\n');
				}
				if (type === 'agree') {
					return [
						`<div class="form-field agree-field" ${meta}>`,
						`\t<label class="choice"><input type="checkbox" id="${id}" name="${attr(name)}" value="Yes, I agree"${req}${desc}> <span>${esc(q.label)}${star}</span></label>`,
						hint ? `\t${hint}` : '',
						'</div>'
					].filter(Boolean).join('\n');
				}
				let control;
				if (type === 'textarea') control = `<textarea id="${id}" name="${attr(name)}" rows="${q.rows || 3}"${req}${desc}></textarea>`;
				else if (type === 'select') control = `<select id="${id}" name="${attr(name)}"${req}${desc}><option value="">Choose…</option>${opts.map((o) => `<option>${esc(o)}</option>`).join('')}</select>`;
				else control = `<input type="${type}" id="${id}" name="${attr(name)}"${req}${desc}>`;
				return [
					`<div class="form-field${wide}" ${meta}>`,
					`\t<label for="${id}">${esc(q.label)}${star}</label>`,
					hint ? `\t${hint}` : '',
					`\t${control}`,
					'</div>'
				].filter(Boolean).join('\n');
			});
			return [
				`<fieldset class="app-section" id="${sid}"${when}>`,
				`\t<legend><span class="app-num" aria-hidden="true">${si + 1}</span>${esc(s.title)}</legend>`,
				s.intro ? `\t<p class="app-intro">${esc(s.intro)}</p>` : '',
				'\t<div class="app-grid">',
				...fields.map((x) => indentAll(x, '\t\t')),
				'\t</div>',
				'</fieldset>'
			].filter(Boolean).join('\n');
		});
	},

	/* ----- Ways to Give: what it costs to care for one resident ----- */
	'care-levels'({ d }) {
		return needArray(d.care && d.care.levels, 'care.levels').map((l) => [
			'<article class="give-card care-card" data-cms-item>',
			`\t<p class="care-amount">${esc(l.amount)}<span>${esc(l.period)}</span></p>`,
			l.usd ? `\t<p class="care-usd">${esc(l.usd)}</p>` : '',
			l.text ? `\t<p>${esc(l.text)}</p>` : '',
			'</article>'
		].filter(Boolean).join('\n'));
	}
};

/* ------------------------------------------------------------------ */
/* Engine                                                              */
/* ------------------------------------------------------------------ */

// Adds data-cms-img="path" to each <img> whose src (or data-src) is a photo read from the page's JSON.
// The same photo used twice gets its paths in the order they were read.
function markPhotos(chunks, seen) {
	const bySrc = new Map();
	seen.forEach((paths, value) => { bySrc.set(asset(value), paths); });
	const used = new Map();
	const unesc = (v) => v.replace(/&quot;/g, '"').replace(/&amp;/g, '&');
	return chunks.map((chunk) => chunk.replace(/<img\b([^>]*?)\b(data-src|src)="([^"]*)"([^>]*)>/g, (m, pre, attrName, src, post) => {
		if (/data-cms-img=/.test(m)) return m;
		const paths = bySrc.get(unesc(src));
		if (!paths) return m;
		const k = used.get(src) || 0;
		used.set(src, k + 1);
		return `<img${pre}${attrName}="${src}"${post} data-cms-img="${attr(paths[Math.min(k, paths.length - 1)])}">`;
	}));
}

const SLOT_RE = /<!--cms:([A-Za-z_]\w*(?:\.[A-Za-z_]\w*|\[\d+\])*)(?:\|(\w+))?-->([\s\S]*?)<!--\/cms-->/g;
const BLOCK_RE = /^([ \t]*)<!--cms-block:([\w-]+)-->[\s\S]*?<!--\/cms-block:\2-->/gm;

const assetVersions = {};
function assetVersion(p) {
	if (!assetVersions[p]) assetVersions[p] = require('crypto').createHash('sha1').update(fs.readFileSync(path.join(ROOT, p))).digest('hex').slice(0, 8);
	return assetVersions[p];
}

const indentAll = (text, indent) => text.split('\n').map((l) => (l ? indent + l : l)).join('\n');

function buildPage(page, cfg, cache) {
	const all = (name) => (cache[name] = cache[name] || readJson(name));
	const d = all(cfg.data);
	UP = '../'.repeat(page.split('/').length - 1);
	const file = path.join(ROOT, page);
	const raw = fs.readFileSync(file, 'utf8');
	const usesCrlf = raw.includes('\r\n');
	const warnings = [];
	let html = raw.replace(/\r\n/g, '\n');

	// 1) Blocks
	const seen = new Set();
	html = html.replace(BLOCK_RE, (match, indent, name) => {
		if (!BLOCKS[name]) throw new Error(`${page}: unknown block "${name}"`);
		seen.add(name);
		let chunks;
		// Text in these blocks is never edited on the page: page <head>, data for scripts, and hidden-section rules.
		const editable = !['head', 'site-data', 'visibility'].includes(name) && d && typeof d === 'object';
		recent = editable ? new Map() : null;
		photosSeen = editable ? new Map() : null;
		try { chunks = BLOCKS[name]({ d: editable ? track(d, '') : d, all, page }); }
		catch (e) { throw new Error(`${page}: block "${name}" failed — ${e.message}`); }
		finally { recent = null; }
		if (photosSeen && chunks) chunks = markPhotos(chunks, photosSeen);
		photosSeen = null;
		if (chunks === null) { warnings.push(`${page}: block "${name}" skipped (content missing), left as-is`); return match; }
		const body = chunks.length ? '\n' + chunks.map((c) => indentAll(c, indent)).join('\n') + '\n' + indent : '\n' + indent;
		return `${indent}<!--cms-block:${name}-->${body}<!--/cms-block:${name}-->`;
	});
	cfg.blocks.forEach((name) => {
		if (!seen.has(name)) throw new Error(`${page}: expected marker <!--cms-block:${name}--> not found in the HTML`);
	});

	// 1b) Cache busting: main.css / main.js get ?v=<content hash>, so browsers load the new styles after each publish.
	html = html.replace(/(assets\/(?:css\/main\.css|js\/main\.js|js\/event-date\.js))(?:\?v=\w+)?"/g, (m, p) => `${p}?v=${assetVersion(p)}"`);

	// 2) Inline text slots
	html = html.replace(SLOT_RE, (match, p, filter) => {
		const value = getPath(d, p);
		if (value === undefined || value === null) {
			warnings.push(`${page}: no value for "${p}" in assets/content/${cfg.data}.json, left as-is`);
			return match;
		}
		let text = String(value);
		if (filter === 'quote') text = `"${text}"`;
		else if (filter) throw new Error(`${page}: unknown filter "${filter}"`);
		const body = /^more\.paragraphs\[\d+\]\.text$/.test(p) ? mdLinks(esc(text)) : esc(text); // links inside a paragraph
		return `<!--cms:${p}${filter ? '|' + filter : ''}-->${body}<!--/cms-->`;
	});

	// Safety net: every opening marker must have been matched with its closing one.
	const count = (str) => html.split(str).length - 1;
	if (count('<!--cms:') !== count('<!--/cms-->')) throw new Error(`${page}: a <!--cms:...--> slot is malformed or unclosed`);
	if (count('<!--cms-block:') !== count('<!--/cms-block:')) throw new Error(`${page}: a <!--cms-block:...--> block is malformed or unclosed`);

	const out = usesCrlf ? html.replace(/\n/g, '\r\n') : html;
	return { file, raw, out, warnings };
}

function main() {
	const cache = {};
	// Phase 1: render every page in memory. If anything is wrong, we stop here
	// and no file on disk has been touched.
	const results = Object.entries(PAGES).map(([page, cfg]) => ({ page, ...buildPage(page, cfg, cache) }));

	// Phase 2: write only the pages whose content actually changed.
	let stale = 0;

	// sitemap.xml is generated from PAGES + the domain in CNAME.
	// No <lastmod>, so the output only changes when the page list changes (stays idempotent).
	const sitemapFile = path.join(ROOT, 'sitemap.xml');
	const domain = (() => { try { return fs.readFileSync(path.join(ROOT, 'CNAME'), 'utf8').trim(); } catch (e) { return ''; } })();
	if (domain) {
		const urls = Object.keys(PAGES).filter((p) => p !== '404.html')
			.map((p) => `\t<url><loc>https://${domain}${pageUrl(p)}</loc></url>`);
		const sitemap = ['<?xml version="1.0" encoding="UTF-8"?>',
			'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...urls, '</urlset>', ''].join('\n');
		const current = fs.existsSync(sitemapFile) ? fs.readFileSync(sitemapFile, 'utf8') : '';
		if (current !== sitemap) {
			stale++;
			if (CHECK_ONLY) console.log('  STALE       sitemap.xml');
			else { fs.writeFileSync(sitemapFile, sitemap); console.log('  updated     sitemap.xml'); }
		} else console.log('  up to date  sitemap.xml');
	}
	for (const { page, file, raw, out, warnings } of results) {
		warnings.forEach((w) => console.warn('  warning: ' + w));
		if (out === raw) { console.log(`  up to date  ${page}`); continue; }
		stale++;
		if (CHECK_ONLY) { console.log(`  STALE       ${page}`); continue; }
		fs.writeFileSync(file, out);
		console.log(`  updated     ${page}`);
	}
	if (CHECK_ONLY && stale) {
		console.error(`\n${stale} page(s) are out of date. Run: node scripts/build.js`);
		process.exit(1);
	}
}

try { main(); }
catch (e) {
	console.error('\nBUILD FAILED: ' + e.message);
	process.exit(1);
}
