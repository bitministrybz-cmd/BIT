/* Shared header, footer, Contact modal and Donate modal for believeinthem.org.
   Injects into any page that has <div id="site-header"></div>,
   <div id="site-footer"></div> and <div id="site-modal"></div>.

   DATA SOURCE: assets/content/site.json, baked into every page by scripts/build.js as
   <script type="application/json" id="site-data">. Nothing is fetched. If the block is
   missing (e.g. a page was not built yet) the DEFAULTS below are used so the page never breaks.

   Any element on a page with data-open="contact" or data-open="give" opens that pop-up.
   Any button with data-copy="text" copies that text to the clipboard. */

const DEFAULTS = {
	siteName: 'Believe in Them',
	logoEyebrow: '',
	logoSubline: '',
	logo: '/assets/images/logos/logo-mark.svg',
	nav: [{ label: 'Home', href: '/' }],
	navButton: { label: '', href: '' },
	contact: { intro: '', person: '', phone: '', email: '', address: '', reasons: [{ reason: 'General question' }], successHeading: 'Your message was sent', successMessage: 'Thank you. We will be in touch shortly.', sendingLabel: 'Sending…', errorText: 'Something went wrong. Please try again, or email us directly.', formsubmitAlias: '' },
	donate: { heading: 'Make a Donation', intro: '', bankName: '', bankAccountName: '', bankAccountNumber: '', onlineHeading: '', onlineText: '', onlineDesignation: '', onlineUrl: '', onlineButton: '', thanks: '' },
	footer: { blurb: '', copyright: '', credit: '', legal: [], social: [] }
};

function readSiteData() {
	try {
		const el = document.getElementById('site-data');
		const d = el ? JSON.parse(el.textContent) : {};
		return {
			...DEFAULTS, ...d,
			navButton: { ...DEFAULTS.navButton, ...(d.navButton || {}) },
			contact: { ...DEFAULTS.contact, ...(d.contact || {}) },
			donate: { ...DEFAULTS.donate, ...(d.donate || {}) },
			footer: { ...DEFAULTS.footer, ...(d.footer || {}) }
		};
	} catch (e) {
		console.warn('site-data could not be read; using defaults', e);
		return DEFAULTS;
	}
}

const SITE = readSiteData();

/* Content from the CMS is plain text, never HTML, so everything is escaped. */
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (s) => esc(s).replace(/"/g, '&quot;');
const tel = (p) => String(p || '').replace(/[^\d+]/g, '');

/* CLEAN URLS: pages live in folders (about/index.html is served at /about/). Links and photo
   paths in the CMS are written from the site root ("/give/#bank", "/assets/x.jpg"); here they are
   turned into full addresses based on where this script was loaded from, so the site works both
   at believeinthem.org and in a sub-folder such as bitministrybz-cmd.github.io/BIT/.
   Older-style values still work: "give.html#bank" -> "/donate/#bank", "assets/x.jpg" -> "/assets/x.jpg". */
const SITE_ROOT = (() => {
	const s = document.querySelector('script[src*="assets/js/main.js"]');
	return s ? s.src.replace(/assets\/js\/main\.js.*$/, '') : location.origin + '/';
})();
const ROOT_PATH = new URL(SITE_ROOT).pathname; // "/" on the real domain, "/BIT/" on github.io
const fromRoot = (v) => (/^\/(?!\/)/.test(v) ? SITE_ROOT + v.slice(1) : v);
const OLD_PAGES = { 'index.html': '/', 'about-us.html': '/about/', 'about.html': '/about/#our-story', 'give.html': '/donate/' };
function cleanHref(h) {
	const v = String(h || '').trim();
	const m = v.match(/^\/?([a-z0-9-]+\.html)(#.*)?$/i);
	if (!m) return fromRoot(v);
	const file = m[1].toLowerCase();
	return fromRoot((OLD_PAGES[file] || '/' + file.replace(/\.html$/, '') + '/') + (m[2] || ''));
}
const asset = (p) => { const v = String(p || '').trim(); return fromRoot(/^assets\//.test(v) ? '/' + v : v); };
/* The logo icon is optional (Site Settings > Logo Icon can be left empty): render nothing rather than
   a broken image. siteName / eyebrow / subline still show normally either way. */
const logoImg = (w, h) => (SITE.logo ? `<img src="${attr(asset(SITE.logo))}" alt="" width="${w}" height="${h}">` : '');

/* Which menu link is the current page? "/about/", "/about" and "/about/index.html" all count as "/about/"
   (measured from the site root, so "/BIT/about/" on github.io is "/about/" too). */
function normalPath(p) {
	let v = new URL(String(p || '/'), location.href).pathname.replace(/index\.html$/, '');
	if (v.startsWith(ROOT_PATH)) v = '/' + v.slice(ROOT_PATH.length);
	if (!v.endsWith('/')) v += '/';
	return v;
}
function currentPage() { return normalPath(location.pathname); }

/* ---------- Shared markup ---------- */
function buildHeader() {
	const here = currentPage();
	const page = (href) => normalPath(cleanHref(href));
	const isHere = (href) => page(href) === here && !String(href).includes('#');
	const links = (SITE.nav || []).map((n, i) => {
		const kids = (n.children || []).filter((c) => c && c.label && c.href);
		const current = page(n.href) === here || kids.some((c) => page(c.href) === here);
		const top = `<a href="${attr(cleanHref(n.href))}"${current ? ' aria-current="page"' : ''}>${esc(n.label)}</a>`;
		if (!kids.length) return `<li>${top}</li>`;
		const sub = kids.map((c) => `<li><a href="${attr(cleanHref(c.href))}"${isHere(c.href) ? ' aria-current="page"' : ''}>${esc(c.label)}</a></li>`).join('');
		return `<li class="has-sub">${top}<button type="button" class="sub-toggle" aria-expanded="false" aria-controls="sub-menu-${i}"><span class="sr-only">Show the ${esc(n.label)} pages</span></button><ul class="sub-menu" id="sub-menu-${i}">${sub}</ul></li>`;
	}).join('');
	const cta = SITE.navButton.label && SITE.navButton.href
		? `<li class="nav-cta"><a class="btn btn-primary btn-small" href="${attr(cleanHref(SITE.navButton.href))}">${esc(SITE.navButton.label)}</a></li>` : '';
	return `
	<a class="skip-link" href="#main">Skip to content</a>
	<header class="site-header">
		<nav class="site-nav" aria-label="Main">
			<a href="${attr(SITE_ROOT)}" class="brand">
				${logoImg(52, 50)}
				<span class="brand-text">
					${SITE.logoEyebrow ? `<span class="brand-eyebrow">${esc(SITE.logoEyebrow)}</span>` : ''}
					<span class="brand-name">${esc(SITE.siteName)}</span>
					${SITE.logoSubline ? `<span class="brand-sub">${esc(SITE.logoSubline)}</span>` : ''}
				</span>
			</a>
			<button type="button" class="nav-toggle" id="nav-toggle" aria-expanded="false" aria-controls="nav-menu">
				<span class="nav-toggle-bars" aria-hidden="true"></span><span class="sr-only">Menu</span>
			</button>
			<ul class="nav-menu" id="nav-menu">${links}${cta}</ul>
		</nav>
	</header>`;
}

function buildFooter() {
	const f = SITE.footer, c = SITE.contact;
	const social = (f.social || []).map((s) =>
		`<a href="${attr(s.url)}" target="_blank" rel="noopener">${s.icon ? `<img src="${attr(asset(s.icon))}" alt="${attr(s.label)}">` : esc(s.label)}</a>`).join('');
	const links = (SITE.nav || []).map((n) => `<li><a href="${attr(cleanHref(n.href))}">${esc(n.label)}</a></li>`).join('');
	const legal = (f.legal || []).filter((l) => l && l.label && l.href)
		.map((l) => `<a href="${attr(cleanHref(l.href))}">${esc(l.label)}</a>`).join('');
	return `
	<footer class="site-footer">
		<div class="footer-grid">
			<div class="footer-brand">
				${logoImg(56, 54)}
				<p class="footer-name">${esc(SITE.siteName)}</p>
				<p>${esc(f.blurb)}</p>
			</div>
			<div>
				<h2 class="footer-heading">Explore</h2>
				<ul class="footer-links">${links}</ul>
			</div>
			<div>
				<h2 class="footer-heading">Contact</h2>
				${c.person ? `<p>${esc(c.person)}</p>` : ''}
				${c.phone ? `<p><a href="tel:${attr(tel(c.phone))}">${esc(c.phone)}</a></p>` : ''}
				${c.email ? `<p><a href="mailto:${attr(c.email)}">${esc(c.email)}</a></p>` : ''}
				${c.address ? `<p>${esc(c.address)}</p>` : ''}
			</div>
			<div class="footer-actions">
				<h2 class="footer-heading">Get involved</h2>
				<button type="button" class="btn btn-primary" data-open="give" aria-haspopup="dialog">${esc(SITE.donate.heading)}</button>
				<button type="button" class="btn btn-ghost" data-open="contact" aria-haspopup="dialog">Contact Us</button>
			</div>
		</div>
		<div class="footer-bottom">
			<span>${esc(f.copyright)}</span>
			${social ? `<span class="footer-social">${social}</span>` : ''}
			${legal ? `<span class="footer-legal">${legal}</span>` : ''}
			${f.credit ? `<span>${esc(f.credit)}</span>` : ''}
		</div>
	</footer>`;
}

function buildContactModal() {
	const c = SITE.contact;
	const reasons = (c.reasons || []).map((r) => `<option value="${attr(r.reason)}">${esc(r.reason)}</option>`).join('');
	return `
	<div class="modal-overlay" id="contact-overlay">
		<div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="contact-modal-title">
			<button type="button" class="modal-close" aria-label="Close">&times;</button>
			<div class="modal-body">
				<div id="modal-initial-view">
					<h2 id="contact-modal-title">Contact Us</h2>
					<p>${esc(c.intro)}</p>
					<form id="contact-form">
						<div class="form-field"><label for="contact-name">Name</label><input type="text" id="contact-name" name="from_name" autocomplete="name" required></div>
						<div class="form-field"><label for="contact-email">Email</label><input type="email" id="contact-email" name="reply_to" autocomplete="email" required></div>
						<div class="form-field"><label for="contact-phone">Phone (optional)</label><input type="tel" id="contact-phone" name="phone_number" autocomplete="tel"></div>
						<div class="form-field"><label for="contact-reason">Reason for contact</label>
							<select id="contact-reason" name="contact_reason" required><option value="" disabled selected>Select an option…</option>${reasons}</select></div>
						<div class="form-field"><label for="contact-message">Message</label><textarea id="contact-message" name="message" rows="4" required></textarea></div>
						<!-- Honeypot: real people never see/fill this; bots do. -->
						<input type="text" name="website" class="hp-field" tabindex="-1" autocomplete="off" aria-hidden="true">
						<button type="submit" class="btn btn-primary modal-submit">Send Message</button>
						<p class="form-status" role="status" aria-live="polite"></p>
					</form>
					<div class="modal-contact-info">
						${c.phone ? `<p><strong>Phone:</strong> <a href="tel:${attr(tel(c.phone))}">${esc(c.phone)}</a></p>` : ''}
						${c.email ? `<p><strong>Email:</strong> <a href="mailto:${attr(c.email)}">${esc(c.email)}</a></p>` : ''}
					</div>
				</div>
				<div class="success-message" hidden>
					<div class="success-check" aria-hidden="true"></div>
					<h2 tabindex="-1">${esc(c.successHeading)}</h2>
					<p>${esc(c.successMessage)}</p>
					<button type="button" class="btn btn-primary success-close">Close</button>
				</div>
			</div>
		</div>
	</div>`;
}

function buildGiveModal() {
	const d = SITE.donate, c = SITE.contact;
	return `
	<div class="modal-overlay" id="give-modal-overlay">
		<div class="modal-card donation-card" role="dialog" aria-modal="true" aria-labelledby="give-modal-title">
			<button type="button" class="modal-close" aria-label="Close">&times;</button>
			<h2 id="give-modal-title">${esc(d.heading)}</h2>
			<p class="donation-intro">${esc(d.intro)}</p>
			${d.bankAccountNumber ? `
			<p class="donation-method-label">Bank transfer in Belize</p>
			<dl class="bank-card">
				<div><dt>Bank</dt><dd>${esc(d.bankName)}</dd></div>
				<div><dt>Account name</dt><dd>${esc(d.bankAccountName)}</dd></div>
				<div><dt>Account number</dt><dd><span class="acct">${esc(d.bankAccountNumber)}</span> <button type="button" class="copy-btn" data-copy="${attr(d.bankAccountNumber)}">Copy</button></dd></div>
			</dl>` : ''}
			${d.onlineUrl ? `
			<p class="donation-method-label">${esc(d.onlineHeading)}</p>
			<p>${esc(d.onlineText)}</p>
			${d.onlineDesignation ? `<p class="designation"><span>Designation</span><strong>${esc(d.onlineDesignation)}</strong></p>` : ''}
			<a class="btn btn-primary" href="${attr(d.onlineUrl)}" target="_blank" rel="noopener">${esc(d.onlineButton || 'Give online')} ↗</a>` : ''}
			<div class="donation-contact-footer">
				<p>${esc(d.thanks)}</p>
				${c.person ? `<p><strong>${esc(c.person)}</strong></p>` : ''}
				${c.phone ? `<p><a href="tel:${attr(tel(c.phone))}">${esc(c.phone)}</a></p>` : ''}
				${c.email ? `<p><a href="mailto:${attr(c.email)}">${esc(c.email)}</a></p>` : ''}
			</div>
		</div>
	</div>`;
}

/* ---------- Inject shared markup ---------- */
document.addEventListener('DOMContentLoaded', () => {
	const headerSlot = document.getElementById('site-header');
	const footerSlot = document.getElementById('site-footer');
	const modalSlot = document.getElementById('site-modal');

	if (headerSlot) { headerSlot.innerHTML = buildHeader(); initNavToggle(); }
	if (footerSlot) footerSlot.innerHTML = buildFooter();
	if (modalSlot) {
		modalSlot.innerHTML = buildContactModal() + buildGiveModal();
		initContactModal();
		initGiveModal();
	}
	initCopyButtons();
	initLightbox();
	initVideos();
	initPhotoRotators();
	initReveal();
	initStoryCrossfades();
	initHeroFilm();
	initBoardBios();
	initEventBadges();
	initApplication();
});

function initNavToggle() {
	const btn = document.getElementById('nav-toggle');
	const menu = document.getElementById('nav-menu');
	if (!btn || !menu) return;
	btn.addEventListener('click', () => {
		const open = menu.classList.toggle('is-open');
		btn.setAttribute('aria-expanded', String(open));
	});
	initSubMenus(menu);
}

/* Drop-down menus: the arrow button opens/closes one (mouse hover also opens it on desktop).
   Escape or a click elsewhere closes them. */
function initSubMenus(menu) {
	const items = Array.from(menu.querySelectorAll('.has-sub'));
	if (!items.length) return;
	const setOpen = (li, open) => {
		li.classList.toggle('is-open', open);
		li.querySelector('.sub-toggle').setAttribute('aria-expanded', String(open));
	};
	items.forEach((li) => {
		li.addEventListener('focusout', (e) => { if (!li.contains(e.relatedTarget)) li.classList.remove('force-closed'); });
		li.addEventListener('mouseenter', () => li.classList.remove('force-closed'));
		li.querySelector('.sub-toggle').addEventListener('click', () => {
			li.classList.remove('force-closed');
			const open = !li.classList.contains('is-open');
			items.forEach((other) => { if (other !== li) setOpen(other, false); });
			setOpen(li, open);
		});
	});
	document.addEventListener('click', (e) => {
		items.forEach((li) => { if (!li.contains(e.target)) setOpen(li, false); });
	});
	document.addEventListener('keydown', (e) => {
		if (e.key !== 'Escape') return;
		const openLi = items.find((li) => li.classList.contains('is-open') || li.contains(document.activeElement));
		items.forEach((li) => setOpen(li, false));
		if (openLi && openLi.contains(document.activeElement)) {
			// Keep focus on the arrow, but hide the menu that focus would otherwise keep open.
			openLi.classList.add('force-closed');
			openLi.querySelector('.sub-toggle').focus();
		}
	});
	// Close the mobile menu after choosing a section link on the same page (e.g. /entrepreneurship/#woodworking).
	menu.addEventListener('click', (e) => {
		const a = e.target.closest('a[href*="#"]');
		if (!a || window.innerWidth > 1080) return;
		menu.classList.remove('is-open');
		const t = document.getElementById('nav-toggle');
		if (t) t.setAttribute('aria-expanded', 'false');
	});
}

function initCopyButtons() {
	document.addEventListener('click', (e) => {
		const btn = e.target.closest('[data-copy]');
		if (!btn) return;
		const original = btn.dataset.label || (btn.dataset.label = btn.textContent);
		const done = (ok) => {
			btn.textContent = ok ? 'Copied' : 'Copy failed';
			setTimeout(() => { btn.textContent = original; }, 1800);
		};
		if (navigator.clipboard) navigator.clipboard.writeText(btn.dataset.copy).then(() => done(true), () => done(false));
		else done(false);
	});
}

/* Generic accessible modal: open/close, Escape, click-outside, focus trap, focus restore.
   Opened by every element with data-open="<name>". */
function makeModal({ name, overlay, card, closeBtn, focusFirst, onOpen }) {
	if (!overlay) return null;
	let lastFocused = null;
	function onKeydown(e) {
		if (e.key === 'Escape') { close(); return; }
		if (e.key !== 'Tab') return;
		const focusable = Array.from(card.querySelectorAll('a[href], input, textarea, select, button'))
			.filter((el) => el.tabIndex !== -1 && !el.disabled && el.offsetParent !== null);
		if (!focusable.length) return;
		const first = focusable[0], last = focusable[focusable.length - 1];
		if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
		else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
	}
	function open(trigger) {
		lastFocused = document.activeElement;
		if (onOpen) onOpen(trigger);
		overlay.classList.add('is-visible');
		void overlay.offsetHeight; // force reflow so the CSS transition runs
		overlay.classList.add('is-open');
		document.body.classList.add('modal-open');
		document.addEventListener('keydown', onKeydown);
		const f = typeof focusFirst === 'function' ? focusFirst() : focusFirst;
		if (f) f.focus();
	}
	function close() {
		overlay.classList.remove('is-open');
		document.body.classList.remove('modal-open');
		document.removeEventListener('keydown', onKeydown);
		setTimeout(() => overlay.classList.remove('is-visible'), 250);
		if (lastFocused) lastFocused.focus();
	}
	document.addEventListener('click', (e) => {
		const trigger = e.target.closest(`[data-open="${name}"]`);
		if (trigger) { e.preventDefault(); open(trigger); }
	});
	if (closeBtn) closeBtn.addEventListener('click', close);
	overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
	return { open, close };
}

function initContactModal() {
	const overlay = document.getElementById('contact-overlay');
	const form = document.getElementById('contact-form');
	const success = overlay.querySelector('.success-message');
	const initialView = document.getElementById('modal-initial-view');
	const submitBtn = form.querySelector('.modal-submit');
	const statusEl = form.querySelector('.form-status');
	makeModal({
		name: 'contact',
		overlay,
		card: overlay.querySelector('.modal-card'),
		closeBtn: overlay.querySelector('.modal-close'),
		focusFirst: () => document.getElementById('contact-name'),
		// Reset to the form view every time it opens.
		onOpen: (trigger) => {
			initialView.hidden = false; success.hidden = true;
			// A button with data-reason="..." picks that reason in the drop-down (if it is one of the choices).
			const reason = trigger && trigger.dataset ? trigger.dataset.reason : '';
			const select = document.getElementById('contact-reason');
			if (reason && select && Array.from(select.options).some((o) => o.value === reason)) select.value = reason;
			submitBtn.disabled = false; submitBtn.textContent = 'Send Message';
			statusEl.textContent = ''; statusEl.classList.remove('is-error');
		}
	});

	overlay.querySelector('.success-close').addEventListener('click', () => overlay.querySelector('.modal-close').click());
	form.addEventListener('submit', (e) => {
		e.preventDefault();
		if (!form.reportValidity()) return;
		if (form.website.value) return; // honeypot filled -> silently drop
		const done = () => {
			form.reset(); initialView.hidden = true; success.hidden = false;
			success.querySelector('h2').focus();
		};
		const fail = (err) => {
			submitBtn.disabled = false; submitBtn.textContent = 'Send Message';
			statusEl.textContent = SITE.contact.errorText;
			statusEl.classList.add('is-error');
			console.error('Contact form error:', err);
		};
		submitBtn.disabled = true; submitBtn.textContent = SITE.contact.sendingLabel;
		statusEl.textContent = ''; statusEl.classList.remove('is-error');
		sendByEmail({
			_subject: `Website message: ${form.contact_reason.value} (${form.from_name.value})`,
			_replyto: form.reply_to.value,
			Name: form.from_name.value,
			Email: form.reply_to.value,
			Phone: form.phone_number.value,
			'Reason for contact': form.contact_reason.value,
			Message: form.message.value
		}, 'contact', {
			title: 'New message from the website',
			subtitle: `${form.from_name.value} wrote to Believe in Them about: ${form.contact_reason.value}.`,
			replyTo: form.reply_to.value,
			sections: [{ title: 'Message', rows: [['Name', form.from_name.value], ['Email', form.reply_to.value], ['Phone', form.phone_number.value], ['Reason for contact', form.contact_reason.value], ['Message', form.message.value]] }]
		}).then(done).catch(fail);
	});
}

/* Sends a form through FormSubmit to the FormSubmit Alias in Site Settings > Contact Information if one
   is filled in (hides the address from bots), otherwise to the Email there. Same free service:
   (formsubmit.co): free, no account, no keys. The very first time, FormSubmit emails that
   address an "Activate Form" link; once it is clicked, every message arrives in the inbox.
   `fields` = { 'Question': 'answer', ... } in the order they should appear in the email. */
function sendByEmail(fields, kind, doc) {
	const ej = SITE.emailjs || {};
	const template = kind === 'apply' ? ej.applyTemplateId : ej.contactTemplateId;
	if (ej.serviceId && ej.publicKey && template) return sendByEmailJs(fields, ej, template, doc);
	return sendByFormSubmit(fields);
}

/* EmailJS (free plan, one REST call, no SDK). The email template shows {{subject}}, {{from_name}},
   {{reply_to}} and {{message}} (every answer, one per line). */
/* The email people receive: a branded, bordered HTML page (inline styles only, so every email app
   shows it). doc = { title, subtitle, replyTo, sections: [{ title, rows: [[label, value], ...] }] }. */
function buildEmailHtml(doc) {
	const E = (t) => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\n/g, '<br>');
	const FONT = "font-family:Georgia,'Times New Roman',serif", SANS = 'font-family:Arial,Helvetica,sans-serif';
	const origin = 'https://believeinthem.org';
	const val = (v) => {
		if (!v) return '<span style="color:#9aa3a6">&mdash;</span>';
		if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return `<a href="mailto:${E(v)}" style="color:#a85a34">${E(v)}</a>`;
		if (!/^\d{4}-\d{2}-\d{2}$/.test(v) && /^\+?[\d\s().-]{7,}$/.test(v)) return `<a href="tel:${E(v.replace(/[^\d+]/g, ''))}" style="color:#a85a34">${E(v)}</a>`;
		return E(v);
	};
	const sections = (doc.sections || []).map((s) => `
		<tr><td style="padding:22px 24px 8px"><div style="${SANS};font-size:12px;letter-spacing:1.5px;text-transform:uppercase;font-weight:bold;color:#a85a34;border-bottom:2px solid #a85a34;padding-bottom:6px">${E(s.title)}</div></td></tr>
		<tr><td style="padding:0 24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${s.rows.map((r, i) => `
			<tr style="background:${i % 2 ? '#fbf8f2' : '#ffffff'}"><td width="30%" valign="top" style="${SANS};font-size:13px;color:#5a666b;padding:9px 12px;border:1px solid #e2d9c8">${E(r[0])}</td><td valign="top" style="${SANS};font-size:14px;color:#1f2a30;padding:9px 12px;border:1px solid #e2d9c8">${val(r[1])}</td></tr>`).join('')}
		</table></td></tr>`).join('');
	return `<div style="background:#f6f1e8;padding:14px 6px">
	<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:1000px;margin:0 auto;background:#ffffff;border:1px solid #d8cdb8;border-radius:10px;border-collapse:separate;overflow:hidden">
		<tr><td style="background:#333f46;padding:20px 24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
			<td width="58" valign="middle"><img src="${origin}/assets/images/logos/logo-letterhead.jpg" width="48" height="46" alt="" style="display:block;border-radius:4px;background:#fff"></td>
			<td valign="middle" style="${FONT};color:#ffffff;font-size:22px">Believe in Them<div style="${SANS};font-size:11px;letter-spacing:1.5px;text-transform:uppercase;color:#e6c8b0;margin-top:3px">Half Way House &middot; Louisville, Corozal District, Belize</div></td>
		</tr></table></td></tr>
		<tr><td style="background:#a85a34;height:4px;font-size:0;line-height:0">&nbsp;</td></tr>
		<tr><td style="padding:26px 24px 6px"><div style="${FONT};font-size:24px;color:#1f2a30">${E(doc.title)}</div>${doc.subtitle ? `<div style="${SANS};font-size:14px;color:#5a666b;margin-top:6px;line-height:1.5">${E(doc.subtitle)}</div>` : ''}<div style="${SANS};font-size:12px;color:#7b868a;margin-top:10px;background:#fbf8f2;border:1px dashed #d8cdb8;padding:8px 12px;border-radius:6px">To print or save as a PDF: click the printer icon at the top right of this email in Gmail, then choose <b>Save as PDF</b> as the printer.</div></td></tr>
		${sections}
		<tr><td style="padding:26px 24px 24px"><div style="${SANS};font-size:12px;color:#7b868a;border-top:1px solid #e2d9c8;padding-top:14px;line-height:1.6">${doc.replyTo ? `Press <b>Reply</b> to answer ${E(doc.replyTo)} directly.<br>` : ''}Sent from the form at believeinthem.org. </div></td></tr>
	</table></div>`;
}

function sendByEmailJs(fields, ej, template, doc) {
	const lines = [];
	let name = '';
	Object.keys(fields).forEach((k) => {
		if (k.charAt(0) === '_') return;
		const v = String(fields[k]);
		if (/^─+$/.test(v)) { lines.push('', k); return; }
		lines.push(k + ': ' + v);
		if (!name && /^(full )?name$/i.test(k)) name = v;
	});
	return fetch('https://api.emailjs.com/api/v1.0/email/send', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			service_id: ej.serviceId, template_id: template, user_id: ej.publicKey,
			template_params: { subject: fields._subject || 'Website message', from_name: name, reply_to: fields._replyto || '', message: lines.join('\n').trim(), message_html: doc ? buildEmailHtml(doc) : '' }
		})
	}).then((r) => r.text().then((t) => { if (!r.ok) throw new Error(`EmailJS answered ${r.status}: ${t}`); return t; }));
}

function sendByFormSubmit(fields) {
	const to = (SITE.contact.formsubmitAlias || SITE.contact.email || '').trim();
	if (!to) return Promise.reject(new Error('No contact email address in Site Settings'));
	return fetch(`https://formsubmit.co/ajax/${encodeURIComponent(to)}`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
		body: JSON.stringify({ _template: 'table', _captcha: 'false', ...fields })
	}).then((r) => r.json().catch(() => ({})).then((j) => {
		if (!r.ok || String(j.success) !== 'true') throw new Error(j.message || `FormSubmit answered ${r.status}`);
		return j;
	}));
}

function initGiveModal() {
	const overlay = document.getElementById('give-modal-overlay');
	const closeBtn = overlay.querySelector('.modal-close');
	makeModal({
		name: 'give',
		overlay,
		card: overlay.querySelector('.modal-card'),
		closeBtn,
		focusFirst: closeBtn
	});
}

/* Photo viewer: any link with data-lightbox="group" opens its photo large, with
   previous/next through the photos of the same group. Without JavaScript the link
   simply opens the photo. */
function initLightbox() {
	if (!document.querySelector('a[data-lightbox]')) return;
	const box = document.createElement('div');
	box.className = 'lightbox';
	box.setAttribute('role', 'dialog');
	box.setAttribute('aria-modal', 'true');
	box.setAttribute('aria-label', 'Photo viewer');
	box.innerHTML = '<div class="lightbox-top"><p class="lightbox-count" aria-live="polite"></p>'
		+ '<button type="button" class="lightbox-close" aria-label="Close">&times;</button></div>'
		+ '<div class="lightbox-stage"><button type="button" class="lightbox-prev" aria-label="Previous photo">&#8249;</button>'
		+ '<figure class="lightbox-figure"><img alt=""><figcaption class="lightbox-caption"></figcaption></figure>'
		+ '<button type="button" class="lightbox-next" aria-label="Next photo">&#8250;</button></div>'
		+ '<div class="lightbox-thumbs" role="list"></div>';
	document.body.appendChild(box);
	const img = box.querySelector('img'), cap = box.querySelector('.lightbox-caption'), count = box.querySelector('.lightbox-count');
	const thumbs = box.querySelector('.lightbox-thumbs');
	const prev = box.querySelector('.lightbox-prev'), next = box.querySelector('.lightbox-next'), closeBtn = box.querySelector('.lightbox-close');
	let group = [], index = 0, lastFocused = null;
	const show = (i) => {
		index = (i + group.length) % group.length;
		const a = group[index];
		img.classList.remove('is-in'); void img.offsetWidth; img.classList.add('is-in');
		img.src = a.getAttribute('href');
		img.alt = (a.querySelector('img') || {}).alt || '';
		cap.textContent = a.dataset.caption || '';
		count.textContent = group.length > 1 ? `${index + 1} / ${group.length}` : '';
		prev.hidden = next.hidden = group.length < 2;
		thumbs.querySelectorAll('button').forEach((b, k) => {
			b.classList.toggle('is-current', k === index);
			b.setAttribute('aria-current', k === index ? 'true' : 'false');
			if (k === index) b.scrollIntoView({ block: 'nearest', inline: 'center' });
		});
	};
	const open = (list, start, opener) => {
		group = list;
		lastFocused = opener;
		thumbs.innerHTML = '';
		thumbs.hidden = group.length < 2;
		group.forEach((a, k) => {
			const t = document.createElement('button');
			t.type = 'button';
			t.setAttribute('role', 'listitem');
			t.setAttribute('aria-label', `Photo ${k + 1}: ${a.dataset.caption || ''}`);
			const ti = document.createElement('img');
			ti.src = a.getAttribute('href'); ti.alt = ''; ti.loading = 'lazy';
			t.appendChild(ti);
			t.addEventListener('click', () => show(k));
			thumbs.appendChild(t);
		});
		box.classList.add('is-open');
		document.body.classList.add('modal-open');
		show(start);
		closeBtn.focus();
	};
	const groupOf = (name) => {
		const seen = new Set();
		return Array.from(document.querySelectorAll(`a[data-lightbox="${CSS.escape(name)}"]`))
			.filter((a) => { const h = a.getAttribute('href'); if (seen.has(h)) return false; seen.add(h); return true; });
	};
	const close = () => {
		box.classList.remove('is-open');
		document.body.classList.remove('modal-open');
		img.removeAttribute('src');
		if (lastFocused) lastFocused.focus();
	};
	document.addEventListener('click', (e) => {
		const opener = e.target.closest('[data-gallery-open]');
		if (opener) {
			const list = groupOf(opener.dataset.galleryOpen);
			if (list.length) open(list, 0, opener);
			return;
		}
		const a = e.target.closest('a[data-lightbox]');
		if (!a || box.contains(a)) return;
		e.preventDefault();
		const list = groupOf(a.dataset.lightbox);
		open(list, Math.max(0, list.findIndex((x) => x.getAttribute('href') === a.getAttribute('href'))), a);
	});
	prev.addEventListener('click', () => show(index - 1));
	next.addEventListener('click', () => show(index + 1));
	closeBtn.addEventListener('click', close);
	box.addEventListener('click', (e) => { if (e.target === box || e.target.classList.contains('lightbox-stage')) close(); });
	let touchX = null;
	box.addEventListener('touchstart', (e) => { touchX = e.touches[0].clientX; }, { passive: true });
	box.addEventListener('touchend', (e) => {
		if (touchX === null || group.length < 2) return;
		const dx = e.changedTouches[0].clientX - touchX;
		touchX = null;
		if (Math.abs(dx) > 45) show(index + (dx < 0 ? 1 : -1));
	});
	document.addEventListener('keydown', (e) => {
		if (!box.classList.contains('is-open')) return;
		if (e.key === 'Escape') close();
		else if (e.key === 'ArrowLeft') show(index - 1);
		else if (e.key === 'ArrowRight') show(index + 1);
		else if (e.key === 'Tab') {
			const f = Array.from(box.querySelectorAll('button')).filter((b) => !b.hidden && b.offsetParent !== null);
			const i = f.indexOf(document.activeElement);
			e.preventDefault();
			f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
		}
	});
}

/* Documentaries: the poster is a link to YouTube. Pressing it swaps in the player from
   youtube-nocookie.com, so nothing from YouTube loads until a visitor chooses to watch. */
function initVideos() {
	document.querySelectorAll('a[data-video]').forEach((link) => {
		link.addEventListener('click', (e) => {
			const id = link.dataset.video;
			if (!/^[\w-]{11}$/.test(id)) return;
			e.preventDefault();
			const frame = document.createElement('div');
			frame.className = 'video-frame is-playing';
			const player = document.createElement('iframe');
			player.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
			player.title = link.dataset.title || 'Video';
			player.allow = 'accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; fullscreen';
			player.allowFullscreen = true;
			player.referrerPolicy = 'strict-origin-when-cross-origin';
			frame.appendChild(player);
			link.replaceWith(frame);
			player.focus();
		});
	});
}

/* Gallery page: each photo group shows three photos at a time and moves on to the next three
   every few seconds. It pauses while the mouse or keyboard is on it, and does not move at all
   for visitors who ask for less motion. "View all" shows the whole group. */
function initPhotoRotators() {
	const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	document.querySelectorAll('[data-rotator]').forEach((grid) => {
		const items = Array.from(grid.querySelectorAll(':scope > .gallery-item:not(.is-placeholder)'));
		const btn = grid.parentElement.querySelector('[data-view-all]');
		if (items.length <= 3) return;
		const SIZE = 3, DELAY = 4500;
		let start = 0, paused = false, expanded = false, timer = null;
		grid.classList.add('is-rotating');
		const render = () => {
			items.forEach((it) => { it.classList.add('is-off'); it.style.order = ''; });
			for (let k = 0; k < SIZE; k++) {
				const it = items[(start + k) % items.length];
				it.classList.remove('is-off');
				it.style.order = k;
			}
		};
		const step = () => {
			if (paused || expanded || document.hidden) return;
			grid.classList.add('is-fading');
			setTimeout(() => { start = (start + SIZE) % items.length; render(); grid.classList.remove('is-fading'); }, 350);
		};
		render();
		if (!still) timer = setInterval(step, DELAY);
		grid.addEventListener('mouseenter', () => { paused = true; });
		grid.addEventListener('mouseleave', () => { paused = false; });
		grid.addEventListener('focusin', () => { paused = true; });
		grid.addEventListener('focusout', () => { paused = false; });
		if (btn) {
			btn.hidden = false;
			btn.addEventListener('click', () => {
				expanded = !expanded;
				grid.classList.toggle('is-rotating', !expanded);
				items.forEach((it) => { it.style.order = ''; });
				if (!expanded) render();
				btn.textContent = expanded ? btn.dataset.less : btn.dataset.more;
				btn.setAttribute('aria-expanded', String(expanded));
			});
		}
	});
}

// Fade sections in as they scroll into view (Our Story). Skipped when the visitor prefers less motion.
function initReveal() {
	const items = document.querySelectorAll('.reveal');
	if (!items.length || !('IntersectionObserver' in window)) return;
	if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
	document.documentElement.classList.add('js-reveal');
	const io = new IntersectionObserver((entries) => {
		entries.forEach((e) => {
			if (e.isIntersecting) { e.target.classList.add('is-visible'); io.unobserve(e.target); }
		});
	}, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
	items.forEach((el) => io.observe(el));
}

// Gallery story steps: each step's photos change one after another, a little after the step before it.
function initStoryCrossfades() {
	if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
	document.querySelectorAll('[data-crossfade]').forEach((box, n) => {
		const pics = Array.from(box.querySelectorAll('.stage-photo'));
		let i = 0, paused = false;
		const card = box.closest('.story-stage') || box;
		card.addEventListener('mouseenter', () => { paused = true; });
		card.addEventListener('mouseleave', () => { paused = false; });
		card.addEventListener('focusin', () => { paused = true; });
		card.addEventListener('focusout', () => { paused = false; });
		setTimeout(() => {
			setInterval(() => {
				if (paused || document.hidden) return;
				pics[i].classList.remove('is-active');
				i = (i + 1) % pics.length;
				pics[i].classList.add('is-active');
			}, 4800);
		}, 1600 * (n % 3));
	});
}

/* Lays out the photo frames of every scene in a story film (also used by the slideshow editor's preview). */
function filmLayout(film) {
	/* Lay out each scene's frames so every photo shows whole and nothing overlaps. Tries every way of
	   splitting the photos, in order, into rows, and keeps the one that shows the photos biggest. */
	function layout(box) {
		const cards = Array.from(box.querySelectorAll('.film-card'));
		const slide = box.parentNode, big = slide.classList.contains('is-big');
		const story = slide.querySelector('.film-story');
		box.style.top = '';
		if (big && story && box.offsetTop > story.offsetTop && story.offsetLeft < box.offsetLeft + box.offsetWidth && story.offsetLeft + story.offsetWidth > box.offsetLeft) {
			// words sit above the photos: start the photos just under the words
			box.style.top = story.offsetTop + story.offsetHeight + Math.round(film.clientHeight * 0.03) + 'px';
		}
		const W = box.clientWidth, H = box.clientHeight;
		if (!cards.length || !W || !H) return 0;
		const ar = cards.map((c) => +c.dataset.ar || 1.333);
		const pad = parseFloat(getComputedStyle(cards[0]).paddingLeft) || 0;
		const gap = big ? Math.max(10, Math.round(W * 0.02)) : Math.max(12, Math.round(W * 0.03));
		const N = cards.length;
		let best = null;
		for (let mask = 0; mask < 1 << (N - 1); mask++) {
			const rows = [[0]];
			for (let i = 1; i < N; i++) (mask >> (i - 1)) & 1 ? rows.push([i]) : rows[rows.length - 1].push(i);
			if (rows.some((r) => r.length > 4)) continue;
			let hs = rows.map((r) => (W - gap * (r.length - 1) - 2 * pad * r.length) / r.reduce((t, i) => t + ar[i], 0));
			const fixed = rows.length * 2 * pad + gap * (rows.length - 1);
			const sum = hs.reduce((t, h) => t + h, 0);
			if (sum + fixed > H) hs = hs.map((h) => (h * (H - fixed)) / sum);
			if (hs.some((h) => h <= 0)) continue;
			let area = rows.reduce((t, r, k) => t + r.reduce((u, i) => u + hs[k] * hs[k] * ar[i], 0), 0);
			// in bigger-photo scenes (not collages) the first photo listed is the main one: it must show largest
			if (big && !slide.classList.contains('film-grow')) {
				const size = (i) => { const k = rows.findIndex((r) => r.includes(i)); return hs[k] * hs[k] * ar[i]; };
				if (cards.some((c, i) => i && size(i) > size(0) * 1.001)) area *= 0.6;
			}
			if (!best || area > best.area * 1.0001) best = { rows, hs, area };
		}
		if (!best) return 0;
		// leave a little room so the photos can sit at staggered heights, some higher and some lower
		const stagger = Math.round(H * (big ? 0.025 : 0.05));
		let totalH = best.hs.reduce((t, h) => t + h + 2 * pad, 0) + gap * (best.rows.length - 1);
		if (H - totalH < stagger * 2) {
			const fit = (H - stagger * 2 - best.rows.length * 2 * pad - gap * (best.rows.length - 1)) / best.hs.reduce((t, h) => t + h, 0);
			best.hs = best.hs.map((h) => h * Math.min(1, fit));
			totalH = best.hs.reduce((t, h) => t + h + 2 * pad, 0) + gap * (best.rows.length - 1);
		}
		// spare height goes between the rows; each photo then moves up or down within that space, never into another
		const R = best.rows.length, spare = Math.max(0, H - totalH);
		const between = R > 1 ? spare / (R + 1) : 0;
		const room = R > 1 ? Math.max(0, Math.min(stagger, (gap + between) / 2 - 3, between)) : Math.min(stagger, spare / 2);
		let y = R > 1 ? between : spare / 2, flip = 0;
		best.rows.forEach((r, k) => {
			const h = best.hs[k];
			const rowW = r.reduce((t, i) => t + h * ar[i] + 2 * pad, 0) + gap * (r.length - 1);
			let x = (W - rowW) / 2;
			r.forEach((i) => {
				const w = h * ar[i];
				const dy = r.length > 1 ? (flip++ % 2 ? room : -room) : 0;
				// a photo the editor made smaller or larger keeps its centre
				const sc = Math.max(0.5, Math.min(1.3, +cards[i].dataset.scale || 1));
				const cw = w + 2 * pad, ch = h + 2 * pad;
				Object.assign(cards[i].style, { left: x + (cw - cw * sc) / 2 + (+cards[i].dataset.dx || 0) * W + 'px', top: y + dy + (ch - ch * sc) / 2 + (+cards[i].dataset.dy || 0) * H + 'px', width: cw * sc + 'px', height: ch * sc + 'px' });
				x += cw + gap;
			});
			y += h + 2 * pad + gap + between;
		});
		return best.rows.reduce((t, r, k) => t + r.reduce((u, i) => u + best.hs[k] * best.hs[k] * ar[i], 0), 0);
	}
	// in bigger-photo scenes with 2 or 3 photos, try the words above and the words beside, and keep whichever shows the photos bigger
	return () => film.querySelectorAll('.film-photos').forEach((box) => {
		const slide = box.parentNode;
		slide.classList.remove('words-side');
		const above = layout(box);
		if (!slide.classList.contains('is-big') || slide.classList.contains('film-grow') || film.clientWidth <= 420) return;
		slide.classList.add('words-side');
		if (layout(box) <= above * 1.05) { slide.classList.remove('words-side'); layout(box); }
	});
}
window.bitFilmLayout = (film) => filmLayout(film)();

/* Homepage story film. Plays the logo video, then each story scene, then the board, then the
   end of the logo video (the drawn house), and loops. Silent. Each scene's photos load just
   before it plays. Pauses when off screen or in a hidden tab; hover or focus shows the
   previous / next / pause buttons; arrow keys and swipes work too. Less motion when asked. */
function initHeroFilm() {
	const film = document.querySelector('[data-hero-film]');
	if (!film) return;
	const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	const slides = Array.from(film.querySelectorAll('.film-slide'));
	const N = slides.length;
	if (!N) return;
	const intro = film.querySelector('.film-intro video:not(.film-vbg)');
	const outroSlide = film.querySelector('.film-outro');
	const outro = outroSlide && outroSlide.querySelector('video:not(.film-vbg)');
	// the soft full-frame copy behind each logo video follows the main one
	film.querySelectorAll('.film-vbg').forEach((bg) => {
		const v = bg.parentNode.querySelector('video:not(.film-vbg)');
		const follow = () => { if (bg.readyState >= 1 && Math.abs(bg.currentTime - v.currentTime) > 0.25) bg.currentTime = v.currentTime; };
		v.addEventListener('play', () => { follow(); bg.play().catch(() => {}); });
		v.addEventListener('pause', () => bg.pause());
		v.addEventListener('seeked', follow);
		v.addEventListener('ended', () => bg.pause());
	});
	const bar = film.querySelector('.film-bar i');
	const leak = film.querySelector('.film-leak');
	const playBtn = film.querySelector('.film-play');
	const PAUSE = '<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>', PLAY = '<path d="M7 4v16l13-8z"/>';
	const OUTRO_TAIL = 4.5; // seconds of the logo video replayed at the end
	// gentle drift of each whole frame (the photo inside is never zoomed or cut): [scale from, to, x from, to, y from, to] in px
	const PATHS = [[1, 1.035, -4, 4, 2, -2], [1.035, 1, 4, -4, -2, 2], [1, 1.03, 3, -3, 3, -2], [1.03, 1, -3, 2, -2, 3], [1, 1.035, 0, 0, 3, -3], [1.035, 1, -4, 3, 0, 0]];
	let n = 0;
	film.querySelectorAll('.film-card').forEach((c) => { c.kb = PATHS[n++ % PATHS.length]; });

	const layoutAll = filmLayout(film);
	layoutAll();
	if ('ResizeObserver' in window) new ResizeObserver(layoutAll).observe(film);
	else window.addEventListener('resize', layoutAll);
	let idx = 0, prev = -1, elapsed = 0, playing = true, userPaused = false, inView = true, last = performance.now();

	const dur = (i) => +slides[i].dataset.dur || 10000;
	const lerp = (a, b, t) => a + (b - a) * t;
	const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
	const load = (i) => {
		const s = slides[(i + N) % N];
		s.querySelectorAll('[data-src]').forEach((el) => { if (el.tagName === 'VIDEO') el.preload = 'auto'; el.src = el.dataset.src; el.removeAttribute('data-src'); });
	};
	const videoOf = (s) => (s.classList.contains('film-intro') ? intro : s === outroSlide ? outro : null);
	const startVideo = (v, from) => {
		if (!v) return;
		const go = () => { try { v.currentTime = from(); } catch (e) { /* not ready */ } if (playing) v.play().catch(() => {}); };
		v.readyState >= 1 ? go() : v.addEventListener('loadedmetadata', go, { once: true });
	};
	function show(i) {
		slides.forEach((s) => s.classList.remove('is-leaving'));
		if (prev >= 0) slides[idx].classList.add('is-leaving');
		prev = idx;
		slides[idx].classList.remove('is-on', 'text-in', 'text-out');
		slides[idx].setAttribute('aria-hidden', 'true');
		idx = (i + N) % N; elapsed = 0;
		const s = slides[idx];
		load(idx); load(idx + 1);
		s.classList.add('is-on'); s.removeAttribute('aria-hidden');
		if (!still && !s.classList.contains('film-video') && leak && /film-(duo|grow)/.test(s.className) && idx % 3 === 1) {
			leak.classList.remove('is-go'); void leak.offsetWidth; leak.classList.add('is-go');
		}
		[intro, outro].forEach((v) => v && v.pause());
		if (s.classList.contains('film-intro')) startVideo(intro, () => 0);
		if (s === outroSlide) startVideo(outro, () => Math.max(0, (outro.duration || 10) - OUTRO_TAIL));
	}
	function sync() {
		playing = !userPaused && inView && !document.hidden;
		const v = videoOf(slides[idx]);
		if (v) playing ? v.play().catch(() => {}) : v.pause();
	}
	function setUserPaused(p) {
		userPaused = p;
		playBtn.setAttribute('aria-label', p ? 'Play' : 'Pause');
		playBtn.querySelector('svg').innerHTML = p ? PLAY : PAUSE;
		sync();
	}
	if (intro) intro.addEventListener('loadedmetadata', () => {
		if (isFinite(intro.duration) && intro.duration > 1) slides[0].dataset.dur = Math.round(intro.duration * 1000) + 900;
	});
	function kb(s, t) {
		if (still) return;
		const e = ease(Math.max(0, Math.min(1, t)));
		s.querySelectorAll('.film-card').forEach((c) => {
			const [s0, s1, x0, x1, y0, y1] = c.kb;
			c.style.scale = lerp(s0, s1, e).toFixed(4);
			c.style.translate = `${lerp(x0, x1, e).toFixed(2)}px ${lerp(y0, y1, e).toFixed(2)}px`;
		});
	}

	// soft dust and a few drifting leaves over the film
	const fx = (() => {
		const c = film.querySelector('.film-fx');
		if (!c || still) return { draw() {} };
		const g = c.getContext('2d');
		// a second layer behind the photos and words: more leaves falling down the left and right edges
		const back = document.createElement('canvas');
		back.className = 'film-fx-back';
		back.setAttribute('aria-hidden', 'true');
		film.insertBefore(back, film.querySelector('.film-leak') || c);
		const gb = back.getContext('2d');
		const COLORS = ['#c98a5e', '#5b7062', '#a85a34', '#9fae9c'];
		let W = 0, H = 0, motes = [], leaves = [], edge = [];
		const edgeLeaf = (i, top) => {
			const band = W * 0.16, left = i % 2 === 0;
			return { x: left ? Math.random() * band : W - Math.random() * band, y: top ? -15 - Math.random() * H * 0.3 : Math.random() * H, s: 5 + Math.random() * 5, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.012, vy: 0.18 + Math.random() * 0.22, sway: Math.random() * 6.28, sw: 0.2 + Math.random() * 0.25, a: 0.35 + Math.random() * 0.25, col: COLORS[(Math.random() * 4) | 0], left };
		};
		const leafAt = (x, y) => ({ x, y, s: 5 + Math.random() * 5, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.01, vx: (x > W / 2 ? -1 : 1) * (0.08 + Math.random() * 0.15), vy: 0.1 + Math.random() * 0.15, sway: Math.random() * 6.28, col: COLORS[(Math.random() * 4) | 0] });
		const size = () => {
			const dpr = Math.min(window.devicePixelRatio || 1, 2);
			W = c.clientWidth; H = c.clientHeight; c.width = W * dpr; c.height = H * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0);
			back.width = W * dpr; back.height = H * dpr; gb.setTransform(dpr, 0, 0, dpr, 0, 0);
			edge = Array.from({ length: W < 560 ? 6 : 12 }, (_, i) => edgeLeaf(i, false));
			motes = Array.from({ length: W < 560 ? 18 : 32 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 0.6 + Math.random() * 1.6, vx: -0.05 + Math.random() * 0.1, vy: -0.06 - Math.random() * 0.12, a: 0.25 + Math.random() * 0.4, p: Math.random() * 6.28 }));
			leaves = Array.from({ length: W < 560 ? 3 : 4 }, (_, i) => leafAt(i % 2 ? W : 0, Math.random() * H * 0.5));
		};
		window.addEventListener('resize', size); size();
		return {
			draw(k) {
				g.clearRect(0, 0, W, H);
				motes.forEach((m) => {
					m.x += m.vx * k; m.y += m.vy * k; m.p += 0.02 * k;
					if (m.y < -5) { m.y = H + 5; m.x = Math.random() * W; }
					g.globalAlpha = m.a * (0.6 + 0.4 * Math.sin(m.p)); g.fillStyle = '#d9b08c';
					g.beginPath(); g.arc(m.x, m.y, m.r, 0, 6.28); g.fill();
				});
				leaves.forEach((l, i) => {
					l.sway += 0.015 * k; l.x += (l.vx + Math.sin(l.sway) * 0.25) * k; l.y += l.vy * k; l.rot += l.vr * k;
					if (l.y > H + 20 || l.x < -30 || l.x > W + 30) leaves[i] = leafAt(Math.random() < 0.5 ? -10 : W + 10, Math.random() * H * 0.3);
					g.save(); g.globalAlpha = 0.5; g.translate(l.x, l.y); g.rotate(l.rot); g.fillStyle = l.col;
					g.beginPath(); g.ellipse(0, 0, l.s, l.s * 0.38, 0, 0, 6.28); g.fill(); g.restore();
				});
				g.globalAlpha = 1;
				gb.clearRect(0, 0, W, H);
				edge.forEach((l, i) => {
					l.sway += 0.014 * k; l.x += Math.sin(l.sway) * l.sw * k; l.y += l.vy * k; l.rot += l.vr * k;
					if (l.y > H + 20) edge[i] = edgeLeaf(i, true);
					gb.save(); gb.globalAlpha = l.a; gb.translate(l.x, l.y); gb.rotate(l.rot); gb.fillStyle = l.col;
					gb.beginPath(); gb.ellipse(0, 0, l.s, l.s * 0.38, 0, 0, 6.28); gb.fill(); gb.restore();
				});
				gb.globalAlpha = 1;
			}
		};
	})();

	function frame(now) {
		const dt = Math.min(now - last, 100); last = now;
		// Paused (by the pause button) but on screen: the slide stays, but its words still come in and
		// the photos and leaves keep their gentle movement, just like while it plays.
		const alive = inView && !document.hidden;
		if (playing || (userPaused && alive)) {
			const d = dur(idx), s = slides[idx];
			if (playing) elapsed += dt;
			else {
				if (s.classList.contains('text-out')) { s.classList.remove('text-out'); elapsed = Math.min(elapsed, d - 1400); }
				elapsed = Math.max(elapsed, Math.min(elapsed + dt, d - 1400));
			}
			if (elapsed > 900) s.classList.add('text-in');
			if (elapsed > d - 1300) s.classList.add('text-out');
			if (elapsed >= d) show(idx + 1);
			kb(slides[idx], elapsed / (dur(idx) + 1600));
			if (prev >= 0 && prev !== idx) kb(slides[prev], (dur(prev) + Math.min(elapsed, 1600)) / (dur(prev) + 1600));
			let total = 0, done = 0;
			for (let j = 0; j < N; j++) { total += dur(j); if (j < idx) done += dur(j); }
			if (bar) bar.style.width = (((done + Math.min(elapsed, d)) / total) * 100).toFixed(3) + '%';
			fx.draw(dt / 16.7);
		}
		requestAnimationFrame(frame);
	}

	film.querySelector('.film-prev').addEventListener('click', () => show(idx - 1));
	film.querySelector('.film-next').addEventListener('click', () => show(idx + 1));
	playBtn.addEventListener('click', () => setUserPaused(!userPaused));
	film.addEventListener('keydown', (e) => {
		if (e.target !== film) return;
		if (e.key === 'ArrowLeft') show(idx - 1);
		else if (e.key === 'ArrowRight') show(idx + 1);
		else if (e.key === ' ' || e.key === 'k') { e.preventDefault(); setUserPaused(!userPaused); }
	});
	let x0 = null;
	film.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; film.classList.add('show-ctl'); }, { passive: true });
	film.addEventListener('touchend', (e) => {
		if (x0 === null) return;
		const dx = e.changedTouches[0].clientX - x0; x0 = null;
		if (Math.abs(dx) > 40) show(idx + (dx < 0 ? 1 : -1));
		setTimeout(() => film.classList.remove('show-ctl'), 2500);
	});
	document.addEventListener('visibilitychange', sync);
	if ('IntersectionObserver' in window) {
		new IntersectionObserver((entries) => { inView = entries[0].isIntersecting; sync(); }, { threshold: 0.2 }).observe(film);
	}
	slides[0].classList.add('is-on'); slides[0].removeAttribute('aria-hidden');
	load(0); load(1);
	if (slides[0].classList.contains('film-intro')) startVideo(intro, () => 0);
	requestAnimationFrame(frame);
}

/* ---------- Application for Housing (/apply/) ----------
   The questions are built from the CMS (Admissions > Application page) by scripts/build.js.
   Here: sections that only apply when someone else fills out the form, "If yes, please explain"
   boxes, checking that required questions are answered, sending the answers by email
   (sendByEmail above), and drawing the printable PDF from the very same questions. */
/* Our Board: each bio shows three lines; "Read more" (or a click on the member) grows the full bio out of
   that member's card into a cream panel. Short bios show whole, with no link. Editors get the page as it is. */
/* Events: the "Upcoming" label shows only while the event day is today or later (checked on the visitor's own
   date, so it disappears by itself the day after, with no rebuild). The editor calls this after a date changes. */
function initEventBadges() {
	const D = window.BIT_DATE;
	if (!D) return;
	const today = D.today();
	document.querySelectorAll('.event-card[data-event-date]').forEach((card) => {
		const badge = card.querySelector('[data-event-badge]');
		if (badge) badge.hidden = !D.isUpcoming(card.getAttribute('data-event-date'), today);
	});
}
window.bitEventBadges = initEventBadges;

function initBoardBios() {
	const cards = Array.from(document.querySelectorAll('.board-card[data-cms-item]'));
	if (!cards.length) return;
	const editing = () => document.documentElement.classList.contains('bit-editing') || document.body.classList.contains('is-editing');
	const calm = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	const check = () => cards.forEach((c) => {
		const bio = c.querySelector('.board-bio');
		const btn = c.querySelector('.board-more');
		if (!bio || !btn) return;
		const long = bio.scrollHeight > bio.clientHeight + 1;
		btn.hidden = !long;
		c.classList.toggle('has-more', long);
	});
	let open = null;
	const close = (instant) => {
		if (!open) return;
		const { ov, panel, card, btn, prevPad } = open;
		open = null;
		document.removeEventListener('keydown', onKey, true);
		const done = () => {
			ov.remove();
			document.documentElement.classList.remove('board-ov-open');
			document.documentElement.style.paddingRight = prevPad;
			if (btn && btn.isConnected) btn.focus({ preventScroll: true });
		};
		if (instant || calm() || !panel.animate) return done();
		const r = card.getBoundingClientRect(), f = panel.getBoundingClientRect();
		const dx = r.left + r.width / 2 - (f.left + f.width / 2), dy = r.top + r.height / 2 - (f.top + f.height / 2);
		const k = Math.min(1, r.width / f.width);
		ov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: 'ease-out', fill: 'forwards' });
		panel.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(${k})`, opacity: 0 }], { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' }).onfinish = done;
	};
	function onKey(e) {
		if (!open) return;
		if (e.key === 'Escape') { e.preventDefault(); close(); return; }
		if (e.key !== 'Tab') return;
		const f = Array.from(open.panel.querySelectorAll('button'));
		const i = f.indexOf(document.activeElement);
		e.preventDefault();
		f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus();
	}
	const show = (card, btn) => {
		if (open || editing()) return;
		const photo = card.querySelector('.board-photo');
		const img = photo && !photo.classList.contains('is-empty') ? photo.querySelector('img[src]') : null;
		const name = card.querySelector('h3'), role = card.querySelector('.board-role'), bio = card.querySelector('.board-bio');
		const ov = document.createElement('div');
		ov.className = 'board-ov';
		const panel = document.createElement('div');
		panel.className = 'board-ov-panel' + (img ? '' : ' no-photo');
		panel.setAttribute('role', 'dialog');
		panel.setAttribute('aria-modal', 'true');
		const title = document.createElement('h3');
		title.id = 'board-ov-title';
		title.textContent = name ? name.textContent.trim() : '';
		panel.setAttribute('aria-labelledby', title.id);
		if (img) {
			const pic = document.createElement('div');
			pic.className = 'board-ov-photo';
			const im = document.createElement('img');
			im.src = img.currentSrc || img.src;
			im.alt = img.alt || '';
			if (img.style.objectPosition) im.style.objectPosition = img.style.objectPosition;
			pic.appendChild(im);
			panel.appendChild(pic);
		}
		const body = document.createElement('div');
		body.className = 'board-ov-body';
		body.appendChild(title);
		if (role) { const rl = document.createElement('p'); rl.className = 'board-role'; rl.textContent = role.textContent.trim(); body.appendChild(rl); }
		const text = document.createElement('p');
		text.className = 'board-ov-text';
		text.textContent = bio ? bio.textContent.trim() : '';
		body.appendChild(text);
		const done = document.createElement('button');
		done.type = 'button'; done.className = 'board-ov-done'; done.textContent = 'Close';
		body.appendChild(done);
		const x = document.createElement('button');
		x.type = 'button'; x.className = 'board-ov-close'; x.setAttribute('aria-label', 'Close'); x.textContent = '\u00d7';
		panel.append(x, body);
		ov.appendChild(panel);
		const root = document.documentElement;
		const prevPad = root.style.paddingRight;
		const gutter = window.innerWidth - root.clientWidth;
		root.classList.add('board-ov-open');
		if (gutter > 0) root.style.paddingRight = gutter + 'px';
		document.body.appendChild(ov);
		open = { ov, panel, card, btn, prevPad };
		document.addEventListener('keydown', onKey, true);
		ov.addEventListener('click', (e) => { if (e.target === ov) close(); });
		x.addEventListener('click', () => close());
		done.addEventListener('click', () => close());
		if (!calm() && panel.animate) {
			const r = card.getBoundingClientRect(), f = panel.getBoundingClientRect();
			const dx = r.left + r.width / 2 - (f.left + f.width / 2), dy = r.top + r.height / 2 - (f.top + f.height / 2);
			const k = Math.min(1, r.width / f.width);
			ov.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' });
			panel.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${k})`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
		}
		x.focus({ preventScroll: true });
	};
	cards.forEach((c) => {
		const btn = c.querySelector('.board-more');
		if (!btn) return;
		btn.addEventListener('click', (e) => { e.stopPropagation(); show(c, btn); });
		c.addEventListener('click', (e) => { if (c.classList.contains('has-more') && !editing() && !e.target.closest('.board-more')) show(c, btn); });
	});
	check();
	window.addEventListener('load', check);
	window.addEventListener('resize', check);
}

function initApplication() {
	const form = document.getElementById('application-form');
	if (!form) return;
	const settings = (() => { try { return JSON.parse(document.getElementById('apply-settings').textContent); } catch (e) { return {}; } })();
	const status = form.querySelector('.apply-status');
	const submitBtn = form.querySelector('button[type="submit"]');
	const submitText = submitBtn.textContent;
	const success = document.querySelector('.apply-success');
	const sections = Array.from(form.querySelectorAll('.app-section'));
	const fieldsOf = (sec) => Array.from(sec.querySelectorAll('[data-type]'));
	const controls = (field) => Array.from(field.querySelectorAll('input, select, textarea')).filter((c) => !c.closest('.details-box'));
	const valueOf = (field) => {
		const type = field.dataset.type;
		const cs = controls(field);
		if (type === 'radio' || type === 'yesno' || type === 'checkboxes' || type === 'agree') return cs.filter((c) => c.checked).map((c) => c.value).join(', ');
		return cs.length ? cs[0].value.trim() : '';
	};

	// Sections shown only for one answer, e.g. "About you, the person helping" -> "Someone else, on his behalf".
	const refresh = () => {
		sections.forEach((sec) => {
			const q = sec.dataset.showWhen;
			if (!q) return;
			const field = fieldsOf(form).find((f) => f.dataset.label === q);
			const on = field ? valueOf(field) === sec.dataset.showValue : true;
			sec.hidden = !on;
			sec.querySelectorAll('input, select, textarea').forEach((c) => { c.disabled = !on; });
		});
		// Number only the sections that are showing (1, 2, 3 ... with no gaps).
		sections.filter((sec) => !sec.hidden).forEach((sec, i) => { const n = sec.querySelector('.app-num'); if (n) n.textContent = String(i + 1); });
		form.querySelectorAll('[data-details]').forEach((f) => {
			const box = f.querySelector('.details-box');
			if (box) box.hidden = valueOf(f) !== 'Yes';
		});
	};
	form.addEventListener('change', (e) => {
		refresh();
		const f = e.target.closest('[data-type]');
		if (f) clearError(f);
	});
	form.addEventListener('input', (e) => { const f = e.target.closest('[data-type]'); if (f) clearError(f); });
	refresh();

	function clearError(f) {
		f.classList.remove('is-invalid');
		const m = f.querySelector('.field-error');
		if (m) m.remove();
	}
	function setError(f, text) {
		clearError(f);
		f.classList.add('is-invalid');
		const m = document.createElement('p');
		m.className = 'field-error';
		m.textContent = text;
		f.appendChild(m);
	}
	function validate() {
		let first = null;
		sections.filter((s) => !s.hidden).forEach((sec) => fieldsOf(sec).forEach((f) => {
			clearError(f);
			const v = valueOf(f);
			const c = controls(f)[0];
			let msg = '';
			if (f.hasAttribute('data-required') && !v) msg = f.dataset.type === 'agree' ? 'Please tick this box to continue.' : 'Please answer this question.';
			else if (v && c && c.type === 'email' && !c.checkValidity()) msg = 'Please check this email address.';
			else if (v && c && c.type === 'tel' && v.replace(/\D/g, '').length < 7) msg = 'Please enter a phone number with at least 7 digits.';
			if (msg) { setError(f, msg); first = first || f; }
		}));
		return first;
	}

	form.addEventListener('submit', (e) => {
		e.preventDefault();
		status.textContent = ''; status.classList.remove('is-error');
		const bad = validate();
		if (bad) {
			status.textContent = 'Some questions still need an answer. They are marked in red.';
			status.classList.add('is-error');
			bad.scrollIntoView({ behavior: 'smooth', block: 'center' });
			const c = controls(bad)[0];
			if (c) setTimeout(() => c.focus({ preventScroll: true }), 400);
			return;
		}
		let sentDoc = null;
		const showDone = () => {
			form.hidden = true; success.hidden = false;
			if (sentDoc && !success.querySelector('[data-copy-pdf]')) {
				const copy = document.createElement('button');
				copy.type = 'button'; copy.className = 'btn btn-outline'; copy.setAttribute('data-copy-pdf', ''); copy.textContent = settings.copyLabel || 'Download a copy of your application (PDF)';
				copy.addEventListener('click', () => makeFilledPdf(sentDoc, copy));
				const first = success.querySelector('a.btn'); success.insertBefore(copy, first || null);
				copy.style.marginRight = '10px';
			}
			success.scrollIntoView({ behavior: 'smooth', block: 'start' });
			success.querySelector('h2').focus({ preventScroll: true });
		};
		if (form._honey && form._honey.value) { showDone(); return; } // a bot filled the hidden box

		// The email lists every answer under its question, section by section.
		const data = {};
		let applicant = '', replyTo = '';
		sections.filter((s) => !s.hidden).forEach((sec, i) => {
			const title = sec.querySelector('legend').textContent.replace(/^\d+/, '').trim();
			let headed = false;
			fieldsOf(sec).forEach((f) => {
				const v = valueOf(f);
				if (!v) return;
				if (!headed) { data[`${i + 1}. ${title.toUpperCase()}`] = '────────'; headed = true; }
				data[(controls(f)[0] || {}).name || f.dataset.label] = v;
				const d = f.querySelector('.details-box:not([hidden]) textarea');
				if (d && d.value.trim()) data[`${f.dataset.label} (details)`] = d.value.trim();
				if (!applicant && f.dataset.label === 'Full name') applicant = v;
				if (!replyTo && f.dataset.type === 'email') replyTo = v;
			});
		});
		const payload = { _subject: `${settings.subject || 'New housing application'}${applicant ? ': ' + applicant : ''}`, ...data };
		if (replyTo) payload._replyto = replyTo;
		submitBtn.disabled = true; submitBtn.textContent = settings.sendingLabel || 'Sending…';
		const doc = {
			title: 'Housing application' + (applicant ? ': ' + applicant : ''),
			subtitle: 'Every question on the form is listed below; a dash means it was left blank.',
			replyTo: replyTo,
			sections: sections.filter((s) => !s.hidden).map((sec, i) => ({
				title: `${i + 1}. ${sec.querySelector('legend').textContent.replace(/^\d+/, '').trim()}`,
				rows: fieldsOf(sec).map((f) => {
					const d = f.querySelector('.details-box:not([hidden]) textarea');
					const v = valueOf(f);
					return [f.dataset.label, d && d.value.trim() ? `${v} (${d.value.trim()})` : v];
				})
			}))
		};
		sentDoc = doc;
		sendByEmail(payload, 'apply', doc)
			.then(showDone)
			.catch((err) => {
				console.error('Application form error:', err);
				submitBtn.disabled = false; submitBtn.textContent = submitText;
				status.textContent = settings.errorText || 'We could not send the application. Please try again, or download the PDF.';
				status.classList.add('is-error');
			});
	});

	// "Download the application (PDF)"
	const pdfBtn = document.querySelector('[data-make-pdf]');
	if (pdfBtn) pdfBtn.addEventListener('click', () => makeApplicationPdf(form, settings.pdf || {}, pdfBtn));
	// /apply/#download (the Admissions page button) starts the download straight away.
	if (location.hash === '#download') {
		const dl = document.getElementById('download');
		if (dl) setTimeout(() => dl.click(), 300);
	}
}

/* Loads jsPDF (only when someone asks for the PDF), then draws the paper application from the
   questions on the page: letterhead with the logo, every section and question, lines to write on,
   boxes to tick, and the contact details for returning it. */
function loadJsPdf() {
	if (window.jspdf) return Promise.resolve(window.jspdf);
	return new Promise((resolve, reject) => {
		const s = document.createElement('script');
		s.src = 'https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js';
		s.onload = () => (window.jspdf ? resolve(window.jspdf) : reject(new Error('jsPDF did not load')));
		s.onerror = () => reject(new Error('jsPDF could not be downloaded'));
		document.head.appendChild(s);
	});
}
function imageData(src) {
	return fetch(src).then((r) => (r.ok ? r.blob() : Promise.reject(new Error('logo missing')))).then((b) => new Promise((res) => {
		const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b);
	})).catch(() => null);
}
/* A completed copy of the application as a PDF, made in the browser from the answers just sent
   (nothing is uploaded). doc = { title, sections: [{ title, rows: [[question, answer], ...] }] }. */
function makeFilledPdf(doc, btn) {
	const label = btn.textContent;
	btn.disabled = true; btn.textContent = 'Preparing the PDF…';
	Promise.all([loadJsPdf(), imageData(SITE_ROOT + 'assets/images/logos/logo-letterhead.jpg')]).then(([lib, logo]) => {
		const pdf = new lib.jsPDF({ unit: 'pt', format: 'letter' });
		const W = pdf.internal.pageSize.getWidth(), H = pdf.internal.pageSize.getHeight();
		const M = 46, CW = W - 2 * M, BOTTOM = H - 50;
		const SLATE = [51, 63, 70], TERRA = [168, 90, 52], MUTED = [100, 109, 113], LINE = [216, 205, 184], CREAM = [251, 248, 242];
		const clean = (t) => String(t || '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/\s+/g, ' ').trim();
		const c = SITE.contact;
		let y = M;
		const head = () => {
			if (logo) pdf.addImage(logo, 'JPEG', M, M - 6, 46, 44);
			pdf.setTextColor(...SLATE); pdf.setFont('times', 'normal'); pdf.setFontSize(20); pdf.text(clean(SITE.siteName), M + 58, M + 18);
			pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8.5); pdf.setTextColor(...MUTED); pdf.text(clean(SITE.logoSubline), M + 58, M + 32);
			[c.phone, c.email].filter(Boolean).forEach((t, i) => pdf.text(clean(t), W - M, M + 10 + i * 12, { align: 'right' }));
			pdf.setDrawColor(...TERRA); pdf.setLineWidth(1.2); pdf.line(M, M + 46, W - M, M + 46);
			y = M + 72;
		};
		const need = (h) => { if (y + h > BOTTOM) { pdf.addPage(); y = M; } };
		head();
		pdf.setTextColor(...SLATE); pdf.setFont('times', 'normal'); pdf.setFontSize(18); pdf.text(clean(doc.title), M, y); y += 14;
		pdf.setFont('helvetica', 'normal'); pdf.setFontSize(9); pdf.setTextColor(...MUTED);
		pdf.text('Copy of the application sent on ' + new Date().toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }), M, y + 4); y += 12;
		doc.sections.forEach((sec) => {
			need(70); y += 16;
			pdf.setFont('helvetica', 'bold'); pdf.setFontSize(9.5); pdf.setTextColor(...TERRA); pdf.text(clean(sec.title).toUpperCase(), M, y);
			pdf.setDrawColor(...TERRA); pdf.setLineWidth(1); pdf.line(M, y + 4, W - M, y + 4); y += 10;
			sec.rows.forEach((r, i) => {
				const q = pdf.splitTextToSize(clean(r[0]), CW * 0.36 - 16);
				const a = pdf.splitTextToSize(clean(r[1]) || '-', CW * 0.64 - 16);
				const h = Math.max(q.length, a.length) * 12 + 12;
				need(h);
				if (i % 2) { pdf.setFillColor(...CREAM); pdf.rect(M, y, CW, h, 'F'); }
				pdf.setDrawColor(...LINE); pdf.setLineWidth(.5); pdf.rect(M, y, CW, h); pdf.line(M + CW * 0.36, y, M + CW * 0.36, y + h);
				pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8.5); pdf.setTextColor(...MUTED); pdf.text(q, M + 8, y + 14);
				pdf.setFontSize(9.5); pdf.setTextColor(...(clean(r[1]) ? SLATE : MUTED)); pdf.text(a, M + CW * 0.36 + 8, y + 14);
				y += h;
			});
		});
		const pages = pdf.getNumberOfPages();
		for (let i = 1; i <= pages; i++) { pdf.setPage(i); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(...MUTED); pdf.text(`${clean(SITE.siteName)}  |  Page ${i} of ${pages}`, W / 2, H - 28, { align: 'center' }); }
		const who = clean(doc.title.split(':')[1] || '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '');
		pdf.save('Housing-application' + (who ? '-' + who : '') + '.pdf');
	}).catch((err) => { console.error('PDF error:', err); alert('The PDF could not be made. Please use your browser Print option instead.'); })
		.then(() => { btn.disabled = false; btn.textContent = label; });
}

function makeApplicationPdf(form, opts, btn) {
	const status = document.querySelector('.pdf-status');
	const label = btn.innerHTML;
	btn.disabled = true; btn.textContent = 'Preparing the PDF…';
	if (status) { status.textContent = ''; status.classList.remove('is-error'); }
	Promise.all([loadJsPdf(), imageData(SITE_ROOT + 'assets/images/logos/logo-letterhead.jpg')]).then(([lib, logo]) => {
		const doc = new lib.jsPDF({ unit: 'pt', format: 'letter' });
		const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
		const M = 50, CW = W - 2 * M, BOTTOM = H - 56;
		const SLATE = [51, 63, 70], TERRA = [168, 90, 52], MUTED = [100, 109, 113], LINE = [190, 182, 168], CREAM = [246, 241, 232];
		const clean = (t) => String(t || '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/\s+/g, ' ').trim();
		const c = SITE.contact;
		let y = M;

		const letterhead = () => {
			if (logo) doc.addImage(logo, 'JPEG', M, M - 6, 50, 48);
			doc.setTextColor(...SLATE);
			doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5);
			doc.text(clean(SITE.logoEyebrow || 'Half Way House').toUpperCase(), M + 62, M + 6, { charSpace: 1.2 });
			doc.setFont('times', 'normal'); doc.setFontSize(22);
			doc.text(clean(SITE.siteName), M + 62, M + 27);
			doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...MUTED);
			doc.text(clean(SITE.logoSubline), M + 62, M + 40);
			const right = [c.person, c.phone, c.email].filter(Boolean).map(clean);
			right.forEach((t, i) => doc.text(t, W - M, M + 10 + i * 12, { align: 'right' }));
			doc.setDrawColor(...TERRA); doc.setLineWidth(1.2); doc.line(M, M + 54, W - M, M + 54);
			y = M + 82;
		};
		const newPage = () => { doc.addPage(); y = M + 10; };
		const need = (h) => { if (y + h > BOTTOM) newPage(); };
		const wrap = (t, w, size, style = 'normal', font = 'helvetica') => { doc.setFont(font, style); doc.setFontSize(size); return doc.splitTextToSize(clean(t), w); };
		const writeLines = (lines, x, size, color, style = 'normal', lh = size * 1.35, font = 'helvetica') => {
			doc.setFont(font, style); doc.setFontSize(size); doc.setTextColor(...color);
			lines.forEach((l) => { doc.text(l, x, y); y += lh; });
		};
		const box = (x, yy) => { doc.setDrawColor(...SLATE); doc.setLineWidth(.8); doc.rect(x, yy - 8.5, 9, 9); };
		const ruled = (x, w, n, gap = 22) => {
			doc.setDrawColor(...LINE); doc.setLineWidth(.6);
			for (let i = 0; i < n; i++) { y += gap; doc.line(x, y, x + w, y); }
			y += 10;
		};
		const choiceRow = (opts, x, w) => {
			doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(...SLATE);
			let cx = x; y += 14;
			opts.forEach((o) => {
				const t = clean(o); const ow = 16 + doc.getTextWidth(t) + 18;
				if (cx + ow > x + w && cx > x) { cx = x; y += 16; need(16); }
				box(cx, y); doc.text(t, cx + 14, y); cx += ow;
			});
			y += 12;
		};

		letterhead();
		doc.setTextColor(...SLATE); doc.setFont('times', 'normal'); doc.setFontSize(20);
		doc.text(clean(opts.title || 'Application for Housing'), M, y); y += 18;
		writeLines(wrap(opts.intro || '', CW, 9.5), M, 9.5, MUTED);
		// The "Before you begin" notices from the page
		const notices = Array.from(document.querySelectorAll('.apply-side .notice-list li')).map((li) => li.textContent);
		if (notices.length) {
			const lines = notices.map((n) => wrap(n, CW - 34, 9));
			const h = lines.reduce((a, l) => a + l.length * 12.5 + 4, 0) + 20;
			y += 4; need(h);
			doc.setFillColor(...CREAM); doc.roundedRect(M, y, CW, h, 6, 6, 'F');
			doc.setFillColor(...TERRA); doc.rect(M, y, 3, h, 'F');
			y += 16;
			lines.forEach((l) => { doc.setFillColor(...TERRA); doc.circle(M + 16, y - 3, 1.8, 'F'); writeLines(l, M + 26, 9, SLATE, 'normal', 12.5); y += 4; });
			y += 6;
		}

		form.querySelectorAll('.app-section').forEach((sec, si) => {
			const title = sec.querySelector('legend').textContent.replace(/^\d+/, '').trim();
			need(150); // a section heading never sits alone at the bottom of a page
			y += 14;
			doc.setFillColor(...SLATE); doc.circle(M + 9, y - 4, 9, 'F');
			doc.setTextColor(255, 255, 255); doc.setFont('helvetica', 'bold'); doc.setFontSize(9);
			doc.text(String(si + 1), M + 9, y - 0.8, { align: 'center' });
			doc.setTextColor(...SLATE); doc.setFont('times', 'bold'); doc.setFontSize(14);
			doc.text(clean(title), M + 26, y); y += 6;
			doc.setDrawColor(...LINE); doc.setLineWidth(.6); doc.line(M, y, W - M, y); y += 14;
			if (sec.dataset.showWhen) writeLines(wrap(`Only fill this in if the answer to "${sec.dataset.showWhen}" is "${sec.dataset.showValue}".`, CW, 8.5, 'italic'), M, 8.5, MUTED, 'italic');
			const intro = sec.querySelector('.app-intro');
			if (intro) { writeLines(wrap(intro.textContent, CW, 9), M, 9, MUTED); y += 2; }

			const fields = Array.from(sec.querySelectorAll('[data-type]'));
			for (let i = 0; i < fields.length; i++) {
				const f = fields[i];
				const type = f.dataset.type;
				const q = clean(f.dataset.label) + (f.hasAttribute('data-required') ? ' *' : '');
				const hintEl = f.querySelector('.field-hint');
				const hint = hintEl ? hintEl.textContent : '';
				const short = (x) => x && x.classList.contains('half') && ['text', 'email', 'tel', 'date', 'number'].includes(x.dataset.type);
				if (short(f)) {
					// short questions get one line each, two side by side
					const both = short(fields[i + 1]) ? [f, fields[i + 1]] : [f];
					const colW = (CW - 24) / 2;
					const labels = both.map((x) => wrap(clean(x.dataset.label) + (x.hasAttribute('data-required') ? ' *' : ''), colW, 9.5, 'bold'));
					const rows = Math.max(...labels.map((l) => l.length));
					// a short hint under the question (e.g. "He must be 18 or older") in small italics
					const hints = both.map((x) => { const h = x.querySelector('.field-hint'); return h ? wrap(h.textContent, colW, 8.5, 'italic') : []; });
					const hintRows = Math.max(...hints.map((h) => h.length));
					need(rows * 12 + hintRows * 11 + 34);
					const y0 = y;
					labels.forEach((l, k) => { y = y0; writeLines(l, M + k * (colW + 24), 9.5, SLATE, 'bold', 12); });
					hints.forEach((h, k) => { if (h.length) { y = y0 + rows * 12 - 2; writeLines(h, M + k * (colW + 24), 8.5, MUTED, 'italic', 11); } });
					y = y0 + rows * 12 + hintRows * 11 + 12;
					doc.setDrawColor(...LINE); doc.setLineWidth(.6);
					both.forEach((x, k) => doc.line(M + k * (colW + 24), y, M + k * (colW + 24) + colW, y));
					y += 16;
					if (both.length === 2) i++;
					continue;
				}
				const ql = wrap(q, CW, 9.5, 'bold');
				const hintH = hint ? 13 : 0;
				const space = type === 'textarea' ? 80 : type === 'agree' ? 8
					: ['radio', 'checkboxes', 'select', 'yesno'].includes(type) ? 48 + (f.dataset.details ? 58 : 0) : 30;
				need(ql.length * 12 + hintH + space);
				if (type === 'agree') {
					const al = wrap(q, CW - 18, 9.5, 'normal');
					need(al.length * 12 + 8);
					box(M, y); writeLines(al, M + 16, 9.5, SLATE, 'normal', 12); y += 6;
					continue;
				}
				writeLines(ql, M, 9.5, SLATE, 'bold', 12);
				if (hint) { y -= 2; writeLines(wrap(hint, CW, 8.5, 'italic'), M, 8.5, MUTED, 'italic', 11); }
				if (type === 'textarea') ruled(M, CW, 3);
				else if (type === 'radio' || type === 'checkboxes' || type === 'select' || type === 'yesno') {
					const optsList = type === 'select'
						? Array.from(f.querySelectorAll('option')).map((o) => o.textContent).filter((t) => t && t !== 'Choose…')
						: Array.from(f.querySelectorAll('.choices input')).map((x) => x.value);
					choiceRow(optsList, M, CW);
					y += 6;
					if (f.dataset.details) {
						writeLines(wrap(`If yes: ${f.dataset.details}`, CW, 9, 'italic'), M, 9, MUTED, 'italic', 11);
						y -= 8; ruled(M, CW, 2);
					} else y += 4;
				} else ruled(M, CW, 1, 18);
			}
		});

		// Signature and how to return it
		need(130);
		y += 18;
		doc.setDrawColor(...SLATE); doc.setLineWidth(.6);
		doc.line(M, y + 20, M + 260, y + 20); doc.line(M + 300, y + 20, W - M, y + 20);
		doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5); doc.setTextColor(...MUTED);
		doc.text('Signature of the person filling out this form', M, y + 32); doc.text('Signature of the applicant (if different)', M + 300, y + 32);
		y += 60;
		writeLines(wrap(opts.returnText || 'Return the completed application to:', CW, 9.5, 'bold'), M, 9.5, SLATE, 'bold', 13);
		writeLines([c.person, c.phone, c.email, c.address].filter(Boolean).map(clean), M, 9.5, SLATE, 'normal', 13);

		// Footer on every page
		const pages = doc.getNumberOfPages();
		for (let p = 1; p <= pages; p++) {
			doc.setPage(p);
			doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...MUTED);
			doc.text(`${clean(SITE.siteName)} Halfway House Ministry  |  ${clean(opts.title || 'Application for Housing')}`, M, H - 30);
			doc.text(`Page ${p} of ${pages}`, W - M, H - 30, { align: 'right' });
		}
		doc.save('Believe-in-Them-Application-for-Housing.pdf');
	}).catch((err) => {
		console.error(err);
		if (status) { status.textContent = 'The PDF could not be made right now. Please check your internet connection and try again.'; status.classList.add('is-error'); }
	}).finally(() => { btn.disabled = false; btn.innerHTML = label; });
}

/* "Edit this page": shown only to someone logged in to the website editor on this browser (Decap keeps
   the login in localStorage). It makes this page's words typeable right on the page (assets/js/inline-edit.js,
   downloaded only for them). Pages without in-page editing get a link to the full editor instead.
   Visitors never see the button. */
(() => {
	let user = null;
	try { user = localStorage.getItem('decap-cms-user') || localStorage.getItem('netlify-cms-user'); } catch (e) { /* storage blocked */ }
	if (!user) return;
	window.BIT_SITE_ROOT = SITE_ROOT;
	const entry = document.querySelector('meta[name="cms-entry"]');
	const data = document.querySelector('meta[name="cms-data"]');
	if (!data) {
		const a = document.createElement('a');
		a.className = 'cms-edit-button';
		a.href = SITE_ROOT + 'admin/' + (entry ? '#/collections/' + entry.content : '');
		a.textContent = 'Open the editor';
		document.body.appendChild(a);
		return;
	}
	const btn = document.createElement('button');
	btn.type = 'button';
	btn.className = 'cms-edit-button';
	btn.textContent = 'Edit this page';
	btn.addEventListener('click', () => {
		if (window.BITInlineEditor) { window.BITInlineEditor.start(); return; }
		btn.disabled = true;
		const s = document.createElement('script');
		s.src = SITE_ROOT + 'assets/js/inline-edit.js?t=' + Date.now();
		s.onload = () => { btn.disabled = false; window.BITInlineEditor.start(); };
		s.onerror = () => { btn.disabled = false; alert('The editor could not load. Check your internet connection and try again.'); };
		document.head.appendChild(s);
	});
	document.body.appendChild(btn);
})();

/* Photos in fixed frames (program cards, product photos) show WHOLE, never cropped: the space around
   a tall or wide photo is filled with a soft blurred copy of it (CSS ::before uses --photo). */
document.querySelectorAll('.program-photo img, .pa-hero img, .pa-trio-item img').forEach((img) => {
	const host = img.parentElement;
	if (host && !host.style.getPropertyValue('--photo')) host.style.setProperty('--photo', `url("${img.currentSrc || img.src}")`);
});
