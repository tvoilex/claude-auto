/* @ds-bundle: {"format":3,"namespace":"SavillsDesignSystem_d2b70a","components":[],"sourceHashes":{"ui_kits/brochure/BrochureBack.jsx":"71241c2cc59f","ui_kits/brochure/BrochureFront.jsx":"5f75066d2266","ui_kits/deck/deck-stage.js":"522102a1c71e","ui_kits/microsite/MicroContact.jsx":"4bb21025a878","ui_kits/microsite/MicroFacts.jsx":"743e6377520e","ui_kits/microsite/MicroGallery.jsx":"ee3155b15b97","ui_kits/microsite/MicroHero.jsx":"0e23f73d01f6","ui_kits/microsite/MicroLocation.jsx":"5c787180b24e","ui_kits/microsite/MicroNav.jsx":"6af593b68ed6","ui_kits/om/OMCover.jsx":"498e4d15265e","ui_kits/om/OMFactsPage.jsx":"880a7eb507c5","ui_kits/om/OMFinancialPage.jsx":"df9bdc831417","ui_kits/om/OMMarketPage.jsx":"231705a9b270","ui_kits/om/OMSectionDivider.jsx":"b183354a6e70","ui_kits/om/OMTeamPage.jsx":"b7f35086a41c"},"inlinedExternals":[],"unexposedExports":[]} */

(() => {

const __ds_ns = (window.SavillsDesignSystem_d2b70a = window.SavillsDesignSystem_d2b70a || {});

const __ds_scope = {};

(__ds_ns.__errors = __ds_ns.__errors || []);

// ui_kits/brochure/BrochureBack.jsx
try { (() => {
/* BrochureBack.jsx — reverse page of the Savills property flyer.
   A description column, a specification table, adviser contacts and the
   standard reliability disclaimer set in fine print with the logo. */
function BrochureBack({
  heading,
  description,
  spec,
  advisers,
  disclaimer
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: s.page
  }, /*#__PURE__*/React.createElement("div", {
    style: s.eyebrow
  }, "The Opportunity"), /*#__PURE__*/React.createElement("h2", {
    style: s.heading
  }, heading), /*#__PURE__*/React.createElement("div", {
    style: s.rule
  }), /*#__PURE__*/React.createElement("div", {
    style: s.cols
  }, /*#__PURE__*/React.createElement("div", {
    style: s.left
  }, description.map((p, i) => /*#__PURE__*/React.createElement("p", {
    key: i,
    style: s.body
  }, p)), /*#__PURE__*/React.createElement("div", {
    style: s.advTitle
  }, "Contact"), /*#__PURE__*/React.createElement("div", {
    style: s.advisers
  }, advisers.map((a, i) => /*#__PURE__*/React.createElement("div", {
    key: i,
    style: s.adv
  }, /*#__PURE__*/React.createElement("div", {
    style: s.advName
  }, a.name), /*#__PURE__*/React.createElement("div", {
    style: s.advRole
  }, a.role), /*#__PURE__*/React.createElement("div", {
    style: s.advPh
  }, a.phone))))), /*#__PURE__*/React.createElement("div", {
    style: s.right
  }, /*#__PURE__*/React.createElement("div", {
    style: s.specCap
  }, "Specification"), /*#__PURE__*/React.createElement("table", {
    style: s.table
  }, /*#__PURE__*/React.createElement("tbody", null, spec.map((r, i) => /*#__PURE__*/React.createElement("tr", {
    key: i
  }, /*#__PURE__*/React.createElement("td", {
    style: s.k
  }, r[0]), /*#__PURE__*/React.createElement("td", {
    style: s.v
  }, r[1]))))))), /*#__PURE__*/React.createElement("div", {
    style: s.footer
  }, /*#__PURE__*/React.createElement("p", {
    style: s.fine
  }, disclaimer), /*#__PURE__*/React.createElement("img", {
    src: "../../assets/savills-logo.svg",
    style: s.logo,
    alt: "Savills"
  })));
}
const s = {
  page: {
    position: 'relative',
    width: '100%',
    aspectRatio: '8.5/11',
    background: '#fff',
    color: '#25273A',
    fontFamily: "'Gotham','Montserrat',sans-serif",
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column',
    padding: '36px 34px 26px',
    boxSizing: 'border-box'
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: 500,
    letterSpacing: '.16em',
    textTransform: 'uppercase',
    color: '#6A769F'
  },
  heading: {
    fontSize: 30,
    fontWeight: 700,
    letterSpacing: '-.015em',
    lineHeight: 1.05,
    margin: '6px 0 0'
  },
  rule: {
    width: 64,
    height: 5,
    background: '#FFDF00',
    margin: '16px 0 22px'
  },
  cols: {
    display: 'grid',
    gridTemplateColumns: '1.35fr 1fr',
    gap: 32,
    flex: 1
  },
  left: {
    display: 'flex',
    flexDirection: 'column'
  },
  body: {
    fontFamily: "'FreightText Pro','Domine',Georgia,serif",
    fontSize: 15,
    lineHeight: 1.6,
    margin: '0 0 12px',
    color: '#25273A'
  },
  advTitle: {
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: '.14em',
    textTransform: 'uppercase',
    color: '#25273A',
    margin: 'auto 0 10px'
  },
  advisers: {
    display: 'flex',
    gap: 26
  },
  adv: {},
  advName: {
    fontSize: 14,
    fontWeight: 700
  },
  advRole: {
    fontSize: 11,
    letterSpacing: '.06em',
    textTransform: 'uppercase',
    color: '#79828C',
    margin: '2px 0 4px'
  },
  advPh: {
    fontSize: 13,
    fontVariantNumeric: 'tabular-nums',
    color: '#CE181E'
  },
  right: {
    background: '#EEE8E3',
    padding: '20px 22px'
  },
  specCap: {
    fontSize: 11,
    fontWeight: 500,
    letterSpacing: '.14em',
    textTransform: 'uppercase',
    color: '#6A769F',
    marginBottom: 12
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse'
  },
  k: {
    padding: '9px 0',
    borderBottom: '1px solid #DAD3CC',
    fontSize: 13,
    color: '#565C69'
  },
  v: {
    padding: '9px 0',
    borderBottom: '1px solid #DAD3CC',
    fontSize: 13,
    fontWeight: 500,
    textAlign: 'right',
    fontVariantNumeric: 'tabular-nums'
  },
  footer: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    gap: 20,
    marginTop: 22,
    paddingTop: 14,
    borderTop: '1px solid #E6E8EC'
  },
  fine: {
    fontSize: 9,
    lineHeight: 1.45,
    color: '#79828C',
    margin: 0,
    maxWidth: '62ch'
  },
  logo: {
    width: 48,
    height: 48,
    flex: 'none'
  }
};
window.BrochureBack = BrochureBack;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/brochure/BrochureBack.jsx", error: String((e && e.message) || e) }); }

// ui_kits/brochure/BrochureFront.jsx
try { (() => {
/* BrochureFront.jsx — front page of a Savills B2B property flyer.
   Photo-led hero with a yellow status tag and the logo square upper-right,
   then a navy headline, a serif intro line and a three-up facts strip.
   Models the client/B2B property template on guide p27. */
function BrochureFront({
  photo,
  tag,
  address,
  name,
  intro,
  facts
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: s.page
  }, /*#__PURE__*/React.createElement("div", {
    style: s.hero
  }, /*#__PURE__*/React.createElement("img", {
    src: photo,
    style: s.photo,
    alt: ""
  }), /*#__PURE__*/React.createElement("span", {
    style: s.tag
  }, tag), /*#__PURE__*/React.createElement("img", {
    src: "../../assets/savills-logo.svg",
    style: s.logo,
    alt: "Savills"
  })), /*#__PURE__*/React.createElement("div", {
    style: s.body
  }, /*#__PURE__*/React.createElement("div", {
    style: s.eyebrow
  }, address), /*#__PURE__*/React.createElement("h1", {
    style: s.name
  }, name), /*#__PURE__*/React.createElement("div", {
    style: s.rule
  }), /*#__PURE__*/React.createElement("p", {
    style: s.intro
  }, intro), /*#__PURE__*/React.createElement("div", {
    style: s.facts
  }, facts.map((f, i) => /*#__PURE__*/React.createElement("div", {
    key: i,
    style: s.fact
  }, /*#__PURE__*/React.createElement("div", {
    style: s.factV
  }, f[1]), /*#__PURE__*/React.createElement("div", {
    style: s.factL
  }, f[0])))), /*#__PURE__*/React.createElement("div", {
    style: s.foot
  }, /*#__PURE__*/React.createElement("span", null, "savills.us"), /*#__PURE__*/React.createElement("span", null, "+1 212 326 1000"))));
}
const s = {
  page: {
    position: 'relative',
    width: '100%',
    aspectRatio: '8.5/11',
    background: '#fff',
    color: '#25273A',
    fontFamily: "'Gotham','Montserrat',sans-serif",
    overflow: 'hidden',
    display: 'flex',
    flexDirection: 'column'
  },
  hero: {
    position: 'relative',
    height: '52%',
    background: '#25273A'
  },
  photo: {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    objectFit: 'cover'
  },
  tag: {
    position: 'absolute',
    top: 22,
    left: 22,
    background: '#FFDF00',
    color: '#25273A',
    fontWeight: 700,
    fontSize: 12,
    letterSpacing: '.14em',
    textTransform: 'uppercase',
    padding: '6px 12px'
  },
  logo: {
    position: 'absolute',
    top: 22,
    right: 22,
    width: 64,
    height: 64
  },
  body: {
    flex: 1,
    padding: '30px 34px 26px',
    display: 'flex',
    flexDirection: 'column'
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: 500,
    letterSpacing: '.16em',
    textTransform: 'uppercase',
    color: '#6A769F'
  },
  name: {
    fontSize: 40,
    fontWeight: 700,
    letterSpacing: '-.015em',
    lineHeight: 1.02,
    margin: '6px 0 0'
  },
  rule: {
    width: 64,
    height: 5,
    background: '#FFDF00',
    margin: '16px 0 18px'
  },
  intro: {
    fontFamily: "'FreightText Pro','Domine',Georgia,serif",
    fontSize: 18,
    lineHeight: 1.5,
    color: '#25273A',
    margin: 0,
    maxWidth: '46ch'
  },
  facts: {
    display: 'flex',
    gap: 34,
    marginTop: 'auto',
    paddingTop: 22
  },
  fact: {},
  factV: {
    fontSize: 26,
    fontWeight: 700,
    fontVariantNumeric: 'tabular-nums',
    letterSpacing: '-.01em'
  },
  factL: {
    fontSize: 11,
    letterSpacing: '.1em',
    textTransform: 'uppercase',
    color: '#79828C',
    marginTop: 2
  },
  foot: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 20,
    paddingTop: 14,
    borderTop: '1px solid #E6E8EC',
    fontSize: 12,
    letterSpacing: '.08em',
    color: '#79828C'
  }
};
window.BrochureFront = BrochureFront;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/brochure/BrochureFront.jsx", error: String((e && e.message) || e) }); }

// ui_kits/deck/deck-stage.js
try { (() => {
/**
 * <deck-stage> — reusable web component for HTML decks.
 *
 * Handles:
 *  (a) speaker notes — reads <script type="application/json" id="speaker-notes">
 *      and posts {slideIndexChanged: N} to the parent window on nav.
 *  (b) keyboard navigation — ←/→, PgUp/PgDn, Space, Home/End, number keys.
 *  (c) press R to reset to slide 0 (with a tasteful keyboard hint).
 *  (d) bottom-center overlay showing slide count + hints, fades out on idle.
 *  (e) auto-scaling — inner canvas is a fixed design size (default 1920×1080)
 *      scaled with `transform: scale()` to fit the viewport, letterboxed.
 *      Set the `noscale` attribute to render at authored size (1:1) — the
 *      PPTX exporter sets this so its DOM capture sees unscaled geometry.
 *  (f) print — `@media print` lays every slide out as its own page at the
 *      design size, so the browser's Print → Save as PDF produces a clean
 *      one-page-per-slide PDF with no extra setup.
 *
 * Slides are HIDDEN, not unmounted. Non-active slides stay in the DOM with
 * `visibility: hidden` + `opacity: 0`, so their state (videos, iframes,
 * form inputs, React trees) is preserved across navigation.
 *
 * Lifecycle event — the component dispatches a `slidechange` CustomEvent on
 * itself whenever the active slide changes (including the initial mount).
 * The event bubbles and composes out of shadow DOM, so you can listen on
 * the <deck-stage> element or on document:
 *
 *   document.querySelector('deck-stage').addEventListener('slidechange', (e) => {
 *     e.detail.index         // new 0-based index
 *     e.detail.previousIndex // previous index, or -1 on init
 *     e.detail.total         // total slide count
 *     e.detail.slide         // the new active slide element
 *     e.detail.previousSlide // the prior slide element, or null on init
 *     e.detail.reason        // 'init' | 'keyboard' | 'click' | 'tap' | 'api'
 *   });
 *
 * Persistence: current slide index is saved to localStorage keyed by the
 * document path, so refresh returns you to the same place.
 *
 * Usage:
 *   <deck-stage width="1920" height="1080">
 *     <section data-label="Title">...</section>
 *     <section data-label="Agenda">...</section>
 *   </deck-stage>
 *
 * Slides are the direct element children of <deck-stage>. Each slide is
 * automatically tagged with:
 *   - data-screen-label="NN Label"   (1-indexed, for comment flow)
 *   - data-om-validate="no_overflowing_text,no_overlapping_text,slide_sized_text"
 */

(() => {
  const DESIGN_W_DEFAULT = 1920;
  const DESIGN_H_DEFAULT = 1080;
  const STORAGE_PREFIX = 'deck-stage:slide:';
  const OVERLAY_HIDE_MS = 1800;
  const VALIDATE_ATTR = 'no_overflowing_text,no_overlapping_text,slide_sized_text';
  const pad2 = n => String(n).padStart(2, '0');
  const stylesheet = `
    :host {
      position: fixed;
      inset: 0;
      display: block;
      background: #000;
      color: #fff;
      font-family: -apple-system, BlinkMacSystemFont, "Helvetica Neue", Helvetica, Arial, sans-serif;
      overflow: hidden;
    }

    .stage {
      position: absolute;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
    }

    .canvas {
      position: relative;
      transform-origin: center center;
      flex-shrink: 0;
      background: #fff;
      will-change: transform;
    }

    /* Slides live in light DOM (via <slot>) so authored CSS still applies.
       We absolutely position each slotted child to stack them. */
    ::slotted(*) {
      position: absolute !important;
      inset: 0 !important;
      width: 100% !important;
      height: 100% !important;
      box-sizing: border-box !important;
      overflow: hidden;
      opacity: 0;
      pointer-events: none;
      visibility: hidden;
    }
    ::slotted([data-deck-active]) {
      opacity: 1;
      pointer-events: auto;
      visibility: visible;
    }

    /* Tap zones for mobile — back/forward thirds like Stories.
       Transparent, no visible UI, don't block the overlay. */
    .tapzones {
      position: fixed;
      inset: 0;
      display: flex;
      z-index: 2147482000;
      pointer-events: none;
    }
    .tapzone {
      flex: 1;
      pointer-events: auto;
      -webkit-tap-highlight-color: transparent;
    }
    /* Only activate tap zones on coarse pointers (touch devices). */
    @media (hover: hover) and (pointer: fine) {
      .tapzones { display: none; }
    }

    .overlay {
      position: fixed;
      left: 50%;
      bottom: 22px;
      transform: translate(-50%, 6px) scale(0.92);
      filter: blur(6px);
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 4px;
      background: #000;
      color: #fff;
      border-radius: 999px;
      font-size: 12px;
      font-feature-settings: "tnum" 1;
      letter-spacing: 0.01em;
      opacity: 0;
      pointer-events: none;
      transition: opacity 260ms ease, transform 260ms cubic-bezier(.2,.8,.2,1), filter 260ms ease;
      transform-origin: center bottom;
      z-index: 2147483000;
      user-select: none;
    }
    .overlay[data-visible] {
      opacity: 1;
      pointer-events: auto;
      transform: translate(-50%, 0) scale(1);
      filter: blur(0);
    }

    .btn {
      appearance: none;
      -webkit-appearance: none;
      background: transparent;
      border: 0;
      margin: 0;
      padding: 0;
      color: inherit;
      font: inherit;
      cursor: default;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      height: 28px;
      min-width: 28px;
      border-radius: 999px;
      color: rgba(255,255,255,0.72);
      transition: background 140ms ease, color 140ms ease;
      -webkit-tap-highlight-color: transparent;
    }
    .btn:hover { background: rgba(255,255,255,0.12); color: #fff; }
    .btn:active { background: rgba(255,255,255,0.18); }
    .btn:focus { outline: none; }
    .btn:focus-visible { outline: none; }
    .btn::-moz-focus-inner { border: 0; }
    .btn svg { width: 14px; height: 14px; display: block; }
    .btn.reset {
      font-size: 11px;
      font-weight: 500;
      letter-spacing: 0.02em;
      padding: 0 10px 0 12px;
      gap: 6px;
      color: rgba(255,255,255,0.72);
    }
    .btn.reset .kbd {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 16px;
      height: 16px;
      padding: 0 4px;
      font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
      font-size: 10px;
      line-height: 1;
      color: rgba(255,255,255,0.88);
      background: rgba(255,255,255,0.12);
      border-radius: 4px;
    }

    .count {
      font-variant-numeric: tabular-nums;
      color: #fff;
      font-weight: 500;
      padding: 0 8px;
      min-width: 42px;
      text-align: center;
      font-size: 12px;
    }
    .count .sep { color: rgba(255,255,255,0.45); margin: 0 3px; font-weight: 400; }
    .count .total { color: rgba(255,255,255,0.55); }

    .divider {
      width: 1px;
      height: 14px;
      background: rgba(255,255,255,0.18);
      margin: 0 2px;
    }

    /* ── Print: one page per slide, no chrome ────────────────────────────
       The screen layout stacks every slide at inset:0 inside a scaled
       canvas; for print we want them in document flow at the authored
       design size so the browser paginates one slide per sheet. The
       @page size is set from the width/height attributes via the inline
       <style id="deck-stage-print-page"> that connectedCallback injects
       into <head> (the @page at-rule has no effect inside shadow DOM). */
    @media print {
      :host {
        position: static;
        inset: auto;
        background: none;
        overflow: visible;
        color: inherit;
      }
      .stage { position: static; display: block; }
      .canvas {
        transform: none !important;
        width: auto !important;
        height: auto !important;
        background: none;
        will-change: auto;
      }
      ::slotted(*) {
        position: relative !important;
        inset: auto !important;
        width: var(--deck-design-w) !important;
        height: var(--deck-design-h) !important;
        box-sizing: border-box !important;
        opacity: 1 !important;
        visibility: visible !important;
        pointer-events: auto;
        break-after: page;
        page-break-after: always;
        break-inside: avoid;
        overflow: hidden;
      }
      ::slotted(*:last-child) {
        break-after: auto;
        page-break-after: auto;
      }
      .overlay, .tapzones { display: none !important; }
    }
  `;
  class DeckStage extends HTMLElement {
    static get observedAttributes() {
      return ['width', 'height', 'noscale'];
    }
    constructor() {
      super();
      this._root = this.attachShadow({
        mode: 'open'
      });
      this._index = 0;
      this._slides = [];
      this._notes = [];
      this._hideTimer = null;
      this._mouseIdleTimer = null;
      this._storageKey = STORAGE_PREFIX + (location.pathname || '/');
      this._onKey = this._onKey.bind(this);
      this._onResize = this._onResize.bind(this);
      this._onSlotChange = this._onSlotChange.bind(this);
      this._onMouseMove = this._onMouseMove.bind(this);
      this._onTapBack = this._onTapBack.bind(this);
      this._onTapForward = this._onTapForward.bind(this);
    }
    get designWidth() {
      return parseInt(this.getAttribute('width'), 10) || DESIGN_W_DEFAULT;
    }
    get designHeight() {
      return parseInt(this.getAttribute('height'), 10) || DESIGN_H_DEFAULT;
    }
    connectedCallback() {
      this._render();
      this._loadNotes();
      this._syncPrintPageRule();
      window.addEventListener('keydown', this._onKey);
      window.addEventListener('resize', this._onResize);
      window.addEventListener('mousemove', this._onMouseMove, {
        passive: true
      });
      // Initial collection + layout happens via slotchange, which fires on mount.
    }
    disconnectedCallback() {
      window.removeEventListener('keydown', this._onKey);
      window.removeEventListener('resize', this._onResize);
      window.removeEventListener('mousemove', this._onMouseMove);
      if (this._hideTimer) clearTimeout(this._hideTimer);
      if (this._mouseIdleTimer) clearTimeout(this._mouseIdleTimer);
    }
    attributeChangedCallback() {
      if (this._canvas) {
        this._canvas.style.width = this.designWidth + 'px';
        this._canvas.style.height = this.designHeight + 'px';
        this._canvas.style.setProperty('--deck-design-w', this.designWidth + 'px');
        this._canvas.style.setProperty('--deck-design-h', this.designHeight + 'px');
        this._fit();
        this._syncPrintPageRule();
      }
    }
    _render() {
      const style = document.createElement('style');
      style.textContent = stylesheet;
      const stage = document.createElement('div');
      stage.className = 'stage';
      const canvas = document.createElement('div');
      canvas.className = 'canvas';
      canvas.style.width = this.designWidth + 'px';
      canvas.style.height = this.designHeight + 'px';
      canvas.style.setProperty('--deck-design-w', this.designWidth + 'px');
      canvas.style.setProperty('--deck-design-h', this.designHeight + 'px');
      const slot = document.createElement('slot');
      slot.addEventListener('slotchange', this._onSlotChange);
      canvas.appendChild(slot);
      stage.appendChild(canvas);

      // Tap zones (mobile): left third = back, right third = forward.
      const tapzones = document.createElement('div');
      tapzones.className = 'tapzones export-hidden';
      tapzones.setAttribute('aria-hidden', 'true');
      const tzBack = document.createElement('div');
      tzBack.className = 'tapzone tapzone--back';
      const tzMid = document.createElement('div');
      tzMid.className = 'tapzone tapzone--mid';
      tzMid.style.pointerEvents = 'none';
      const tzFwd = document.createElement('div');
      tzFwd.className = 'tapzone tapzone--fwd';
      tzBack.addEventListener('click', this._onTapBack);
      tzFwd.addEventListener('click', this._onTapForward);
      tapzones.append(tzBack, tzMid, tzFwd);

      // Overlay: compact, solid black, with clickable controls.
      const overlay = document.createElement('div');
      overlay.className = 'overlay export-hidden';
      overlay.setAttribute('role', 'toolbar');
      overlay.setAttribute('aria-label', 'Deck controls');
      overlay.innerHTML = `
        <button class="btn prev" type="button" aria-label="Previous slide" title="Previous (←)">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3L5 8l5 5"/></svg>
        </button>
        <span class="count" aria-live="polite"><span class="current">1</span><span class="sep">/</span><span class="total">1</span></span>
        <button class="btn next" type="button" aria-label="Next slide" title="Next (→)">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3l5 5-5 5"/></svg>
        </button>
        <span class="divider"></span>
        <button class="btn reset" type="button" aria-label="Reset to first slide" title="Reset (R)">Reset<span class="kbd">R</span></button>
      `;
      overlay.querySelector('.prev').addEventListener('click', () => this._go(this._index - 1, 'click'));
      overlay.querySelector('.next').addEventListener('click', () => this._go(this._index + 1, 'click'));
      overlay.querySelector('.reset').addEventListener('click', () => this._go(0, 'click'));
      this._root.append(style, stage, tapzones, overlay);
      this._canvas = canvas;
      this._slot = slot;
      this._overlay = overlay;
      this._countEl = overlay.querySelector('.current');
      this._totalEl = overlay.querySelector('.total');
    }

    /** @page must live in the document stylesheet — it's a no-op inside
     *  shadow DOM. Inject/update a single <head> style tag so the print
     *  sheet matches the design size and Save-as-PDF yields one slide per
     *  page with no margins. */
    _syncPrintPageRule() {
      const id = 'deck-stage-print-page';
      let tag = document.getElementById(id);
      if (!tag) {
        tag = document.createElement('style');
        tag.id = id;
        document.head.appendChild(tag);
      }
      tag.textContent = '@page { size: ' + this.designWidth + 'px ' + this.designHeight + 'px; margin: 0; } ' + '@media print { html, body { margin: 0 !important; padding: 0 !important; background: none !important; overflow: visible !important; height: auto !important; } ' + '* { -webkit-print-color-adjust: exact; print-color-adjust: exact; } }';
    }
    _onSlotChange() {
      this._collectSlides();
      this._restoreIndex();
      this._applyIndex({
        showOverlay: false,
        broadcast: true,
        reason: 'init'
      });
      this._fit();
    }
    _collectSlides() {
      const assigned = this._slot.assignedElements({
        flatten: true
      });
      this._slides = assigned.filter(el => {
        // Skip template/style/script nodes even if someone slots them.
        const tag = el.tagName;
        return tag !== 'TEMPLATE' && tag !== 'SCRIPT' && tag !== 'STYLE';
      });
      this._slides.forEach((slide, i) => {
        const n = i + 1;
        // Determine a label for comment flow: prefer explicit data-label,
        // then an existing data-screen-label, then first heading, else "Slide".
        let label = slide.getAttribute('data-label');
        if (!label) {
          const existing = slide.getAttribute('data-screen-label');
          if (existing) {
            // Strip any leading number the author may have included.
            label = existing.replace(/^\s*\d+\s*/, '').trim() || existing;
          }
        }
        if (!label) {
          const h = slide.querySelector('h1, h2, h3, [data-title]');
          if (h) label = (h.textContent || '').trim().slice(0, 40);
        }
        if (!label) label = 'Slide';
        slide.setAttribute('data-screen-label', `${pad2(n)} ${label}`);

        // Validation attribute for comment flow / auto-checks.
        if (!slide.hasAttribute('data-om-validate')) {
          slide.setAttribute('data-om-validate', VALIDATE_ATTR);
        }
        slide.setAttribute('data-deck-slide', String(i));
      });
      if (this._totalEl) this._totalEl.textContent = String(this._slides.length || 1);
      if (this._index >= this._slides.length) this._index = Math.max(0, this._slides.length - 1);
    }
    _loadNotes() {
      const tag = document.getElementById('speaker-notes');
      if (!tag) {
        this._notes = [];
        return;
      }
      try {
        const parsed = JSON.parse(tag.textContent || '[]');
        if (Array.isArray(parsed)) this._notes = parsed;
      } catch (e) {
        console.warn('[deck-stage] Failed to parse #speaker-notes JSON:', e);
        this._notes = [];
      }
    }
    _restoreIndex() {
      try {
        const raw = localStorage.getItem(this._storageKey);
        if (raw != null) {
          const n = parseInt(raw, 10);
          if (Number.isFinite(n) && n >= 0 && n < this._slides.length) {
            this._index = n;
          }
        }
      } catch (e) {/* ignore */}
    }
    _persistIndex() {
      try {
        localStorage.setItem(this._storageKey, String(this._index));
      } catch (e) {/* ignore */}
    }
    _applyIndex({
      showOverlay = true,
      broadcast = true,
      reason = 'init'
    } = {}) {
      if (!this._slides.length) return;
      const prev = this._prevIndex == null ? -1 : this._prevIndex;
      const curr = this._index;
      this._slides.forEach((s, i) => {
        if (i === curr) s.setAttribute('data-deck-active', '');else s.removeAttribute('data-deck-active');
      });
      if (this._countEl) this._countEl.textContent = String(curr + 1);
      this._persistIndex();
      if (broadcast) {
        // (1) Legacy: host-window postMessage for speaker-notes renderers.
        try {
          window.postMessage({
            slideIndexChanged: curr
          }, '*');
        } catch (e) {}

        // (2) In-page CustomEvent on the <deck-stage> element itself.
        //     Bubbles and composes out of shadow DOM so slide code can listen:
        //       document.querySelector('deck-stage').addEventListener('slidechange', e => {
        //         e.detail.index, e.detail.previousIndex, e.detail.total, e.detail.slide, e.detail.reason
        //       });
        const detail = {
          index: curr,
          previousIndex: prev,
          total: this._slides.length,
          slide: this._slides[curr] || null,
          previousSlide: prev >= 0 ? this._slides[prev] || null : null,
          reason: reason // 'init' | 'keyboard' | 'click' | 'tap' | 'api'
        };
        this.dispatchEvent(new CustomEvent('slidechange', {
          detail,
          bubbles: true,
          composed: true
        }));
      }
      this._prevIndex = curr;
      if (showOverlay) this._flashOverlay();
    }
    _flashOverlay() {
      if (!this._overlay) return;
      this._overlay.setAttribute('data-visible', '');
      if (this._hideTimer) clearTimeout(this._hideTimer);
      this._hideTimer = setTimeout(() => {
        this._overlay.removeAttribute('data-visible');
      }, OVERLAY_HIDE_MS);
    }
    _fit() {
      if (!this._canvas) return;
      // PPTX export sets noscale so the DOM capture sees authored-size
      // geometry — the scaled canvas is in shadow DOM, so the exporter's
      // resetTransformSelector can't reach .canvas.style.transform directly.
      if (this.hasAttribute('noscale')) {
        this._canvas.style.transform = 'none';
        return;
      }
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const s = Math.min(vw / this.designWidth, vh / this.designHeight);
      this._canvas.style.transform = `scale(${s})`;
    }
    _onResize() {
      this._fit();
    }
    _onMouseMove() {
      // Keep overlay visible while mouse moves; hide after idle.
      this._flashOverlay();
    }
    _onTapBack(e) {
      e.preventDefault();
      this._go(this._index - 1, 'tap');
    }
    _onTapForward(e) {
      e.preventDefault();
      this._go(this._index + 1, 'tap');
    }
    _onKey(e) {
      // Ignore when the user is typing.
      const t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key;
      let handled = true;
      if (key === 'ArrowRight' || key === 'PageDown' || key === ' ' || key === 'Spacebar') {
        this._go(this._index + 1, 'keyboard');
      } else if (key === 'ArrowLeft' || key === 'PageUp') {
        this._go(this._index - 1, 'keyboard');
      } else if (key === 'Home') {
        this._go(0, 'keyboard');
      } else if (key === 'End') {
        this._go(this._slides.length - 1, 'keyboard');
      } else if (key === 'r' || key === 'R') {
        this._go(0, 'keyboard');
      } else if (/^[0-9]$/.test(key)) {
        // 1..9 jump to that slide; 0 jumps to 10.
        const n = key === '0' ? 9 : parseInt(key, 10) - 1;
        if (n < this._slides.length) this._go(n, 'keyboard');
      } else {
        handled = false;
      }
      if (handled) {
        e.preventDefault();
        this._flashOverlay();
      }
    }
    _go(i, reason = 'api') {
      if (!this._slides.length) return;
      const clamped = Math.max(0, Math.min(this._slides.length - 1, i));
      if (clamped === this._index) {
        this._flashOverlay();
        return;
      }
      this._index = clamped;
      this._applyIndex({
        showOverlay: true,
        broadcast: true,
        reason
      });
    }

    // Public API ------------------------------------------------------------

    /** Current slide index (0-based). */
    get index() {
      return this._index;
    }
    /** Total slide count. */
    get length() {
      return this._slides.length;
    }
    /** Programmatically navigate. */
    goTo(i) {
      this._go(i, 'api');
    }
    next() {
      this._go(this._index + 1, 'api');
    }
    prev() {
      this._go(this._index - 1, 'api');
    }
    reset() {
      this._go(0, 'api');
    }
  }
  if (!customElements.get('deck-stage')) {
    customElements.define('deck-stage', DeckStage);
  }
})();
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/deck/deck-stage.js", error: String((e && e.message) || e) }); }

// ui_kits/microsite/MicroContact.jsx
try { (() => {
/* MicroContact.jsx — navy footer with adviser cards, CTA and the disclaimer. */
function MicroContact({
  advisers,
  disclaimer
}) {
  return /*#__PURE__*/React.createElement("footer", {
    id: "contact",
    style: s.foot
  }, /*#__PURE__*/React.createElement("div", {
    style: s.inner
  }, /*#__PURE__*/React.createElement("div", {
    style: s.eyebrow
  }, "Speak to the team"), /*#__PURE__*/React.createElement("h2", {
    style: s.h2
  }, "Arrange a viewing"), /*#__PURE__*/React.createElement("div", {
    style: s.grid
  }, advisers.map((a, i) => /*#__PURE__*/React.createElement("div", {
    key: i,
    style: s.card
  }, /*#__PURE__*/React.createElement("div", {
    style: s.bar
  }), /*#__PURE__*/React.createElement("div", {
    style: s.name
  }, a.name), /*#__PURE__*/React.createElement("div", {
    style: s.role
  }, a.role), /*#__PURE__*/React.createElement("div", {
    style: s.ph
  }, a.phone), /*#__PURE__*/React.createElement("div", {
    style: s.email
  }, a.email)))), /*#__PURE__*/React.createElement("div", {
    style: s.bottom
  }, /*#__PURE__*/React.createElement("img", {
    src: "../../assets/savills-logo.svg",
    style: s.logo,
    alt: "Savills"
  }), /*#__PURE__*/React.createElement("p", {
    style: s.fine
  }, disclaimer))));
}
const s = {
  foot: {
    background: '#25273A',
    color: '#fff',
    padding: '64px 40px 40px',
    fontFamily: "'Gotham','Montserrat',sans-serif"
  },
  inner: {
    maxWidth: 1120,
    margin: '0 auto'
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: 500,
    letterSpacing: '.2em',
    textTransform: 'uppercase',
    color: '#FFDF00'
  },
  h2: {
    fontSize: 38,
    fontWeight: 700,
    letterSpacing: '-.02em',
    margin: '8px 0 30px'
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: 24
  },
  card: {
    borderTop: '1px solid rgba(255,255,255,.18)',
    paddingTop: 18
  },
  bar: {
    width: 40,
    height: 4,
    background: '#FFDF00',
    marginBottom: 14
  },
  name: {
    fontSize: 19,
    fontWeight: 700
  },
  role: {
    fontSize: 12,
    letterSpacing: '.08em',
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,.6)',
    margin: '3px 0 10px'
  },
  ph: {
    fontSize: 15,
    color: '#FFDF00',
    fontVariantNumeric: 'tabular-nums'
  },
  email: {
    fontSize: 13,
    color: 'rgba(255,255,255,.75)',
    marginTop: 2
  },
  bottom: {
    display: 'flex',
    alignItems: 'flex-end',
    gap: 24,
    marginTop: 44,
    paddingTop: 22,
    borderTop: '1px solid rgba(255,255,255,.18)'
  },
  logo: {
    width: 52,
    height: 52,
    flex: 'none'
  },
  fine: {
    fontSize: 10,
    lineHeight: 1.5,
    color: 'rgba(255,255,255,.5)',
    margin: 0
  }
};
window.MicroContact = MicroContact;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/microsite/MicroContact.jsx", error: String((e && e.message) || e) }); }

// ui_kits/microsite/MicroFacts.jsx
try { (() => {
/* MicroFacts.jsx — a key-numbers band. Big Gotham figures over yellow rules. */
function MicroFacts({
  facts
}) {
  return /*#__PURE__*/React.createElement("section", {
    id: "facts",
    style: s.band
  }, /*#__PURE__*/React.createElement("div", {
    style: s.grid
  }, facts.map((f, i) => /*#__PURE__*/React.createElement("div", {
    key: i,
    style: s.cell
  }, /*#__PURE__*/React.createElement("div", {
    style: s.v
  }, f[1]), /*#__PURE__*/React.createElement("div", {
    style: s.l
  }, f[0])))));
}
const s = {
  band: {
    background: '#fff',
    padding: '56px 40px'
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, 1fr)',
    gap: 32,
    maxWidth: 1120,
    margin: '0 auto'
  },
  cell: {
    borderTop: '5px solid #FFDF00',
    paddingTop: 18
  },
  v: {
    fontFamily: "'Gotham','Montserrat',sans-serif",
    fontSize: 46,
    fontWeight: 700,
    letterSpacing: '-.02em',
    lineHeight: 1,
    color: '#25273A',
    fontVariantNumeric: 'tabular-nums'
  },
  l: {
    fontSize: 12,
    fontWeight: 500,
    letterSpacing: '.12em',
    textTransform: 'uppercase',
    color: '#79828C',
    marginTop: 10
  }
};
window.MicroFacts = MicroFacts;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/microsite/MicroFacts.jsx", error: String((e && e.message) || e) }); }

// ui_kits/microsite/MicroGallery.jsx
try { (() => {
/* MicroGallery.jsx — an editorial photo grid with a serif section intro. */
function MicroGallery({
  heading,
  intro,
  photos
}) {
  return /*#__PURE__*/React.createElement("section", {
    id: "gallery",
    style: s.section
  }, /*#__PURE__*/React.createElement("div", {
    style: s.head
  }, /*#__PURE__*/React.createElement("div", {
    style: s.eyebrow
  }, "The Building"), /*#__PURE__*/React.createElement("h2", {
    style: s.h2
  }, heading), /*#__PURE__*/React.createElement("p", {
    style: s.intro
  }, intro)), /*#__PURE__*/React.createElement("div", {
    style: s.grid
  }, photos.map((p, i) => /*#__PURE__*/React.createElement("div", {
    key: i,
    style: {
      ...s.tile,
      gridColumn: i === 0 ? 'span 2' : 'span 1',
      backgroundImage: `url(${p})`
    }
  }))));
}
const s = {
  section: {
    background: '#EEE8E3',
    padding: '64px 40px'
  },
  head: {
    maxWidth: 1120,
    margin: '0 auto 28px'
  },
  eyebrow: {
    fontFamily: "'Gotham','Montserrat',sans-serif",
    fontSize: 12,
    fontWeight: 500,
    letterSpacing: '.16em',
    textTransform: 'uppercase',
    color: '#6A769F'
  },
  h2: {
    fontFamily: "'Gotham','Montserrat',sans-serif",
    fontSize: 34,
    fontWeight: 700,
    letterSpacing: '-.015em',
    margin: '6px 0 10px',
    color: '#25273A'
  },
  intro: {
    fontFamily: "'FreightText Pro','Domine',Georgia,serif",
    fontSize: 18,
    lineHeight: 1.5,
    color: '#25273A',
    maxWidth: '60ch',
    margin: 0
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gridAutoRows: '220px',
    gap: 14,
    maxWidth: 1120,
    margin: '0 auto'
  },
  tile: {
    backgroundSize: 'cover',
    backgroundPosition: 'center'
  }
};
window.MicroGallery = MicroGallery;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/microsite/MicroGallery.jsx", error: String((e && e.message) || e) }); }

// ui_kits/microsite/MicroHero.jsx
try { (() => {
/* MicroHero.jsx — full-bleed photo hero with a navy scrim, eyebrow, big name
   and a serif standfirst. The yellow bar is the brand's pointing gesture. */
function MicroHero({
  photo,
  eyebrow,
  name,
  address,
  standfirst
}) {
  return /*#__PURE__*/React.createElement("header", {
    style: s.hero
  }, /*#__PURE__*/React.createElement("img", {
    src: photo,
    style: s.photo,
    alt: ""
  }), /*#__PURE__*/React.createElement("div", {
    style: s.scrim
  }), /*#__PURE__*/React.createElement("div", {
    style: s.inner
  }, /*#__PURE__*/React.createElement("div", {
    style: s.eyebrow
  }, eyebrow), /*#__PURE__*/React.createElement("div", {
    style: s.bar
  }), /*#__PURE__*/React.createElement("h1", {
    style: s.name
  }, name), /*#__PURE__*/React.createElement("div", {
    style: s.addr
  }, address), /*#__PURE__*/React.createElement("p", {
    style: s.standfirst
  }, standfirst)));
}
const s = {
  hero: {
    position: 'relative',
    minHeight: 520,
    display: 'flex',
    alignItems: 'flex-end',
    color: '#fff',
    fontFamily: "'Gotham','Montserrat',sans-serif",
    overflow: 'hidden'
  },
  photo: {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    objectFit: 'cover'
  },
  scrim: {
    position: 'absolute',
    inset: 0,
    background: 'linear-gradient(180deg, rgba(37,39,58,.15) 0%, rgba(37,39,58,.85) 100%)'
  },
  inner: {
    position: 'relative',
    zIndex: 2,
    padding: '0 40px 56px',
    maxWidth: 820
  },
  eyebrow: {
    fontSize: 13,
    fontWeight: 500,
    letterSpacing: '.2em',
    textTransform: 'uppercase',
    color: '#FFDF00'
  },
  bar: {
    width: 64,
    height: 5,
    background: '#FFDF00',
    margin: '14px 0 18px'
  },
  name: {
    fontSize: 68,
    fontWeight: 700,
    lineHeight: 1,
    letterSpacing: '-.02em',
    margin: 0
  },
  addr: {
    fontSize: 15,
    letterSpacing: '.16em',
    textTransform: 'uppercase',
    opacity: .85,
    marginTop: 14
  },
  standfirst: {
    fontFamily: "'FreightText Pro','Domine',Georgia,serif",
    fontSize: 20,
    lineHeight: 1.5,
    marginTop: 18,
    maxWidth: '52ch',
    color: 'rgba(255,255,255,.92)'
  }
};
window.MicroHero = MicroHero;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/microsite/MicroHero.jsx", error: String((e && e.message) || e) }); }

// ui_kits/microsite/MicroLocation.jsx
try { (() => {
/* MicroLocation.jsx — location panel: the yellow site-outline device over a
   muted map field, paired with a transport/connectivity list. */
function MicroLocation({
  heading,
  connections
}) {
  return /*#__PURE__*/React.createElement("section", {
    id: "location",
    style: s.section
  }, /*#__PURE__*/React.createElement("div", {
    style: s.inner
  }, /*#__PURE__*/React.createElement("div", {
    style: s.map
  }, /*#__PURE__*/React.createElement("img", {
    src: "../../assets/savills-site-outline.svg",
    style: s.outline,
    alt: "Development site outline"
  }), /*#__PURE__*/React.createElement("span", {
    style: s.pin
  }, "Development Site")), /*#__PURE__*/React.createElement("div", {
    style: s.side
  }, /*#__PURE__*/React.createElement("div", {
    style: s.eyebrow
  }, "Location"), /*#__PURE__*/React.createElement("h2", {
    style: s.h2
  }, heading), /*#__PURE__*/React.createElement("ul", {
    style: s.list
  }, connections.map((c, i) => /*#__PURE__*/React.createElement("li", {
    key: i,
    style: s.item
  }, /*#__PURE__*/React.createElement("span", {
    style: s.dur
  }, c.time), /*#__PURE__*/React.createElement("span", {
    style: s.place
  }, c.place)))))));
}
const s = {
  section: {
    background: '#fff',
    padding: '64px 40px'
  },
  inner: {
    display: 'grid',
    gridTemplateColumns: '1.4fr 1fr',
    gap: 40,
    maxWidth: 1120,
    margin: '0 auto',
    alignItems: 'stretch'
  },
  map: {
    position: 'relative',
    minHeight: 340,
    background: 'linear-gradient(135deg,#c7cabb,#9aa08c)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden'
  },
  outline: {
    width: '62%'
  },
  pin: {
    position: 'absolute',
    top: 18,
    left: 18,
    background: '#FFDF00',
    color: '#25273A',
    fontFamily: "'Gotham','Montserrat',sans-serif",
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: '.1em',
    textTransform: 'uppercase',
    padding: '4px 9px'
  },
  side: {
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center'
  },
  eyebrow: {
    fontFamily: "'Gotham','Montserrat',sans-serif",
    fontSize: 12,
    fontWeight: 500,
    letterSpacing: '.16em',
    textTransform: 'uppercase',
    color: '#6A769F'
  },
  h2: {
    fontFamily: "'Gotham','Montserrat',sans-serif",
    fontSize: 30,
    fontWeight: 700,
    letterSpacing: '-.015em',
    margin: '6px 0 20px',
    color: '#25273A'
  },
  list: {
    listStyle: 'none',
    margin: 0,
    padding: 0
  },
  item: {
    display: 'flex',
    alignItems: 'baseline',
    gap: 16,
    padding: '11px 0',
    borderBottom: '1px solid #E6E8EC',
    fontFamily: "'Gotham','Montserrat',sans-serif"
  },
  dur: {
    fontWeight: 700,
    fontSize: 15,
    color: '#CE181E',
    minWidth: 64,
    fontVariantNumeric: 'tabular-nums'
  },
  place: {
    fontSize: 14,
    color: '#25273A'
  }
};
window.MicroLocation = MicroLocation;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/microsite/MicroLocation.jsx", error: String((e && e.message) || e) }); }

// ui_kits/microsite/MicroNav.jsx
try { (() => {
/* MicroNav.jsx — slim sticky top bar: logo square, section links, yellow CTA. */
function MicroNav({
  links,
  cta
}) {
  return /*#__PURE__*/React.createElement("nav", {
    style: s.nav
  }, /*#__PURE__*/React.createElement("img", {
    src: "../../assets/savills-logo.svg",
    style: s.logo,
    alt: "Savills"
  }), /*#__PURE__*/React.createElement("div", {
    style: s.links
  }, links.map((l, i) => /*#__PURE__*/React.createElement("a", {
    key: i,
    href: '#' + l.toLowerCase(),
    style: s.link
  }, l))), /*#__PURE__*/React.createElement("a", {
    href: "#contact",
    style: s.cta
  }, cta));
}
const s = {
  nav: {
    position: 'sticky',
    top: 0,
    zIndex: 20,
    display: 'flex',
    alignItems: 'center',
    gap: 24,
    padding: '14px 32px',
    background: '#fff',
    borderBottom: '1px solid #E6E8EC',
    fontFamily: "'Gotham','Montserrat',sans-serif"
  },
  logo: {
    width: 40,
    height: 40
  },
  links: {
    display: 'flex',
    gap: 26,
    marginLeft: 'auto'
  },
  link: {
    fontSize: 12,
    fontWeight: 500,
    letterSpacing: '.12em',
    textTransform: 'uppercase',
    color: '#25273A',
    textDecoration: 'none'
  },
  cta: {
    fontSize: 12,
    fontWeight: 700,
    letterSpacing: '.12em',
    textTransform: 'uppercase',
    color: '#25273A',
    background: '#FFDF00',
    padding: '11px 18px',
    textDecoration: 'none'
  }
};
window.MicroNav = MicroNav;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/microsite/MicroNav.jsx", error: String((e && e.message) || e) }); }

// ui_kits/om/OMCover.jsx
try { (() => {
/* OMCover.jsx — cover of a Savills investment / offering document.
   Full-bleed photo, navy gradient scrim, a yellow pointing bar, the property
   name in Gotham Bold and the logo square lower-right. */
function OMCover({
  photo,
  kicker,
  propertyName,
  address,
  prepared
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: s.page
  }, /*#__PURE__*/React.createElement("img", {
    src: photo,
    style: s.photo,
    alt: ""
  }), /*#__PURE__*/React.createElement("div", {
    style: s.scrim
  }), /*#__PURE__*/React.createElement("div", {
    style: s.topbar
  }, /*#__PURE__*/React.createElement("span", {
    style: s.brandline
  }, "Savills\xA0\xB7\xA0Capital Markets"), /*#__PURE__*/React.createElement("span", {
    style: s.conf
  }, "Strictly Private & Confidential")), /*#__PURE__*/React.createElement("div", {
    style: s.content
  }, /*#__PURE__*/React.createElement("div", {
    style: s.kicker
  }, kicker), /*#__PURE__*/React.createElement("div", {
    style: s.bar
  }), /*#__PURE__*/React.createElement("h1", {
    style: s.name
  }, propertyName), /*#__PURE__*/React.createElement("div", {
    style: s.address
  }, address)), /*#__PURE__*/React.createElement("div", {
    style: s.prepared
  }, prepared), /*#__PURE__*/React.createElement("img", {
    src: "../../assets/savills-logo.svg",
    style: s.logo,
    alt: "Savills"
  }));
}
const s = {
  page: {
    position: 'relative',
    width: '100%',
    aspectRatio: '11/8.5',
    background: '#25273A',
    overflow: 'hidden',
    color: '#fff',
    fontFamily: "'Gotham','Montserrat',sans-serif"
  },
  photo: {
    position: 'absolute',
    inset: 0,
    width: '100%',
    height: '100%',
    objectFit: 'cover'
  },
  scrim: {
    position: 'absolute',
    inset: 0,
    background: 'linear-gradient(120deg, rgba(37,39,58,.82) 0%, rgba(37,39,58,.35) 55%, rgba(37,39,58,.15) 100%)'
  },
  topbar: {
    position: 'absolute',
    top: 28,
    left: 36,
    right: 36,
    display: 'flex',
    justifyContent: 'space-between',
    zIndex: 3,
    fontSize: 11,
    letterSpacing: '.18em',
    textTransform: 'uppercase'
  },
  brandline: {
    fontWeight: 500
  },
  conf: {
    color: 'rgba(255,255,255,.75)'
  },
  content: {
    position: 'absolute',
    left: 36,
    right: 36,
    bottom: '20%',
    zIndex: 3
  },
  kicker: {
    fontSize: 13,
    fontWeight: 500,
    letterSpacing: '.22em',
    textTransform: 'uppercase',
    color: '#FFDF00'
  },
  bar: {
    width: 64,
    height: 5,
    background: '#FFDF00',
    margin: '14px 0 18px'
  },
  name: {
    fontSize: 62,
    fontWeight: 700,
    lineHeight: 1,
    letterSpacing: '-.02em',
    margin: 0
  },
  address: {
    fontSize: 15,
    letterSpacing: '.16em',
    textTransform: 'uppercase',
    opacity: .85,
    marginTop: 14
  },
  prepared: {
    position: 'absolute',
    left: 36,
    bottom: 30,
    zIndex: 3,
    fontSize: 11,
    letterSpacing: '.14em',
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,.75)'
  },
  logo: {
    position: 'absolute',
    right: 36,
    bottom: 28,
    width: 60,
    height: 60,
    zIndex: 3
  }
};
window.OMCover = OMCover;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/om/OMCover.jsx", error: String((e && e.message) || e) }); }

// ui_kits/om/OMFactsPage.jsx
try { (() => {
/* OMFactsPage.jsx — investment summary: a serif narrative and facts table on
   the left, a photo and a yellow-marked stat callout on the right. */
function OMFactsPage({
  title,
  narrative,
  facts,
  photo,
  callout,
  page
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: s.page
  }, /*#__PURE__*/React.createElement("div", {
    style: s.head
  }, /*#__PURE__*/React.createElement("span", {
    style: s.eyebrow
  }, "Investment Summary"), /*#__PURE__*/React.createElement("span", {
    style: s.run
  }, /*#__PURE__*/React.createElement("b", null, "Savills"), " \xB7 Capital Markets")), /*#__PURE__*/React.createElement("h2", {
    style: s.title
  }, title), /*#__PURE__*/React.createElement("div", {
    style: s.rule
  }), /*#__PURE__*/React.createElement("div", {
    style: s.cols
  }, /*#__PURE__*/React.createElement("div", null, narrative.map((p, i) => /*#__PURE__*/React.createElement("p", {
    key: i,
    style: s.body
  }, p)), /*#__PURE__*/React.createElement("table", {
    style: s.table
  }, /*#__PURE__*/React.createElement("tbody", null, facts.map((r, i) => /*#__PURE__*/React.createElement("tr", {
    key: i
  }, /*#__PURE__*/React.createElement("td", {
    style: s.k
  }, r[0]), /*#__PURE__*/React.createElement("td", {
    style: s.v
  }, r[1])))))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    style: {
      ...s.photo,
      backgroundImage: `url(${photo})`
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: s.callout
  }, /*#__PURE__*/React.createElement("div", {
    style: s.cv
  }, callout.value), /*#__PURE__*/React.createElement("div", {
    style: s.cl
  }, callout.label)))), /*#__PURE__*/React.createElement("div", {
    style: s.foot
  }, /*#__PURE__*/React.createElement("span", null, "Strictly Private & Confidential"), /*#__PURE__*/React.createElement("span", null, page)));
}
const s = {
  page: {
    position: 'relative',
    width: '100%',
    aspectRatio: '11/8.5',
    background: '#fff',
    color: '#25273A',
    fontFamily: "'Gotham','Montserrat',sans-serif",
    padding: '34px 40px 28px',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column'
  },
  head: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'baseline'
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: 500,
    letterSpacing: '.18em',
    textTransform: 'uppercase',
    color: '#6A769F'
  },
  run: {
    fontSize: 11,
    letterSpacing: '.06em',
    color: '#79828C'
  },
  title: {
    fontSize: 34,
    fontWeight: 700,
    letterSpacing: '-.015em',
    margin: '16px 0 0'
  },
  rule: {
    width: 64,
    height: 5,
    background: '#FFDF00',
    margin: '14px 0 20px'
  },
  cols: {
    display: 'grid',
    gridTemplateColumns: '1.25fr 1fr',
    gap: 36,
    flex: 1
  },
  body: {
    fontFamily: "'FreightText Pro','Domine',Georgia,serif",
    fontSize: 14.5,
    lineHeight: 1.6,
    margin: '0 0 12px'
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    marginTop: 8
  },
  k: {
    padding: '9px 0',
    borderBottom: '1px solid #E6E8EC',
    fontSize: 13,
    color: '#565C69'
  },
  v: {
    padding: '9px 0',
    borderBottom: '1px solid #E6E8EC',
    fontSize: 13,
    fontWeight: 500,
    textAlign: 'right',
    fontVariantNumeric: 'tabular-nums'
  },
  photo: {
    width: '100%',
    aspectRatio: '4/3',
    backgroundSize: 'cover',
    backgroundPosition: 'center'
  },
  callout: {
    background: '#25273A',
    color: '#fff',
    borderLeft: '6px solid #FFDF00',
    padding: '20px 22px',
    marginTop: 14
  },
  cv: {
    fontSize: 44,
    fontWeight: 700,
    letterSpacing: '-.02em',
    lineHeight: 1,
    fontVariantNumeric: 'tabular-nums'
  },
  cl: {
    fontSize: 12,
    letterSpacing: '.12em',
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,.7)',
    marginTop: 8
  },
  foot: {
    display: 'flex',
    justifyContent: 'space-between',
    marginTop: 16,
    paddingTop: 12,
    borderTop: '1px solid #E6E8EC',
    fontSize: 10,
    letterSpacing: '.08em',
    color: '#79828C'
  }
};
window.OMFactsPage = OMFactsPage;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/om/OMFactsPage.jsx", error: String((e && e.message) || e) }); }

// ui_kits/om/OMFinancialPage.jsx
try { (() => {
/* OMFinancialPage.jsx — financial summary: three headline stat tiles over a
   cash-flow table. Numbers set tabular, navy on white, yellow top rules. */
function OMFinancialPage({
  title,
  stats,
  rows,
  note,
  page
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: s.page
  }, /*#__PURE__*/React.createElement("div", {
    style: s.head
  }, /*#__PURE__*/React.createElement("span", {
    style: s.eyebrow
  }, "Financial Summary"), /*#__PURE__*/React.createElement("span", {
    style: s.run
  }, /*#__PURE__*/React.createElement("b", null, "Savills"), " \xB7 Capital Markets")), /*#__PURE__*/React.createElement("h2", {
    style: s.title
  }, title), /*#__PURE__*/React.createElement("div", {
    style: s.rule
  }), /*#__PURE__*/React.createElement("div", {
    style: s.stats
  }, stats.map((st, i) => /*#__PURE__*/React.createElement("div", {
    key: i,
    style: s.stat
  }, /*#__PURE__*/React.createElement("div", {
    style: s.sv
  }, st.value), /*#__PURE__*/React.createElement("div", {
    style: s.sl
  }, st.label)))), /*#__PURE__*/React.createElement("table", {
    style: s.table
  }, /*#__PURE__*/React.createElement("thead", null, /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("th", {
    style: s.th
  }, "Year ending"), /*#__PURE__*/React.createElement("th", {
    style: s.thr
  }, "Gross income"), /*#__PURE__*/React.createElement("th", {
    style: s.thr
  }, "Net operating income"), /*#__PURE__*/React.createElement("th", {
    style: s.thr
  }, "Cap rate"))), /*#__PURE__*/React.createElement("tbody", null, rows.map((r, i) => /*#__PURE__*/React.createElement("tr", {
    key: i
  }, /*#__PURE__*/React.createElement("td", {
    style: s.k
  }, r[0]), /*#__PURE__*/React.createElement("td", {
    style: s.v
  }, r[1]), /*#__PURE__*/React.createElement("td", {
    style: s.v
  }, r[2]), /*#__PURE__*/React.createElement("td", {
    style: s.v
  }, r[3]))))), /*#__PURE__*/React.createElement("p", {
    style: s.note
  }, note), /*#__PURE__*/React.createElement("div", {
    style: s.foot
  }, /*#__PURE__*/React.createElement("span", null, "Strictly Private & Confidential"), /*#__PURE__*/React.createElement("span", null, page)));
}
const s = {
  page: {
    position: 'relative',
    width: '100%',
    aspectRatio: '11/8.5',
    background: '#fff',
    color: '#25273A',
    fontFamily: "'Gotham','Montserrat',sans-serif",
    padding: '34px 40px 28px',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column'
  },
  head: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'baseline'
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: 500,
    letterSpacing: '.18em',
    textTransform: 'uppercase',
    color: '#6A769F'
  },
  run: {
    fontSize: 11,
    letterSpacing: '.06em',
    color: '#79828C'
  },
  title: {
    fontSize: 34,
    fontWeight: 700,
    letterSpacing: '-.015em',
    margin: '16px 0 0'
  },
  rule: {
    width: 64,
    height: 5,
    background: '#FFDF00',
    margin: '14px 0 20px'
  },
  stats: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3,1fr)',
    gap: 26,
    marginBottom: 26
  },
  stat: {
    borderTop: '5px solid #FFDF00',
    paddingTop: 16
  },
  sv: {
    fontSize: 40,
    fontWeight: 700,
    letterSpacing: '-.02em',
    lineHeight: 1,
    fontVariantNumeric: 'tabular-nums'
  },
  sl: {
    fontSize: 12,
    letterSpacing: '.1em',
    textTransform: 'uppercase',
    color: '#79828C',
    marginTop: 8
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse'
  },
  th: {
    textAlign: 'left',
    fontSize: 10.5,
    letterSpacing: '.1em',
    textTransform: 'uppercase',
    color: '#79828C',
    padding: '0 0 10px',
    borderBottom: '2px solid #25273A'
  },
  thr: {
    textAlign: 'right',
    fontSize: 10.5,
    letterSpacing: '.1em',
    textTransform: 'uppercase',
    color: '#79828C',
    padding: '0 0 10px',
    borderBottom: '2px solid #25273A'
  },
  k: {
    padding: '10px 0',
    borderBottom: '1px solid #E6E8EC',
    fontSize: 13
  },
  v: {
    padding: '10px 0',
    borderBottom: '1px solid #E6E8EC',
    fontSize: 13,
    fontWeight: 500,
    textAlign: 'right',
    fontVariantNumeric: 'tabular-nums'
  },
  note: {
    fontFamily: "'FreightText Pro','Domine',Georgia,serif",
    fontSize: 12.5,
    lineHeight: 1.5,
    color: '#565C69',
    marginTop: 16
  },
  foot: {
    display: 'flex',
    justifyContent: 'space-between',
    marginTop: 'auto',
    paddingTop: 12,
    borderTop: '1px solid #E6E8EC',
    fontSize: 10,
    letterSpacing: '.08em',
    color: '#79828C'
  }
};
window.OMFinancialPage = OMFinancialPage;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/om/OMFinancialPage.jsx", error: String((e && e.message) || e) }); }

// ui_kits/om/OMMarketPage.jsx
try { (() => {
/* OMMarketPage.jsx — market context: a serif narrative beside a column chart
   built from the brand palette (steel-blue columns, one yellow-highlighted bar)
   with a Gotham Bold chart title, per the guide's chart rules. */
function OMMarketPage({
  title,
  narrative,
  chartTitle,
  bars,
  source,
  page
}) {
  const max = Math.max.apply(null, bars.map(b => b.value));
  return /*#__PURE__*/React.createElement("div", {
    style: s.page
  }, /*#__PURE__*/React.createElement("div", {
    style: s.head
  }, /*#__PURE__*/React.createElement("span", {
    style: s.eyebrow
  }, "Market Context"), /*#__PURE__*/React.createElement("span", {
    style: s.run
  }, /*#__PURE__*/React.createElement("b", null, "Savills"), " \xB7 Research")), /*#__PURE__*/React.createElement("h2", {
    style: s.title
  }, title), /*#__PURE__*/React.createElement("div", {
    style: s.rule
  }), /*#__PURE__*/React.createElement("div", {
    style: s.cols
  }, /*#__PURE__*/React.createElement("div", null, narrative.map((p, i) => /*#__PURE__*/React.createElement("p", {
    key: i,
    style: s.body
  }, p))), /*#__PURE__*/React.createElement("div", {
    style: s.chartCard
  }, /*#__PURE__*/React.createElement("div", {
    style: s.chartTitle
  }, chartTitle), /*#__PURE__*/React.createElement("div", {
    style: s.chart
  }, bars.map((b, i) => /*#__PURE__*/React.createElement("div", {
    key: i,
    style: s.col
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      ...s.bar,
      height: `${b.value / max * 100}%`,
      background: b.highlight ? '#FFDF00' : '#6A769F'
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      ...s.val,
      color: b.highlight ? '#25273A' : '#25273A'
    }
  }, b.value)), /*#__PURE__*/React.createElement("div", {
    style: s.xl
  }, b.label)))), /*#__PURE__*/React.createElement("div", {
    style: s.source
  }, source))), /*#__PURE__*/React.createElement("div", {
    style: s.foot
  }, /*#__PURE__*/React.createElement("span", null, "Strictly Private & Confidential"), /*#__PURE__*/React.createElement("span", null, page)));
}
const s = {
  page: {
    position: 'relative',
    width: '100%',
    aspectRatio: '11/8.5',
    background: '#fff',
    color: '#25273A',
    fontFamily: "'Gotham','Montserrat',sans-serif",
    padding: '34px 40px 28px',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column'
  },
  head: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'baseline'
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: 500,
    letterSpacing: '.18em',
    textTransform: 'uppercase',
    color: '#6A769F'
  },
  run: {
    fontSize: 11,
    letterSpacing: '.06em',
    color: '#79828C'
  },
  title: {
    fontSize: 34,
    fontWeight: 700,
    letterSpacing: '-.015em',
    margin: '16px 0 0'
  },
  rule: {
    width: 64,
    height: 5,
    background: '#FFDF00',
    margin: '14px 0 20px'
  },
  cols: {
    display: 'grid',
    gridTemplateColumns: '1fr 1.1fr',
    gap: 36,
    flex: 1
  },
  body: {
    fontFamily: "'FreightText Pro','Domine',Georgia,serif",
    fontSize: 14.5,
    lineHeight: 1.6,
    margin: '0 0 12px'
  },
  chartCard: {
    background: '#F4F5F7',
    padding: '20px 22px 16px',
    display: 'flex',
    flexDirection: 'column'
  },
  chartTitle: {
    fontSize: 13,
    fontWeight: 700,
    letterSpacing: '.02em',
    marginBottom: 16
  },
  chart: {
    flex: 1,
    display: 'flex',
    alignItems: 'flex-end',
    gap: 14,
    minHeight: 200
  },
  col: {
    flex: 1,
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end'
  },
  bar: {
    width: '100%',
    position: 'relative',
    display: 'flex',
    justifyContent: 'center'
  },
  val: {
    position: 'absolute',
    top: -18,
    fontSize: 12,
    fontWeight: 700,
    fontVariantNumeric: 'tabular-nums'
  },
  xl: {
    fontSize: 11,
    letterSpacing: '.06em',
    color: '#79828C',
    marginTop: 8
  },
  source: {
    fontSize: 10,
    color: '#9AA0A8',
    marginTop: 12
  },
  foot: {
    display: 'flex',
    justifyContent: 'space-between',
    marginTop: 16,
    paddingTop: 12,
    borderTop: '1px solid #E6E8EC',
    fontSize: 10,
    letterSpacing: '.08em',
    color: '#79828C'
  }
};
window.OMMarketPage = OMMarketPage;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/om/OMMarketPage.jsx", error: String((e && e.message) || e) }); }

// ui_kits/om/OMSectionDivider.jsx
try { (() => {
/* OMSectionDivider.jsx — the signature full-bleed yellow section opener
   (guide p15): white Gotham Bold title, navy kicker, oversized ghost number. */
function OMSectionDivider({
  number,
  kicker,
  title
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: s.page
  }, /*#__PURE__*/React.createElement("div", {
    style: s.kicker
  }, kicker), /*#__PURE__*/React.createElement("h2", {
    style: s.title
  }, title), /*#__PURE__*/React.createElement("div", {
    style: s.rule
  }), /*#__PURE__*/React.createElement("div", {
    style: s.num
  }, number), /*#__PURE__*/React.createElement("img", {
    src: "../../assets/savills-wordmark.svg",
    style: s.mark,
    alt: "Savills"
  }));
}
const s = {
  page: {
    position: 'relative',
    width: '100%',
    aspectRatio: '11/8.5',
    background: '#FFDF00',
    overflow: 'hidden',
    color: '#25273A',
    fontFamily: "'Gotham','Montserrat',sans-serif",
    padding: '56px 60px',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center'
  },
  kicker: {
    fontSize: 14,
    fontWeight: 500,
    letterSpacing: '.24em',
    textTransform: 'uppercase',
    color: '#25273A',
    position: 'relative',
    zIndex: 2
  },
  title: {
    fontSize: 82,
    fontWeight: 700,
    lineHeight: .98,
    letterSpacing: '-.02em',
    margin: '16px 0 0',
    color: '#fff',
    position: 'relative',
    zIndex: 2
  },
  rule: {
    width: 110,
    height: 6,
    background: '#CE181E',
    marginTop: 26,
    position: 'relative',
    zIndex: 2
  },
  num: {
    position: 'absolute',
    right: 40,
    bottom: -30,
    fontSize: 300,
    fontWeight: 700,
    lineHeight: .8,
    color: 'rgba(37,39,58,.12)',
    zIndex: 1
  },
  mark: {
    position: 'absolute',
    left: 60,
    bottom: 34,
    width: 120,
    zIndex: 2,
    opacity: .9
  }
};
window.OMSectionDivider = OMSectionDivider;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/om/OMSectionDivider.jsx", error: String((e && e.message) || e) }); }

// ui_kits/om/OMTeamPage.jsx
try { (() => {
/* OMTeamPage.jsx — advisory team grid plus the standard reliability
   disclaimer set in fine print, on a cream page. */
function OMTeamPage({
  title,
  blurb,
  advisers,
  disclaimer,
  page
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: s.page
  }, /*#__PURE__*/React.createElement("div", {
    style: s.head
  }, /*#__PURE__*/React.createElement("span", {
    style: s.eyebrow
  }, "The Team"), /*#__PURE__*/React.createElement("span", {
    style: s.run
  }, /*#__PURE__*/React.createElement("b", null, "Savills"), " \xB7 Capital Markets")), /*#__PURE__*/React.createElement("h2", {
    style: s.title
  }, title), /*#__PURE__*/React.createElement("div", {
    style: s.rule
  }), /*#__PURE__*/React.createElement("p", {
    style: s.blurb
  }, blurb), /*#__PURE__*/React.createElement("div", {
    style: s.grid
  }, advisers.map((a, i) => /*#__PURE__*/React.createElement("div", {
    key: i,
    style: s.card
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      ...s.ph,
      backgroundImage: `url(${a.photo})`
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: s.bar
  }), /*#__PURE__*/React.createElement("div", {
    style: s.name
  }, a.name), /*#__PURE__*/React.createElement("div", {
    style: s.role
  }, a.role), /*#__PURE__*/React.createElement("div", {
    style: s.ph2
  }, a.phone), /*#__PURE__*/React.createElement("div", {
    style: s.email
  }, a.email)))), /*#__PURE__*/React.createElement("div", {
    style: s.discBox
  }, /*#__PURE__*/React.createElement("div", {
    style: s.discLabel
  }, "Please note"), /*#__PURE__*/React.createElement("p", {
    style: s.fine
  }, disclaimer)), /*#__PURE__*/React.createElement("div", {
    style: s.foot
  }, /*#__PURE__*/React.createElement("span", null, "Strictly Private & Confidential"), /*#__PURE__*/React.createElement("span", null, page)));
}
const s = {
  page: {
    position: 'relative',
    width: '100%',
    aspectRatio: '11/8.5',
    background: '#EEE8E3',
    color: '#25273A',
    fontFamily: "'Gotham','Montserrat',sans-serif",
    padding: '34px 40px 28px',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column'
  },
  head: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'baseline'
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: 500,
    letterSpacing: '.18em',
    textTransform: 'uppercase',
    color: '#6A769F'
  },
  run: {
    fontSize: 11,
    letterSpacing: '.06em',
    color: '#79828C'
  },
  title: {
    fontSize: 34,
    fontWeight: 700,
    letterSpacing: '-.015em',
    margin: '16px 0 0'
  },
  rule: {
    width: 64,
    height: 5,
    background: '#FFDF00',
    margin: '14px 0 16px'
  },
  blurb: {
    fontFamily: "'FreightText Pro','Domine',Georgia,serif",
    fontSize: 15,
    lineHeight: 1.55,
    margin: '0 0 22px',
    maxWidth: '70ch'
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4,1fr)',
    gap: 20
  },
  card: {
    background: '#fff',
    padding: '0 0 16px'
  },
  ph: {
    width: '100%',
    aspectRatio: '1/1',
    backgroundSize: 'cover',
    backgroundPosition: 'center'
  },
  bar: {
    width: 36,
    height: 4,
    background: '#FFDF00',
    margin: '14px 16px 10px'
  },
  name: {
    fontSize: 16,
    fontWeight: 700,
    padding: '0 16px'
  },
  role: {
    fontSize: 10.5,
    letterSpacing: '.06em',
    textTransform: 'uppercase',
    color: '#79828C',
    padding: '2px 16px 8px'
  },
  ph2: {
    fontSize: 13,
    color: '#CE181E',
    padding: '0 16px',
    fontVariantNumeric: 'tabular-nums'
  },
  email: {
    fontSize: 11,
    color: '#565C69',
    padding: '2px 16px 0'
  },
  discBox: {
    marginTop: 'auto',
    background: '#fff',
    borderLeft: '6px solid #FFDF00',
    padding: '12px 16px'
  },
  discLabel: {
    fontSize: 10,
    fontWeight: 700,
    letterSpacing: '.1em',
    textTransform: 'uppercase',
    marginBottom: 5
  },
  fine: {
    fontSize: 9,
    lineHeight: 1.45,
    color: '#79828C',
    margin: 0
  },
  foot: {
    display: 'flex',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTop: '1px solid #DAD3CC',
    fontSize: 10,
    letterSpacing: '.08em',
    color: '#79828C'
  }
};
window.OMTeamPage = OMTeamPage;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/om/OMTeamPage.jsx", error: String((e && e.message) || e) }); }

})();
