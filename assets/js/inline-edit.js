/* In-page editor for believeinthem.org.
   Loaded by main.js ONLY for someone logged in to the website editor (/admin) on this browser.
   Visitors never download it.

   How it works:
   - The words on each page come from one JSON file (named in <meta name="cms-data">).
     scripts/build.js marks every editable piece in the HTML, either with
     <!--cms:path-->text<!--/cms--> or with data-cms="path" on the element.
   - "Edit this page" makes those pieces typeable right where they are on the page.
   - "Save changes" writes the new words into that JSON file on GitHub, using the same
     GitHub login as /admin (kept by the editor in this browser). The normal publish
     then rebuilds the site, so the live page shows the change in 1 to 2 minutes.
   - Photos, lists (adding or removing items), links and settings stay in the full editor (/admin). */
(function () {
	'use strict';

	var REPO = 'bitministrybz-cmd/BIT';
	var BRANCH = 'main';
	var API = 'https://api.github.com/repos/' + REPO + '/contents/';

	var fields = [];
	var bar = null;
	var editing = false;

	function loginToken() {
		try {
			var u = JSON.parse(localStorage.getItem('decap-cms-user') || localStorage.getItem('netlify-cms-user') || 'null');
			return u && u.token;
		} catch (e) { return null; }
	}

	function meta(name) {
		var m = document.querySelector('meta[name="' + name + '"]');
		return m ? m.content : '';
	}

	/* Find every editable piece once: comment slots are wrapped in a span, data-cms elements used as they are. */
	function collect() {
		if (fields.length) return fields;
		var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_COMMENT);
		var opens = [];
		var c;
		while ((c = walker.nextNode())) {
			var m = /^cms:([^|]+?)(?:\|(\w+))?$/.exec(c.nodeValue.trim());
			if (m) opens.push({ node: c, path: m[1], filter: m[2] || '' });
		}
		opens.forEach(function (o) {
			var nodes = [];
			var n = o.node.nextSibling;
			while (n && !(n.nodeType === 8 && n.nodeValue.trim() === '/cms')) { nodes.push(n); n = n.nextSibling; }
			if (!n) return;
			// Choices in a drop-down cannot be typed over on the page; those stay in the full editor.
			if (o.node.parentNode.closest && o.node.parentNode.closest('select, option, textarea, script, style, title')) return;
			var span = document.createElement('span');
			span.className = 'bit-edit-slot';
			span.setAttribute('data-cms-slot', o.path);
			o.node.parentNode.insertBefore(span, o.node.nextSibling);
			nodes.forEach(function (x) { span.appendChild(x); });
			fields.push({ el: span, path: o.path, filter: o.filter });
		});
		document.querySelectorAll('[data-cms]').forEach(function (el) {
			fields.push({ el: el, path: el.getAttribute('data-cms'), filter: '' });
		});
		return fields;
	}

	function textOf(f) {
		// textContent, not innerText: innerText would save the CAPITALS that the design only shows on screen.
		var t = f.el.textContent.replace(/[\s\u00a0]+/g, ' ').trim();
		if (f.filter === 'quote') t = t.replace(/^["\u201c]+|["\u201d]+$/g, '').trim();
		return t;
	}

	/* "story.chapters[0].heading" -> ["story", "chapters", 0, "heading"] */
	function splitPath(p) {
		var parts = [];
		p.replace(/([^.[\]]+)|\[(\d+)\]/g, function (m, key, idx) { parts.push(idx !== undefined ? Number(idx) : key); });
		return parts;
	}
	function setPath(obj, p, value) {
		var parts = splitPath(p);
		var o = obj;
		for (var i = 0; i < parts.length - 1; i++) {
			if (o[parts[i]] === undefined || o[parts[i]] === null) return false;
			o = o[parts[i]];
		}
		o[parts[parts.length - 1]] = value;
		return true;
	}

	/* GitHub stores files as base64 of UTF-8 bytes. */
	function toBase64(str) {
		var bytes = new TextEncoder().encode(str);
		var bin = '';
		for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
		return btoa(bin);
	}
	function fromBase64(b64) {
		var bin = atob(b64.replace(/\s/g, ''));
		var bytes = new Uint8Array(bin.length);
		for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
		return new TextDecoder().decode(bytes);
	}

	function api(url, opts) {
		opts = opts || {};
		opts.headers = { Authorization: 'token ' + loginToken(), Accept: 'application/vnd.github+json' };
		if (opts.body) opts.headers['Content-Type'] = 'application/json';
		opts.cache = 'no-store';
		return fetch(url, opts).then(function (r) {
			if (r.ok) return r.json();
			var err = new Error('GitHub answered ' + r.status);
			err.status = r.status;
			throw err;
		});
	}

	function saveToGitHub(file, changes, attempt) {
		var url = API + file;
		return api(url + '?ref=' + BRANCH).then(function (got) {
			var data = JSON.parse(fromBase64(got.content));
			changes.forEach(function (ch) {
				if (!setPath(data, ch.path, ch.value)) throw new Error('Could not find "' + ch.path + '" in ' + file);
			});
			var title = (document.title.split('|')[0] || 'page').trim();
			return api(url, {
				method: 'PUT',
				body: JSON.stringify({
					message: 'Update ' + title + ' text (edited on the page)',
					content: toBase64(JSON.stringify(data, null, 2) + '\n'),
					sha: got.sha,
					branch: BRANCH
				})
			});
		}).catch(function (e) {
			// Someone saved the same file a moment ago: fetch the newest copy and apply our changes on top.
			if ((e.status === 409 || e.status === 422) && (attempt || 0) < 3) return saveToGitHub(file, changes, (attempt || 0) + 1);
			throw e;
		});
	}

	/* ---------- the bar at the bottom of the screen ---------- */
	function el(tag, cls, text) {
		var e = document.createElement(tag);
		if (cls) e.className = cls;
		if (text) e.textContent = text;
		return e;
	}

	function buildBar() {
		bar = el('div', 'bit-edit-bar');
		bar.setAttribute('role', 'region');
		bar.setAttribute('aria-label', 'Page editor');
		var msg = el('p', 'bit-edit-msg', 'Click any outlined text and type to change it.');
		var save = el('button', 'bit-edit-save', 'Save changes');
		save.type = 'button';
		var cancel = el('button', 'bit-edit-cancel', 'Cancel');
		cancel.type = 'button';
		var full = el('a', 'bit-edit-full', 'Photos and lists: full editor');
		var entry = meta('cms-entry');
		full.href = (window.BIT_SITE_ROOT || '/') + 'admin/' + (entry ? '#/collections/' + entry : '');
		bar.appendChild(msg);
		var actions = el('div', 'bit-edit-actions');
		actions.appendChild(full);
		actions.appendChild(cancel);
		actions.appendChild(save);
		bar.appendChild(actions);
		save.addEventListener('click', onSave);
		cancel.addEventListener('click', onCancel);
		document.body.appendChild(bar);
	}

	function say(text, kind) {
		var msg = bar.querySelector('.bit-edit-msg');
		msg.textContent = text;
		msg.className = 'bit-edit-msg' + (kind ? ' is-' + kind : '');
	}

	function changed() {
		return fields.filter(function (f) { return textOf(f) !== f.original; });
	}

	function markChanged() {
		fields.forEach(function (f) { f.el.classList.toggle('bit-edit-changed', textOf(f) !== f.original); });
		var n = changed().length;
		say(n ? n + (n === 1 ? ' change' : ' changes') + ' not saved yet.' : 'Click any outlined text and type to change it.');
	}

	/* While editing, clicks on text inside links or photos must not leave the page. */
	function blockClicks(e) {
		if (!editing) return;
		var t = e.target;
		if (bar && bar.contains(t)) return;
		if (t.closest && t.closest('.bit-edit-field')) { e.preventDefault(); e.stopPropagation(); }
	}

	function onKey(e) {
		if (!editing || !e.target.classList || !e.target.classList.contains('bit-edit-field')) return;
		// Each paragraph is its own box, so Enter finishes the box instead of adding a line.
		if (e.key === 'Enter') {
			e.preventDefault();
			e.target.blur();
		}
	}

	function onPaste(e) {
		if (!editing || !e.target.closest || !e.target.closest('.bit-edit-field')) return;
		e.preventDefault();
		var text = (e.clipboardData || window.clipboardData).getData('text/plain');
		document.execCommand('insertText', false, text);
	}

	function start() {
		if (editing) return;
		if (!loginToken()) { location.href = (window.BIT_SITE_ROOT || '/') + 'admin/'; return; }
		collect();
		if (!fields.length) { alert('This page has no text that can be edited here. Use the full editor instead.'); return; }
		editing = true;
		document.documentElement.classList.add('bit-editing');
		fields.forEach(function (f) {
			f.original = textOf(f);
			f.html = f.el.innerHTML;
			f.el.classList.add('bit-edit-field');
			try { f.el.contentEditable = 'plaintext-only'; } catch (e) { f.el.contentEditable = 'true'; }
			if (f.el.contentEditable !== 'plaintext-only') f.el.contentEditable = 'true';
			f.el.spellcheck = true;
			f.el.addEventListener('input', markChanged);
		});
		if (!bar) buildBar();
		bar.hidden = false;
		markChanged();
		var btn = document.querySelector('.cms-edit-button');
		if (btn) btn.hidden = true;
	}

	function stop() {
		editing = false;
		document.documentElement.classList.remove('bit-editing');
		fields.forEach(function (f) {
			f.el.removeAttribute('contenteditable');
			f.el.classList.remove('bit-edit-field', 'bit-edit-changed');
			f.el.removeEventListener('input', markChanged);
		});
		if (bar) bar.hidden = true;
		var btn = document.querySelector('.cms-edit-button');
		if (btn) btn.hidden = false;
	}

	function onCancel() {
		if (changed().length && !confirm('Throw away the changes you made on this page?')) return;
		fields.forEach(function (f) { f.el.innerHTML = f.html; });
		stop();
	}

	function onSave() {
		var list = changed();
		if (!list.length) { stop(); return; }
		var empty = list.filter(function (f) { return !textOf(f); });
		if (empty.length) {
			empty[0].el.focus();
			say('A box is empty. Type something in it, or press Cancel.', 'error');
			return;
		}
		var file = meta('cms-data');
		if (!file) { say('This page cannot be saved from here. Use the full editor.', 'error'); return; }
		var saveBtn = bar.querySelector('.bit-edit-save');
		saveBtn.disabled = true;
		say('Saving…');
		var changes = list.map(function (f) { return { path: f.path, value: textOf(f) }; });
		saveToGitHub(file, changes).then(function () {
			list.forEach(function (f) { f.original = textOf(f); f.html = f.el.innerHTML; });
			stop();
			showToast('Saved. The live page updates for everyone in about 1 to 2 minutes.');
		}).catch(function (e) {
			if (e.status === 401) say('Your login has expired. Open the full editor, log in again, then come back and save.', 'error');
			else if (e.status === 403 || e.status === 404) say('Your GitHub account is not allowed to change this website. Ask the site administrator to add you.', 'error');
			else say('Not saved: ' + e.message + '. Check your internet connection and press Save again.', 'error');
		}).then(function () { saveBtn.disabled = false; });
	}

	function showToast(text) {
		var t = el('div', 'bit-edit-toast', text);
		t.setAttribute('role', 'status');
		document.body.appendChild(t);
		setTimeout(function () { t.remove(); }, 7000);
	}

	window.addEventListener('beforeunload', function (e) {
		if (editing && changed().length) { e.preventDefault(); e.returnValue = ''; }
	});
	document.addEventListener('click', blockClicks, true);
	document.addEventListener('keydown', onKey, true);
	document.addEventListener('paste', onPaste, true);

	window.BITInlineEditor = { start: start };
})();
