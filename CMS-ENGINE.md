# CMS engine primitives (Phase 2A)

Shared building blocks added in `dev/bit-cms-upgrade` for the in-page editor
(`assets/js/inline-edit.js`) and the build script (`scripts/build.js`). None of
these are wired into a live page yet — that is Phase 2B. This file is the
convention Phase 2B should follow when it bakes the markup into a page.

## Generic card repeater — `data-cms-list` / `data-cms-item`

For a list of cards with more than one field (title, text, optional photo —
not a plain photo gallery, which keeps the existing `.gallery[data-cms-list]`
mechanism):

```html
<div class="give-cards" data-cms-list="ways.cards" data-cms-item-label="card">
  <article class="give-card" data-cms-item>
    <div class="cms-opt-media" data-cms-opt>
      <img data-cms-img="ways.cards[0].image" src="..." alt="">
    </div>
    <h3 data-cms="ways.cards[0].title">...</h3>
    <p data-cms="ways.cards[0].text">...</p>
  </article>
  <!-- one <article data-cms-item> per item, in order -->
</div>
```

- `data-cms-list` on the container is the JSON array path.
- `data-cms-item-label` (optional) names the "+ Add ___" button; defaults to "item".
- Every direct child that is one card gets `data-cms-item`.
- Each card's own fields use the normal `data-cms="arr[i].key"` / `data-cms-img="arr[i].key"`
  convention already used everywhere else — nothing new there.
- In Edit Mode, every card gets a "✕ Remove" button (even the only one), and the
  list gets a "+ Add" button that clones the last card as a blank one, ready to
  type into and add a photo to, before Save.
- At Save, the whole array is rebuilt in DOM order: kept cards reuse their
  (already up-to-date, via the normal text/photo mechanism) original object;
  new cards are built from the first item's shape with blank/default fields.

## Optional per-card photo — `data-cms-opt` / `.cms-opt-media`

Wrap an optional photo in `<div class="cms-opt-media" data-cms-opt>`, with
`.is-empty` added when the JSON field is unset. On the public site an empty
slot is `display: none` (zero gap, card text aligns at the top). In Edit Mode
(`html.bit-editing`) it always reappears so a photo can be added. `build.js`
should put this wrapper as the card's first child.

## "X out" hide / restore — `data-cms-hide`

```html
<section data-cms-hide="action.show">...</section>
```

`build.js` should add the `hidden` attribute when `json.show === false` (an
"on/off" boolean in the CMS, same spirit as the many `show` fields already in
`admin/config.yml`). In Edit Mode the section always shows, dimmed with a
"Hidden section — Restore" bar if it was hidden, or a quiet "✕ Hide this
section" button if it wasn't. Nothing is actually hidden/shown until Save.

## In-page PDF upload — `data-cms-pdf`

```html
<a data-cms-pdf="downloads.items[0].file" href="/assets/.../doc.pdf" target="_blank" rel="noopener">Download</a>
```

Uploads the raw PDF bytes (no re-encoding) as a git blob in the same commit as
everything else. Always forces `target="_blank" rel="noopener"`.

## Global logo (`site.json`, independent of the page's own file)

The header/footer logo (`site.json` → `logo`) is edited from any page's
"Change logo" / "✕ Remove logo" controls next to the brand mark, even though
it lives in a different JSON file than the page being edited. `commitMulti()`
(the generalized form of the old `commitPage()`) writes it in the SAME commit
as any other change made at the same time.

## Auto-reflow grids

`.pillars`, `.give-cards`, `.contact-cards` now use
`repeat(auto-fit, minmax(min(100%, Npx), 1fr))`, with a `:has()` rule that
pins the exact fixed-column layout back when a card list's count matches what
each page was designed for (so today's pages look pixel-identical). Any other
count (1, 2, 3, 6+) auto-balances instead of leaving an empty trailing cell.
