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
   - Photos can be changed, and gallery photos added, removed and moved, right on the page.
   - The homepage story film has its own slideshow editor (Edit slideshow).
   - Links, settings and other lists stay in the full editor (/admin). */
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
			// The homepage story film has its own editor (Edit slideshow), so its words are not typed over on the page.
			if (o.node.parentNode.closest && o.node.parentNode.closest('[data-hero-film]')) return;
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
		if (f.el.hasAttribute && f.el.hasAttribute('data-cms-date')) { // an event date: the calendar's value (YYYY-MM-DD)
			var di = f.el.querySelector('input.bit-date-input');
			return di ? di.value : (f.el.getAttribute('data-iso') || '');
		}
		// textContent, not innerText: innerText would save the CAPITALS that the design only shows on screen.
		var t;
		var src = f.el;
		if (f.el.cloneNode && f.el.querySelector && f.el.querySelector('.bit-card-tools, .bit-photo-btn')) { // never save the editor's own buttons (Remove, Change photo) as text
			src = f.el.cloneNode(true);
			Array.prototype.forEach.call(src.querySelectorAll('.bit-card-tools, .bit-photo-btn'), function (x) { x.parentNode.removeChild(x); });
		}
		if (src.querySelector && src.querySelector('a[data-md-link]')) { // keep a link inside a paragraph as [words](address)
			t = (function walk(n) {
				return Array.prototype.map.call(n.childNodes, function (c) {
					if (c.nodeType === 3) return c.nodeValue;
					if (c.nodeType === 1 && c.hasAttribute('data-md-link')) return '[' + c.textContent + '](' + c.getAttribute('href') + ')';
					return c.nodeType === 1 ? walk(c) : '';
				}).join('');
			})(src).replace(/[\s\u00a0]+/g, ' ').trim();
		} else t = src.textContent.replace(/[\s\u00a0]+/g, ' ').trim();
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
		var full = el('a', 'bit-edit-full', 'Full editor');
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

	function anyChanges() { return changed().length + photoChangeCount() + cardChangeCount() + hideChangeCount() + richChangeCount() + pdfChangeCount() + (logoChange ? 1 : 0); }

	function changed() {
		return fields.filter(function (f) { return textOf(f) !== f.original; });
	}

	function markChanged() {
		fields.forEach(function (f) { f.el.classList.toggle('bit-edit-changed', textOf(f) !== f.original); });
		richFields.forEach(function (rf) { rf.el.classList.toggle('bit-edit-changed', richSource(rf.el) !== rf.original); });
		var n = anyChanges();
		if (locked()) { applyLock(); return; }
		say(n ? n + (n === 1 ? ' change' : ' changes') + ' not saved yet.' : 'Click any outlined text and type to change it.');
	}

	/* While editing, clicks on text inside links or photos must not leave the page. */
	function blockClicks(e) {
		if (!editing) return;
		var t = e.target;
		if (bar && bar.contains(t)) return;
		if (t.closest && t.closest('button, .bit-card-tools, .bit-photo-btn, .bit-gallery-tools')) return; // the editor's own buttons must work even on a card that is itself a typeable line
		if (t.closest && t.closest('.bit-edit-field')) { e.preventDefault(); e.stopPropagation(); }
	}

	function onKey(e) {
		if (!editing || !e.target.classList || !e.target.classList.contains('bit-edit-field')) return;
		// A multi-paragraph body keeps Enter: it starts the next paragraph there.
		if (e.target.classList.contains('bit-edit-rich')) return;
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

	var needReload = false;
	function start() {
		if (editing) return;
		if (needReload) { location.reload(); return; }
		if (!loginToken()) { location.href = (window.BIT_SITE_ROOT || '/') + 'admin/'; return; }
		collect();
		if (!fields.length && !document.querySelector('[data-hero-film]')) { alert('This page has no text that can be edited here. Use the full editor instead.'); return; }
		editing = true;
		document.documentElement.classList.add('bit-editing');
		fields.forEach(function (f) {
			if (f.el.hasAttribute('data-cms-date')) { dateFieldStart(f); return; }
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
		var file = meta('cms-data');
		if (file) api(API + file + '?ref=' + BRANCH).then(function (got) { window.__bitData = JSON.parse(fromBase64(got.content)); }).catch(function () {});
		photosStart();
		filmStart();
		cardsStart();
		hideStart();
		richStart();
		pdfStart();
		logoStart();
		markChanged();
		watchBusy();
		var btn = document.querySelector('.cms-edit-button');
		if (btn) btn.hidden = true;
	}

	function stop() {
		editing = false;
		photosStop();
		cardsStop();
		hideStop();
		richStop();
		pdfStop();
		logoStop();
		document.documentElement.classList.remove('bit-editing');
		fields.forEach(function (f) { if (f.el.hasAttribute('data-cms-date')) dateFieldStop(f); });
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
		if (anyChanges() && !confirm('Throw away the changes you made on this page?')) return;
		fields.forEach(function (f) { f.el.innerHTML = f.html; });
		photosReset();
		cardsReset();
		hideReset();
		richReset();
		pdfReset();
		logoReset();
		stop();
	}

	function onSave() {
		if (locked()) { applyLock(); return; }
		var list = changed();
		if (!list.length && !photoChangeCount() && !cardChangeCount() && !hideChangeCount() && !pdfChangeCount() && !logoChange) { stop(); return; }
		var empty = list.filter(function (f) { return !textOf(f); });
		if (empty.length) {
			empty[0].el.focus();
			say('A box is empty. Type something in it, or press Cancel.', 'error');
			return;
		}
		var file = meta('cms-data');
		if (!file && !logoChange) { say('This page cannot be saved from here. Use the full editor.', 'error'); return; }
		var saveBtn = bar.querySelector('.bit-edit-save');
		saveBtn.disabled = true;
		say((photoChangeCount() || cardChangeCount() || pdfChangeCount() || logoChange) ? 'Saving… (uploading photos can take a few seconds)' : 'Saving…');

		var sets = list.map(function (f) { return { path: f.path, value: textOf(f) }; });
		var images = [];
		Object.keys(photoChanges).forEach(function (p) {
			var c = photoChanges[p];
			var name = uploadName(c.alt);
			images.push({ path: name, blob: c.blob });
			sets.push({ path: p, value: '/' + name });
			if (c.altPath && c.alt !== null && c.alt !== undefined) sets.push({ path: c.altPath, value: c.alt });
		});
		var gals = galleries.filter(function (g) { return g.changed; }).map(function (g) {
			return { arr: g.arr, key: g.key, items: g.items.map(function (it) {
				if (it.orig !== undefined) return { orig: it.orig };
				var name = uploadName(it.add.alt);
				images.push({ path: name, blob: it.add.blob });
				return { path: '/' + name, alt: it.add.alt };
			}) };
		});
		var cardList = cardSaves(images);
		sets = sets.concat(hideSets()).concat(richSets());
		Object.keys(pdfChanges).forEach(function (p) {
			var c = pdfChanges[p];
			images.push({ path: c.name, blob: c.blob });
			sets.push({ path: p, value: '/' + c.name });
		});
		var structural = gals.length > 0 || Object.keys(photoChanges).length > 0 || cardList.length > 0;
		var title = (document.title.split('|')[0] || 'page').trim();
		var message = 'Update ' + title + (images.length || gals.length || cardList.length ? ' (edited on the page: words and photos)' : ' text (edited on the page)');

		function apply(data) {
			sets.forEach(function (ch) {
				if (!setPath(data, ch.path, ch.value)) throw new Error('Could not find "' + ch.path + '" in ' + file);
			});
			gals.forEach(function (g) {
				var arr = getPath(data, g.arr);
				if (!Array.isArray(arr)) throw new Error('Could not find the gallery "' + g.arr + '"');
				var template = arr.filter(function (x) { return x && typeof x === 'object'; })[0] || {};
				setPath(data, g.arr, g.items.map(function (it) {
					if (it.orig !== undefined) return arr[it.orig];
					var item = {};
					Object.keys(template).forEach(function (k) { item[k] = typeof template[k] === 'string' ? '' : template[k]; });
					item[g.key] = it.path;
					if ('alt' in template && it.alt) item.alt = it.alt;
					return item;
				}));
			});
			cardList.forEach(function (cl) {
				var arr = getPath(data, cl.arr);
				if (!Array.isArray(arr)) throw new Error('Could not find the card list "' + cl.arr + '"');
				var template = arr[0] || {};
				setPath(data, cl.arr, cl.items.map(function (it) {
					if (it.orig !== undefined) return arr[it.orig];
					var item = {};
					Object.keys(template).forEach(function (k) { item[k] = typeof template[k] === 'string' ? '' : template[k]; });
					Object.keys(it.draft || {}).forEach(function (k) { item[k] = it.draft[k]; });
					if (it.photoKey) item[it.photoKey] = it.photoPath;
					return item;
				}));
			});
		}

		var fileApplies = [];
		if (file && (list.length || gals.length || Object.keys(photoChanges).length || cardList.length || hideSets().length || richChangeCount() || pdfChangeCount())) {
			fileApplies.push({ file: file, apply: apply });
		}
		if (logoChange) {
			fileApplies.push({ file: SITE_FILE, apply: function (data) {
				if (logoChange.remove) { data.logo = ''; return; }
				var name = uploadName('logo');
				images.push({ path: name, blob: logoChange.blob });
				data.logo = '/' + name;
			} });
		}
		if (!fileApplies.length && file) fileApplies.push({ file: file, apply: function () {} });
		var hadLogoChange = !!logoChange;
		var watchFile = fileApplies[0].file;

		commitMulti(fileApplies, images, message).then(function (saved) {
			list.forEach(function (f) { f.original = textOf(f); f.html = f.el.innerHTML; });
			photoChanges = {};
			galleries.forEach(function (g) { g.changed = false; });
			cardLists.forEach(function (c) { c.changed = false; });
			hideFields.forEach(function (h) { h.original = h.now; });
			pdfChanges = {};
			logoChange = null;
			if (structural || hadLogoChange) needReload = true;
			stop();
			var want = JSON.stringify(saved[watchFile]);
			watchLive(watchFile, function (live) { return JSON.stringify(live) === want; }, 'Saved.');
		}).catch(function (e) {
			if (e.status === 401) say('Your login has expired. Open the full editor, log in again, then come back and save.', 'error');
			else if (e.status === 403 || e.status === 404) say('Your GitHub account is not allowed to change this website. Ask the site administrator to add you.', 'error');
			else say('Not saved: ' + e.message + '. Check your internet connection and press Save again.', 'error');
		}).then(function () { saveBtn.disabled = locked(); });
	}

	/* One save = one commit, even across several JSON files (e.g. a page's own text plus the global
	   logo in site.json) and any number of photos: the "git data" API builds blobs -> one tree ->
	   one commit -> moves main. If someone else saved a moment earlier, every file's newest content
	   is read again and the changes are applied on top, in the same commit. */
	function gh(path, opts) { return api('https://api.github.com/repos/' + REPO + path, opts); }
	function commitMulti(fileApplies, images, message, attempt) {
		return Promise.all(images.map(function (im) {
			if (im.sha) return im;
			return blobToBase64(im.blob).then(function (b64) {
				return gh('/git/blobs', { method: 'POST', body: JSON.stringify({ content: b64, encoding: 'base64' }) });
			}).then(function (r) { im.sha = r.sha; return im; });
		})).then(function () {
			return gh('/git/ref/heads/' + BRANCH);
		}).then(function (ref) {
			var head = ref.object.sha;
			return Promise.all(
				[gh('/git/commits/' + head)].concat(fileApplies.map(function (fa) { return api(API + fa.file + '?ref=' + head); }))
			).then(function (r) {
				var tree = images.map(function (im) { return { path: im.path, mode: '100644', type: 'blob', sha: im.sha }; });
				var result = {};
				var anyChange = images.length > 0;
				fileApplies.forEach(function (fa, i) {
					var oldText = fromBase64(r[i + 1].content);
					var data = JSON.parse(oldText);
					fa.apply(data);
					result[fa.file] = data;
					var newText = JSON.stringify(data, null, 2) + '\n';
					if (newText.replace(/\r\n/g, '\n') !== oldText.replace(/\r\n/g, '\n')) anyChange = true;
					tree.push({ path: fa.file, mode: '100644', type: 'blob', content: newText });
				});
				if (!anyChange) return result; // nothing really changed (e.g. a card added then removed): never make an empty commit
				return gh('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: r[0].tree.sha, tree: tree }) })
					.then(function (t) { return gh('/git/commits', { method: 'POST', body: JSON.stringify({ message: message, tree: t.sha, parents: [head] }) }); })
					.then(function (c) { return gh('/git/refs/heads/' + BRANCH, { method: 'PATCH', body: JSON.stringify({ sha: c.sha, force: false }) }); })
					.then(function () { return result; });
			});
		}).catch(function (e) {
			if ((e.status === 422 || e.status === 409) && (attempt || 0) < 3) return commitMulti(fileApplies, images, message, (attempt || 0) + 1);
			throw e;
		});
	}
	function commitPage(file, apply, images, message, attempt) {
		return commitMulti([{ file: file, apply: apply }], images, message, attempt).then(function (r) { return r[file]; });
	}

	/* ---------- Photos on the page ----------
	   In edit mode every photo that comes from the page's content file gets a "Change photo" button.
	   Gallery photos can also be added, removed and moved. The new photo is shrunk in the browser
	   (1600 px longest side, like the full editor), then uploaded together with the words in ONE save. */
	var MAX_SIDE = 1600, QUALITY = 0.82;
	var photoChanges = {};   // path of the photo field -> { blob, url, alt, altPath }
	var galleries = [];      // { el, arr, key, items: [{ orig } | { add: { blob, url, alt } }] }
	var photoUi = [];        // buttons and toolbars added in edit mode (removed on stop)

	function shrinkPhoto(file) {
		return new Promise(function (resolve, reject) {
			var url = URL.createObjectURL(file);
			var img = new Image();
			img.onload = function () {
				var scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
				var c = document.createElement('canvas');
				c.width = Math.max(1, Math.round(img.naturalWidth * scale));
				c.height = Math.max(1, Math.round(img.naturalHeight * scale));
				var ctx = c.getContext('2d');
				ctx.fillStyle = '#fff';
				ctx.fillRect(0, 0, c.width, c.height);
				ctx.drawImage(img, 0, 0, c.width, c.height);
				URL.revokeObjectURL(url);
				c.toBlob(function (b) { b ? resolve(b) : reject(new Error('could not read the photo')); }, 'image/jpeg', QUALITY);
			};
			img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('this file is not a photo we can read (use JPG or PNG)')); };
			img.src = url;
		});
	}

	function altPathFor(path) {
		var m = /^(.*?)(\.|^)(image|photo|img|src)$/.exec(path);
		var base = path.replace(/\.?(image|photo)$/, '');
		var data = window.__bitData || {};
		var candidates = [base ? base + '.alt' : 'alt', path + 'Alt', path.replace(/(image|photo)$/, '$1Alt'), base ? base + '.imageAlt' : 'imageAlt'];
		for (var i = 0; i < candidates.length; i++) if (getPath(data, candidates[i]) !== undefined) return candidates[i];
		return null;
	}

	/* The photo picker: choose a file, see it, describe it, use it. */
	function pickPhoto(title, altWanted, currentAlt) {
		return new Promise(function (resolve) {
			var input = document.createElement('input');
			input.type = 'file';
			input.accept = 'image/*';
			input.addEventListener('change', function () {
				var file = input.files && input.files[0];
				if (!file) { resolve(null); return; }
				var box = el('div', 'bit-photo-dialog');
				var card = el('div', 'bit-photo-card');
				card.appendChild(el('h2', '', title));
				var status = el('p', 'bit-photo-note', 'Getting the photo ready…');
				card.appendChild(status);
				box.appendChild(card);
				document.body.appendChild(box);
				shrinkPhoto(file).then(function (blob) {
					var url = URL.createObjectURL(blob);
					status.textContent = 'This is how it will look. It fills its space on the page; the edges that do not fit are trimmed.';
					var prev = el('div', 'bit-photo-preview');
					prev.style.setProperty('--photo', 'url("' + url + '")');
					var im = document.createElement('img');
					im.src = url;
					im.alt = '';
					prev.appendChild(im);
					card.insertBefore(prev, status);
					var alt = null;
					if (altWanted) {
						var lab = el('label', 'bit-photo-alt', 'Describe the photo in a few words (read aloud to blind visitors, and helps Google):');
						alt = document.createElement('input');
						alt.type = 'text';
						alt.value = currentAlt || '';
						alt.placeholder = 'For example: Residents planting tomatoes in the garden';
						lab.appendChild(alt);
						card.appendChild(lab);
					}
					var row = el('div', 'bit-photo-btns');
					var no = el('button', 'bit-photo-cancel', 'Cancel');
					var yes = el('button', 'bit-photo-use', 'Use this photo');
					no.type = yes.type = 'button';
					row.appendChild(no);
					row.appendChild(yes);
					card.appendChild(row);
					no.addEventListener('click', function () { box.remove(); URL.revokeObjectURL(url); resolve(null); });
					yes.addEventListener('click', function () { box.remove(); resolve({ blob: blob, url: url, alt: alt ? alt.value.trim() : null }); });
					yes.focus();
				}).catch(function (e) {
					status.textContent = 'Sorry, ' + e.message + '.';
					var ok = el('button', 'bit-photo-cancel', 'Close');
					ok.type = 'button';
					ok.addEventListener('click', function () { box.remove(); resolve(null); });
					card.appendChild(ok);
				});
			});
			input.click();
		});
	}

	function setFill(img, url) {
		var host = img.closest('a, .program-photo, .pa-hero, .pa-trio-item') || img.parentElement;
		if (host) host.style.setProperty('--photo', 'url("' + url + '")');
	}

	function addUi(node) { photoUi.push(node); return node; }

	function changeButton(host, label, onClick) {
		host.classList.add('bit-photo-host');
		var b = addUi(el('button', 'bit-photo-btn', label));
		b.type = 'button';
		b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); onClick(); });
		host.appendChild(b);
		return b;
	}

	function photosStart() {
		// 1) Galleries: add, remove, move
		galleries = [];
		document.querySelectorAll('.gallery[data-cms-list]').forEach(function (g) {
			var gal = { el: g, arr: g.getAttribute('data-cms-list'), key: g.getAttribute('data-cms-key') || 'image', items: [] };
			var figs = Array.prototype.filter.call(g.children, function (c) { return c.classList.contains('gallery-item'); });
			figs.forEach(function (fig, i) { fig.__bit = { orig: i }; gal.items.push(fig.__bit); galleryTools(gal, fig); });
			var add = addUi(el('button', 'bit-gallery-add', '+ Add photos (pick one or many)'));
			add.type = 'button';
			add.addEventListener('click', function () { addToGallery(gal); });
			g.appendChild(add);
			galleries.push(gal);
		});
		// 2) Every other photo: change it
		document.querySelectorAll('img[data-cms-img]').forEach(function (img) {
			if (img.closest('.gallery[data-cms-list]') || img.closest('[data-hero-film]') || img.closest('[data-cms-item]')) return;
			var path = img.getAttribute('data-cms-img');
			var host = img.closest('figure, .program-photo, .pa-hero, .pa-trio-item, .stage-photo, .story-photo, .vision-photo, .board-photo, .founders-frame, .book-cover-link') || img.parentElement;
			changeButton(host, 'Change photo', function () { changePhoto(img, path); });
		});
	}

	function changePhoto(img, path) {
		if (locked()) { applyLock(); return; }
		var altPath = altPathFor(path);
		pickPhoto('Change this photo', !!altPath, '').then(function (r) {
			if (!r) return;
			photoChanges[path] = { blob: r.blob, url: r.url, alt: r.alt, altPath: altPath, img: img, oldSrc: photoChanges[path] ? photoChanges[path].oldSrc : img.getAttribute('src') };
			img.src = r.url;
			img.removeAttribute('srcset');
			setFill(img, r.url);
			img.classList.add('bit-photo-changed');
			markChanged();
		});
	}

	function galleryTools(gal, fig) {
		var bar = addUi(el('div', 'bit-gallery-tools'));
		[['◀', 'Move left', -1], ['▶', 'Move right', 1], ['✕', 'Remove this photo', 0]].forEach(function (t) {
			var b = el('button', '', t[0]);
			b.type = 'button';
			b.title = b.ariaLabel = t[1];
			b.setAttribute('aria-label', t[1]);
			b.addEventListener('click', function (e) {
				e.preventDefault(); e.stopPropagation();
				if (t[2] === 0) removeFromGallery(gal, fig); else moveInGallery(gal, fig, t[2]);
			});
			bar.appendChild(b);
		});
		fig.classList.add('bit-photo-host');
		fig.appendChild(bar);
		var img = fig.querySelector('img');
		if (img && fig.__bit.orig !== undefined) {
			var path = gal.arr + '[' + fig.__bit.orig + '].' + gal.key;
			changeButton(fig, img ? 'Change photo' : 'Add photo', function () { changePhoto(img, path); });
		} else if (!img && fig.__bit.orig !== undefined) {
			changeButton(fig, 'Add photo here', function () {
				var path = gal.arr + '[' + fig.__bit.orig + '].' + gal.key;
				var ph = fig.querySelector('.gallery-placeholder');
				var im = document.createElement('img');
				im.alt = '';
				pickPhoto('Add a photo here', !!altPathFor(path), '').then(function (r) {
					if (!r) return;
					im.src = r.url;
					if (ph) ph.replaceWith(im); else fig.insertBefore(im, fig.firstChild);
					fig.classList.remove('is-placeholder');
					photoChanges[path] = { blob: r.blob, url: r.url, alt: r.alt, altPath: altPathFor(path), img: im, added: true, fig: fig, ph: ph };
					markChanged();
				});
			});
		}
	}

	function figsOf(gal) { return Array.prototype.filter.call(gal.el.children, function (c) { return c.classList.contains('gallery-item') && !c.hidden; }); }

	function moveInGallery(gal, fig, dir) {
		if (locked()) { applyLock(); return; }
		var figs = figsOf(gal);
		var i = figs.indexOf(fig), j = i + dir;
		if (j < 0 || j >= figs.length) return;
		if (dir < 0) gal.el.insertBefore(fig, figs[j]); else gal.el.insertBefore(figs[j], fig);
		gal.items = figsOf(gal).map(function (f) { return f.__bit; });
		gal.changed = true;
		markChanged();
	}

	function removeFromGallery(gal, fig) {
		if (locked()) { applyLock(); return; }
		if (!confirm('Remove this photo from the gallery? (You can bring it back later from History.)')) return;
		fig.hidden = true;
		gal.items = figsOf(gal).map(function (f) { return f.__bit; });
		gal.changed = true;
		markChanged();
	}

	/* Several photos at once: the file picker allows selecting many (Ctrl/Shift-click, or Ctrl+A in the folder).
	   Each one is shrunk in the browser (1600 px, JPEG) before it is kept, so the repository stays small. */
	function pickMany(title) {
		return new Promise(function (resolve) {
			var input = document.createElement('input');
			input.type = 'file';
			input.accept = 'image/*';
			input.multiple = true;
			input.addEventListener('change', function () {
				var files = Array.prototype.slice.call(input.files || []);
				if (!files.length) { resolve([]); return; }
				var box = el('div', 'bit-photo-dialog');
				var card = el('div', 'bit-photo-card');
				card.appendChild(el('h2', '', title));
				var status = el('p', 'bit-photo-note', 'Getting ' + files.length + (files.length === 1 ? ' photo' : ' photos') + ' ready…');
				card.appendChild(status);
				box.appendChild(card);
				document.body.appendChild(box);
				var done = [], skipped = [];
				files.reduce(function (chain, file, i) {
					return chain.then(function () {
						status.textContent = 'Shrinking photo ' + (i + 1) + ' of ' + files.length + '…';
						return shrinkPhoto(file).then(function (blob) {
							done.push({ blob: blob, url: URL.createObjectURL(blob), alt: '' });
						}, function () { skipped.push(file.name); });
					});
				}, Promise.resolve()).then(function () {
					box.remove();
					if (skipped.length) alert('These files could not be used (use JPG or PNG photos): ' + skipped.join(', '));
					resolve(done);
				});
			});
			input.click();
		});
	}

	function addToGallery(gal) {
		if (locked()) { applyLock(); return; }
		pickMany('Adding photos to this gallery').then(function (list) {
			if (!list.length) return;
			list.forEach(function (r) {
				var fig = el('figure', 'gallery-item bit-photo-new');
				var a = el('a');
				a.style.setProperty('--photo', 'url("' + r.url + '")');
				var im = document.createElement('img');
				im.src = r.url;
				im.alt = '';
				a.appendChild(im);
				fig.appendChild(a);
				fig.__bit = { add: r };
				gal.el.insertBefore(fig, gal.el.querySelector('.bit-gallery-add'));
				galleryTools(gal, fig);
			});
			gal.items = figsOf(gal).map(function (f) { return f.__bit; });
			gal.changed = true;
			markChanged();
		});
	}

	function photoChangeCount() {
		return Object.keys(photoChanges).length + galleries.filter(function (g) { return g.changed; }).length;
	}

	/* ---------- Generic card lists ----------
	   Any container with data-cms-list="path.to.array" that is NOT a .gallery (plain photo
	   galleries keep the simpler mechanism above). Each existing item is a direct child marked
	   data-cms-item. In Edit Mode every item gets a "Remove" button (even the only one), and the
	   list gets an "Add" button that clones the last item as a blank card: its data-cms fields
	   become typeable immediately and its optional photo gets an "Add photo" slot. Nothing here
	   is wired into a live page yet (that is Phase 2B); this only runs where that markup exists.
	   See CMS-ENGINE.md. */
	var cardLists = [];

	/* "products.areas[0].help.items[2].item" -> "item" (the key inside THIS item: the part after
	   its own list's index, which is always the LAST "[n]." in the path, not the first). */
	function relKey(fullPath) {
		var i = fullPath.lastIndexOf(']');
		return i === -1 ? fullPath.split('.').pop() : fullPath.slice(i + 2);
	}

	function cardLiveItems(cl) {
		return Array.prototype.filter.call(cl.el.children, function (c) { return c.__bitCard && !c.hidden; });
	}

	function cardsStart() {
		cardLists = [];
		document.querySelectorAll('[data-cms-list]').forEach(function (list) {
			if (list.classList.contains('gallery')) return; // handled by photosStart above
			var kids = Array.prototype.filter.call(list.children, function (c) { return c.hasAttribute('data-cms-item'); });
			// scripts/build.js can bake one permanently-hidden [data-cms-item-template] card, with
			// data-cms="<field>" on each field, as a clean shape for "+ Add" to clone (see
			// CMS-ENGINE.md) — used whenever present, even if real items already exist, since a kept
			// item's own fields are plain comment-bound text, not independently editable once cloned.
			var tmplEl = list.querySelector(':scope > [data-cms-item-template]');
			if (!kids.length && !tmplEl) return;
			var cl = { el: list, arr: list.getAttribute('data-cms-list'), label: list.getAttribute('data-cms-item-label') || 'item', items: [] };
			cl.template = (tmplEl || kids[kids.length - 1]).cloneNode(true);
			cl.template.removeAttribute('data-cms-item-template');
			cl.template.setAttribute('data-cms-item', '');
			cl.template.hidden = false;
			cl.emptyNote = list.querySelector(':scope > [data-cms-empty-note]');
			kids.forEach(function (k, i) { k.__bitCard = { orig: i }; cl.items.push(k.__bitCard); cardTools(cl, k); });
			var add = addUi(el('button', 'bit-card-add', '+ Add ' + cl.label));
			add.type = 'button';
			add.addEventListener('click', function () { addCard(cl); });
			list.appendChild(add);
			cardLists.push(cl);
			updateEmptyNote(cl);
		});
	}

	function updateEmptyNote(cl) {
		if (cl.emptyNote) cl.emptyNote.hidden = cardLiveItems(cl).length > 0;
	}

	function cardTools(cl, itemEl) {
		var bar = addUi(el('div', 'bit-card-tools'));
		bar.setAttribute('contenteditable', 'false'); // a card that is itself a typeable line (a list item) would otherwise swallow the click
		var rm = el('button', 'bit-card-remove', '✕ Remove');
		rm.type = 'button';
		rm.addEventListener('click', function (e) {
			e.preventDefault(); e.stopPropagation();
			removeCard(cl, itemEl);
		});
		bar.appendChild(rm);
		itemEl.classList.add('bit-card-host');
		itemEl.appendChild(bar);
		if (itemEl.__bitCard.add) return; // a new card's photo slot is wired in addCard()
		var img = itemEl.querySelector('[data-cms-img]');
		if (img) changeButton(img.closest('[data-cms-opt]') || img.parentElement, 'Change photo', function () { changePhoto(img, img.getAttribute('data-cms-img')); });
	}

	function removeCard(cl, itemEl) {
		if (locked()) { applyLock(); return; }
		var left = cardLiveItems(cl).length;
		if (left <= 1 && !confirm('Remove this card? The list will be empty until you add another.')) return;
		else if (left > 1 && !confirm('Remove this card? (You can bring it back later from History.)')) return;
		itemEl.hidden = true;
		cl.changed = true;
		updateEmptyNote(cl);
		markChanged();
	}

	function addCard(cl) {
		if (locked()) { applyLock(); return; }
		var clone = cl.template.cloneNode(true);
		clone.querySelectorAll('.bit-card-tools, .bit-photo-btn, .bit-gallery-tools').forEach(function (n) { n.remove(); });
		clone.classList.remove('bit-card-host', 'bit-photo-host', 'bit-edit-changed');
		var draft = {};
		var fieldEls = Array.prototype.slice.call(clone.querySelectorAll('[data-cms]'));
		if (clone.hasAttribute('data-cms')) fieldEls.push(clone); // a single-field item (e.g. a plain <li>)
		fieldEls.forEach(function (f) {
			var key = relKey(f.getAttribute('data-cms'));
			f.removeAttribute('data-cms');
			f.setAttribute('data-cms-pending', key);
			if (f.hasAttribute('data-cms-date')) { // an event date on a new card: pick it on the calendar
				var di = makeDateInput('');
				f.textContent = '';
				f.appendChild(di);
				f.classList.add('bit-edit-field');
				if (f.parentElement) f.parentElement.classList.remove('is-empty');
				draft[key] = '';
				di.addEventListener('input', function () { draft[key] = di.value; clone.setAttribute('data-event-date', di.value); refreshBadges(); markChanged(); });
				return;
			}
			// Keep the template's own starting text (e.g. "TBD", "New event") instead of blanking it:
			// it becomes the saved value if the editor leaves the field untouched.
			f.classList.add('bit-edit-field');
			try { f.contentEditable = 'plaintext-only'; } catch (e) { f.contentEditable = 'true'; }
			if (f.contentEditable !== 'plaintext-only') f.contentEditable = 'true';
			f.spellcheck = true;
			draft[key] = f.textContent.replace(/[\s\u00a0]+/g, ' ').trim();
			f.addEventListener('input', function () { draft[key] = f.textContent.replace(/[\s\u00a0]+/g, ' ').trim(); markChanged(); });
		});
		// A multi-paragraph body on a new card (an FAQ answer, a house rule) is typeable right away too.
		clone.querySelectorAll('[data-cms-rich]').forEach(function (b) {
			var key = relKey(b.getAttribute('data-cms-rich'));
			b.removeAttribute('data-cms-rich');
			b.setAttribute('data-cms-rich-pending', key);
			b.classList.add('bit-edit-field', 'bit-edit-rich');
			b.contentEditable = 'true';
			b.spellcheck = true;
			draft[key] = richSource(b);
			b.addEventListener('input', function () { draft[key] = richSource(b); markChanged(); });
		});
		var cardObj = { add: true, draft: draft, photo: null };
		var img = clone.querySelector('[data-cms-img]');
		if (img) {
			var imgKey = relKey(img.getAttribute('data-cms-img'));
			img.removeAttribute('data-cms-img');
			img.removeAttribute('src');
			img.removeAttribute('srcset');
			var host = img.closest('[data-cms-opt]') || img.parentElement;
			if (host) host.classList.add('is-empty');
			changeButton(host || img, 'Add photo', function () {
				pickPhoto('Add a photo to this card', false, '').then(function (r) {
					if (!r) return;
					img.src = r.url;
					if (host) { host.classList.remove('is-empty'); setFill(img, r.url); }
					cardObj.photo = { blob: r.blob, key: imgKey };
					markChanged();
				});
			});
		}
		clone.__bitCard = cardObj;
		cl.el.insertBefore(clone, cl.el.querySelector('.bit-card-add'));
		cardTools(cl, clone);
		cl.items.push(cardObj);
		cl.changed = true;
		updateEmptyNote(cl);
		markChanged();
	}

	function cardChangeCount() { return cardLists.filter(function (c) { return c.changed; }).length; }

	function cardsStop() {
		document.querySelectorAll('.bit-card-host').forEach(function (h) { h.classList.remove('bit-card-host'); });
	}

	function cardsReset() {
		cardLists.forEach(function (cl) {
			Array.prototype.filter.call(cl.el.children, function (c) { return c.__bitCard; }).forEach(function (c) {
				if (c.__bitCard.add) c.remove(); else c.hidden = false;
			});
			cl.changed = false;
			updateEmptyNote(cl);
		});
	}

	/* Builds the save-time payload for every changed card list: { arr, items } where items are
	   either { orig } (keep the original object, already edited in place by the normal text-field
	   paths above) or { draft, photoKey } for a brand-new card. Any new photo is queued into images[]. */
	function cardSaves(images) {
		return cardLists.filter(function (c) { return c.changed; }).map(function (cl) {
			var items = cardLiveItems(cl).map(function (k) {
				if (k.__bitCard.orig !== undefined) return { orig: k.__bitCard.orig };
				var out = { draft: k.__bitCard.draft };
				var p = k.__bitCard.photo;
				if (p) {
					var name = uploadName('');
					images.push({ path: name, blob: p.blob });
					out.photoKey = p.key;
					out.photoPath = '/' + name;
				}
				return out;
			});
			return { arr: cl.arr, items: items };
		});
	}

	/* ---------- "X out" hide / restore ----------
	   data-cms-hide="json.boolPath" on an optional block. scripts/build.js (Phase 2B) hides the
	   block on the public site when that value is true. In Edit Mode the block always shows (so
	   nobody edits a section they can't see), dimmed with a small "Hidden section — Restore" bar
	   when it is currently hidden, or a quiet "✕ Hide this section" button when it is showing.
	   Nothing is actually hidden until Save. See CMS-ENGINE.md. */
	var hideFields = [];

	function hideStart() {
		hideFields = [];
		document.querySelectorAll('[data-cms-hide]').forEach(function (elx) {
			// data-cms-hide-shown marks a field that means "shown" (e.g. an existing "show" boolean),
			// the opposite of the attribute's own name; hideSets() saves the inverted value for those.
			var invert = elx.hasAttribute('data-cms-hide-shown');
			// Some sections are hidden by a baked <style> rule (visibility(), scripts/build.js) rather
			// than the hidden attribute itself; computed display catches that too.
			var was = !!elx.hidden || getComputedStyle(elx).display === 'none';
			if (was) {
				elx.hidden = false;
				// A baked <style>#id{display:none!important} rule (visibility(), scripts/build.js) would
				// still win over clearing the attribute; an inline !important override beats it instead.
				if (getComputedStyle(elx).display === 'none') elx.style.setProperty('display', 'block', 'important');
			}
			var hf = { el: elx, path: elx.getAttribute('data-cms-hide'), invert: invert, original: was, now: was };
			elx.classList.add('bit-hide-host');
			elx.classList.toggle('bit-hide-pending', was);
			var bar = addUi(el('div', 'bit-hide-bar'));
			var msg = el('span', 'bit-hide-label', was ? 'Hidden section' : '');
			var btn = el('button', 'bit-hide-toggle', was ? 'Restore' : '✕ Hide this section');
			btn.type = 'button';
			btn.addEventListener('click', function (e) {
				e.preventDefault(); e.stopPropagation();
				if (locked()) { applyLock(); return; }
				hf.now = !hf.now;
				elx.classList.toggle('bit-hide-pending', hf.now);
				msg.textContent = hf.now ? 'Hidden section' : '';
				btn.textContent = hf.now ? 'Restore' : '✕ Hide this section';
				markChanged();
			});
			bar.appendChild(msg);
			bar.appendChild(btn);
			elx.insertBefore(bar, elx.firstChild);
			hf.bar = bar;
			hideFields.push(hf);
		});
	}
	function hideChangeCount() { return hideFields.filter(function (h) { return h.now !== h.original; }).length; }
	function hideStop() {
		hideFields.forEach(function (h) {
			h.el.classList.remove('bit-hide-host', 'bit-hide-pending');
			h.el.style.removeProperty('display');
			h.el.hidden = h.original;
		});
	}
	function hideReset() {
		hideFields.forEach(function (h) {
			h.now = h.original;
			h.el.classList.toggle('bit-hide-pending', h.original);
			if (h.bar) { h.bar.querySelector('.bit-hide-label').textContent = h.original ? 'Hidden section' : ''; h.bar.querySelector('.bit-hide-toggle').textContent = h.original ? 'Restore' : '✕ Hide this section'; }
		});
	}
	function hideSets() {
		return hideFields.filter(function (h) { return h.now !== h.original; }).map(function (h) { return { path: h.path, value: h.invert ? !h.now : h.now }; });
	}

	/* ---------- Multi-paragraph bodies (FAQ answers, house rules) ----------
	   data-cms-rich="json.path" on the block that holds the rendered paragraphs and lists. The whole
	   block becomes typeable: Enter starts a new paragraph, a line beginning "- " becomes a bullet.
	   On save it is turned back into the plain source text scripts/build.js reads (blank line between
	   paragraphs, "- " per bullet), so existing formatting round-trips instead of being flattened. */
	var richFields = [];

	// The inverse of richText() in scripts/build.js: DOM back to the plain text stored in the JSON.
	function richSource(elx) {
		var parts = [];
		Array.prototype.forEach.call(elx.children, function (node) {
			if (node.tagName === 'UL' || node.tagName === 'OL') {
				var lines = Array.prototype.map.call(node.children, function (li) { return '- ' + oneLine(li.textContent); }).filter(function (l) { return l !== '- '; });
				if (lines.length) parts.push(lines.join('\n'));
			} else {
				var t = oneLine(node.textContent);
				if (t) parts.push(t);
			}
		});
		if (!parts.length) {
			var only = oneLine(elx.textContent);
			if (only) parts.push(only);
		}
		return parts.join('\n\n');
	}
	function oneLine(s) { return String(s == null ? '' : s).replace(/[\s\u00a0]+/g, ' ').trim(); }

	function richStart() {
		richFields = [];
		document.querySelectorAll('[data-cms-rich]').forEach(function (elx) {
			var rf = { el: elx, path: elx.getAttribute('data-cms-rich'), original: richSource(elx), html: elx.innerHTML };
			// A fold has to be open for its body to be typed in; it is put back as it was on stop.
			var fold = elx.closest('details');
			if (fold && !fold.open) { rf.fold = fold; fold.open = true; }
			elx.classList.add('bit-edit-field', 'bit-edit-rich');
			elx.contentEditable = 'true';
			elx.spellcheck = true;
			elx.addEventListener('input', markChanged);
			richFields.push(rf);
		});
	}
	function richStop() {
		richFields.forEach(function (rf) {
			rf.el.removeAttribute('contenteditable');
			rf.el.classList.remove('bit-edit-field', 'bit-edit-rich', 'bit-edit-changed');
			if (rf.fold) rf.fold.open = false;
		});
	}
	function richReset() { richFields.forEach(function (rf) { rf.el.innerHTML = rf.html; rf.el.classList.remove('bit-edit-changed'); }); }
	function richChanged() { return richFields.filter(function (rf) { return richSource(rf.el) !== rf.original; }); }
	function richChangeCount() { return richChanged().length; }
	function richSets() { return richChanged().map(function (rf) { return { path: rf.path, value: richSource(rf.el) }; }); }

	/* ---------- Event dates ----------
	   data-cms-date on the span that shows an event's date. In edit mode it becomes a real calendar picker
	   (<input type="date">); the value saved is YYYY-MM-DD, and the card's Upcoming label follows the date live. */
	function refreshBadges() { if (window.bitEventBadges) window.bitEventBadges(); }
	function makeDateInput(iso) {
		var di = document.createElement('input');
		di.type = 'date';
		di.className = 'bit-date-input';
		di.value = iso || '';
		di.setAttribute('aria-label', 'Event date');
		return di;
	}
	function dateFieldStart(f) {
		var card = f.el.closest('.event-card');
		f.original = f.el.getAttribute('data-iso') || '';
		f.html = f.el.innerHTML;
		f.cardIso = card ? card.getAttribute('data-event-date') || '' : '';
		var di = makeDateInput(f.original);
		f.el.textContent = '';
		f.el.appendChild(di);
		f.el.classList.add('bit-edit-field');
		if (f.el.parentElement) f.el.parentElement.classList.remove('is-empty');
		di.addEventListener('input', function () {
			if (card) card.setAttribute('data-event-date', di.value);
			refreshBadges();
			markChanged();
		});
	}
	function dateFieldStop(f) {
		var D = window.BIT_DATE, di = f.el.querySelector('input.bit-date-input'), card = f.el.closest('.event-card');
		if (di) { // keep what was picked (a saved or pending value) as the shown date
			f.el.setAttribute('data-iso', di.value);
			f.el.textContent = di.value && D ? D.format(di.value) : '';
			if (card) card.setAttribute('data-event-date', di.value);
			if (f.el.parentElement) f.el.parentElement.classList.toggle('is-empty', !di.value);
		} else if (card && f.cardIso !== undefined) { // cancelled: the original text is back, so is the original label state
			card.setAttribute('data-event-date', f.cardIso);
		}
		refreshBadges();
	}

	/* ---------- In-page PDF upload ----------
	   data-cms-pdf="json.filePath" on a link. Opens a PDF-only file picker, uploads the raw bytes
	   (no re-encoding, unlike photos) as a git blob in the same commit, and points the link at it
	   with target="_blank" so it always opens in a new tab. See CMS-ENGINE.md. */
	var pdfChanges = {}; // path -> { blob, name }

	function pdfStart() {
		document.querySelectorAll('[data-cms-pdf]').forEach(function (a) {
			var path = a.getAttribute('data-cms-pdf');
			a.target = '_blank';
			a.rel = 'noopener';
			changeButton(a.closest('.bit-card-host, .pdf-card') || a.parentElement, a.getAttribute('href') ? 'Replace PDF' : 'Upload PDF', function () { pickPdf(a, path); });
		});
	}
	function pickPdf(a, path) {
		if (locked()) { applyLock(); return; }
		var input = document.createElement('input');
		input.type = 'file';
		input.accept = 'application/pdf,.pdf';
		input.addEventListener('change', function () {
			var file = input.files && input.files[0];
			if (!file) return;
			if (file.type && file.type !== 'application/pdf') { alert('Please choose a PDF file.'); return; }
			blobToBase64(file).then(function () {
				var url = URL.createObjectURL(file);
				var name = 'assets/images/uploads/' + (location.pathname.replace(/\/$/, '').split('/').pop() || 'home') + '-' + Date.now().toString(36) + '.pdf';
				pdfChanges[path] = { blob: file, name: name };
				a.href = url;
				markChanged();
			}).catch(function () { alert('That file could not be read. Try a different PDF.'); });
		});
		input.click();
	}
	function pdfChangeCount() { return Object.keys(pdfChanges).length; }
	function pdfStop() { /* links keep their preview href until reload after a save; nothing to tear down */ }
	function pdfReset() { pdfChanges = {}; }

	/* ---------- Global logo (site.json, independent of the current page file) ----------
	   The header/footer logo lives in site.json, not in this page's own content file, so it is
	   fetched and saved on its own, in the SAME commit as any other change if both happened
	   together. "Remove logo" clears it (the name still shows; see assets/js/main.js logoImg()). */
	var SITE_FILE = 'assets/content/site.json';
	var logoChange = null; // { blob } | { remove: true } | null

	function logoStart() {
		var host = document.querySelector('.brand');
		if (!host) return;
		var img = host.querySelector('img');
		changeButton(host, img ? 'Change logo' : 'Add logo', function () {
			pickPhoto('Change the site logo', false, '').then(function (r) {
				if (!r) return;
				logoChange = { blob: r.blob };
				if (!img) { img = document.createElement('img'); img.alt = ''; host.insertBefore(img, host.firstChild); }
				img.src = r.url;
				markChanged();
			});
		});
		if (img) {
			var rm = addUi(el('button', 'bit-photo-btn bit-logo-remove', '✕ Remove logo'));
			rm.type = 'button';
			rm.addEventListener('click', function (e) {
				e.preventDefault(); e.stopPropagation();
				if (locked()) { applyLock(); return; }
				if (!confirm('Remove the logo icon? The site name will still show.')) return;
				logoChange = { remove: true };
				img.remove();
				img = null;
				rm.remove();
				markChanged();
			});
			host.appendChild(rm);
		}
	}
	function logoStop() { }
	function logoReset() { logoChange = null; }

	function photosStop() {
		photoUi.forEach(function (n) { n.remove(); });
		photoUi = [];
		document.querySelectorAll('.bit-photo-host').forEach(function (h) { h.classList.remove('bit-photo-host'); });
	}

	function photosReset() {
		Object.keys(photoChanges).forEach(function (p) {
			var c = photoChanges[p];
			if (c.added && c.fig) { c.img.remove(); if (c.ph) c.fig.insertBefore(c.ph, c.fig.firstChild); c.fig.classList.add('is-placeholder'); }
			else if (c.img && c.oldSrc) { c.img.src = c.oldSrc; setFill(c.img, c.img.src); c.img.classList.remove('bit-photo-changed'); }
		});
		galleries.forEach(function (g) {
			var figs = Array.prototype.filter.call(g.el.children, function (c) { return c.classList.contains('gallery-item'); });
			figs.forEach(function (f) { if (f.__bit && f.__bit.add) f.remove(); else f.hidden = false; });
			figs.filter(function (f) { return f.__bit && f.__bit.orig !== undefined; })
				.sort(function (a, b) { return a.__bit.orig - b.__bit.orig; })
				.forEach(function (f) { g.el.appendChild(f); });
			g.changed = false;
		});
		photoChanges = {};
	}

	function uploadName(alt) {
		var page = (location.pathname.replace(/\/$/, '').split('/').pop() || 'home');
		var words = String(alt || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
		return 'assets/images/uploads/' + page + (words ? '-' + words : '') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5) + '.jpg';
	}

	function blobToBase64(blob) {
		return new Promise(function (resolve, reject) {
			var r = new FileReader();
			r.onload = function () { resolve(String(r.result).split(',')[1]); };
			r.onerror = reject;
			r.readAsDataURL(blob);
		});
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
						text.textContent = 'Live now. Everyone can see your change (took ' + secs + ' seconds).' + (needReload ? ' Reload the page before editing again.' : '');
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
				var n = anyChanges();
				say(n ? n + (n === 1 ? ' change' : ' changes') + ' not saved yet. You can save now.' : 'Click any outlined text and type to change it.');
			}
		}
		document.querySelectorAll('.bit-history-restore').forEach(function (b) { if (b.textContent === 'Restore') b.disabled = lock; });
		if (filmUi) filmLock();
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
		if (editing && anyChanges() && !confirm('You have changes on this page that are not saved. Restoring will throw them away. Continue?')) return;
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
			if (editing) { fields.forEach(function (f) { f.el.innerHTML = f.html; }); photosReset(); stop(); }
			needReload = true;
			watchLive(file, function (live) { return JSON.stringify(live) === JSON.stringify(old); }, 'Restored to the version from ' + label + '.');
		}).catch(function (e) {
			btn.disabled = false;
			btn.textContent = 'Restore';
			alert(e.status === 403 || e.status === 404 ? 'Your GitHub account is not allowed to change this website.' : 'Not restored: ' + e.message + '. Please try again.');
		});
	}

	document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeHistory(); });

	/* ---------- Slideshow editor (the story film at the top of the homepage) ----------
	   In edit mode the film gets an "Edit slideshow" button. It opens a window like a slide program:
	   the slides down the left (click one, drag or use ▲ ▼ to move it, ✕ to delete, + Add slide),
	   and the chosen slide big on the right, drawn exactly like the film draws it. Its words can be
	   typed right on the slide; its photos can be changed, added, removed
	   and moved. Save writes the whole slide list (film.scenes in home.json) in ONE save, with any
	   new photos, so History can undo it. The film's own code is not changed: it plays the new
	   list after the website publishes it. */
	var filmUi = null;     // the open window, or null
	var film = null;       // { scenes, board, sel, dirty, ratios }
	var FILM_WORDS = [['label', 'Small line', 'Small capital letters above the heading, e.g. Building', false],
		['heading', 'Heading', 'A few words, e.g. Block by block', false],
		['text', 'Text', 'One short sentence', true],
		['verse', 'Bible verse (optional)', 'Shown in italics under the text', true],
		['verseRef', 'Verse reference', 'e.g. Isaiah 61:11 (NKJV)', false]];
	var MAX_FILM_PHOTOS = 10;
	var FILM_POS = [['Centre', ''], ['Top', '50% 0%'], ['Bottom', '50% 100%'], ['Left', '0% 50%'], ['Right', '100% 50%']];

	function filmStart() {
		var box = document.querySelector('[data-hero-film]');
		if (!box || !meta('cms-data')) return;
		var b = addUi(el('button', 'bit-film-open', 'Edit slideshow'));
		b.type = 'button';
		b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); openFilm(); });
		box.appendChild(b);
		// The button alone makes the film look locked, so a click anywhere on the slide showing now
		// (its photos, its words, its verse) opens the slideshow editor on that same slide.
		box.addEventListener('click', function (e) {
			if (!editing || filmUi) return;
			if (e.target.closest('.bit-film-open, .bit-edit-bar, .bit-photo-dialog')) return;
			e.preventDefault();
			e.stopPropagation();
			openFilm(sceneIndexOf(e.target.closest('.film-slide')));
		}, true);
	}

	/* Which entry of film.scenes a slide on the page is: the film also draws an opening video, the
	   board slide and a closing video, and those are not scenes. */
	function sceneIndexOf(slide) {
		var box = document.querySelector('[data-hero-film]');
		if (!box) return 0;
		var scenes = Array.prototype.filter.call(box.querySelectorAll('.film-slide'), function (s) {
			return !s.classList.contains('film-video') && !s.classList.contains('film-board');
		});
		var at = scenes.indexOf(slide || box.querySelector('.film-slide.is-on'));
		return at < 0 ? 0 : at;
	}

	function clone(o) { return JSON.parse(JSON.stringify(o === undefined ? null : o)); }

	// width / height of every photo the film already shows, so the preview lays them out like the film
	function knownRatios() {
		var r = {};
		document.querySelectorAll('[data-hero-film] .film-card').forEach(function (c) {
			var im = c.querySelector('img');
			var src = im && (im.getAttribute('data-src') || im.getAttribute('src')) || '';
			if (src) r[src.replace(/^(\.\.\/|\.\/|\/)+/, '')] = +c.getAttribute('data-ar') || 0;
		});
		return r;
	}
	function photoSrc(p) { return p.url || ((window.BIT_SITE_ROOT || '/') + String(p.image || '').replace(/^\/+/, '')); }
	function ratioOf(p) { return p.ar || film.ratios[String(p.image || '').replace(/^\/+/, '')] || 1.3333; }

	function openFilm(want) {
		if (filmUi) return;
		var file = meta('cms-data');
		var wait = el('div', 'bit-photo-dialog');
		var card = el('div', 'bit-photo-card');
		card.appendChild(el('p', 'bit-photo-note', 'Opening the slideshow…'));
		wait.appendChild(card);
		document.body.appendChild(wait);
		api(API + file + '?ref=' + BRANCH).then(function (got) {
			var data = JSON.parse(fromBase64(got.content));
			var f = data.film || {};
			if (!Array.isArray(f.scenes)) throw new Error('the slideshow was not found in ' + file);
			film = {
				sel: 0, dirty: false, ratios: knownRatios(),
				scenes: f.scenes.map(function (sc) {
					return { orig: sc, words: wordsOf(sc), big: !!sc.big, frame: sc.frame === 'border' ? 'border' : 'soft',
						photos: (sc.photos || []).filter(function (p) { return p && p.image; }).map(function (p) { return { orig: p, image: p.image, alt: p.alt || '', pos: p.pos || '', scale: +p.scale || 1, dx: +p.dx || 0, dy: +p.dy || 0 }; }) };
				}),
				board: f.board ? { orig: f.board, words: wordsOf(f.board), show: f.board.show !== false } : null
			};
			if (want > 0 && want < film.scenes.length) film.sel = want;
			wait.remove();
			buildFilmWindow();
		}).catch(function (e) {
			card.textContent = '';
			card.appendChild(el('p', 'bit-photo-note', e.status === 401 ? 'Your login has expired. Open the full editor, log in again, then come back.' : 'Sorry, the slideshow could not be opened (' + e.message + '). Check your internet connection and try again.'));
			var ok = el('button', 'bit-photo-cancel', 'Close');
			ok.type = 'button';
			ok.addEventListener('click', function () { wait.remove(); });
			card.appendChild(ok);
		});
	}

	function wordsOf(o) {
		var w = {};
		FILM_WORDS.forEach(function (k) { w[k[0]] = typeof o[k[0]] === 'string' ? o[k[0]] : ''; });
		return w;
	}

	function filmChanged() {
		film.dirty = true;
		filmSay('', '');
		drawStrip();
	}

	function buildFilmWindow() {
		filmUi = el('div', 'bit-film-modal');
		filmUi.setAttribute('role', 'dialog');
		filmUi.setAttribute('aria-modal', 'true');
		filmUi.setAttribute('aria-label', 'Edit the slideshow');
		var win = el('div', 'bit-film-win');
		var head = el('div', 'bit-film-head');
		var h = el('div');
		h.appendChild(el('h2', '', 'Edit the slideshow'));
		h.appendChild(el('p', '', 'Click a slide to change it. Type right on the slide.'));
		head.appendChild(h);
		var x = el('button', 'bit-film-x', '×');
		x.type = 'button';
		x.setAttribute('aria-label', 'Close without saving');
		x.addEventListener('click', closeFilm);
		head.appendChild(x);
		win.appendChild(head);

		var body = el('div', 'bit-film-body');
		var side = el('div', 'bit-film-side');
		var strip = el('ol', 'bit-film-strip');
		side.appendChild(strip);
		var add = el('button', 'bit-film-add', '+ Add slide');
		add.type = 'button';
		add.addEventListener('click', addSlide);
		side.appendChild(add);
		body.appendChild(side);
		var main = el('div', 'bit-film-main');
		body.appendChild(main);
		win.appendChild(body);

		var foot = el('div', 'bit-film-foot');
		foot.appendChild(el('p', 'bit-film-msg'));
		var cancel = el('button', 'bit-film-cancel', 'Cancel');
		var save = el('button', 'bit-film-save', 'Save slideshow');
		cancel.type = save.type = 'button';
		cancel.addEventListener('click', closeFilm);
		save.addEventListener('click', saveFilm);
		var btns = el('div', 'bit-film-btns');
		btns.appendChild(cancel);
		btns.appendChild(save);
		foot.appendChild(btns);
		win.appendChild(foot);
		filmUi.appendChild(win);
		document.body.appendChild(filmUi);
		document.documentElement.classList.add('bit-film-open-page');
		drawStrip();
		drawSlide();
		filmLock();
		var first = strip.querySelector('button');
		if (first) first.focus();
	}

	function filmSay(text, kind) {
		if (!filmUi) return;
		var m = filmUi.querySelector('.bit-film-msg');
		if (!text && !kind) {
			if (locked()) { text = ownPending ? 'Your last change is still going live. You can keep working; Save will be ready when it says Live now.' : 'Another update is still going live. You can keep working; Save will be ready when it finishes.'; kind = 'wait'; }
			else text = film.dirty ? 'Changes not saved yet.' : 'No changes yet.';
		}
		m.textContent = text;
		m.className = 'bit-film-msg' + (kind ? ' is-' + kind : '');
	}

	function filmLock() {
		if (!filmUi) return;
		var save = filmUi.querySelector('.bit-film-save');
		if (save.getAttribute('data-busy')) return;
		save.disabled = locked();
		save.textContent = locked() ? 'Please wait…' : 'Save slideshow';
		var m = filmUi.querySelector('.bit-film-msg');
		if (!m.classList.contains('is-error')) filmSay('', '');
	}

	function closeFilm() {
		if (!filmUi) return;
		if (filmUi.querySelector('.bit-film-save').getAttribute('data-busy')) return;
		if (film.dirty && !confirm('Close the slideshow editor and throw away your slideshow changes?')) return;
		forgetFilm();
	}
	function forgetFilm() {
		if (film) film.scenes.forEach(function (sc) { sc.photos.forEach(function (p) { if (p.url) URL.revokeObjectURL(p.url); }); });
		if (filmUi) filmUi.remove();
		filmUi = null;
		film = null;
		document.documentElement.classList.remove('bit-film-open-page');
	}

	/* The list of slides down the left */
	var dragFrom = null;
	function drawStrip() {
		var strip = filmUi.querySelector('.bit-film-strip');
		strip.textContent = '';
		var count = film.scenes.length;
		film.scenes.forEach(function (sc, i) {
			var li = el('li', 'bit-film-thumb' + (film.sel === i ? ' is-sel' : ''));
			li.draggable = true;
			var pick = el('button', 'bit-film-pick');
			pick.type = 'button';
			pick.setAttribute('aria-label', 'Slide ' + (i + 1) + ': ' + (sc.words.heading || 'no heading yet'));
			if (film.sel === i) pick.setAttribute('aria-current', 'true');
			pick.appendChild(el('span', 'bit-film-num', String(i + 1)));
			var pic = el('span', 'bit-film-pic');
			if (sc.photos[0]) { var im = document.createElement('img'); im.src = photoSrc(sc.photos[0]); im.alt = ''; pic.appendChild(im); }
			pick.appendChild(pic);
			var t = el('span', 'bit-film-name', sc.words.heading || 'New slide');
			pick.appendChild(t);
			var n = sc.photos.length;
			pick.appendChild(el('span', 'bit-film-count' + (n < 2 ? ' is-short' : ''), n + (n === 1 ? ' photo' : ' photos')));
			pick.addEventListener('click', function () { film.sel = i; drawStrip(); drawSlide(); });
			li.appendChild(pick);
			var tools = el('span', 'bit-film-tools');
			[['▲', 'Move slide ' + (i + 1) + ' up', -1, i === 0], ['▼', 'Move slide ' + (i + 1) + ' down', 1, i === count - 1], ['✕', 'Delete slide ' + (i + 1), 0, count < 2]].forEach(function (b) {
				var btn = el('button', '', b[0]);
				btn.type = 'button';
				btn.title = b[1];
				btn.setAttribute('aria-label', b[1]);
				btn.disabled = b[3];
				btn.addEventListener('click', function (e) {
					e.stopPropagation();
					if (b[2]) moveSlide(i, i + b[2]); else deleteSlide(i);
				});
				tools.appendChild(btn);
			});
			li.appendChild(tools);
			li.addEventListener('dragstart', function (e) { dragFrom = i; li.classList.add('is-drag'); try { e.dataTransfer.setData('text/plain', String(i)); e.dataTransfer.effectAllowed = 'move'; } catch (x) { /* old browsers */ } });
			li.addEventListener('dragend', function () { dragFrom = null; li.classList.remove('is-drag'); });
			li.addEventListener('dragover', function (e) { if (dragFrom !== null) { e.preventDefault(); li.classList.add('is-over'); } });
			li.addEventListener('dragleave', function () { li.classList.remove('is-over'); });
			li.addEventListener('drop', function (e) { e.preventDefault(); li.classList.remove('is-over'); if (dragFrom !== null && dragFrom !== i) moveSlide(dragFrom, i); dragFrom = null; });
			strip.appendChild(li);
		});
		if (film.board) {
			var li = el('li', 'bit-film-thumb is-fixed' + (film.sel === 'board' ? ' is-sel' : ''));
			var pick = el('button', 'bit-film-pick');
			pick.type = 'button';
			pick.setAttribute('aria-label', 'Last slide: the board');
			pick.appendChild(el('span', 'bit-film-num', '★'));
			var bp = el('span', 'bit-film-pic');
			var bimg = document.querySelector('[data-hero-film] .film-founders-frame img');
			if (bimg) { var bi = document.createElement('img'); bi.src = bimg.getAttribute('src') || bimg.getAttribute('data-src'); bi.alt = ''; bp.appendChild(bi); }
			pick.appendChild(bp);
			pick.appendChild(el('span', 'bit-film-name', 'Last slide: our board'));
			pick.appendChild(el('span', 'bit-film-count', film.board.show ? 'Always last' : 'Hidden'));
			pick.addEventListener('click', function () { film.sel = 'board'; drawStrip(); drawSlide(); });
			li.appendChild(pick);
			strip.appendChild(li);
		}
	}

	function moveSlide(from, to) {
		if (to < 0 || to >= film.scenes.length || from === to) return;
		var sc = film.scenes.splice(from, 1)[0];
		film.scenes.splice(to, 0, sc);
		film.sel = to;
		filmChanged();
		drawSlide();
	}

	function deleteSlide(i) {
		if (film.scenes.length < 2) return;
		if (!confirm('Delete slide ' + (i + 1) + (film.scenes[i].words.heading ? ' ("' + film.scenes[i].words.heading + '")' : '') + '? (After saving, you can bring it back from History.)')) return;
		film.scenes.splice(i, 1);
		if (typeof film.sel === 'number') film.sel = Math.min(film.sel > i ? film.sel - 1 : film.sel, film.scenes.length - 1);
		filmChanged();
		drawSlide();
	}

	function addSlide() {
		var at = typeof film.sel === 'number' ? film.sel + 1 : film.scenes.length;
		film.scenes.splice(at, 0, { orig: null, words: { label: '', heading: '', text: '', verse: '', verseRef: '' }, big: false, frame: 'soft', photos: [] });
		film.sel = at;
		filmChanged();
		drawSlide();
		var h = filmUi.querySelector('.bit-film-fields [data-key="heading"]');
		if (h) h.focus();
	}

	/* One slide, drawn with the film's own classes so it looks exactly like the film */
	function slideClass(i) {
		var sc = film.scenes[i], n = sc.photos.length, duo = 0;
		for (var j = 0; j < i; j++) if (film.scenes[j].photos.length < 3) duo++;
		var layout = n >= 4 ? 'film-grow' : n === 3 ? 'film-trio' : 'film-duo' + (duo % 2 ? ' flip' : '');
		return 'film-slide ' + layout + (sc.big ? ' is-big' : '') + (sc.frame === 'border' ? ' frame-border' : '') + ' is-on text-in';
	}

	function storyBox(w, isBoard) {
		var story = el('div', 'film-story');
		function typed(tag, cls, key) {
			var s = el(tag, cls + ' bit-film-type', w[key]);
			s.setAttribute('data-key', key);
			var hint = FILM_WORDS.filter(function (k) { return k[0] === key; })[0];
			s.setAttribute('data-ph', hint ? hint[1] : '');
			try { s.contentEditable = 'plaintext-only'; } catch (e) { s.contentEditable = 'true'; }
			if (s.contentEditable !== 'plaintext-only') s.contentEditable = 'true';
			s.spellcheck = true;
			return s;
		}
		[['label', 'film-k'], ['heading', 'film-t'], ['text', 'film-b']].forEach(function (k) { story.appendChild(typed('span', k[1], k[0])); });
		if (!isBoard) {
			var v = el('span', 'film-v bit-film-verse');
			v.appendChild(typed('span', 'bit-film-vt', 'verse'));
			v.appendChild(typed('cite', 'bit-film-vc', 'verseRef'));
			story.appendChild(v);
		}
		return story;
	}

	/* Grab a photo anywhere on it and drop it where you like on the slide. Its place is saved as a
	   shift (a share of the photo area) from where the film would have put it. */
	function makeMovable(p, card) {
		card.classList.add('bit-film-movable');
		card.addEventListener('pointerdown', function (e) {
			if (e.button || e.target.closest('.bit-film-pctl')) return;
			e.preventDefault();
			var box = card.parentNode, br = box.getBoundingClientRect();
			var sx = e.clientX, sy = e.clientY, dx0 = p.dx || 0, dy0 = p.dy || 0, moved = false;
			try { card.setPointerCapture(e.pointerId); } catch (err) {}
			card.classList.add('is-moving');
			card.onpointermove = function (ev) {
				if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 4) return;
				moved = true;
				var nx = dx0 + (ev.clientX - sx) / br.width, ny = dy0 + (ev.clientY - sy) / br.height;
				p.dx = Math.max(-1, Math.min(1, Math.round(nx * 1000) / 1000));
				p.dy = Math.max(-1, Math.min(1, Math.round(ny * 1000) / 1000));
				card.setAttribute('data-dx', p.dx); card.setAttribute('data-dy', p.dy);
				film.dirty = true; filmSay('', ''); layoutPreview();
			};
			card.onpointerup = card.onpointercancel = function () {
				card.onpointermove = card.onpointerup = card.onpointercancel = null;
				card.classList.remove('is-moving');
			};
		});
		card.addEventListener('dblclick', function (e) {
			if (e.target.closest('.bit-film-pctl')) return;
			p.dx = 0; p.dy = 0; card.removeAttribute('data-dx'); card.removeAttribute('data-dy');
			film.dirty = true; filmSay('', ''); layoutPreview();
		});
	}

	/* The buttons that sit on each photo of the slide: X removes it, Change swaps it, the description
	   button names it, and the round handle in the corner drags it smaller or larger. */
	function photoControls(sc, p, k, card) {
		var ctl = el('div', 'bit-film-pctl');
		var x = el('button', 'bit-film-px', '✕');
		x.type = 'button'; x.title = 'Remove this photo'; x.setAttribute('aria-label', 'Remove photo ' + (k + 1));
		x.addEventListener('click', function (e) {
			e.preventDefault(); e.stopPropagation();
			var gone = sc.photos.splice(k, 1)[0];
			if (gone.url) URL.revokeObjectURL(gone.url);
			filmChanged(); drawSlide();
		});
		var ch = el('button', 'bit-film-pchange', 'Change');
		ch.type = 'button'; ch.title = 'Swap this photo for another';
		ch.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); changeFilmPhoto(sc, k); });
		var ds = el('button', 'bit-film-pdesc', '✎');
		ds.type = 'button'; ds.title = 'Describe this photo (for people who cannot see it)';
		ds.addEventListener('click', function (e) {
			e.preventDefault(); e.stopPropagation();
			var t = prompt('Describe this photo in a few words (for people who cannot see it):', p.alt || '');
			if (t === null) return;
			p.alt = t.trim(); film.dirty = true; filmSay('', '');
		});
		var h = el('span', 'bit-film-resize');
		h.title = 'Drag to make this photo smaller or larger';
		h.addEventListener('pointerdown', function (e) {
			e.preventDefault(); e.stopPropagation();
			try { h.setPointerCapture(e.pointerId); } catch (err) {}
			var r = card.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
			var d0 = Math.max(10, Math.hypot(e.clientX - cx, e.clientY - cy)), s0 = p.scale || 1;
			h.onpointermove = function (ev) {
				var s = Math.max(0.5, Math.min(1.3, Math.round(s0 * Math.hypot(ev.clientX - cx, ev.clientY - cy) / d0 * 20) / 20));
				if (s === p.scale) return;
				p.scale = s; card.setAttribute('data-scale', s);
				film.dirty = true; filmSay('', ''); layoutPreview();
			};
			h.onpointerup = h.onpointercancel = function () { h.onpointermove = null; h.onpointerup = null; h.onpointercancel = null; };
		});
		h.addEventListener('dblclick', function (e) { e.stopPropagation(); p.scale = 1; card.removeAttribute('data-scale'); film.dirty = true; filmSay('', ''); layoutPreview(); });
		[x, ch, ds, h].forEach(function (n) { ctl.appendChild(n); });
		return ctl;
	}

	function drawPreview() {
		var stage = filmUi.querySelector('.bit-film-stage');
		stage.textContent = '';
		var live = document.querySelector('[data-hero-film]');
		var ar = live && live.clientHeight ? live.clientWidth / live.clientHeight : 1.25;
		stage.style.setProperty('--ar', Math.max(1.05, Math.min(1.8, ar)).toFixed(3));
		var w = film.sel === 'board' ? film.board.words : film.scenes[film.sel].words;
		var slide;
		if (film.sel === 'board') {
			var orig = live && live.querySelector('.film-board');
			slide = orig ? orig.cloneNode(true) : el('div', 'film-slide film-board');
			slide.className = 'film-slide film-board is-on text-in';
			slide.removeAttribute('aria-hidden');
			slide.querySelectorAll('img[data-src]').forEach(function (im) { im.src = im.getAttribute('data-src'); im.removeAttribute('data-src'); });
			var old = slide.querySelector('.film-story');
			var story = storyBox(w, true);
			if (old) old.replaceWith(story); else slide.insertBefore(story, slide.firstChild);
			if (!film.board.show) slide.classList.add('bit-film-hidden');
		} else {
			var sc = film.scenes[film.sel];
			slide = el('div', slideClass(film.sel));
			var photos = el('div', 'film-photos');
			sc.photos.forEach(function (p, k) {
				var c = el('div', 'film-card fc' + (k + 1));
				c.setAttribute('data-ar', ratioOf(p));
				var im = document.createElement('img');
				im.src = photoSrc(p);
				im.alt = p.alt || '';
				if (p.pos) im.style.objectPosition = p.pos;
				im.addEventListener('load', function () {
					if (p.ar || !im.naturalWidth) return;
					p.ar = +(im.naturalWidth / im.naturalHeight).toFixed(4);
					if (Math.abs(p.ar - +c.getAttribute('data-ar')) > 0.01) { c.setAttribute('data-ar', p.ar); layoutPreview(); }
				});
				c.appendChild(im);
				if (p.scale && p.scale !== 1) c.setAttribute('data-scale', p.scale);
				if (p.dx) c.setAttribute('data-dx', p.dx);
				if (p.dy) c.setAttribute('data-dy', p.dy);
				makeMovable(p, c);
				c.appendChild(photoControls(sc, p, k, c));
				photos.appendChild(c);
			});
			slide.appendChild(photos);
			slide.appendChild(storyBox(w, false));
			if (sc.photos.length < 2) slide.appendChild(el('p', 'bit-film-empty', 'Each slide needs at least 2 photos. Use + Add photo above.'));
		}
		var frame = el('div', 'hero-film bit-film-preview');
		frame.appendChild(slide);
		stage.appendChild(frame);
		slide.querySelectorAll('.bit-film-type').forEach(function (s) {
			s.addEventListener('input', function () {
				var key = s.getAttribute('data-key');
				w[key] = s.textContent.replace(/\s+/g, ' ').trim();
				var box = filmUi.querySelector('.bit-film-fields [data-key="' + key + '"]');
				if (box) box.value = w[key];
				if (key === 'heading') { var nm = filmUi.querySelector('.bit-film-thumb.is-sel .bit-film-name'); if (nm) nm.textContent = w[key] || 'New slide'; }
				film.dirty = true;
				filmSay('', '');
				layoutPreview();
			});
			s.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); s.blur(); } });
			s.addEventListener('paste', function (e) {
				e.preventDefault();
				document.execCommand('insertText', false, (e.clipboardData || window.clipboardData).getData('text/plain').replace(/\s+/g, ' '));
			});
		});
		layoutPreview();
	}
	function layoutPreview() {
		var f = filmUi && filmUi.querySelector('.bit-film-preview');
		if (f && window.bitFilmLayout) window.bitFilmLayout(f);
	}

	function drawSlide() {
		var main = filmUi.querySelector('.bit-film-main');
		main.textContent = '';
		var isBoard = film.sel === 'board';
		var sc = isBoard ? film.board : film.scenes[film.sel];
		main.appendChild(el('p', 'bit-film-where', isBoard ? 'Last slide: our board' : 'Slide ' + (film.sel + 1) + ' of ' + film.scenes.length));
		var bar = el('div', 'bit-film-bar');
		if (isBoard) {
			bar.appendChild(toggle('Show this slide at the end of the slideshow', sc.show, function (v) { sc.show = v; drawStrip(); }));
		} else {
			var add = el('button', 'bit-film-addphoto', '+ Add photo');
			add.type = 'button';
			add.disabled = sc.photos.length >= MAX_FILM_PHOTOS;
			add.addEventListener('click', function () { addFilmPhoto(sc); });
			bar.appendChild(add);
			bar.appendChild(toggle('Bigger photos', sc.big, function (v) { sc.big = v; }));
			bar.appendChild(toggle('White border', sc.frame === 'border', function (v) { sc.frame = v ? 'border' : 'soft'; }));
		}
		main.appendChild(bar);
		main.appendChild(el('p', 'bit-film-note', isBoard
			? 'Click any words on the slide to change them. The photo and names on this slide come from the Our Board page.'
			: 'Click any words on the slide to change them. Drag a photo to move it anywhere. Each photo has an X to remove it, Change to swap it, and a round handle in its corner to resize (double-click a photo or its handle to reset).'));
		main.appendChild(el('div', 'bit-film-stage'));
		drawPreview();
	}

	function toggle(label, on, set) {
		var lab = el('label', 'bit-film-toggle');
		var box = document.createElement('input');
		box.type = 'checkbox';
		box.checked = !!on;
		box.addEventListener('change', function () { set(box.checked); film.dirty = true; filmSay('', ''); drawPreview(); });
		lab.appendChild(box);
		lab.appendChild(el('span', '', label));
		return lab;
	}

	function photoList(sc) {
		var wrap = el('div', 'bit-film-photos');
		var n = sc.photos.length;
		wrap.appendChild(el('h3', '', 'Photos on this slide'));
		wrap.appendChild(el('p', 'bit-film-note', n < 2 ? 'Each slide needs at least 2 photos.' :
			'2 photos sit side by side, 3 sit in a row, 4 or more make a collage. Photos always show whole; nobody gets cut off.'));
		var list = el('ul', 'bit-film-plist');
		sc.photos.forEach(function (p, k) {
			var li = el('li');
			var pic = el('div', 'bit-film-ppic');
			pic.style.setProperty('--photo', 'url("' + photoSrc(p) + '")');
			var im = document.createElement('img');
			im.src = photoSrc(p);
			im.alt = '';
			if (p.pos) im.style.objectPosition = p.pos;
			pic.appendChild(im);
			if (p.blob) pic.appendChild(el('span', 'bit-film-new', 'New'));
			li.appendChild(pic);
			var tools = el('div', 'bit-film-ptools');
			[['◀', 'Move this photo earlier', -1, k === 0], ['▶', 'Move this photo later', 1, k === n - 1], ['Change photo', 'Change this photo', 'c', false], ['✕ Remove', 'Remove this photo', 0, false]].forEach(function (b) {
				var btn = el('button', b[2] === 'c' ? 'is-change' : '', b[0]);
				btn.type = 'button';
				btn.title = b[1];
				btn.setAttribute('aria-label', b[1] + ' (photo ' + (k + 1) + ')');
				btn.disabled = b[3];
				btn.addEventListener('click', function () {
					if (b[2] === 'c') return changeFilmPhoto(sc, k);
					if (b[2] === 0) {
						if (!confirm('Remove this photo from the slide?')) return;
						var gone = sc.photos.splice(k, 1)[0];
						if (gone.url) URL.revokeObjectURL(gone.url);
					} else {
						var j = k + b[2];
						sc.photos.splice(j, 0, sc.photos.splice(k, 1)[0]);
					}
					filmChanged();
					drawSlide();
				});
				tools.appendChild(btn);
			});
			li.appendChild(tools);
			var alt = document.createElement('input');
			alt.type = 'text';
			alt.className = 'bit-film-alt';
			alt.value = p.alt;
			alt.placeholder = 'Describe the photo in a few words';
			alt.setAttribute('aria-label', 'Description of photo ' + (k + 1));
			alt.addEventListener('input', function () { p.alt = alt.value; film.dirty = true; filmSay('', ''); });
			li.appendChild(alt);
			// Where the photo sits in its frame. "Centre" is the baseline the film has always used.
			var posRow = el('label', 'bit-film-pos');
			posRow.appendChild(el('span', '', 'Position'));
			var pos = document.createElement('select');
			pos.setAttribute('aria-label', 'Position of photo ' + (k + 1) + ' in its frame');
			FILM_POS.forEach(function (o) {
				var op = document.createElement('option');
				op.value = o[1];
				op.textContent = o[0];
				if ((p.pos || '') === o[1]) op.selected = true;
				pos.appendChild(op);
			});
			pos.addEventListener('change', function () {
				p.pos = pos.value;
				im.style.objectPosition = p.pos || '';
				filmChanged();
				drawSlide();
			});
			posRow.appendChild(pos);
			li.appendChild(posRow);
			list.appendChild(li);
		});
		if (n < MAX_FILM_PHOTOS) {
			var li = el('li', 'bit-film-padd');
			var add = el('button', '', '+ Add a photo');
			add.type = 'button';
			add.addEventListener('click', function () { addFilmPhoto(sc); });
			li.appendChild(add);
			list.appendChild(li);
		}
		wrap.appendChild(list);
		return wrap;
	}

	function measured(r) {
		return new Promise(function (resolve) {
			var im = new Image();
			im.onload = function () { r.ar = im.naturalWidth ? +(im.naturalWidth / im.naturalHeight).toFixed(4) : 1.3333; resolve(r); };
			im.onerror = function () { r.ar = 1.3333; resolve(r); };
			im.src = r.url;
		});
	}

	function addFilmPhoto(sc) {
		pickPhoto('Add a photo to this slide', true, '').then(function (r) {
			if (!r || !filmUi) return;
			return measured(r).then(function () {
				sc.photos.push({ orig: null, image: '', alt: r.alt || '', blob: r.blob, url: r.url, ar: r.ar });
				filmChanged();
				drawSlide();
			});
		});
	}

	function changeFilmPhoto(sc, k) {
		var p = sc.photos[k];
		pickPhoto('Change this photo', true, p.alt).then(function (r) {
			if (!r || !filmUi) return;
			return measured(r).then(function () {
				if (p.url) URL.revokeObjectURL(p.url);
				p.blob = r.blob; p.url = r.url; p.ar = r.ar; p.image = '';
				if (r.alt !== null) p.alt = r.alt;
				filmChanged();
				drawSlide();
			});
		});
	}

	function saveFilm() {
		if (locked()) { filmLock(); return; }
		if (!film.dirty) { forgetFilm(); return; }
		for (var i = 0; i < film.scenes.length; i++) {
			var sc = film.scenes[i];
			var problem = !sc.words.heading ? 'needs a heading' : sc.photos.length < 2 ? 'needs at least 2 photos' : '';
			if (problem) {
				film.sel = i;
				drawStrip();
				drawSlide();
				filmSay('Slide ' + (i + 1) + ' ' + problem + '. Fix it, then press Save again.', 'error');
				return;
			}
		}
		var file = meta('cms-data');
		var save = filmUi.querySelector('.bit-film-save');
		save.disabled = true;
		save.setAttribute('data-busy', '1');
		save.textContent = 'Saving…';
		var images = [];
		var template = (film.scenes.filter(function (s) { return s.orig; })[0] || {}).orig || {};
		var scenes = film.scenes.map(function (sc) {
			var o = clone(sc.orig || template);
			if (!sc.orig) Object.keys(o).forEach(function (k) { if (typeof o[k] === 'string') o[k] = ''; });
			FILM_WORDS.forEach(function (k) { if (k[0] in o || sc.words[k[0]]) o[k[0]] = sc.words[k[0]]; });
			o.big = sc.big;
			o.frame = sc.frame;
			o.photos = sc.photos.map(function (p) {
				var q = clone(p.orig || {});
				if (p.blob) {
					var name = uploadName(p.alt);
					images.push({ path: name, blob: p.blob });
					q.image = '/' + name;
				} else q.image = p.image;
				q.alt = String(p.alt || '').trim();
				if (p.pos) q.pos = p.pos; else delete q.pos;
				if (p.scale && Math.abs(p.scale - 1) > 0.01) q.scale = +p.scale.toFixed(2); else delete q.scale;
				if (p.dx && Math.abs(p.dx) > 0.002) q.dx = +p.dx.toFixed(4); else delete q.dx;
				if (p.dy && Math.abs(p.dy) > 0.002) q.dy = +p.dy.toFixed(4); else delete q.dy;
				return q;
			});
			return o;
		});
		var board = null;
		if (film.board) {
			board = clone(film.board.orig);
			board.show = film.board.show;
			['label', 'heading', 'text'].forEach(function (k) { board[k] = film.board.words[k]; });
		}
		filmSay(images.length ? 'Saving… (uploading ' + images.length + (images.length === 1 ? ' photo' : ' photos') + ' can take a few seconds)' : 'Saving…', '');
		commitPage(file, function (data) {
			if (!data.film || !Array.isArray(data.film.scenes)) throw new Error('the slideshow was not found in ' + file);
			data.film.scenes = scenes;
			if (board) data.film.board = board;
		}, images, 'Update the homepage slideshow (edited on the page)').then(function (saved) {
			save.removeAttribute('data-busy');
			film.dirty = false;
			forgetFilm();
			needReload = true;
			if (editing && !anyChanges()) stop();
			var want = JSON.stringify(saved.film);
			watchLive(file, function (live) { return JSON.stringify(live.film) === want; }, 'Slideshow saved.');
		}).catch(function (e) {
			save.removeAttribute('data-busy');
			filmLock();
			if (e.status === 401) filmSay('Your login has expired. Open the full editor, log in again, then come back and save.', 'error');
			else if (e.status === 403 || e.status === 404) filmSay('Your GitHub account is not allowed to change this website. Ask the site administrator to add you.', 'error');
			else filmSay('Not saved: ' + e.message + '. Check your internet connection and press Save again.', 'error');
		});
	}

	document.addEventListener('keydown', function (e) {
		if (e.key === 'Escape' && filmUi && !document.querySelector('.bit-photo-dialog')) closeFilm();
	});

	window.addEventListener('beforeunload', function (e) {
		if ((editing && anyChanges()) || (film && film.dirty)) { e.preventDefault(); e.returnValue = ''; }
	});
	document.addEventListener('click', blockClicks, true);
	document.addEventListener('keydown', onKey, true);
	document.addEventListener('paste', onPaste, true);

	window.BITInlineEditor = { start: start };
})();
