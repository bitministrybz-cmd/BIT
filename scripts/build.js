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
		blocks: [...COMMON, 'home-hero-buttons', 'home-hero-image', 'provide-cards', 'home-story-image', 'home-story-link',
			'help-list', 'give-cards', 'home-cta-button'],
		hide: [['question', '#question-section'], ['quote', '#quote-section'], ['give', '#give-section']]
	},
	'about.html': {
		data: 'about',
		blocks: [...COMMON, 'story-paragraphs', 'about-story-image', 'provide-list', 'about-vision-button', 'board-members'],
		hide: [['belief', '#belief-section'], ['vision', '#vision-section'], ['board', '#board-section']]
	},
	'give.html': {
		data: 'give',
		blocks: [...COMMON, 'bank-details', 'online-steps', 'online-designation', 'pledge-contacts', 'impact-list', 'give-vision-image'],
		hide: [['impact', '#impact-section'], ['vision', '#vision-section']]
	},
	'contact.html': {
		data: 'contact',
		blocks: [...COMMON, 'contact-cards', 'map-embed', 'contact-help-button'],
		hide: [['map', '#map-section']]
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

const siteDomain = () => { try { return fs.readFileSync(path.join(ROOT, 'CNAME'), 'utf8').trim(); } catch (e) { return ''; } };

const needArray = (value, label) => {
	if (!Array.isArray(value)) throw new Error(`"${label}" must be a list in the content file`);
	return value;
};

/* ------------------------------------------------------------------ */
/* Markup builders                                                     */
/* ------------------------------------------------------------------ */

// Line icons live in assets/images/icons/<name>.svg. Editors pick the name from a drop-down.
const ICONS = ['house', 'heart', 'tools', 'people', 'sprout', 'bed', 'bank', 'globe', 'handshake', 'phone', 'mail', 'pin', 'calendar'];
const icon = (name) => `<img class="icon" src="assets/images/icons/${ICONS.includes(name) ? name : 'heart'}.svg" alt="" width="44" height="44">`;

// A button-style link. Returns '' when the label or link is empty, so the CMS can hide a button by clearing it.
const button = (label, href, cls, suffix = '') => (label && href)
	? `<a class="${cls}" href="${attr(href)}">${esc(label)}${suffix}</a>` : '';

// <figure> with photo + optional caption, from an object with image / imageAlt / imageCaption keys.
const figure = (o, cls, lazy) => {
	if (!o || !o.image) return [];
	return [[
		`<figure class="${cls}">`,
		`\t<img src="${attr(o.image)}" alt="${attr(o.imageAlt || '')}"${lazy ? ' loading="lazy"' : ''}>`,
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
			out.push(`<link rel="canonical" href="https://${domain}/${page === 'index.html' ? '' : page}">`);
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
	'home-hero-image'({ d }) { return figure(d.hero, 'hero-photo', false); },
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
			c.link ? `\t<a class="text-link" href="${attr(c.link)}">${esc(c.linkLabel || 'Learn more')} →</a>` : '',
			'</article>'
		].filter(Boolean).join('\n'));
	},
	'home-cta-button'({ d }) { return [button(d.cta && d.cta.buttonLabel, d.cta && d.cta.buttonLink, 'btn btn-primary')].filter(Boolean); },

	/* ----- Our Story ----- */
	'story-paragraphs'({ d }) {
		return needArray(d.story && d.story.paragraphs, 'story.paragraphs')
			.map((p, i) => `<p${i === 0 ? ' class="lead"' : ''}>${esc(p.text)}</p>`);
	},
	'about-story-image'({ d }) { return figure(d.story, 'story-photo', true); },
	'provide-list'({ d }) {
		return needArray(d.mission && d.mission.provide, 'mission.provide').map((p) => `<li>${esc(p.item)}</li>`);
	},
	'about-vision-button'({ d }) { return [button(d.vision && d.vision.buttonLabel, d.vision && d.vision.buttonLink, 'btn btn-primary')].filter(Boolean); },
	'board-members'({ d }) {
		return needArray(d.board && d.board.members, 'board.members').map((m) => [
			'<article class="member">',
			m.photo
				? `\t<img src="${attr(m.photo)}" alt="${attr(m.name)}" width="320" height="320" loading="lazy">`
				: `\t<div class="member-initials" aria-hidden="true">${esc(initials(m.name))}</div>`,
			`\t<h3>${esc(m.name)}</h3>`,
			`\t<p>${esc(m.role)}</p>`,
			'</article>'
		].join('\n'));
	},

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
	'contact-help-button'({ d }) { return [button(d.help && d.help.buttonLabel, d.help && d.help.buttonLink, 'btn btn-primary')].filter(Boolean); }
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
			.map((p) => `\t<url><loc>https://${domain}/${p === 'index.html' ? '' : p}</loc></url>`);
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
