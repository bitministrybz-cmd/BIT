#!/usr/bin/env node
/* Prints the new or changed photos (since the commit given) that still need shrinking: longer than
   1600 px on a side, or bigger than 500 KB. Photos uploaded from "Edit this page" are already shrunk
   in the browser, so for those it prints nothing and the workflow skips installing ImageMagick
   (installing it can take several minutes on GitHub's servers). Logos are never shrunk.
   usage: node scripts/needs-shrink.js <base-commit> */
'use strict';
const fs = require('fs');
const { execFileSync } = require('child_process');
const MAX_SIDE = 1600, MAX_BYTES = 500 * 1024;

function size(b) {
	if (b[0] === 0x89 && b.toString('ascii', 1, 4) === 'PNG') return [b.readUInt32BE(16), b.readUInt32BE(20)];
	for (let i = 2; i < b.length - 9;) {
		if (b[i] !== 0xff) { i++; continue; }
		const m = b[i + 1];
		if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
		i += 2 + b.readUInt16BE(i + 2);
	}
	return null;
}

const base = process.argv[2];
const PICS = ['*.jpg', '*.jpeg', '*.png', '*.JPG', '*.JPEG', '*.PNG'];
const files = execFileSync('git', base ? ['diff', '--name-only', '--diff-filter=AM', base, 'HEAD', '--', ...PICS] : ['ls-files', '--', ...PICS], { encoding: 'utf8' })
	.split('\n').filter(Boolean);
for (const f of files) {
	if (f.startsWith('assets/images/logos/') || !fs.existsSync(f)) continue;
	const b = fs.readFileSync(f);
	let wh = null;
	try { wh = size(b); } catch (e) { /* unreadable: let ImageMagick look at it */ }
	if (!wh || Math.max(wh[0], wh[1]) > MAX_SIDE || b.length > MAX_BYTES) console.log(f);
}
