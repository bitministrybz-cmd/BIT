/* Event dates for believeinthem.org: one small parser shared by the page (main.js), the in-page editor,
   the Content Manager (/admin) and the build script (scripts/build.js).
   Dates are plain calendar days ("YYYY-MM-DD"), never converted through UTC, so a day cannot shift.
   Reads: 2026-12-19, 12/19/2026 (US month first), and readable text such as "Saturday, 14 March 2026, 9:00 am". */
(function (root) {
	var MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
	function pad(n) { return (n < 10 ? '0' : '') + n; }
	function make(y, m, d) {
		y = +y; m = +m; d = +d;
		var t = new Date(y, m - 1, d);
		if (t.getFullYear() !== y || t.getMonth() !== m - 1 || t.getDate() !== d) return '';
		return y + '-' + pad(m) + '-' + pad(d);
	}
	function isIso(s) { return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '').trim()); }
	function monthIndex(w) {
		w = w.toLowerCase().replace('.', '');
		for (var i = 0; i < 12; i++) if (MONTHS[i] === w || (w.length >= 3 && MONTHS[i].indexOf(w) === 0 && w.length <= 4)) return i + 1;
		return 0;
	}
	function parse(value) {
		var s = String(value == null ? '' : value).trim(), m;
		if (!s) return '';
		if ((m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[T\s])/.exec(s))) return make(m[1], m[2], m[3]);
		if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(s))) {
			var a = +m[1], b = +m[2];
			return a > 12 && b <= 12 ? make(m[3], b, a) : make(m[3], a, b); // 19/12/2026 is read as day first
		}
		var y = /\b((?:19|20)\d{2})\b/.exec(s);
		if (!y) return '';
		var names = '(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec)\\.?';
		if ((m = new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?' + names + '\\b', 'i').exec(s))) return make(y[1], monthIndex(m[2]), m[1]);
		if ((m = new RegExp('\\b' + names + '\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b', 'i').exec(s))) return make(y[1], monthIndex(m[1]), m[2]);
		return '';
	}
	// Today's calendar day. With a time zone (the build uses America/Belize) or, with none, the visitor's own clock.
	function today(tz) {
		if (tz && root.Intl && Intl.DateTimeFormat) {
			try {
				var p = {};
				new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).forEach(function (x) { p[x.type] = x.value; });
				return p.year + '-' + p.month + '-' + p.day;
			} catch (e) { /* fall through to the local clock */ }
		}
		var n = new Date();
		return n.getFullYear() + '-' + pad(n.getMonth() + 1) + '-' + pad(n.getDate());
	}
	function isUpcoming(iso, todayIso) { return !!iso && iso >= (todayIso || today()); }
	function format(iso) {
		var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
		if (!m) return '';
		var name = MONTHS[+m[2] - 1];
		return name.charAt(0).toUpperCase() + name.slice(1) + ' ' + (+m[3]) + ', ' + m[1];
	}
	var api = { parse: parse, today: today, isUpcoming: isUpcoming, format: format, isIso: isIso };
	root.BIT_DATE = api;
	if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
