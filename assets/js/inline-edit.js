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
		var history = el('button', 'bit-edit-history', 'History');
		history.type = 'button';
		history.addEventListener('click', openHistory);
		bar.appendChild(msg);
		var actions = el('div', 'bit-edit-actions');
		actions.appendChild(history);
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
		if (locked()) { applyLock(); return; }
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
		watchBusy();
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
		if (locked()) { applyLock(); return; }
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
			watchLive(file, function (live) {
				return changes.every(function (ch) { return getPath(live, ch.path) === ch.value; });
			}, 'Saved.');
		}).catch(function (e) {
			if (e.status === 401) say('Your login has expired. Open the full editor, log in again, then come back and save.', 'error');
			else if (e.status === 403 || e.status === 404) say('Your GitHub account is not allowed to change this website. Ask the site administrator to add you.', 'error');
			else say('Not saved: ' + e.message + '. Check your internet connection and press Save again.', 'error');
		}).then(function () { saveBtn.disabled = locked(); });
	}

	function getPath(obj, p) {
		return splitPath(p).reduce(function (o, k) { return o === undefined || o === null ? undefined : o[k]; }, obj);
	}

	/* After a save: tell the editor when the change is really on the live site. The published copy of
	   the page's content file is checked every 5 seconds (the ?t= makes sure it is not an old cached copy). */
	var liveBox = null;
	var liveTimer = null;
	function watchLive(file, isLive, firstWords) {
		clearTimeout(liveTimer);
		if (liveBox) liveBox.remove();
		liveBox = el('div', 'bit-live is-going');
		liveBox.setAttribute('role', 'status');
		var text = el('span', 'bit-live-text', firstWords + ' Going live on the website…');
		var close = el('button', 'bit-live-close', '×');
		close.type = 'button';
		close.setAttribute('aria-label', 'Close');
		liveBox.appendChild(el('span', 'bit-live-dot'));
		liveBox.appendChild(text);
		liveBox.appendChild(close);
		document.body.appendChild(liveBox);
		var box = liveBox;
		close.addEventListener('click', function () { clearTimeout(liveTimer); box.remove(); });
		var started = Date.now();
		var url = (window.BIT_SITE_ROOT || '/') + file;
		ownPending = true;
		applyLock();
		text.textContent = firstWords + ' Going live on the website… Please wait until this says Live now before making another change.';
		(function check() {
			fetch(url + '?t=' + Date.now(), { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; })
				.catch(function () { return null; })
				.then(function (live) {
					if (!box.isConnected) return;
					var secs = Math.round((Date.now() - started) / 1000);
					if (live && isLive(live)) {
						box.className = 'bit-live is-live';
						text.textContent = 'Live now. Everyone can see your change (took ' + secs + ' seconds).';
						ownPending = false;
						applyLock();
						liveTimer = setTimeout(function () { box.remove(); }, 15000);
						return;
					}
					if (secs > 360) {
						box.className = 'bit-live is-slow';
						text.textContent = 'Your change is saved. The website is taking longer than usual to publish it, but it will appear on its own. You do not need to save again.';
						ownPending = false;
						applyLock();
						return;
					}
					if (secs > 120) text.textContent = firstWords + ' Still going live (other changes may be ahead in line). Please wait…';
					liveTimer = setTimeout(check, 5000);
				});
		})();
	}

	/* ---------- One change at a time ----------
	   While a change is still going live (this editor's own, or anyone else's), Save and Restore are
	   paused with a friendly note, so changes don't pile up. Visitors and reading are not affected. */
	var ownPending = false;   // this editor saved and the live site doesn't show it yet
	var othersBusy = false;   // the website is still publishing an update (from anyone)
	var busyTimer = null;
	var RUNS = 'https://api.github.com/repos/' + REPO + '/actions/runs?per_page=5&status=';

	function locked() { return ownPending || othersBusy; }

	function applyLock() {
		var lock = locked();
		if (bar) {
			var save = bar.querySelector('.bit-edit-save');
			if (save) { save.disabled = lock; save.textContent = lock ? 'Please wait…' : 'Save changes'; }
			if (lock) {
				say(ownPending
					? 'Your last change is still going live. Please wait until it says Live now before saving again.'
					: 'Another update is still going live. You can keep reading and typing, but please wait until it finishes before saving.', 'wait');
			} else if (editing) {
				var n = changed().length;
				say(n ? n + (n === 1 ? ' change' : ' changes') + ' not saved yet. You can save now.' : 'Click any outlined text and type to change it.');
			}
		}
		document.querySelectorAll('.bit-history-restore').forEach(function (b) { if (b.textContent === 'Restore') b.disabled = lock; });
		if (panel) {
			var note = panel.querySelector('.bit-history-wait');
			if (lock && !note) {
				note = el('p', 'bit-history-wait', 'An update is still going live. Restore will be available again when it finishes.');
				panel.querySelector('.bit-history-intro').after(note);
			} else if (!lock && note) note.remove();
		}
	}

	/* Asks every 5 seconds, while the editing bar or History is open, whether the website is still
	   publishing an update (one that is running or waiting its turn). */
	function watchBusy() {
		clearTimeout(busyTimer);
		if (!editing && !panel) { othersBusy = false; return; }
		Promise.all([api(RUNS + 'in_progress'), api(RUNS + 'queued')]).then(function (r) {
			othersBusy = (r[0].total_count || 0) + (r[1].total_count || 0) > 0;
		}).catch(function () { othersBusy = false; }).then(function () {
			applyLock();
			busyTimer = setTimeout(watchBusy, 5000);
		});
	}

	function showToast(text) {
		var t = el('div', 'bit-edit-toast', text);
		t.setAttribute('role', 'status');
		document.body.appendChild(t);
		setTimeout(function () { t.remove(); }, 7000);
	}

	/* ---------- History: every save is kept on GitHub; any earlier version can be put back ----------
	   Restoring never deletes anything: it saves the old words again as a NEW version, so a restore
	   can itself be undone from this same list. */
	var COMMITS = 'https://api.github.com/repos/' + REPO + '/commits';
	var panel = null;

	function when(iso) {
		var d = new Date(iso);
		return d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) +
			' at ' + d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
	}

	function fileAt(file, sha) {
		return api(API + file + '?ref=' + sha).then(function (got) { return JSON.parse(fromBase64(got.content)); })
			.catch(function (e) { if (e.status === 404) return {}; throw e; });
	}

	/* Every piece of text in the file, by its place: {"hero.heading": "It all began...", ...} */
	function texts(obj, base, out) {
		out = out || {};
		if (typeof obj === 'string') { out[base] = obj; return out; }
		if (obj && typeof obj === 'object') {
			Object.keys(obj).forEach(function (k) { texts(obj[k], Array.isArray(obj) ? base + '[' + k + ']' : (base ? base + '.' + k : k), out); });
		}
		return out;
	}

	function differences(before, after) {
		var a = texts(before, ''), b = texts(after, '');
		var keys = Object.keys(a).concat(Object.keys(b).filter(function (k) { return !(k in a); }));
		return keys.filter(function (k) { return a[k] !== b[k]; }).map(function (k) { return { before: a[k], after: b[k] }; });
	}

	function closeHistory() { if (panel) { panel.remove(); panel = null; } }

	function openHistory() {
		closeHistory();
		var file = meta('cms-data');
		panel = el('div', 'bit-history');
		panel.setAttribute('role', 'dialog');
		panel.setAttribute('aria-label', 'Page history');
		var card = el('div', 'bit-history-card');
		var head = el('div', 'bit-history-head');
		head.appendChild(el('h2', '', 'History of this page'));
		var x = el('button', 'bit-history-close', 'Close');
		x.type = 'button';
		x.addEventListener('click', closeHistory);
		head.appendChild(x);
		card.appendChild(head);
		card.appendChild(el('p', 'bit-history-intro', 'Every save is kept. Press Restore to put this page back the way it was at that time. Nothing is ever deleted: a restore is saved as a new version, so you can undo it here too.'));
		var list = el('ol', 'bit-history-list');
		var status = el('p', 'bit-history-status', 'Loading…');
		card.appendChild(status);
		card.appendChild(list);
		panel.appendChild(card);
		panel.addEventListener('click', function (e) { if (e.target === panel) closeHistory(); });
		document.body.appendChild(panel);
		watchBusy();

		api(COMMITS + '?sha=' + BRANCH + '&per_page=30&path=' + encodeURIComponent(file)).then(function (commits) {
			status.remove();
			if (!commits.length) { list.appendChild(el('li', '', 'No saved versions yet.')); return; }
			commits.forEach(function (c, i) {
				var li = el('li', 'bit-history-item');
				var who = (c.commit.author && c.commit.author.name) || (c.author && c.author.login) || 'Someone';
				var top = el('div', 'bit-history-top');
				var info = el('div');
				info.appendChild(el('strong', '', when(c.commit.author.date)));
				info.appendChild(el('span', 'bit-history-who', ' by ' + who + (i === 0 ? ' (what the page shows now)' : '')));
				info.appendChild(el('p', 'bit-history-msg', c.commit.message.split('\n')[0]));
				top.appendChild(info);
				var btns = el('div', 'bit-history-btns');
				var show = el('button', 'bit-history-show', 'What changed');
				show.type = 'button';
				btns.appendChild(show);
				if (i > 0) {
					var restore = el('button', 'bit-history-restore', 'Restore');
					restore.type = 'button';
					restore.addEventListener('click', function () { restoreVersion(file, c, restore); });
					btns.appendChild(restore);
					if (locked()) restore.disabled = true;
				}
				top.appendChild(btns);
				li.appendChild(top);
				var box = el('div', 'bit-history-diff');
				box.hidden = true;
				li.appendChild(box);
				show.addEventListener('click', function () {
					if (!box.hidden) { box.hidden = true; return; }
					box.hidden = false;
					if (box.dataset.loaded) return;
					box.textContent = 'Loading…';
					var parent = c.parents && c.parents[0] && c.parents[0].sha;
					Promise.all([parent ? fileAt(file, parent) : Promise.resolve({}), fileAt(file, c.sha)]).then(function (v) {
						box.textContent = '';
						box.dataset.loaded = '1';
						var d = differences(v[0], v[1]);
						if (!d.length) { box.appendChild(el('p', '', 'No words changed in this save (it may have changed a photo, a link or a setting).')); return; }
						d.slice(0, 12).forEach(function (ch) {
							var row = el('div', 'bit-history-change');
							row.appendChild(el('p', 'bit-history-before', ch.before === undefined ? '(new)' : ch.before || '(empty)'));
							row.appendChild(el('p', 'bit-history-after', ch.after === undefined ? '(removed)' : ch.after || '(empty)'));
							box.appendChild(row);
						});
						if (d.length > 12) box.appendChild(el('p', '', 'and ' + (d.length - 12) + ' more changes.'));
					}).catch(function () { box.textContent = 'Could not load the changes. Check your internet connection.'; });
				});
				list.appendChild(li);
			});
		}).catch(function (e) {
			status.textContent = e.status === 401 ? 'Your login has expired. Open the full editor, log in again, then come back.' : 'Could not load the history. Check your internet connection.';
		});
	}

	function restoreVersion(file, c, btn) {
		if (locked()) { applyLock(); return; }
		var label = when(c.commit.author.date);
		if (editing && changed().length && !confirm('You have changes on this page that are not saved. Restoring will throw them away. Continue?')) return;
		if (!confirm('Put this page back the way it was on ' + label + '?\n\nThe current version stays in History, so you can undo this.')) return;
		btn.disabled = true;
		btn.textContent = 'Restoring…';
		var old;
		fileAt(file, c.sha).then(function (o) {
			old = o;
			return api(API + file + '?ref=' + BRANCH).then(function (cur) {
				var title = (document.title.split('|')[0] || 'page').trim();
				return api(API + file, {
					method: 'PUT',
					body: JSON.stringify({
						message: 'Restore ' + title + ' to the version from ' + label,
						content: toBase64(JSON.stringify(old, null, 2) + '\n'),
						sha: cur.sha,
						branch: BRANCH
					})
				});
			});
		}).then(function () {
			closeHistory();
			if (editing) { fields.forEach(function (f) { f.el.innerHTML = f.html; }); stop(); }
			watchLive(file, function (live) { return JSON.stringify(live) === JSON.stringify(old); }, 'Restored to the version from ' + label + '.');
		}).catch(function (e) {
			btn.disabled = false;
			btn.textContent = 'Restore';
			alert(e.status === 403 || e.status === 404 ? 'Your GitHub account is not allowed to change this website.' : 'Not restored: ' + e.message + '. Please try again.');
		});
	}

	document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeHistory(); });

	window.addEventListener('beforeunload', function (e) {
		if (editing && changed().length) { e.preventDefault(); e.returnValue = ''; }
	});
	document.addEventListener('click', blockClicks, true);
	document.addEventListener('keydown', onKey, true);
	document.addEventListener('paste', onPaste, true);

	window.BITInlineEditor = { start: start };
})();
