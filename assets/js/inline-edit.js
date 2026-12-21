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

	function anyChanges() { return changed().length + photoChangeCount(); }

	function changed() {
		return fields.filter(function (f) { return textOf(f) !== f.original; });
	}

	function markChanged() {
		fields.forEach(function (f) { f.el.classList.toggle('bit-edit-changed', textOf(f) !== f.original); });
		var n = anyChanges();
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

	var needReload = false;
	function start() {
		if (editing) return;
		if (needReload) { location.reload(); return; }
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
		var file = meta('cms-data');
		if (file) api(API + file + '?ref=' + BRANCH).then(function (got) { window.__bitData = JSON.parse(fromBase64(got.content)); }).catch(function () {});
		photosStart();
		markChanged();
		watchBusy();
		var btn = document.querySelector('.cms-edit-button');
		if (btn) btn.hidden = true;
	}

	function stop() {
		editing = false;
		photosStop();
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
		if (anyChanges() && !confirm('Throw away the changes you made on this page?')) return;
		fields.forEach(function (f) { f.el.innerHTML = f.html; });
		photosReset();
		stop();
	}

	function onSave() {
		if (locked()) { applyLock(); return; }
		var list = changed();
		if (!list.length && !photoChangeCount()) { stop(); return; }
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
		say(photoChangeCount() ? 'Saving… (uploading photos can take a few seconds)' : 'Saving…');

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
		var structural = gals.length > 0 || Object.keys(photoChanges).length > 0;
		var title = (document.title.split('|')[0] || 'page').trim();
		var message = 'Update ' + title + (images.length || gals.length ? ' (edited on the page: words and photos)' : ' text (edited on the page)');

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
		}

		commitPage(file, apply, images, message).then(function (saved) {
			list.forEach(function (f) { f.original = textOf(f); f.html = f.el.innerHTML; });
			photoChanges = {};
			galleries.forEach(function (g) { g.changed = false; });
			if (structural) needReload = true;
			stop();
			var want = JSON.stringify(saved);
			watchLive(file, function (live) { return JSON.stringify(live) === want; }, 'Saved.');
		}).catch(function (e) {
			if (e.status === 401) say('Your login has expired. Open the full editor, log in again, then come back and save.', 'error');
			else if (e.status === 403 || e.status === 404) say('Your GitHub account is not allowed to change this website. Ask the site administrator to add you.', 'error');
			else say('Not saved: ' + e.message + '. Check your internet connection and press Save again.', 'error');
		}).then(function () { saveBtn.disabled = locked(); });
	}

	/* One save = one commit, even with photos: the photos and the page's content file go in together
	   (GitHub's "git data" API: blobs -> tree -> commit -> move main). If someone else saved a moment
	   earlier, the newest content is read again and the changes are applied on top. */
	function gh(path, opts) { return api('https://api.github.com/repos/' + REPO + path, opts); }
	function commitPage(file, apply, images, message, attempt) {
		return Promise.all(images.map(function (im) {
			if (im.sha) return im;
			return blobToBase64(im.blob).then(function (b64) {
				return gh('/git/blobs', { method: 'POST', body: JSON.stringify({ content: b64, encoding: 'base64' }) });
			}).then(function (r) { im.sha = r.sha; return im; });
		})).then(function () {
			return gh('/git/ref/heads/' + BRANCH);
		}).then(function (ref) {
			var head = ref.object.sha;
			return Promise.all([gh('/git/commits/' + head), api(API + file + '?ref=' + head)]).then(function (r) {
				var data = JSON.parse(fromBase64(r[1].content));
				apply(data);
				var tree = images.map(function (im) { return { path: im.path, mode: '100644', type: 'blob', sha: im.sha }; });
				tree.push({ path: file, mode: '100644', type: 'blob', content: JSON.stringify(data, null, 2) + '\n' });
				return gh('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: r[0].tree.sha, tree: tree }) })
					.then(function (t) { return gh('/git/commits', { method: 'POST', body: JSON.stringify({ message: message, tree: t.sha, parents: [head] }) }); })
					.then(function (c) { return gh('/git/refs/heads/' + BRANCH, { method: 'PATCH', body: JSON.stringify({ sha: c.sha, force: false }) }); })
					.then(function () { return data; });
			});
		}).catch(function (e) {
			if ((e.status === 422 || e.status === 409) && (attempt || 0) < 3) return commitPage(file, apply, images, message, (attempt || 0) + 1);
			throw e;
		});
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
					status.textContent = 'This is how it will look. It fits its space on the page by itself; nobody gets cut off.';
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
			var add = addUi(el('button', 'bit-gallery-add', '+ Add a photo'));
			add.type = 'button';
			add.addEventListener('click', function () { addToGallery(gal); });
			g.appendChild(add);
			galleries.push(gal);
		});
		// 2) Every other photo: change it
		document.querySelectorAll('img[data-cms-img]').forEach(function (img) {
			if (img.closest('.gallery[data-cms-list]')) return;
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

	function addToGallery(gal) {
		if (locked()) { applyLock(); return; }
		var sample = gal.arr + '[0].' + gal.key;
		var altWanted = !!altPathFor(sample);
		pickPhoto('Add a photo to this gallery', altWanted, '').then(function (r) {
			if (!r) return;
			var fig = el('figure', 'gallery-item bit-photo-new');
			var a = el('a');
			a.style.setProperty('--photo', 'url("' + r.url + '")');
			var im = document.createElement('img');
			im.src = r.url;
			im.alt = r.alt || '';
			a.appendChild(im);
			fig.appendChild(a);
			fig.__bit = { add: r };
			gal.el.insertBefore(fig, gal.el.querySelector('.bit-gallery-add'));
			galleryTools(gal, fig);
			gal.items = figsOf(gal).map(function (f) { return f.__bit; });
			gal.changed = true;
			markChanged();
		});
	}

	function photoChangeCount() {
		return Object.keys(photoChanges).length + galleries.filter(function (g) { return g.changed; }).length;
	}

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

	window.addEventListener('beforeunload', function (e) {
		if (editing && anyChanges()) { e.preventDefault(); e.returnValue = ''; }
	});
	document.addEventListener('click', blockClicks, true);
	document.addEventListener('keydown', onKey, true);
	document.addEventListener('paste', onPaste, true);

	window.BITInlineEditor = { start: start };
})();
