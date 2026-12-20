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
        h("div", {}, figure(p, hero, "hero-photo")))),
      hidden(q) ? hiddenNote("question band") : h("section", { className: "section-tight bg-slate question-band on-dark" },
        h("div", { className: "wrap" }, h("h2", {}, q.heading || ""), h("p", {}, q.text || ""))),
      h("section", { className: "section" }, h("div", { className: "wrap two-col top" },
        h("div", {}, h("span", { className: "label" }, m.label || ""), h("h2", {}, m.heading || "")),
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
    var s = d.story || {}, b = d.belief || {}, m = d.mission || {}, bo = d.board || {}, v = d.vision || {};
    return h("main", {},
      pageHero(d.hero),
      h("section", { className: "section" }, h("div", { className: "wrap two-col top" },
        h("div", { className: "story-body" }, arr(s.paragraphs).map(function (x, i) { return h("p", { key: i, className: i === 0 ? "lead" : "" }, x.text || ""); })),
        h("div", {}, figure(p, s, "story-photo")))),
      hidden(b) ? hiddenNote("belief quote") : h("section", { className: "section-tight bg-sage pull-quote" },
        h("div", { className: "wrap" }, h("blockquote", {}, h("span", { className: "quote-lead" }, b.lead || ""), b.text || ""))),
      h("section", { className: "section" }, h("div", { className: "wrap two-col top" },
        h("div", {}, h("span", { className: "label" }, m.label || ""), h("p", { className: "mission-statement" }, m.text || "")),
        h("div", {}, h("h2", {}, m.provideHeading || ""),
          h("ul", { className: "provide-list" }, arr(m.provide).map(function (x, i) { return h("li", { key: i }, x.item || ""); }))))),
      hidden(bo) ? hiddenNote("board") : h("section", { className: "section bg-cream" }, h("div", { className: "wrap" },
        h("div", { className: "section-head center" }, h("span", { className: "label" }, bo.label || ""), h("h2", {}, bo.heading || "")),
        h("div", { className: "board-grid" }, arr(bo.members).map(function (mb, i) {
          var initials = String(mb.name || "").replace(/^(mr|mrs|ms|dr|pastor)\.?\s+/i, "").split(/\s+/).filter(Boolean).slice(0, 2)
            .map(function (w) { return w[0].toUpperCase(); }).join("");
          return h("article", { key: i, className: "member" },
            mb.photo ? h("img", { src: img(p, mb.photo), alt: mb.name || "" }) : h("div", { className: "member-initials" }, initials),
            h("h3", {}, mb.name || ""), h("p", {}, mb.role || ""));
        })))),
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
          btn(det.messageButton, "btn btn-primary")))),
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
        arr(d.nav).map(function (n, i) { return h("li", { key: i }, h("a", {}, n.label || "")); }),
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
        h("div", { className: "footer-bottom" }, h("span", {}, f.copyright || ""), h("span", {}, f.credit || "")))
    );
  }
});
CMS.registerPreviewTemplate("site", SitePreview);
