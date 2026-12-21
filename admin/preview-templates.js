/* ==========================================================================
   CMS PREVIEW TEMPLATES — believeinthem.org
   ==========================================================================
   Makes the editor preview look like the real pages. It loads the SAME fonts
   and the SAME stylesheet (all page styles live in assets/css/main.css) and
   uses the same HTML structure and class names as the pages.
   Loaded AFTER decap-cms.js (see admin/index.html) because it uses the globals
   that script creates: CMS, createClass, h (= React.createElement).
   ========================================================================== */

var ORIGIN = window.location.origin;

/* Keep this font URL identical to the one in the pages' <head>. */
CMS.registerPreviewStyle("https://fonts.googleapis.com/css2?family=Lato:ital,wght@0,400;0,700;1,400&family=Playfair+Display:ital,wght@0,400;0,500;0,600;1,400&display=swap");
CMS.registerPreviewStyle(ORIGIN + "/assets/css/main.css");
/* The preview pane is narrow: stack two-column layouts and keep headers static. */
CMS.registerPreviewStyle(
  ".two-col, .give-option { grid-template-columns: 1fr !important; gap: 32px !important; }" +
  ".sticky-photo { position: static !important; }" +
  ".section { padding: 56px 0 !important; }" +
  ".preview-note { background: #fff7e0; border: 1px dashed #d9b36a; padding: 10px 14px; margin: 16px 28px; border-radius: 8px; font-size: 14px; }",
  { raw: true }
);

/* ---------- Helpers ---------- */
function previewData(entry) { return entry.get("data") ? entry.get("data").toJS() : {}; }
function img(props, path) {
  if (!path) return "";
  var asset = props.getAsset ? props.getAsset(path) : null;
  var src = asset ? asset.toString() : path;
  return /^(https?:|blob:|data:|\/)/.test(src) ? src : ORIGIN + "/" + src;
}
function arr(v) { return Array.isArray(v) ? v : []; }
function or(v, label) { return v ? v : "(" + label + " not set)"; }
function icon(name) { return h("img", { className: "icon", src: ORIGIN + "/assets/images/icons/" + (name || "heart") + ".svg", alt: "" }); }
function btn(label, cls) { return label ? h("span", { className: cls }, label) : null; }
function hidden(o) { return o && o.show === false; }
function hiddenNote(name) { return h("p", { className: "preview-note" }, "The " + name + " section is switched OFF and will not show on the site."); }
function figure(props, o, cls) {
  if (!o || !o.image) return null;
  return h("figure", { className: cls },
    h("img", { src: img(props, o.image), alt: o.imageAlt || "" }),
    o.imageCaption ? h("figcaption", {}, o.imageCaption) : null);
}
function pageHero(hero) {
  hero = hero || {};
  return h("section", { className: "page-hero" },
    h("div", { className: "wrap" },
      h("span", { className: "label" }, hero.label || ""),
      h("h1", {}, or(hero.heading, "Big Title")),
      h("p", {}, hero.text || "")));
}
function iconList(items) {
  return h("ul", { className: "icon-list" }, arr(items).map(function (it, i) {
    return h("li", { key: i }, icon(it.icon), h("span", {}, it.text || ""));
  }));
}
function ctaBand(o, label) {
  o = o || {};
  return h("section", { className: "section bg-slate cta-band on-dark" },
    h("div", { className: "wrap" },
      label ? h("span", { className: "label" }, label) : null,
      h("h2", {}, or(o.heading, "Heading")),
      h("p", {}, o.text || ""),
      btn(o.buttonLabel, "btn btn-primary")));
}

/* The story film plays only on the site; the preview lists its scenes with their photos. */
function filmPreview(props, f) {
  return h("div", { style: { background: "#fff", border: "1px solid #e5ddd0", borderRadius: "16px", padding: "16px" } },
    h("p", { className: "preview-note", style: { margin: "0 0 12px" } }, "Story film (plays on the site): logo video, the scenes below, the board, then the end of the logo video."),
    arr(f.scenes).map(function (sc, i) {
      return h("div", { key: i, style: { padding: "10px 0", borderTop: i ? "1px solid #eee" : "0" } },
        h("span", { className: "label" }, sc.label || ""),
        h("p", { style: { fontFamily: "'Playfair Display', serif", fontSize: "1.2rem", margin: "2px 0" } }, or(sc.heading, "Heading")),
        sc.text ? h("p", { style: { fontSize: ".9rem", margin: "0 0 6px" } }, sc.text) : null,
        sc.verse ? h("p", { style: { fontStyle: "italic", fontSize: ".85rem", margin: "0 0 6px" } }, sc.verse + (sc.verseRef ? " (" + sc.verseRef + ")" : "")) : null,
        h("div", { style: { display: "flex", gap: "6px", flexWrap: "wrap" } }, arr(sc.photos).map(function (ph, k) {
          return h("img", { key: k, src: img(props, ph.image), alt: ph.alt || "", style: { width: "72px", height: "54px", objectFit: "cover", borderRadius: "6px" } });
        })));
    }),
    f.board && f.board.show !== false ? h("p", { style: { marginTop: "10px", fontSize: ".9rem" } }, "Last scene: " + (f.board.label || f.board.heading || "the board") + ", the founding members photo and the names from the Our Board page.") : null);
}
/* ---------- Homepage ---------- */
var HomePreview = createClass({
  render: function () {
    var p = this.props, d = previewData(p.entry);
    var hero = d.hero || {}, q = d.question || {}, m = d.mission || {}, pr = d.provide || {}, s = d.story || {},
        qu = d.quote || {}, he = d.help || {}, g = d.give || {};
    return h("main", {},
      h("section", { className: "hero" }, h("div", { className: "wrap two-col" },
        h("div", {},
          h("p", { className: "eyebrow" }, hero.eyebrow || ""),
          h("h1", {}, or(hero.heading, "Big Title")),
          h("p", { className: "hero-text" }, hero.text || ""),
          h("div", { className: "button-row" }, btn(hero.primaryLabel, "btn btn-primary"), btn(hero.secondaryLabel, "btn btn-outline"))),
        h("div", {}, hidden(d.film) || !arr((d.film || {}).scenes).length ? figure(p, hero, "hero-photo") : filmPreview(p, d.film)))),
      hidden(q) ? hiddenNote("question band") : h("section", { className: "section-tight bg-slate question-band on-dark" },
        h("div", { className: "wrap" }, h("h2", {}, q.heading || ""), h("p", {}, q.text || ""))),
      h("section", { className: "section" }, h("div", { className: "wrap two-col top" },
        h("div", {}, h("span", { className: "label" }, m.label || ""), h("h2", {}, m.heading || ""),
          m.linkLabel ? h("span", { className: "text-link", style: { display: "inline-block", marginTop: "18px" } }, m.linkLabel + " →") : null),
        h("p", { className: "mission-statement" }, m.text || ""))),
      h("section", { className: "section bg-cream" }, h("div", { className: "wrap" },
        h("div", { className: "section-head center" }, h("span", { className: "label" }, pr.label || ""), h("h2", {}, pr.heading || "")),
        h("div", { className: "pillars" }, arr(pr.items).map(function (c, i) {
          return h("article", { key: i, className: "pillar" }, icon(c.icon), h("h3", {}, c.title || ""), c.text ? h("p", {}, c.text) : null);
        })))),
      h("section", { className: "section" }, h("div", { className: "wrap two-col story-teaser" },
        h("div", {}, figure(p, s, "story-photo logo-photo")),
        h("div", {}, h("span", { className: "label" }, s.label || ""), h("h2", {}, s.heading || ""),
          h("p", { style: { marginTop: "18px" } }, s.text || ""), s.linkLabel ? h("span", { className: "text-link" }, s.linkLabel + " →") : null))),
      hidden(qu) ? hiddenNote("quote") : h("section", { className: "section-tight bg-sage pull-quote" },
        h("div", { className: "wrap" }, h("blockquote", {}, qu.text || ""))),
      h("section", { className: "section" }, h("div", { className: "wrap" },
        h("div", { className: "section-head center" }, h("span", { className: "label" }, he.label || ""), h("h2", {}, he.heading || ""), h("p", {}, he.intro || "")),
        iconList(he.items),
        h("p", { className: "help-closing" }, he.closing || ""))),
      hidden(g) ? hiddenNote("Ways to Give cards") : h("section", { className: "section bg-cream" }, h("div", { className: "wrap" },
        h("div", { className: "section-head center" }, h("span", { className: "label" }, g.label || ""), h("h2", {}, g.heading || ""), h("p", {}, g.intro || "")),
        h("div", { className: "give-cards" }, arr(g.cards).map(function (c, i) {
          return h("article", { key: i, className: "give-card" }, icon(c.icon), h("h3", {}, c.title || ""), h("p", {}, c.text || ""),
            c.linkLabel ? h("span", { className: "text-link" }, c.linkLabel + " →") : null);
        })))),
      ctaBand(d.cta)
    );
  }
});
CMS.registerPreviewTemplate("home", HomePreview);

/* ---------- Our Story ---------- */
var AboutPreview = createClass({
  render: function () {
    var p = this.props, d = previewData(p.entry);
    var s = d.story || {}, b = d.belief || {}, jn = d.journey || {}, m = d.mission || {}, v = d.vision || {};
    return h("main", { className: "story-page" },
      pageHero(d.hero),
      h("section", { className: "section story-chapters" }, h("div", { className: "wrap" },
        h("div", { className: "chapters" }, arr(s.chapters).map(function (c, i) {
          return h("article", { key: i, className: "chapter" },
            h("span", { className: "chapter-num" }, (i < 9 ? "0" : "") + (i + 1)),
            h("div", { className: "chapter-body" }, c.label ? h("span", { className: "label" }, c.label) : null, h("h2", {}, c.heading || ""),
              arr(c.paragraphs).map(function (x, k) { return h("p", { key: k }, x.text || ""); })));
        })))),
      hidden(b) ? hiddenNote("belief quote") : h("section", { className: "section-tight bg-sage pull-quote" },
        h("div", { className: "wrap" }, h("blockquote", {}, h("span", { className: "quote-lead" }, b.lead || ""), b.text || ""))),
      hidden(jn) ? hiddenNote("The Journey") : h("section", { className: "section" }, h("div", { className: "wrap" },
        h("div", { className: "section-head center" }, h("span", { className: "label" }, jn.label || ""), h("h2", {}, jn.heading || ""), h("p", {}, jn.intro || "")),
        h("ol", { className: "journey" }, arr(jn.steps).map(function (st, i) {
          var img = st.image ? p.getAsset(st.image) : null;
          return h("li", { key: i, className: "journey-step" },
            h("figure", { className: "journey-photo" }, img ? h("img", { src: img.toString(), alt: st.alt || "" }) : h("div", { className: "gallery-placeholder" }, icon("house")),
              st.caption ? h("figcaption", {}, st.caption) : null),
            h("div", { className: "journey-text" }, st.label ? h("span", { className: "journey-label" }, st.label) : null, h("h3", {}, st.title || ""), st.text ? h("p", {}, st.text) : null));
        })))),
      h("section", { className: "section story-mission" }, h("div", { className: "wrap two-col top" },
        h("div", {}, h("span", { className: "label" }, m.label || ""), h("p", { className: "mission-statement" }, m.text || "")),
        h("div", {}, h("h2", {}, m.provideHeading || ""),
          h("ul", { className: "provide-list" }, arr(m.provide).map(function (x, i) { return h("li", { key: i }, x.item || ""); }))))),
      hidden(v) ? hiddenNote("Looking Ahead") : ctaBand(v, v.label)
    );
  }
});
CMS.registerPreviewTemplate("about", AboutPreview);

/* ---------- Ways to Give ---------- */
var GivePreview = createClass({
  render: function () {
    var p = this.props, d = previewData(p.entry);
    var intro = d.intro || {}, b = d.bank || {}, o = d.online || {}, pl = d.pledge || {}, im = d.impact || {}, v = d.vision || {};
    function option(x, panel) {
      return h("div", { className: "give-option" },
        h("div", {}, h("span", { className: "label" }, x.label || ""), h("h2", {}, x.heading || ""), h("p", {}, x.text || "")),
        h("div", { className: "give-panel" }, panel));
    }
    var note = h("p", { className: "preview-note", style: { margin: "0 0 12px" } }, "Bank, EMMC and contact details come from Site Settings.");
    return h("main", {},
      pageHero(d.hero),
      hidden(d.care) ? hiddenNote("Sponsor a resident") : h("section", { className: "section bg-cream" }, h("div", { className: "wrap" },
        h("div", { className: "section-head center" }, h("span", { className: "label" }, (d.care || {}).label || ""), h("h2", {}, (d.care || {}).heading || ""), h("p", {}, (d.care || {}).text || "")),
        h("div", { className: "give-cards care-cards" }, arr((d.care || {}).levels).map(function (l, i) {
          return h("article", { key: i, className: "give-card care-card" },
            h("p", { className: "care-amount" }, l.amount || "", h("span", {}, l.period || "")),
            l.usd ? h("p", { className: "care-usd" }, l.usd) : null, l.text ? h("p", {}, l.text) : null);
        })),
        h("p", { className: "care-note" }, (d.care || {}).note || ""))),
      h("section", { className: "section" }, h("div", { className: "wrap" },
        h("div", { className: "section-head" }, h("h2", {}, intro.heading || ""), h("p", {}, intro.text || "")),
        option(b, [h("div", { key: "n" }, note), h("p", { key: "t", className: "give-note" }, b.note || "")]),
        option(o, [
          h("ol", { key: "s", className: "steps" }, arr(o.steps).map(function (s, i) { return h("li", { key: i }, s.step || ""); })),
          h("p", { key: "n", className: "give-note" }, o.note || "")]),
        option(pl, [note, btn(pl.buttonLabel, "btn btn-outline")]))),
      hidden(im) ? hiddenNote("What your gift helps do") : h("section", { className: "section bg-cream" }, h("div", { className: "wrap" },
        h("div", { className: "section-head center" }, h("h2", {}, im.heading || "")), iconList(im.items))),
      hidden(v) ? hiddenNote("vision") : h("section", { className: "section" }, h("div", { className: "wrap two-col" },
        h("div", {}, figure(p, v, "vision-photo")),
        h("div", {}, h("h2", {}, v.heading || ""), h("p", { style: { marginTop: "18px" } }, v.text || ""))))
    );
  }
});
CMS.registerPreviewTemplate("give", GivePreview);

/* ---------- Contact ---------- */
var ContactPreview = createClass({
  render: function () {
    var d = previewData(this.props.entry);
    var det = d.details || {}, m = d.map || {};
    return h("main", {},
      pageHero(d.hero),
      h("section", { className: "section" }, h("div", { className: "wrap" },
        h("div", { className: "section-head" }, h("h2", {}, det.heading || "")),
        h("p", { className: "preview-note", style: { margin: 0 } }, "The contact boxes (" + (det.personLabel || "contact person") + ", phone, email, location) come from Site Settings."),
        h("div", { className: "message-box" },
          h("div", {}, h("h3", {}, det.messageHeading || ""), h("p", {}, det.messageText || "")),
          btn(det.messageButton, "btn btn-primary")),
        hidden(d.hours) ? hiddenNote("office hours") : h("div", { className: "two-col top hours-row" },
          h("div", {}, h("h2", {}, (d.hours || {}).heading || ""), h("p", { className: "hours-text" }, (d.hours || {}).text || "")),
          h("div", { className: "give-panel" },
            h("dl", { className: "bank-card hours-card" }, arr((d.hours || {}).rows).map(function (r, i) {
              return h("div", { key: i }, h("dt", {}, r.days || ""), h("dd", {}, r.time || ""));
            })),
            h("p", { className: "give-note" }, (d.hours || {}).note || ""))))),
      hidden(m) ? hiddenNote("map") : h("section", { className: "section bg-cream" }, h("div", { className: "wrap two-col" },
        h("div", {}, h("h2", {}, m.heading || ""), h("p", { style: { marginTop: "16px" } }, m.text || "")),
        h("div", { className: "map-frame", style: { padding: "40px", textAlign: "center" } }, "Map of: " + (m.query || "(not set)")))),
      ctaBand(d.help)
    );
  }
});
CMS.registerPreviewTemplate("contact", ContactPreview);

/* ---------- Site Settings: show the header, the donation pop-up and the footer ---------- */
var SitePreview = createClass({
  render: function () {
    var p = this.props, d = previewData(p.entry);
    var c = d.contact || {}, g = d.donate || {}, f = d.footer || {}, nb = d.navButton || {};
    return h("div", {},
      h("header", { className: "site-header", style: { position: "static" } }, h("nav", { className: "site-nav" },
        h("span", { className: "brand" }, d.logo ? h("img", { src: img(p, d.logo), alt: "" }) : null,
          h("span", { className: "brand-text" },
            d.logoEyebrow ? h("span", { className: "brand-eyebrow" }, d.logoEyebrow) : null,
            h("span", { className: "brand-name" }, d.siteName || ""),
            d.logoSubline ? h("span", { className: "brand-sub" }, d.logoSubline) : null)))),
      h("ul", { className: "nav-menu", style: { display: "flex", flexWrap: "wrap", padding: "10px 28px" } },
        arr(d.nav).map(function (n, i) {
          var kids = arr(n.children).map(function (c) { return c.label; }).filter(Boolean);
          return h("li", { key: i }, h("a", { title: kids.join(", ") }, (n.label || "") + (kids.length ? " ▾" : "")));
        }),
        nb.label ? h("li", { className: "nav-cta" }, h("span", { className: "btn btn-primary btn-small" }, nb.label)) : null),
      h("div", { style: { padding: "28px", background: "#e9e4da" } },
        h("div", { className: "modal-card donation-card", style: { opacity: 1, transform: "none", margin: "0 auto", maxHeight: "none" } },
          h("h2", {}, g.heading || ""), h("p", { className: "donation-intro" }, g.intro || ""),
          g.bankAccountNumber ? h("div", {},
            h("p", { className: "donation-method-label" }, "Bank transfer in Belize"),
            h("dl", { className: "bank-card" },
              h("div", {}, h("dt", {}, "Bank"), h("dd", {}, g.bankName || "")),
              h("div", {}, h("dt", {}, "Account name"), h("dd", {}, g.bankAccountName || "")),
              h("div", {}, h("dt", {}, "Account number"), h("dd", {}, h("span", { className: "acct" }, g.bankAccountNumber))))) : null,
          g.onlineUrl ? h("div", {},
            h("p", { className: "donation-method-label" }, g.onlineHeading || ""), h("p", {}, g.onlineText || ""),
            g.onlineDesignation ? h("p", { className: "designation" }, h("span", {}, "Designation"), h("strong", {}, g.onlineDesignation)) : null,
            h("span", { className: "btn btn-primary" }, (g.onlineButton || "Give online") + " ↗")) : null,
          h("div", { className: "donation-contact-footer" }, h("p", {}, g.thanks || ""),
            c.person ? h("p", {}, h("strong", {}, c.person)) : null, h("p", {}, c.phone || ""), h("p", {}, c.email || "")))),
      h("footer", { className: "site-footer" },
        h("div", { className: "footer-grid" },
          h("div", { className: "footer-brand" }, h("p", { className: "footer-name" }, d.siteName || ""), h("p", {}, f.blurb || "")),
          h("div", {}, h("h2", { className: "footer-heading" }, "Contact"), h("p", {}, c.person || ""), h("p", {}, c.phone || ""), h("p", {}, c.email || ""), h("p", {}, c.address || ""))),
        h("div", { className: "footer-bottom" }, h("span", {}, f.copyright || ""),
          h("span", { className: "footer-legal" }, arr(f.legal).map(function (l, i) { return h("a", { key: i }, l.label || ""); })),
          h("span", {}, f.credit || "")))
    );
  }
});
CMS.registerPreviewTemplate("site", SitePreview);

/* ==========================================================================
   Added pages
   ========================================================================== */
function paras(list, leadFirst) {
  return arr(list).map(function (x, i) { return h("p", { key: i, className: leadFirst && i === 0 ? "lead" : "" }, x.text || ""); });
}
function newCta(o) {
  o = o || {};
  return h("section", { className: "section bg-slate cta-band on-dark" }, h("div", { className: "wrap" },
    h("h2", {}, or(o.heading, "Heading")), h("p", {}, o.text || ""), btn(o.buttonLabel, "btn btn-primary")));
}
function previewInitials(name) {
  return String(name || "").replace(/^(mr|mrs|ms|dr|pastor)\.?\s+/i, "").split(/\s+/).filter(Boolean).slice(0, 2)
    .map(function (w) { return w[0].toUpperCase(); }).join("");
}
function previewGallery(props, list, iconName) {
  if (!arr(list).length) return null;
  return h("div", { className: "gallery" }, arr(list).map(function (g, i) {
    return h("figure", { key: i, className: "gallery-item" + (g.image ? "" : " is-placeholder") },
      g.image ? h("a", {}, h("img", { src: img(props, g.image), alt: g.alt || "" }))
        : h("div", { className: "gallery-placeholder" }, icon(iconName)),
      g.caption ? h("figcaption", {}, g.caption) : null);
  }));
}
function contactBtn(label, cls) { return label ? h("span", { className: cls }, label) : null; }

/* ---------- About Us ---------- */
CMS.registerPreviewTemplate("aboutus", createClass({
  render: function () {
    var p = this.props, d = previewData(p.entry), it = d.intro || {}, r = d.registered || {}, ex = d.explore || {};
    return h("main", {},
      pageHero(d.hero),
      h("section", { className: "section" }, h("div", { className: "wrap two-col top" },
        h("div", {}, h("span", { className: "label" }, it.label || ""), h("h2", { className: "section-title" }, it.heading || ""),
          h("div", { className: "story-body" }, paras(it.paragraphs, true))),
        h("div", {}, figure(p, it, "story-photo"),
          hidden(r) ? hiddenNote("Registered NGO box") : h("aside", { className: "registered-card" }, icon("handshake"),
            h("div", {}, h("span", { className: "label" }, r.label || ""), h("h3", {}, r.heading || ""), h("p", {}, r.text || "")))))),
      h("section", { className: "section bg-cream" }, h("div", { className: "wrap" },
        h("div", { className: "section-head center" }, h("span", { className: "label" }, ex.label || ""), h("h2", {}, ex.heading || "")),
        h("div", { className: "give-cards cols-4" }, arr(ex.cards).map(function (c, i) {
          return h("article", { key: i, className: "give-card" }, icon(c.icon), h("h3", {}, c.title || ""), h("p", {}, c.text || ""),
            c.linkLabel ? h("span", { className: "text-link" }, c.linkLabel + " →") : null);
        })))),
      newCta(d.cta));
  }
}));

/* ---------- Our Mission ---------- */
CMS.registerPreviewTemplate("mission", createClass({
  render: function () {
    var d = previewData(this.props.entry), st = d.statement || {}, me = d.meaning || {}, w = d.why || {}, va = d.values || {}, v = d.vision || {};
    return h("main", {},
      pageHero(d.hero),
      h("section", { className: "section" }, h("div", { className: "wrap narrow center-text" },
        h("span", { className: "label" }, st.label || ""), h("p", { className: "mission-statement mission-feature" }, st.text || ""),
        h("p", { className: "mission-intro" }, st.intro || ""))),
      h("section", { className: "section bg-cream" }, h("div", { className: "wrap" },
        h("div", { className: "section-head center" }, h("span", { className: "label" }, me.label || ""), h("h2", {}, me.heading || "")),
        h("div", { className: "pillars cols-3" }, arr(me.items).map(function (c, i) {
          return h("article", { key: i, className: "pillar" }, icon(c.icon), h("h3", {}, c.title || ""), h("p", {}, c.text || ""));
        })))),
      hidden(w) ? hiddenNote("Why it matters") : h("section", { className: "section" }, h("div", { className: "wrap two-col top" },
        h("div", {}, h("span", { className: "label" }, w.label || ""), h("h2", { className: "section-title" }, w.heading || ""),
          h("div", { className: "story-body" }, paras(w.paragraphs, true))),
        h("div", { className: "pull-quote side-quote" }, h("blockquote", {}, w.quote || "")))),
      hidden(va) ? hiddenNote("What guides us") : h("section", { className: "section bg-sage" }, h("div", { className: "wrap" },
        h("div", { className: "section-head center" }, h("span", { className: "label" }, va.label || ""), h("h2", {}, va.heading || "")),
        iconList(va.items))),
      hidden(v) ? hiddenNote("Our vision") : ctaBand(v, v.label));
  }
}));

/* ---------- Our Board ---------- */
CMS.registerPreviewTemplate("board", createClass({
  render: function () {
    var p = this.props, d = previewData(p.entry);
    return h("main", {},
      pageHero(d.hero),
      h("section", { className: "section" }, h("div", { className: "wrap" }, h("div", { className: "board-cards" },
        arr(d.members).map(function (m, i) {
          return h("article", { key: i, className: "board-card" },
            h("div", { className: "board-photo" }, m.photo ? h("img", { src: img(p, m.photo), alt: m.name || "" })
              : h("div", { className: "member-initials" }, previewInitials(m.name))),
            h("h3", {}, m.name || ""), m.role ? h("p", { className: "board-role" }, m.role) : null,
            m.bio ? h("p", { className: "board-bio" }, m.bio) : null);
        })))),
      (d.hearts && d.hearts.show !== false) ? h("section", { className: "section bg-cream hearts-section" }, h("div", { className: "wrap" },
        h("div", { className: "hearts-text" }, h("span", { className: "label" }, d.hearts.label || ""), h("h2", { className: "section-title" }, d.hearts.heading || ""),
          h("div", { className: "story-body" }, arr(d.hearts.paragraphs).map(function (x, k) { return h("p", { key: k, className: k === 0 ? "lead" : null }, x.text || ""); }))),
        d.hearts.photo ? h("figure", { className: "founders-photo" }, d.hearts.photoLabel ? h("span", { className: "label" }, d.hearts.photoLabel) : null,
          h("div", { className: "founders-frame" }, h("img", { src: img(p, d.hearts.photo), alt: d.hearts.photoAlt || "" }))) : null)) : null,
      newCta(d.cta));
  }
}));

/* ---------- Entrepreneurship (what our men make; data in products.json) ---------- */
CMS.registerPreviewTemplate("products", createClass({
  render: function () {
    var p = this.props, d = previewData(p.entry), it = d.intro || {}, pr = d.promise || {};
    return h("main", {},
      pageHero(d.hero),
      h("section", { className: "section" }, h("div", { className: "wrap" },
        h("div", { className: "section-head center" }, h("h2", {}, it.heading || ""), h("p", {}, it.text || "")),
        h("div", { className: "pillars" }, arr(d.areas).map(function (a, i) {
          return h("div", { key: i, className: "pillar pillar-link" }, icon(a.icon), h("h3", {}, a.label || ""),
            a.summary ? h("p", {}, a.summary) : null, h("span", { className: "text-link" }, "See more ↓"));
        })))),
      hidden(pr) ? hiddenNote("Made by hands that are rebuilding") : h("section", { className: "section bg-cream" }, h("div", { className: "wrap" },
        h("div", { className: "section-head center" }, h("span", { className: "label" }, pr.label || ""), h("h2", {}, pr.heading || ""), h("p", {}, pr.intro || "")),
        h("div", { className: "pillars cols-3" }, arr(pr.cards).map(function (c, i) {
          return h("article", { key: i, className: "pillar" }, icon(c.icon), h("h3", {}, c.title || ""), h("p", {}, c.text || ""));
        })))),
      arr(d.areas).map(function (a, i) {
        var hp = a.help || {}, ph = a.photo || {};
        var main = ph.image ? p.getAsset(ph.image) : null;
        var pics = arr(a.gallery).filter(function (g) { return g.image; }).slice(0, 3);
        return h("section", { key: i, className: "product-area" + (i % 2 ? " flip bg-cream" : "") },
          h("div", { className: "pa-title" }, h("span", { className: "label" }, "Entrepreneurship"), h("h2", {}, a.label || ""), a.summary ? h("p", {}, a.summary) : null),
          h("div", { className: "pa-main" },
            main ? h("div", { className: "pa-hero" }, h("img", { src: main.toString(), alt: ph.alt || "" })) : h("div", { className: "pa-hero is-placeholder" }, h("div", { className: "gallery-placeholder" }, icon(a.icon))),
            h("div", { className: "pa-text" }, h("h3", {}, a.heading || ""),
              arr(a.paragraphs).map(function (x, k) { return h("p", { key: k }, x.text || ""); }),
              arr(hp.items).length ? h("div", { className: "donated-box help-box" }, h("h4", {}, hp.heading || "How you can help"), hp.text ? h("p", {}, hp.text) : null,
                h("ul", { className: "provide-list" }, arr(hp.items).map(function (x, k) { return h("li", { key: k }, x.item || ""); }))) : null,
              h("div", { className: "pa-buttons" }, contactBtn(hp.buttonLabel, "btn btn-primary"), contactBtn(a.buttonLabel, "btn btn-outline")))),
          pics.length ? h("div", { className: "pa-trio count-" + pics.length }, pics.map(function (g, k) {
            var im = p.getAsset(g.image);
            return h("div", { key: k, className: "pa-trio-item t" + (k + 1) }, h("img", { src: im ? im.toString() : "", alt: g.alt || "" }));
          })) : null);
      }),
      newCta(d.cta));
  }
}));

/* ---------- Events & Gallery ---------- */
CMS.registerPreviewTemplate("events", createClass({
  render: function () {
    var p = this.props, d = previewData(p.entry), ev = d.events || {}, g = d.gallery || {};
    var items = arr(ev.items);
    return h("main", {},
      pageHero(d.hero),
      h("section", { className: "section" }, h("div", { className: "wrap" },
        h("div", { className: "section-head" }, h("span", { className: "label" }, ev.label || ""), h("h2", {}, ev.heading || ""), h("p", {}, ev.intro || "")),
        h("div", { className: "event-list" }, items.length ? items.map(function (e, i) {
          var D = window.BIT_DATE, iso = D ? D.parse(e.date) : "", up = D && D.isUpcoming(iso, D.today());
          return h("article", { key: i, className: "event-card" },
            h("div", { className: "event-head" },
              h("div", {}, up ? h("span", { className: "tag" }, "Upcoming") : null,
                h("h3", {}, e.title || "")),
              h("p", { className: "event-meta" }, e.date ? h("span", {}, icon("calendar"), D && D.isIso(e.date) ? D.format(iso) : e.date) : null, e.location ? h("span", {}, icon("pin"), e.location) : null)),
            e.text ? h("p", {}, e.text) : null,
            previewGallery(p, e.gallery, "calendar"));
        }) : h("p", { className: "empty-note" }, ev.emptyText || "")))),
      hidden(g) ? hiddenNote("photo gallery") : h("section", { className: "section bg-cream" }, h("div", { className: "wrap" },
        h("div", { className: "section-head center" }, h("span", { className: "label" }, g.label || ""), h("h2", {}, g.heading || ""), h("p", {}, g.intro || "")),
        previewGallery(p, g.photos, "heart"),
        h("div", { className: "button-row center-row" }, btn(g.link ? g.linkLabel : "", "btn btn-outline")))),
      newCta(d.cta));
  }
}));

/* ---------- Get Involved ---------- */
CMS.registerPreviewTemplate("involved", createClass({
  render: function () {
    var p = this.props, d = previewData(p.entry), it = d.intro || {}, w = d.ways || {}, k = d.inkind || {}, o = d.opportunities || {}, ac = d.action || {};
    return h("main", {},
      pageHero(d.hero),
      h("section", { className: "section" }, h("div", { className: "wrap two-col top" },
        h("div", {}, h("span", { className: "label" }, it.label || ""), h("h2", {}, it.heading || "")),
        h("div", { className: "story-body" }, paras(it.paragraphs, true)))),
      h("section", { className: "section bg-cream" }, h("div", { className: "wrap" },
        h("div", { className: "section-head center" }, h("span", { className: "label" }, w.label || ""), h("h2", {}, w.heading || "")),
        h("div", { className: "give-cards" }, arr(w.cards).map(function (c, i) {
          return h("article", { key: i, className: "give-card" }, icon(c.icon), h("h3", {}, c.title || ""), h("p", {}, c.text || ""),
            contactBtn(c.buttonLabel, "btn btn-outline btn-small card-btn"));
        })))),
      hidden(ac) ? hiddenNote("Helping in action") : h("section", { className: "section" }, h("div", { className: "wrap" },
        h("div", { className: "section-head center" }, h("span", { className: "label" }, ac.label || ""), h("h2", {}, ac.heading || ""), h("p", {}, ac.intro || "")),
        h("div", { className: "action-groups" }, arr(ac.groups).map(function (g, i) {
          return h("div", { key: i, className: "action-group" },
            h("div", { className: "action-head" }, icon(g.icon), h("div", {}, h("h3", {}, g.title || ""), g.text ? h("p", {}, g.text) : null),
              contactBtn(g.buttonLabel, "btn btn-outline btn-small")),
            previewGallery(p, g.gallery, g.icon));
        })))),
      hidden(k) ? hiddenNote("Give in kind") : h("section", { className: "section bg-cream" }, h("div", { className: "wrap two-col top" },
        h("div", {}, h("span", { className: "label" }, k.label || ""), h("h2", { className: "section-title" }, k.heading || ""),
          h("div", { className: "story-body" }, paras(k.paragraphs, true)), contactBtn(k.buttonLabel, "btn btn-primary")),
        h("div", {}, figure(p, k, "story-photo"),
          h("div", { className: "donated-box" }, h("h3", {}, k.listHeading || ""),
            h("ul", { className: "provide-list" }, arr(k.donated).map(function (x, i) { return h("li", { key: i }, x.item || ""); })))))),
      hidden(o) ? hiddenNote("Opportunities") : h("section", { className: "section" }, h("div", { className: "wrap" },
        h("div", { className: "section-head" }, h("span", { className: "label" }, o.label || ""), h("h2", {}, o.heading || ""), h("p", {}, o.intro || "")),
        h("div", { className: "opportunity-list" }, arr(o.items).length ? arr(o.items).map(function (j, i) {
          return h("article", { key: i, className: "opportunity" }, h("div", {},
            j.type ? h("span", { className: "tag" }, j.type) : null, h("h3", {}, j.title || ""),
            j.commitment ? h("p", { className: "event-meta" }, h("span", {}, icon("calendar"), j.commitment)) : null,
            h("p", {}, j.text || ""), j.howToApply ? h("p", { className: "muted" }, h("strong", {}, "How to apply: "), j.howToApply) : null),
            contactBtn("Ask about this role", "btn btn-outline btn-small"));
        }) : h("div", { className: "message-box" }, h("p", {}, o.emptyText || ""), contactBtn(o.buttonLabel, "btn btn-primary"))))),
      newCta(d.cta));
  }
}));

/* ---------- Resource Center ---------- */
CMS.registerPreviewTemplate("resources", createClass({
  render: function () {
    var p = this.props, d = previewData(p.entry), dl = d.downloads || {}, t = d.trainers || {};
    var v = d.videos || {}, bk = d.books || {}, ln = d.links || {};
    function head(o) { return h("div", { className: "section-head center" }, h("span", { className: "label" }, o.label || ""), h("h2", {}, o.heading || ""), h("p", {}, o.intro || "")); }
    function ytId(u) { var m = String(u || "").match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/); return m ? m[1] : ""; }
    return h("main", {},
      pageHero(d.hero),
      hidden(ln) ? hiddenNote("Supporters and useful links") : h("section", { className: "section" }, h("div", { className: "wrap" }, head(ln),
        h("div", { className: "give-cards link-cards" }, arr(ln.items).map(function (l, i) {
          return h("article", { key: i, className: "give-card" }, icon(l.icon), l.tag ? h("span", { className: "tag tag-muted link-tag" }, l.tag) : null,
            h("h3", {}, l.title || ""), l.text ? h("p", {}, l.text) : null,
            l.url ? h("span", { className: "text-link" }, (l.linkLabel || "Visit") + (/^https?:/i.test(l.url) ? " ↗" : " →")) : null);
        })))),
      hidden(t) ? hiddenNote("Visiting trainers and counselors") : h("section", { className: "section bg-cream" }, h("div", { className: "wrap" },
        h("div", { className: "section-head center" }, h("span", { className: "label" }, t.label || ""), h("h2", {}, t.heading || ""), h("p", {}, t.intro || "")),
        h("div", { className: "contact-cards people-cards" }, arr(t.people).map(function (x, i) {
          return h("article", { key: i, className: "contact-card person-card" },
            h("div", { className: "member-initials" }, previewInitials(x.name).replace(/[^A-Z]/g, "") || "•"),
            h("h3", {}, x.name || ""), x.focus ? h("p", { className: "board-role" }, x.focus) : null, h("p", {}, x.text || ""));
        })),
        h("div", { className: "button-row center-row" }, btn(t.buttonLabel, "btn btn-outline")))),
      hidden(v) ? hiddenNote("Documentaries") : h("section", { className: "section" }, h("div", { className: "wrap" }, head(v),
        h("div", { className: "video-grid" }, arr(v.items).map(function (x, i) {
          var id = ytId(x.youtube), poster = x.poster ? img(p, x.poster) : (id ? "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg" : "");
          return h("article", { key: i, className: "video-card" },
            poster ? h("div", { className: "video-frame" }, h("img", { src: poster, alt: "" }), h("span", { className: "video-play" }))
              : h("div", { className: "video-frame gallery-placeholder" }, icon("play")),
            h("div", { className: "video-body" },
              (x.source || x.date) ? h("p", { className: "video-meta" }, [x.source, x.date].filter(Boolean).join(" · ")) : null,
              h("h3", {}, x.title || ""), x.text ? h("p", {}, x.text) : null,
              id && v.watchLabel ? h("span", { className: "text-link" }, v.watchLabel + " ↗") : null,
              id ? null : h("p", { className: "preview-note" }, "Paste a YouTube link to show the video.")));
        })))),
      h("section", { className: "section bg-cream" }, h("div", { className: "wrap" },
        h("div", { className: "section-head" }, h("span", { className: "label" }, dl.label || ""), h("h2", {}, dl.heading || ""), h("p", {}, dl.intro || "")),
        h("div", { className: "give-cards" }, arr(dl.items).map(function (r, i) {
          return h("article", { key: i, className: "give-card" }, icon(r.icon), h("h3", {}, r.title || ""), h("p", {}, r.text || ""),
            r.file ? h("span", { className: "text-link" }, (r.linkLabel || "Download") + " ↓") : h("span", { className: "tag tag-muted card-tag" }, dl.comingSoon || "Coming soon"));
        })))),
      hidden(bk) ? hiddenNote("Books") : h("section", { className: "section" }, h("div", { className: "wrap" }, head(bk),
        h("div", { className: "book-list" }, arr(bk.items).map(function (b, i) {
          return h("article", { key: i, className: "book-card" },
            b.cover ? h("img", { className: "book-cover", src: img(p, b.cover), alt: "" }) : h("div", { className: "book-cover book-cover-empty" }, icon("book")),
            h("div", {}, h("h3", {}, b.title || ""), b.subtitle ? h("p", { className: "book-subtitle" }, b.subtitle) : null, b.author ? h("p", { className: "board-role" }, b.author) : null,
              b.text ? h("p", {}, b.text) : null, b.link ? btn(b.buttonLabel ? b.buttonLabel + " ↗" : "", "text-link") : null));
        })))),
      newCta(d.cta));
  }
}));

/* ---------- Gallery page ---------- */
function previewVideos(p, v) {
  function ytId(u) { var m = String(u || "").match(/(?:youtu\.be\/|[?&]v=|\/embed\/|\/shorts\/|\/live\/)([\w-]{11})/); return m ? m[1] : ""; }
  return h("div", { className: "video-grid" }, arr(v.items).map(function (x, i) {
    var id = ytId(x.youtube), poster = x.poster ? img(p, x.poster) : (id ? "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg" : "");
    return h("article", { key: i, className: "video-card" },
      poster ? h("div", { className: "video-frame" }, h("img", { src: poster, alt: "" }), h("span", { className: "video-play" }))
        : h("div", { className: "video-frame gallery-placeholder" }, icon("play")),
      h("div", { className: "video-body" },
        (x.source || x.date) ? h("p", { className: "video-meta" }, [x.source, x.date].filter(Boolean).join(" · ")) : null,
        h("h3", {}, x.title || ""), x.text ? h("p", {}, x.text) : null,
        id && v.watchLabel ? h("span", { className: "text-link" }, v.watchLabel + " ↗") : null,
        id ? null : h("p", { className: "preview-note" }, "Paste a YouTube link to show the video.")));
  }));
}
CMS.registerPreviewTemplate("gallery", createClass({
  render: function () {
    var p = this.props, d = previewData(p.entry), ph = d.photos || {};
    function head(o) { return h("div", { className: "section-head center" }, h("span", { className: "label" }, o.label || ""), h("h2", {}, o.heading || ""), h("p", {}, o.intro || "")); }
    return h("main", {},
      pageHero(d.hero),
      hidden(ph) ? hiddenNote("Photos") : h("section", { className: "section" }, h("div", { className: "wrap" }, head(ph),
        h("div", { className: "action-groups" }, arr(ph.categories).map(function (c, i) {
          var st = arr(c.stages);
          var all = st.length ? [].concat.apply([], st.map(function (x) { return arr(x.photos); })) : arr(c.photos);
          var n = all.filter(function (x) { return x.image; }).length;
          return h("div", { key: i, className: "action-group photo-category" },
            h("div", { className: "action-head" }, icon(c.icon), h("div", {}, h("h3", {}, c.title || ""), c.text ? h("p", {}, c.text) : null),
              n ? btn((ph.viewGalleryLabel || "View gallery") + " (" + n + ")", "btn btn-primary btn-small") : null),
            st.length ? h("div", { className: "story-strip" }, st.map(function (x, k) {
              var first = arr(x.photos).filter(function (q) { return q.image; })[0];
              var img = first ? p.getAsset(first.image) : null;
              return h("article", { key: k, className: "story-stage" },
                h("div", { className: "stage-photos" }, img ? h("figure", { className: "stage-photo is-active" }, h("img", { src: img.toString(), alt: first.alt || "" }), first.caption ? h("figcaption", {}, first.caption) : null) : h("div", { className: "gallery-placeholder" }, icon(c.icon))),
                h("div", { className: "stage-text" }, h("span", { className: "stage-num" }, k + 1), x.label ? h("span", { className: "stage-label" }, x.label) : null, h("h4", {}, x.title || ""), x.text ? h("p", {}, x.text) : null));
            })) : previewGallery(p, c.photos, c.icon),
            h("p", { className: "preview-note" }, st.length ? "On the site each step's photos change on their own and the steps fade in one after another." : "On the site this group shows 3 photos at a time and changes every few seconds."));
        })))),
      newCta(d.cta));
  }
}));

/* ---------- Partners & Supporters ---------- */
CMS.registerPreviewTemplate("partners", createClass({
  render: function () {
    var p = this.props, d = previewData(p.entry), it = d.intro || {};
    return h("main", {},
      pageHero(d.hero),
      h("section", { className: "section" }, h("div", { className: "wrap" },
        h("div", { className: "section-head center" }, h("span", { className: "label" }, it.label || ""), h("h2", {}, it.heading || ""), h("p", {}, it.text || "")))),
      arr(d.groups).map(function (g, i) {
        return h("section", { key: i, className: "section" + (i % 2 ? "" : " bg-cream") }, h("div", { className: "wrap" },
          h("div", { className: "section-head center" }, g.label ? h("span", { className: "label" }, g.label) : null,
            g.heading ? h("h2", {}, g.heading) : null, g.intro ? h("p", {}, g.intro) : null),
          h("div", { className: "partner-cards" }, arr(g.partners).map(function (x, j) {
            return h("article", { key: j, className: "contact-card partner-card" },
              x.logo ? h("div", { className: "partner-logo" }, h("img", { src: img(p, x.logo), alt: "" }))
                : h("div", { className: "member-initials partner-logo" }, previewInitials(String(x.name || "").replace(/^the\s+/i, "")).replace(/[^A-Z]/g, "").slice(0, 2) || "•"),
              h("h3", {}, x.name || ""), x.note ? h("p", { className: "board-role" }, x.note) : null, x.text ? h("p", {}, x.text) : null,
              x.url ? h("span", { className: "text-link" }, (x.linkLabel || "Visit") + (/^https?:/i.test(x.url) ? " ↗" : " →")) : null);
          }))));
      }),
      newCta(d.cta));
  }
}));

/* ---------- Privacy Policy / Terms of Use ---------- */
function richParas(text) {
  return String(text || "").split(/\n\s*\n/).map(function (chunk, i) {
    var lines = chunk.split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
    if (!lines.length) return null;
    if (lines.every(function (l) { return /^[-*•]\s+/.test(l); })) {
      return h("ul", { key: i }, lines.map(function (l, j) { return h("li", { key: j }, l.replace(/^[-*•]\s+/, "")); }));
    }
    return h("p", { key: i }, lines.join(" "));
  });
}
var LegalPreview = createClass({
  render: function () {
    var d = previewData(this.props.entry);
    return h("main", {},
      pageHero(d.hero),
      h("section", { className: "section" }, h("div", { className: "wrap narrow legal-body" },
        h("p", { className: "legal-updated" }, d.updated || ""), h("p", { className: "lead" }, d.intro || ""),
        arr(d.sections).map(function (s, i) {
          return h("section", { key: i, className: "legal-section" }, h("h2", {}, s.heading || ""), richParas(s.body));
        }))));
  }
});
CMS.registerPreviewTemplate("privacy", LegalPreview);
CMS.registerPreviewTemplate("terms", LegalPreview);
CMS.registerPreviewTemplate("disclaimer", createClass({
  render: function () {
    var d = previewData(this.props.entry), e = d.emergency || {};
    return h("main", {},
      pageHero(d.hero),
      h("section", { className: "section" }, h("div", { className: "wrap narrow legal-body" },
        h("p", { className: "legal-updated" }, d.updated || ""), h("p", { className: "lead" }, d.intro || ""),
        e.show === false ? null : h("aside", { className: "emergency-box" }, h("h2", {}, e.heading || ""), e.text ? h("p", {}, e.text) : null,
          h("ul", { className: "emergency-list" }, arr(e.items).map(function (x, i) { return h("li", { key: i }, h("span", {}, x.label || ""), " ", h("a", {}, x.number || "")); })),
          e.note ? h("p", { className: "emergency-note" }, e.note) : null),
        arr(d.sections).map(function (s, i) {
          return h("section", { key: i, className: "legal-section" }, h("h2", {}, s.heading || ""), richParas(s.body));
        }))));
  }
}));


/* ---------- Our Programs, the four program pages, Admissions and the Application ---------- */
function head(o, center) {
  o = o || {};
  return h("div", { className: "section-head" + (center === false ? "" : " center") },
    o.label ? h("span", { className: "label" }, o.label) : null, h("h2", {}, o.heading || ""), o.text ? h("p", {}, o.text) : null);
}
function twoButtonCta(o) {
  o = o || {};
  return h("section", { className: "section bg-slate cta-band on-dark" }, h("div", { className: "wrap" },
    h("h2", {}, or(o.heading, "Heading")), h("p", {}, o.text || ""),
    h("div", { className: "button-row center-row" }, btn(o.buttonLabel, "btn btn-primary"), btn(o.secondLabel, "btn btn-ghost"))));
}
function pathList(items) {
  return h("ol", { className: "path" }, arr(items).map(function (s, i) {
    return h("li", { key: i, className: "path-step" }, h("span", { className: "path-num" }, s.marker || String(i + 1)),
      h("div", {}, h("h3", {}, s.title || ""), s.text ? h("p", {}, s.text) : null));
  }));
}
function textList(items, cls, key) {
  return h("ul", { className: cls }, arr(items).map(function (x, i) { return h("li", { key: i }, x[key || "item"] || ""); }));
}
function folds(items, q, a) {
  return h("div", { className: "folds" }, arr(items).map(function (x, i) {
    return h("details", { key: i, className: "fold", open: i === 0 }, h("summary", {}, x[q] || ""),
      h("div", { className: "fold-body" }, String(x[a] || "").split(/\n\s*\n/).map(function (t, k) { return h("p", { key: k, style: { whiteSpace: "pre-line" } }, t); })));
  }));
}

CMS.registerPreviewTemplate("programs", createClass({
  render: function () {
    var p = this.props, d = previewData(p.entry), it = d.intro || {}, pr = d.programs || {}, en = d.entrepreneurship || {}, fr = d.free || {}, nt = d.not || {};
    return h("main", {},
      pageHero(d.hero),
      h("section", { className: "section" }, h("div", { className: "wrap narrow center-text" },
        h("span", { className: "label" }, it.label || ""), h("h2", {}, it.heading || ""), h("div", { className: "story-body intro-body" }, paras(it.paragraphs, true)))),
      h("section", { className: "section bg-cream" }, h("div", { className: "wrap" }, head(pr),
        h("div", { className: "program-cards" }, arr(pr.items).map(function (c, i) {
          return h("div", { key: i, className: "program-card" },
            h("div", { className: "program-photo" }, c.image ? h("img", { src: img(p, c.image), alt: "" }) : null),
            h("div", { className: "program-body" }, icon(c.icon), h("h3", {}, c.title || ""), h("p", {}, c.text || ""),
              h("span", { className: "text-link" }, (c.linkLabel || "Learn more") + " →")));
        })),
        pr.workLabel ? h("p", { className: "program-work" }, h("span", { className: "text-link" }, pr.workLabel + " →")) : null)),
      hidden(en) ? hiddenNote("Entrepreneurship") : h("section", { className: "section" }, h("div", { className: "wrap two-col top" },
        h("div", {}, h("span", { className: "label" }, en.label || ""), h("h2", { className: "section-title" }, en.heading || ""),
          h("div", { className: "story-body" }, paras(en.paragraphs, true)),
          h("div", { className: "pillars ent-routes" }, arr(en.routes).map(function (x, i) {
            return h("article", { key: i, className: "pillar" }, icon(x.icon), h("h3", {}, x.title || ""), h("p", {}, x.text || ""),
              x.link ? h("span", { className: "text-link" }, (x.linkLabel || "Learn more") + " →") : null);
          })),
          en.buttonLabel ? h("div", { className: "button-row" }, h("span", { className: "btn btn-primary" }, en.buttonLabel)) : null),
        h("div", { className: "ent-steps" }, h("h3", {}, en.stepsHeading || ""), pathList(en.steps)))),
      hidden(fr) ? hiddenNote("Always free") : h("section", { className: "section bg-sage" }, h("div", { className: "wrap" }, head(fr), iconList(fr.items))),
      hidden(nt) ? hiddenNote("What we are not") : h("section", { className: "section" }, h("div", { className: "wrap narrow" }, head(nt),
        h("div", { className: "serve-card serve-no not-card" }, textList(nt.items, "cross-list")),
        nt.linkLabel ? h("p", { className: "program-work" }, h("span", { className: "text-link" }, nt.linkLabel + " →")) : null)),
      twoButtonCta(d.cta));
  }
}));

var ProgramPreview = createClass({
  render: function () {
    var p = this.props, d = previewData(p.entry), it = d.intro || {}, c = d.cards || {}, st = d.steps || {}, l = d.list || {}, m = d.more || {}, t = d.team || {}, ph = d.photos || {};
    return h("main", {},
      pageHero(d.hero),
      h("section", { className: "section" }, h("div", { className: "wrap two-col" },
        h("div", {}, h("span", { className: "label" }, it.label || ""), h("h2", { className: "section-title" }, it.heading || ""), h("div", { className: "story-body" }, paras(it.paragraphs, true))),
        h("div", {}, figure(p, it, "story-photo")))),
      hidden(c) ? hiddenNote("Cards") : h("section", { className: "section bg-cream" }, h("div", { className: "wrap" }, head(c),
        h("div", { className: "pillars auto-cards" }, arr(c.items).map(function (x, i) {
          return h("article", { key: i, className: "pillar" }, icon(x.icon), h("h3", {}, x.title || ""), h("p", {}, x.text || ""),
            x.link ? h("span", { className: "text-link" }, (x.linkLabel || "Learn more") + " →") : null);
        })))),
      hidden(st) ? hiddenNote("Numbered steps") : h("section", { className: "section" }, h("div", { className: "wrap narrow" }, head(st), pathList(st.items))),
      hidden(l) ? hiddenNote("List with icons") : h("section", { className: "section bg-sage" }, h("div", { className: "wrap" }, head(l), iconList(l.items))),
      hidden(m) ? hiddenNote("Text + quote") : h("section", { className: "section" }, h("div", { className: "wrap two-col top" },
        h("div", {}, h("span", { className: "label" }, m.label || ""), h("h2", { className: "section-title" }, m.heading || ""), h("div", { className: "story-body" }, paras(m.paragraphs, true))),
        h("div", { className: "pull-quote side-quote" }, h("blockquote", {}, m.quote || "")))),
      hidden(t) ? hiddenNote("Board members") : h("section", { className: "section bg-cream" }, h("div", { className: "wrap" }, head(t),
        h("p", { className: "preview-note" }, arr(t.members).length ? "Shows: " + arr(t.members).map(function (x) { return x.name; }).join(", ") : "Shows every board member from the Our Board page, with photos."))),
      hidden(ph) ? hiddenNote("Photos") : h("section", { className: "section" }, h("div", { className: "wrap" }, head(ph),
        h("div", { className: "gallery" }, arr(ph.items).map(function (g, i) {
          return h("figure", { key: i, className: "gallery-item" }, g.image ? h("img", { src: img(p, g.image), alt: "" }) : h("div", { className: "gallery-placeholder" }, icon("heart")),
            g.caption ? h("figcaption", {}, g.caption) : null);
        })))),
      twoButtonCta(d.cta));
  }
});
["residential", "prison", "skills", "family"].forEach(function (n) { CMS.registerPreviewTemplate(n, ProgramPreview); });

CMS.registerPreviewTemplate("admissions", createClass({
  render: function () {
    var d = previewData(this.props.entry), hr = d.hero || {}, f = d.free || {}, sv = d.serve || {}, st = d.steps || {}, b = d.behalf || {}, po = d.policies || {}, di = d.disclaimers || {}, fq = d.faq || {};
    function pair(yh, yes, nh, no) {
      return h("div", { className: "serve-grid" },
        h("div", { className: "serve-card serve-yes" }, h("h3", {}, yh || ""), textList(yes, "check-list")),
        h("div", { className: "serve-card serve-no" }, h("h3", {}, nh || ""), textList(no, "cross-list")));
    }
    return h("main", {},
      h("section", { className: "page-hero" }, h("div", { className: "wrap" },
        h("span", { className: "label" }, hr.label || ""), h("h1", {}, or(hr.heading, "Big Title")), h("p", {}, hr.text || ""),
        h("div", { className: "button-row center-row" }, btn(hr.primaryLabel, "btn btn-primary"), btn(hr.secondaryLabel, "btn btn-outline")))),
      h("section", { className: "free-band" }, h("div", { className: "wrap" }, icon("heart"), h("div", {}, h("h2", {}, f.heading || ""), h("p", {}, f.text || "")))),
      h("section", { className: "section" }, h("div", { className: "wrap" }, head(sv), pair(sv.yesHeading, sv.yes, sv.noHeading, sv.no), sv.menNote ? h("p", { className: "soft-note" }, sv.menNote) : null, h("p", { className: "serve-note" }, sv.note || ""))),
      h("section", { className: "section bg-cream" }, h("div", { className: "wrap narrow" }, head(st), pathList(st.items))),
      hidden(b) ? hiddenNote("Applying for someone else") : h("section", { className: "section" }, h("div", { className: "wrap narrow" },
        h("div", { className: "behalf-card" }, icon("people"), h("div", {}, h("span", { className: "label" }, b.label || ""), h("h2", {}, b.heading || ""), paras(b.paragraphs))))),
      hidden(po) ? hiddenNote("House policies") : h("section", { className: "section bg-sage" }, h("div", { className: "wrap" }, head(po),
        pair(po.expectHeading, po.expect, po.forbidHeading, po.forbid),
        h("div", { className: "rules" }, h("h3", { className: "rules-heading" }, po.rulesHeading || ""), folds(po.rules, "heading", "body")))),
      h("section", { className: "section" }, h("div", { className: "wrap narrow" }, h("div", { className: "notice-box" },
        h("span", { className: "label" }, di.label || ""), h("h2", {}, di.heading || ""), textList(di.items, "notice-list", "text")))),
      hidden(fq) ? hiddenNote("Questions") : h("section", { className: "section bg-cream" }, h("div", { className: "wrap narrow" }, head(fq), folds(fq.items, "question", "answer"))),
      twoButtonCta(d.cta));
  }
}));

CMS.registerPreviewTemplate("apply", createClass({
  render: function () {
    var d = previewData(this.props.entry), n = d.notice || {}, pa = d.paper || {}, fm = d.form || {};
    function field(q, i) {
      var t = q.type || "text", opts = arr(q.options).map(function (o) { return o.option; });
      var star = q.required ? h("span", { className: "req" }, "*") : null;
      var hint = q.hint ? h("p", { className: "field-hint" }, q.hint) : null;
      if (t === "agree") return h("div", { key: i, className: "form-field agree-field" }, h("label", { className: "choice" }, h("input", { type: "checkbox", disabled: true }), h("span", {}, q.label || "", star)));
      if (t === "radio" || t === "checkboxes" || t === "yesno") {
        var list = t === "yesno" ? ["Yes", "No"] : opts;
        return h("fieldset", { key: i, className: "form-field choice-field" }, h("legend", {}, q.label || "", star), hint,
          h("div", { className: "choices" + (t === "yesno" ? " inline" : "") }, list.map(function (o, k) {
            return h("label", { key: k, className: "choice" }, h("input", { type: t === "checkboxes" ? "checkbox" : "radio", disabled: true }), h("span", {}, o));
          })),
          q.details ? h("p", { className: "field-hint" }, "If Yes, a box opens: " + q.details) : null);
      }
      var control = t === "textarea" ? h("textarea", { rows: 3, disabled: true })
        : t === "select" ? h("select", { disabled: true }, h("option", {}, "Choose…"), opts.map(function (o, k) { return h("option", { key: k }, o); }))
        : h("input", { type: t, disabled: true });
      return h("div", { key: i, className: "form-field" + (q.width === "half" ? " half" : "") }, h("label", {}, q.label || "", star), hint, control);
    }
    return h("main", {},
      pageHero(d.hero),
      h("section", { className: "section apply-section" }, h("div", { className: "wrap" },
        h("div", { className: "notice-box" }, h("h2", {}, n.heading || ""), textList(n.items, "notice-list", "text")),
        h("div", { className: "paper-box", style: { marginTop: "20px" } }, h("h2", {}, pa.heading || ""), h("p", {}, pa.text || ""), btn(pa.buttonLabel, "btn btn-outline")),
        h("p", { className: "preview-note" }, "Answers are emailed to the Email in Site Settings > Contact Information. The PDF is made from these same questions."),
        h("h2", { className: "apply-title" }, fm.heading || ""),
        arr(fm.sections).map(function (s, si) {
          return h("fieldset", { key: si, className: "app-section" },
            h("legend", {}, h("span", { className: "app-num" }, String(si + 1)), s.title || ""),
            s.showWhen ? h("p", { className: "preview-note", style: { margin: "8px 0" } }, "Only shown when: " + s.showWhen) : null,
            s.intro ? h("p", { className: "app-intro" }, s.intro) : null,
            h("div", { className: "app-grid" }, arr(s.fields).map(field)));
        }),
        h("div", { className: "apply-submit" }, btn(fm.submitLabel, "btn btn-primary")))));
  }
}));

/* ---------- Event date: a real calendar picker (native date input), shared with the in-page editor ---------- */
CMS.registerWidget("eventdate", createClass({
  render: function () {
    var p = this.props, D = window.BIT_DATE, iso = D ? D.parse(p.value) : "";
    return h("input", {
      type: "date", id: p.forID, className: p.classNameWrapper, value: iso,
      onFocus: p.setActiveStyle, onBlur: p.setInactiveStyle,
      onChange: function (e) { p.onChange(e.target.value); }
    });
  }
}), createClass({
  render: function () { var D = window.BIT_DATE, v = this.props.value; return h("span", {}, D && D.isIso(v) ? D.format(v) : (v || "")); }
}));
