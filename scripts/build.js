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
		blocks: [...COMMON, 'bank-details', 'online-steps', 'online-designation', 'pledge-contacts', 'impact-list', 'give-vision-image'],
		hide: [['impact', '#impact-section'], ['vision', '#vision-section']]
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
	'products/index.html': {
		data: 'products',
		blocks: [...COMMON, 'product-jump', 'promise-cards', 'product-areas', 'cta-button'],
		hide: [['promise', '#promise']]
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
		blocks: [...COMMON, 'involved-paragraphs', 'ways-cards', 'action-groups', 'inkind-paragraphs', 'inkind-list', 'inkind-image', 'inkind-button',
			'opportunity-list', 'cta-button'],
		hide: [['action', '#in-action'], ['inkind', '#in-kind'], ['opportunities', '#opportunities']]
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
	'terms/index.html': {
		data: 'terms',
		blocks: [...COMMON, 'legal-sections'],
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
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Inside a "double-quoted" attribute: quotes too.
const attr = (s) => esc(s).replace(/"/g, '&quot;');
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
		photos.forEach((p, k) => out.push(`\t\t\t<div class="film-card fc${k + 1}" data-ar="${photoRatio(p.image)}"><img data-src="${attr(asset(p.image))}" alt="${attr(p.alt || '')}"></div>`));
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
const figure = (o, cls, lazy) => {
	if (!o || !o.image) return [];
	return [[
		`<figure class="${cls}">`,
		`\t<img src="${attr(asset(o.image))}" alt="${attr(o.imageAlt || '')}"${lazy ? ' loading="lazy"' : ''}>`,
		o.imageCaption ? `\t<figcaption>${esc(o.imageCaption)}</figcaption>` : '',
		'</figure>'
	].filter(Boolean).join('\n')];
};

// List items with a small icon each (How You Can Help / What your gift helps do).
const iconList = (list, label) => needArray(list, label).map((it) =>
	`<li>${icon(it.icon)}<span>${esc(it.text)}</span></li>`);

// Phone/email lines for the pledge contact (from site.json -> contact).
const tel = (p) => String(p || '').replace(/[^\d+]/g, '');
const contactLines = (c) => [
	c.person ? `<p class="contact-person">${esc(c.person)}</p>` : '',
	c.phone ? `<p>${icon('phone')}<a href="tel:${attr(tel(c.phone))}">${esc(c.phone)}</a></p>` : '',
	c.email ? `<p>${icon('mail')}<a href="mailto:${attr(c.email)}">${esc(c.email)}</a></p>` : ''
].filter(Boolean);

// Paragraph list ([{ text }]) -> <p> tags; the first one can be the larger "lead" paragraph.
const paragraphs = (list, label, leadFirst) => needArray(list, label)
	.map((p, i) => `<p${leadFirst && i === 0 ? ' class="lead"' : ''}>${esc(p.text)}</p>`);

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
const gallery = (list, fallbackIcon, group) => {
	const items = Array.isArray(list) ? list : [];
	if (!items.length) return [];
	return [[
		'<div class="gallery">',
		...items.map((g) => (g.image
			? [
				'\t<figure class="gallery-item">',
				`\t\t<a href="${attr(asset(g.image))}" data-lightbox="${attr(group)}"${g.caption ? ` data-caption="${attr(g.caption)}"` : ''}>`,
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
		if (f.show === false || !needArray(f.scenes, 'film.scenes').length) return figure(d.hero, 'hero-photo', false);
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
	'home-story-image'({ d }) { return figure(d.story, 'story-photo logo-photo', true); },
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
		return needArray(j.steps, 'journey.steps').map((st) => [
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
		return needArray(d.mission && d.mission.provide, 'mission.provide').map((p) => `<li>${esc(p.item)}</li>`);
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
		return needArray(d.online && d.online.steps, 'online.steps').map((s) => `<li>${esc(s.step)}</li>`);
	},
	'online-designation'({ all }) {
		const g = all('site').donate || {};
		const out = [];
		if (g.onlineDesignation) out.push(`<p class="designation"><span>Designation</span><strong>${esc(g.onlineDesignation)}</strong></p>`);
		if (g.onlineUrl) out.push(`<a class="btn btn-primary" href="${attr(g.onlineUrl)}" target="_blank" rel="noopener">${esc(g.onlineButton || 'Give online')} ↗</a>`);
		return out;
	},
	'pledge-contacts'({ all }) { return contactLines(all('site').contact || {}); },
	'impact-list'({ d }) { return iconList(d.impact && d.impact.items, 'impact.items'); },
	'give-vision-image'({ d }) { return figure(d.vision, 'vision-photo', true); },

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
	'aboutus-image'({ d }) { return figure(d.intro, 'story-photo', true); },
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
		if (!t.photo) return [];
		return [
			'<figure class="founders-photo">',
			t.photoLabel ? `\t<span class="label">${esc(t.photoLabel)}</span>` : '',
			`\t<div class="founders-frame"><img src="${attr(asset(t.photo))}" alt="${attr(t.photoAlt || '')}" decoding="async"></div>`,
			'</figure>'
		].filter(Boolean);
	},
	'board-cards'({ d }) {
		return needArray(d.members, 'members').map((m) => [
			'<article class="board-card">',
			'\t<div class="board-photo">',
			m.photo
				? `\t\t<img src="${attr(asset(m.photo))}" alt="${attr(m.name)}" width="400" height="400" loading="lazy">`
				: `\t\t<div class="member-initials" aria-hidden="true">${esc(initials(m.name))}</div>`,
			'\t</div>',
			`\t<h3>${esc(m.name)}</h3>`,
			m.role ? `\t<p class="board-role">${esc(m.role)}</p>` : '',
			m.bio ? `\t<p class="board-bio">${esc(m.bio)}</p>` : '',
			'</article>'
		].filter(Boolean).join('\n'));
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
		return needArray(d.promise && d.promise.cards, 'promise.cards').map((c) => [
			'<article class="pillar">',
			`\t${icon(c.icon)}`,
			`\t<h3>${esc(c.title)}</h3>`,
			`\t<p>${esc(c.text)}</p>`,
			'</article>'
		].join('\n'));
	},
	'product-areas'({ d }) {
		return needArray(d.areas, 'areas').map((a, i) => {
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
				`<section class="product-area${i % 2 ? ' flip bg-cream' : ''}" id="${attr(id)}">`,
				'\t<div class="pa-title">',
				`\t\t<span class="label">${esc(d.areaLabel || 'Our Products')}</span>`,
				`\t\t<h2>${esc(a.label)}</h2>`,
				a.summary ? `\t\t<p>${esc(a.summary)}</p>` : '',
				'\t</div>',
				'\t<div class="pa-main">',
				main
					? `\t\t<div class="pa-hero"><img src="${attr(asset(main.image))}" alt="${attr(main.alt || '')}" loading="lazy"></div>`
					: `\t\t<div class="pa-hero is-placeholder"><div class="gallery-placeholder">${icon(a.icon)}</div></div>`,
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
	},

	/* ----- Events & Gallery ----- */
	'event-list'({ d }) {
		const ev = d.events || {};
		const items = needArray(ev.items, 'events.items');
		if (!items.length) return [`<p class="empty-note">${esc(ev.emptyText || 'No events are posted right now.')}</p>`];
		return items.map((e, i) => [
			'<article class="event-card">',
			'\t<div class="event-head">',
			'\t\t<div>',
			e.status === 'past' ? '\t\t\t<span class="tag tag-muted">Past event</span>' : '\t\t\t<span class="tag">Upcoming</span>',
			`\t\t\t<h3>${esc(e.title)}</h3>`,
			'\t\t</div>',
			'\t\t<p class="event-meta">',
			e.date ? `\t\t\t<span>${icon('calendar')}${esc(e.date)}</span>` : '',
			e.location ? `\t\t\t<span>${icon('pin')}${esc(e.location)}</span>` : '',
			'\t\t</p>',
			'\t</div>',
			e.text ? `\t<p>${esc(e.text)}</p>` : '',
			(e.gallery && e.gallery.length) ? gallery(e.gallery, 'calendar', `event-${i + 1}`).map((g) => indentAll(g, '\t')).join('\n') : '',
			'</article>'
		].filter(Boolean).join('\n'));
	},
	'events-gallery'({ d }) { return gallery(d.gallery && d.gallery.photos, 'heart', 'gallery'); },

	/* ----- Resource Center ----- */
	// Documentaries: a YouTube link in the CMS becomes a poster with a play button. The video itself
	// (youtube-nocookie.com) only loads when someone presses play (main.js), which keeps the page fast
	// and stops YouTube tracking visitors who never watch. Without JavaScript the poster opens YouTube.
	'video-list'({ d }) {
		const v = d.videos || {};
		return needArray(v.items, 'videos.items').map((x) => {
			const id = youtubeId(x.youtube);
			const poster = x.poster ? asset(x.poster) : (id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : '');
			const meta = [x.source, x.date].filter(Boolean).map(esc).join(' · ');
			const frame = id ? [
				`\t<a class="video-frame" href="https://www.youtube.com/watch?v=${attr(id)}" target="_blank" rel="noopener" data-video="${attr(id)}" data-title="${attr(x.title)}" aria-label="Play video: ${attr(x.title)}">`,
				`\t\t<img src="${attr(poster)}" alt="" loading="lazy">`,
				'\t\t<span class="video-play" aria-hidden="true"></span>',
				'\t</a>'
			] : ['\t<div class="video-frame gallery-placeholder">' + icon('play') + '</div>'];
			return [
				'<article class="video-card">',
				...frame,
				'\t<div class="video-body">',
				meta ? `\t\t<p class="video-meta">${meta}</p>` : '',
				`\t\t<h3>${esc(x.title)}</h3>`,
				x.text ? `\t\t<p>${esc(x.text)}</p>` : '',
				id && v.watchLabel ? `\t\t<a class="text-link" href="https://www.youtube.com/watch?v=${attr(id)}" target="_blank" rel="noopener">${esc(v.watchLabel)} ↗</a>` : '',
				'\t</div>',
				'</article>'
			].filter(Boolean).join('\n');
		});
	},
	'book-list'({ d }) {
		return needArray(d.books && d.books.items, 'books.items').map((b) => [
			'<article class="book-card">',
			b.cover
				? `\t<a class="book-cover-link" href="${attr(asset(b.cover))}" data-lightbox="books" data-caption="${attr([b.title, b.subtitle].filter(Boolean).join(' '))}"><img class="book-cover" src="${attr(asset(b.cover))}" alt="${attr(b.coverAlt || 'Cover of ' + (b.title || 'the book'))}" loading="lazy"></a>`
				: `\t<div class="book-cover book-cover-empty" aria-hidden="true">${icon('book')}</div>`,
			'\t<div>',
			`\t\t<h3>${esc(b.title)}</h3>`,
			b.subtitle ? `\t\t<p class="book-subtitle">${esc(b.subtitle)}</p>` : '',
			b.author ? `\t\t<p class="board-role">${esc(b.author)}</p>` : '',
			b.text ? `\t\t<p>${esc(b.text)}</p>` : '',
			b.link && b.buttonLabel ? `\t\t<a class="text-link" href="${attr(href(b.link))}" target="_blank" rel="noopener">${esc(b.buttonLabel)} ↗</a>` : '',
			'\t</div>',
			'</article>'
		].filter(Boolean).join('\n'));
	},
	'link-list'({ d }) {
		return needArray(d.links && d.links.items, 'links.items').map((l) => [
			'<article class="give-card">',
			`\t${icon(l.icon)}`,
			l.tag ? `\t<span class="tag tag-muted link-tag">${esc(l.tag)}</span>` : '',
			`\t<h3>${esc(l.title)}</h3>`,
			l.text ? `\t<p>${esc(l.text)}</p>` : '',
			l.url ? `\t<a class="text-link" href="${attr(href(l.url))}"${/^https?:/i.test(l.url) ? ' target="_blank" rel="noopener"' : ''}>${esc(l.linkLabel || 'Visit')} ${/^https?:/i.test(l.url) ? '↗' : '→'}</a>` : '',
			'</article>'
		].filter(Boolean).join('\n'));
	},
	'resource-downloads'({ d }) {
		const dl = d.downloads || {};
		return needArray(dl.items, 'downloads.items').map((r) => [
			'<article class="give-card">',
			`\t${icon(r.icon)}`,
			`\t<h3>${esc(r.title)}</h3>`,
			r.text ? `\t<p>${esc(r.text)}</p>` : '',
			r.file
				? `\t<a class="text-link" href="${attr(asset(r.file))}" target="_blank" rel="noopener">${esc(r.linkLabel || 'Download')} ↓</a>`
				: `\t<span class="tag tag-muted card-tag">${esc(dl.comingSoon || 'Coming soon')}</span>`,
			'</article>'
		].filter(Boolean).join('\n'));
	},
	'trainer-list'({ d }) {
		return needArray(d.trainers && d.trainers.people, 'trainers.people').map((p) => [
			'<article class="contact-card person-card">',
			`\t<div class="member-initials" aria-hidden="true">${esc(initials(p.name).replace(/[^A-Z]/g, '') || '•')}</div>`,
			`\t<h3>${esc(p.name)}</h3>`,
			p.focus ? `\t<p class="board-role">${esc(p.focus)}</p>` : '',
			p.text ? `\t<p>${esc(p.text)}</p>` : '',
			'</article>'
		].filter(Boolean).join('\n'));
	},
	'trainers-button'({ d }) { return [button(d.trainers && d.trainers.buttonLabel, d.trainers && d.trainers.buttonLink, 'btn btn-outline')].filter(Boolean); },

	/* ----- Get Involved ----- */
	'involved-paragraphs'({ d }) { return paragraphs(d.intro && d.intro.paragraphs, 'intro.paragraphs', true); },
	'ways-cards'({ d }) {
		return needArray(d.ways && d.ways.cards, 'ways.cards').map((c) => [
			`<article class="give-card"${c.anchor ? ` id="${attr(slug(c.anchor))}"` : ''}>`,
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
				`<div class="action-group" id="${attr(id)}">`,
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
	'inkind-list'({ d }) { return needArray(d.inkind && d.inkind.donated, 'inkind.donated').map((x) => `<li>${esc(x.item)}</li>`); },
	'inkind-image'({ d }) { return figure(d.inkind, 'story-photo', true); },
	'inkind-button'({ d }) { return [contactButton(d.inkind && d.inkind.buttonLabel, '', d.inkind && d.inkind.reason, 'btn btn-primary')].filter(Boolean); },
	'opportunity-list'({ d }) {
		const o = d.opportunities || {};
		const items = needArray(o.items, 'opportunities.items');
		if (!items.length) {
			return [[
				'<div class="message-box">',
				`\t<p>${esc(o.emptyText || 'There are no open positions right now.')}</p>`,
				contactButton(o.buttonLabel, '', o.reason, 'btn btn-primary') ? `\t${contactButton(o.buttonLabel, '', o.reason, 'btn btn-primary')}` : '',
				'</div>'
			].filter(Boolean).join('\n')];
		}
		return items.map((j) => [
			'<article class="opportunity">',
			'\t<div>',
			j.type ? `\t\t<span class="tag">${esc(j.type)}</span>` : '',
			`\t\t<h3>${esc(j.title)}</h3>`,
			j.commitment ? `\t\t<p class="event-meta"><span>${icon('calendar')}${esc(j.commitment)}</span></p>` : '',
			j.text ? `\t\t<p>${esc(j.text)}</p>` : '',
			j.howToApply ? `\t\t<p class="muted"><strong>How to apply:</strong> ${esc(j.howToApply)}</p>` : '',
			'\t</div>',
			`\t${contactButton('Ask about this role', '', o.reason, 'btn btn-outline btn-small')}`,
			'</article>'
		].filter(Boolean).join('\n'));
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
								`\t\t\t\t<a href="${attr(asset(p.image))}" data-lightbox="${attr(id)}"><img src="${attr(asset(p.image))}" alt="${attr(p.alt || p.caption || '')}" loading="lazy"></a>`,
								'\t\t\t</figure>'
							].filter(Boolean).join('\n')) : [`\t\t\t<div class="gallery-placeholder">${icon(c.icon)}</div>`]),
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
				body = gallery(list, c.icon, id).map((x) => x.replace('<div class="gallery">', '<div class="gallery photo-rotator" data-rotator>'));
			}
			return [
				`<div class="action-group photo-category${stages.length ? ' has-story' : ''}" id="${attr(id)}">`,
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
			`<section class="section${i % 2 ? '' : ' bg-cream'}"${g.anchor ? ` id="${attr(slug(g.anchor))}"` : ''}>`,
			'\t<div class="wrap">',
			'\t\t<div class="section-head center">',
			g.label ? `\t\t\t<span class="label">${esc(g.label)}</span>` : '',
			g.heading ? `\t\t\t<h2>${esc(g.heading)}</h2>` : '',
			g.intro ? `\t\t\t<p>${esc(g.intro)}</p>` : '',
			'\t\t</div>',
			'\t\t<div class="partner-cards">',
			...needArray(g.partners || [], `${g.label || 'group'}: partners`).map((p) => indentAll([
				'<article class="contact-card partner-card">',
				p.logo
					? `\t<div class="partner-logo"><img src="${attr(asset(p.logo))}" alt="${attr(p.logoAlt || p.name)}" loading="lazy"></div>`
					: `\t<div class="member-initials partner-logo" aria-hidden="true">${esc(initials(String(p.name || '').replace(/^the\s+/i, '')).replace(/[^A-Z]/g, '').slice(0, 2) || '•')}</div>`,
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
	}
};

/* ------------------------------------------------------------------ */
/* Engine                                                              */
/* ------------------------------------------------------------------ */

const SLOT_RE = /<!--cms:([A-Za-z_]\w*(?:\.[A-Za-z_]\w*|\[\d+\])*)(?:\|(\w+))?-->([\s\S]*?)<!--\/cms-->/g;
const BLOCK_RE = /^([ \t]*)<!--cms-block:([\w-]+)-->[\s\S]*?<!--\/cms-block:\2-->/gm;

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
		try { chunks = BLOCKS[name]({ d, all, page }); }
		catch (e) { throw new Error(`${page}: block "${name}" failed — ${e.message}`); }
		if (chunks === null) { warnings.push(`${page}: block "${name}" skipped (content missing), left as-is`); return match; }
		const body = chunks.length ? '\n' + chunks.map((c) => indentAll(c, indent)).join('\n') + '\n' + indent : '\n' + indent;
		return `${indent}<!--cms-block:${name}-->${body}<!--/cms-block:${name}-->`;
	});
	cfg.blocks.forEach((name) => {
		if (!seen.has(name)) throw new Error(`${page}: expected marker <!--cms-block:${name}--> not found in the HTML`);
	});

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
		return `<!--cms:${p}${filter ? '|' + filter : ''}-->${esc(text)}<!--/cms-->`;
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
