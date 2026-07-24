/* @ds-bundle: {"format":3,"namespace":"CBREDesignSystem_840ac0","components":[],"sourceHashes":{"ui_kits/brochure/BrochureBack.jsx":"1bf739896aa8","ui_kits/brochure/BrochureFront.jsx":"5afbebed2cec","ui_kits/deck/deck-stage.js":"522102a1c71e","ui_kits/microsite/MicroContact.jsx":"af4c79915312","ui_kits/microsite/MicroFacts.jsx":"854e5e76817b","ui_kits/microsite/MicroGallery.jsx":"7a6ce1855c18","ui_kits/microsite/MicroHero.jsx":"045a21af8108","ui_kits/microsite/MicroLocation.jsx":"713a2d6e289a","ui_kits/microsite/MicroNav.jsx":"817453b74ccb","ui_kits/om/OMCover.jsx":"9e222e403224","ui_kits/om/OMFactsPage.jsx":"832bc359f8ed","ui_kits/om/OMFinancialPage.jsx":"d69c95319eab","ui_kits/om/OMMarketPage.jsx":"788a46f17674","ui_kits/om/OMRentRollPage.jsx":"1d998b360820","ui_kits/om/OMSectionDivider.jsx":"52b33a3fac53","ui_kits/om/OMTeamPage.jsx":"ede61a16ae04"},"inlinedExternals":[],"unexposedExports":[]} */

(() => {

const __ds_ns = (window.CBREDesignSystem_840ac0 = window.CBREDesignSystem_840ac0 || {});

const __ds_scope = {};

(__ds_ns.__errors = __ds_ns.__errors || []);

// ui_kits/brochure/BrochureBack.jsx
try { (() => {
/* BrochureBack.jsx — Back page of the flyer: amenities checklist, a
   schematic location panel, and the full broker team + disclaimer. */
function BrochureBack({
  amenities,
  location,
  team
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: brBkStyles.page
  }, /*#__PURE__*/React.createElement("div", {
    style: brBkStyles.head
  }, /*#__PURE__*/React.createElement("div", {
    style: brBkStyles.marker
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      color: '#69BE28',
      fontWeight: 700
    }
  }, "::"), "\xA0 PROPERTY DETAIL"), /*#__PURE__*/React.createElement("img", {
    src: "../../assets/cbre-logo.svg",
    style: {
      height: 20
    },
    alt: "CBRE"
  })), /*#__PURE__*/React.createElement("h3", {
    style: brBkStyles.h3
  }, "Building Amenities"), /*#__PURE__*/React.createElement("div", {
    style: brBkStyles.amenGrid
  }, amenities.map(a => /*#__PURE__*/React.createElement("div", {
    key: a,
    style: brBkStyles.amen
  }, /*#__PURE__*/React.createElement("span", {
    style: brBkStyles.tick
  }, "\u2014"), " ", a))), /*#__PURE__*/React.createElement("h3", {
    style: brBkStyles.h3
  }, "Location"), /*#__PURE__*/React.createElement("div", {
    style: brBkStyles.map
  }, /*#__PURE__*/React.createElement("div", {
    style: brBkStyles.mapGrid
  }), /*#__PURE__*/React.createElement("span", {
    style: brBkStyles.pin
  }), /*#__PURE__*/React.createElement("div", {
    style: brBkStyles.mapAddr
  }, location)), /*#__PURE__*/React.createElement("h3", {
    style: brBkStyles.h3
  }, "Exclusively Listed By"), /*#__PURE__*/React.createElement("div", {
    style: brBkStyles.team
  }, team.map(p => /*#__PURE__*/React.createElement("div", {
    key: p.email,
    style: brBkStyles.person
  }, /*#__PURE__*/React.createElement("div", {
    style: brBkStyles.pName
  }, p.name), /*#__PURE__*/React.createElement("div", {
    style: brBkStyles.pTitle
  }, p.title), /*#__PURE__*/React.createElement("div", {
    style: brBkStyles.pLine
  }, p.phone), /*#__PURE__*/React.createElement("div", {
    style: brBkStyles.pLine
  }, p.email)))), /*#__PURE__*/React.createElement("footer", {
    style: brBkStyles.foot
  }, /*#__PURE__*/React.createElement("span", null, "\xA92011 CB Richard Ellis, Inc. The information above has been obtained from sources believed reliable. While we do not doubt its accuracy, we have not verified it and make no guarantee, warranty or representation about it."), /*#__PURE__*/React.createElement("span", null, "www.cbre.com")));
}
const brBkStyles = {
  page: {
    width: '100%',
    aspectRatio: '8.5/11',
    background: '#fff',
    display: 'flex',
    flexDirection: 'column',
    boxSizing: 'border-box',
    padding: '26px 30px 12px',
    fontFamily: "'Jost',sans-serif",
    color: '#00011F',
    overflow: 'hidden'
  },
  head: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 14,
    borderBottom: '1px solid #EAEAEA'
  },
  marker: {
    fontSize: 11,
    letterSpacing: '.20em',
    textTransform: 'uppercase',
    color: '#818A8F'
  },
  h3: {
    fontSize: 10,
    letterSpacing: '.22em',
    textTransform: 'uppercase',
    fontWeight: 500,
    color: '#006A4D',
    margin: '20px 0 10px',
    paddingBottom: 6,
    borderBottom: '2px solid #006A4D'
  },
  amenGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '6px 20px'
  },
  amen: {
    fontSize: 12,
    lineHeight: 1.5
  },
  tick: {
    color: '#69BE28',
    fontWeight: 700,
    marginRight: 4
  },
  map: {
    position: 'relative',
    height: 150,
    background: 'linear-gradient(135deg,#0b1c2c,#12324a)',
    overflow: 'hidden'
  },
  mapGrid: {
    position: 'absolute',
    inset: 0,
    backgroundImage: 'linear-gradient(rgba(255,255,255,.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.08) 1px, transparent 1px)',
    backgroundSize: '28px 28px'
  },
  pin: {
    position: 'absolute',
    left: '48%',
    top: '46%',
    width: 14,
    height: 14,
    borderRadius: '50%',
    background: '#69BE28',
    boxShadow: '0 0 0 6px rgba(105,190,40,.3)'
  },
  mapAddr: {
    position: 'absolute',
    left: 14,
    bottom: 12,
    color: '#fff',
    fontSize: 11,
    letterSpacing: '.08em'
  },
  team: {
    display: 'grid',
    gridTemplateColumns: 'repeat(3,1fr)',
    gap: 18
  },
  person: {
    borderTop: '2px solid #006A4D',
    paddingTop: 10
  },
  pName: {
    fontSize: 13,
    fontWeight: 700,
    lineHeight: 1.1
  },
  pTitle: {
    fontSize: 10,
    color: '#818A8F',
    letterSpacing: '.04em',
    margin: '3px 0 8px'
  },
  pLine: {
    fontSize: 11,
    lineHeight: 1.5,
    fontVariantNumeric: 'tabular-nums'
  },
  foot: {
    display: 'flex',
    justifyContent: 'space-between',
    gap: 24,
    marginTop: 'auto',
    paddingTop: 8,
    borderTop: '1px solid #EAEAEA',
    fontSize: 7,
    color: '#818A8F'
  }
};
window.BrochureBack = BrochureBack;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/brochure/BrochureBack.jsx", error: String((e && e.message) || e) }); }

// ui_kits/brochure/BrochureFront.jsx
try { (() => {
/* BrochureFront.jsx — Front page of an 8.5×11 property flyer: top photo
   with :: FOR SALE marker + reversed wordmark, then name, facts grid,
   and a broker strip. Models the 2011 Brokerage property flyer (p.18). */
function BrochureFront({
  photo,
  name,
  address,
  kicker,
  facts,
  broker
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: brFrStyles.page
  }, /*#__PURE__*/React.createElement("div", {
    style: brFrStyles.photoArea
  }, /*#__PURE__*/React.createElement("img", {
    src: photo,
    style: brFrStyles.photo,
    alt: ""
  }), /*#__PURE__*/React.createElement("div", {
    style: brFrStyles.scrim
  }), /*#__PURE__*/React.createElement("div", {
    style: brFrStyles.photoTL
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      color: '#69BE28',
      fontWeight: 700
    }
  }, "::"), "\xA0 FOR SALE"), /*#__PURE__*/React.createElement("img", {
    src: "../../assets/cbre-logo-reverse.svg",
    style: brFrStyles.logo,
    alt: "CBRE"
  })), /*#__PURE__*/React.createElement("div", {
    style: brFrStyles.body
  }, /*#__PURE__*/React.createElement("div", {
    style: brFrStyles.kicker
  }, kicker), /*#__PURE__*/React.createElement("h1", {
    style: brFrStyles.name
  }, name), /*#__PURE__*/React.createElement("div", {
    style: brFrStyles.address
  }, address), /*#__PURE__*/React.createElement("div", {
    style: brFrStyles.factGrid
  }, facts.map(f => /*#__PURE__*/React.createElement("div", {
    key: f.label,
    style: brFrStyles.fact
  }, /*#__PURE__*/React.createElement("div", {
    style: brFrStyles.factLabel
  }, f.label), /*#__PURE__*/React.createElement("div", {
    style: brFrStyles.factValue
  }, f.value)))), /*#__PURE__*/React.createElement("div", {
    style: brFrStyles.brokerStrip
  }, /*#__PURE__*/React.createElement("div", {
    style: brFrStyles.brokerTitle
  }, "For more information, please contact:"), /*#__PURE__*/React.createElement("div", {
    style: brFrStyles.brokerLine
  }, /*#__PURE__*/React.createElement("span", {
    style: brFrStyles.brokerName
  }, broker.name), " \xB7 ", broker.title, " \xB7 ", broker.phone, " \xB7 ", broker.email))), /*#__PURE__*/React.createElement("footer", {
    style: brFrStyles.foot
  }, /*#__PURE__*/React.createElement("span", null, "\xA92011 CB Richard Ellis, Inc. The information above has been obtained from sources believed reliable."), /*#__PURE__*/React.createElement("span", null, "www.cbre.com/listings")));
}
const brFrStyles = {
  page: {
    width: '100%',
    aspectRatio: '8.5/11',
    background: '#fff',
    display: 'flex',
    flexDirection: 'column',
    boxSizing: 'border-box',
    fontFamily: "'Jost',sans-serif",
    color: '#00011F',
    overflow: 'hidden'
  },
  photoArea: {
    position: 'relative',
    flex: '0 0 55%',
    overflow: 'hidden'
  },
  photo: {
    width: '100%',
    height: '100%',
    objectFit: 'cover'
  },
  scrim: {
    position: 'absolute',
    inset: 0,
    background: 'linear-gradient(180deg, rgba(0,0,0,.4) 0%, transparent 30%, transparent 70%, rgba(0,0,0,.4) 100%)'
  },
  photoTL: {
    position: 'absolute',
    top: 20,
    left: 24,
    color: '#fff',
    fontSize: 11,
    letterSpacing: '.20em',
    textTransform: 'uppercase'
  },
  logo: {
    position: 'absolute',
    bottom: 18,
    right: 24,
    height: 22
  },
  body: {
    padding: '24px 30px',
    flex: 1,
    display: 'flex',
    flexDirection: 'column'
  },
  kicker: {
    fontSize: 10,
    letterSpacing: '.22em',
    textTransform: 'uppercase',
    color: '#818A8F',
    marginBottom: 6
  },
  name: {
    fontSize: 34,
    fontWeight: 300,
    lineHeight: 1.0,
    margin: '0 0 6px',
    letterSpacing: '-0.01em'
  },
  address: {
    fontSize: 13,
    color: '#818A8F',
    letterSpacing: '.04em',
    marginBottom: 18
  },
  factGrid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4,1fr)',
    gap: 1,
    background: '#EAEAEA',
    border: '1px solid #EAEAEA'
  },
  fact: {
    background: '#fff',
    padding: '12px 14px'
  },
  factLabel: {
    fontSize: 9,
    letterSpacing: '.16em',
    textTransform: 'uppercase',
    color: '#818A8F'
  },
  factValue: {
    fontSize: 20,
    fontWeight: 500,
    marginTop: 2,
    fontVariantNumeric: 'tabular-nums',
    letterSpacing: '-0.01em'
  },
  brokerStrip: {
    marginTop: 'auto',
    borderTop: '2px solid #006A4D',
    paddingTop: 12
  },
  brokerTitle: {
    fontSize: 10,
    letterSpacing: '.18em',
    textTransform: 'uppercase',
    color: '#818A8F',
    marginBottom: 4
  },
  brokerLine: {
    fontSize: 12,
    lineHeight: 1.5
  },
  brokerName: {
    fontWeight: 700
  },
  foot: {
    display: 'flex',
    justifyContent: 'space-between',
    padding: '8px 30px 12px',
    fontSize: 7,
    color: '#818A8F',
    borderTop: '1px solid #EAEAEA'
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
/* MicroContact.jsx — Closing contact section + CTA, with the reliability
   disclaimer in fine print at the foot. */
function MicroContact({
  team
}) {
  return /*#__PURE__*/React.createElement("section", {
    id: "contact",
    style: ctStyles.wrap
  }, /*#__PURE__*/React.createElement("div", {
    style: ctStyles.marker
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      color: '#69BE28',
      fontWeight: 700
    }
  }, "::"), "\xA0 CONTACT"), /*#__PURE__*/React.createElement("h2", {
    style: ctStyles.h2
  }, "For more information, please contact:"), /*#__PURE__*/React.createElement("div", {
    style: ctStyles.grid
  }, team.map(p => /*#__PURE__*/React.createElement("div", {
    key: p.email,
    style: ctStyles.person
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      ...ctStyles.av,
      backgroundImage: `url(${p.avatar})`
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: ctStyles.name
  }, p.name), /*#__PURE__*/React.createElement("div", {
    style: ctStyles.title
  }, p.title), /*#__PURE__*/React.createElement("div", {
    style: ctStyles.line
  }, "T ", p.phone), /*#__PURE__*/React.createElement("div", {
    style: ctStyles.line
  }, p.email)))), /*#__PURE__*/React.createElement("div", {
    style: ctStyles.ctaRow
  }, /*#__PURE__*/React.createElement("button", {
    style: ctStyles.cta
  }, "Download Offering Memorandum"), /*#__PURE__*/React.createElement("span", {
    style: ctStyles.web
  }, "www.cbre.com/saint-charles-plaza")), /*#__PURE__*/React.createElement("footer", {
    style: ctStyles.foot
  }, /*#__PURE__*/React.createElement("img", {
    src: "../../assets/cbre-logo.svg",
    style: {
      height: 22
    },
    alt: "CBRE"
  }), /*#__PURE__*/React.createElement("p", {
    style: ctStyles.fine
  }, "\xA92011 CB Richard Ellis, Inc. The information above has been obtained from sources believed reliable. While we do not doubt its accuracy, we have not verified it and make no guarantee, warranty or representation about it. It is your responsibility to independently confirm its accuracy and completeness.")));
}
const ctStyles = {
  wrap: {
    padding: '90px 5% 40px',
    maxWidth: 1280,
    margin: '0 auto',
    fontFamily: "'Jost',sans-serif",
    color: '#00011F'
  },
  marker: {
    fontSize: 12,
    letterSpacing: '.22em',
    textTransform: 'uppercase',
    color: '#818A8F',
    marginBottom: 18
  },
  h2: {
    fontSize: 40,
    fontWeight: 300,
    margin: '0 0 44px',
    letterSpacing: '-0.01em'
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, 1fr)',
    gap: 28
  },
  person: {
    borderTop: '2px solid #006A4D',
    paddingTop: 18
  },
  av: {
    width: 84,
    height: 84,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    filter: 'grayscale(1)',
    marginBottom: 14
  },
  name: {
    fontSize: 17,
    fontWeight: 700,
    lineHeight: 1.1
  },
  title: {
    fontSize: 11,
    color: '#818A8F',
    letterSpacing: '.06em',
    margin: '4px 0 12px'
  },
  line: {
    fontSize: 12,
    lineHeight: 1.6,
    fontVariantNumeric: 'tabular-nums'
  },
  ctaRow: {
    display: 'flex',
    alignItems: 'center',
    gap: 24,
    marginTop: 56,
    paddingTop: 28,
    borderTop: '1px solid #EAEAEA'
  },
  cta: {
    background: '#006A4D',
    color: '#fff',
    border: 0,
    padding: '15px 26px',
    fontSize: 12,
    letterSpacing: '.16em',
    textTransform: 'uppercase',
    fontFamily: "'Jost',sans-serif",
    cursor: 'pointer'
  },
  web: {
    fontSize: 12,
    letterSpacing: '.14em',
    textTransform: 'uppercase',
    color: '#818A8F'
  },
  foot: {
    display: 'flex',
    gap: 28,
    alignItems: 'flex-start',
    marginTop: 48,
    paddingTop: 20,
    borderTop: '1px solid #EAEAEA'
  },
  fine: {
    fontSize: 10,
    lineHeight: 1.5,
    color: '#818A8F',
    margin: 0,
    maxWidth: 900
  }
};
window.MicroContact = MicroContact;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/microsite/MicroContact.jsx", error: String((e && e.message) || e) }); }

// ui_kits/microsite/MicroFacts.jsx
try { (() => {
/* MicroFacts.jsx — The at-a-glance facts band under the hero.
   Four hairline-separated stat cells with big light numerals. */
function MicroFacts({
  facts
}) {
  return /*#__PURE__*/React.createElement("section", {
    style: factStyles.wrap
  }, /*#__PURE__*/React.createElement("div", {
    style: factStyles.marker
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      color: '#69BE28',
      fontWeight: 700
    }
  }, "::"), "\xA0 THE OFFERING"), /*#__PURE__*/React.createElement("div", {
    style: factStyles.grid
  }, facts.map(f => /*#__PURE__*/React.createElement("div", {
    key: f.label,
    style: factStyles.cell
  }, /*#__PURE__*/React.createElement("div", {
    style: factStyles.value
  }, f.value), /*#__PURE__*/React.createElement("div", {
    style: factStyles.label
  }, f.label), /*#__PURE__*/React.createElement("div", {
    style: factStyles.unit
  }, f.unit)))));
}
const factStyles = {
  wrap: {
    padding: '80px 5% 72px',
    maxWidth: 1280,
    margin: '0 auto',
    fontFamily: "'Jost',sans-serif",
    color: '#00011F'
  },
  marker: {
    fontSize: 12,
    letterSpacing: '.22em',
    textTransform: 'uppercase',
    color: '#818A8F',
    marginBottom: 32
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, 1fr)',
    gap: 0,
    borderTop: '1px solid #EAEAEA'
  },
  cell: {
    padding: '28px 24px 0',
    borderRight: '1px solid #EAEAEA'
  },
  value: {
    fontSize: 56,
    fontWeight: 300,
    lineHeight: 1,
    letterSpacing: '-0.02em',
    fontVariantNumeric: 'tabular-nums',
    color: '#006A4D'
  },
  label: {
    fontSize: 11,
    letterSpacing: '.18em',
    textTransform: 'uppercase',
    marginTop: 14
  },
  unit: {
    fontSize: 12,
    color: '#818A8F',
    marginTop: 4
  }
};
window.MicroFacts = MicroFacts;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/microsite/MicroFacts.jsx", error: String((e && e.message) || e) }); }

// ui_kits/microsite/MicroGallery.jsx
try { (() => {
/* MicroGallery.jsx — Editorial photo mosaic: one tall lead image plus a
   stacked column, then a full-width strip. No borders — the image is the edge. */
function MicroGallery({
  images
}) {
  return /*#__PURE__*/React.createElement("section", {
    id: "gallery",
    style: galStyles.wrap
  }, /*#__PURE__*/React.createElement("div", {
    style: galStyles.marker
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      color: '#69BE28',
      fontWeight: 700
    }
  }, "::"), "\xA0 GALLERY"), /*#__PURE__*/React.createElement("div", {
    style: galStyles.mosaic
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      ...galStyles.tile,
      ...galStyles.lead,
      backgroundImage: `url(${images[0]})`
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      ...galStyles.tile,
      backgroundImage: `url(${images[1]})`
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      ...galStyles.tile,
      backgroundImage: `url(${images[2]})`
    }
  })), /*#__PURE__*/React.createElement("div", {
    style: galStyles.strip
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      ...galStyles.tile,
      backgroundImage: `url(${images[3]})`
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: {
      ...galStyles.tile,
      backgroundImage: `url(${images[4]})`
    }
  })));
}
const galStyles = {
  wrap: {
    padding: '0 5% 80px',
    maxWidth: 1280,
    margin: '0 auto',
    fontFamily: "'Jost',sans-serif",
    color: '#00011F'
  },
  marker: {
    fontSize: 12,
    letterSpacing: '.22em',
    textTransform: 'uppercase',
    color: '#818A8F',
    marginBottom: 24
  },
  mosaic: {
    display: 'grid',
    gridTemplateColumns: '2fr 1fr',
    gridTemplateRows: '1fr 1fr',
    gap: 12,
    height: 520,
    marginBottom: 12
  },
  lead: {
    gridRow: '1 / span 2'
  },
  strip: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 12,
    height: 300
  },
  tile: {
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    background: '#3a5a78'
  }
};
window.MicroGallery = MicroGallery;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/microsite/MicroGallery.jsx", error: String((e && e.message) || e) }); }

// ui_kits/microsite/MicroHero.jsx
try { (() => {
/* MicroHero.jsx — Full-viewport hero: architectural photo, protection
   scrim, :: kicker, oversized property name, wide-tracked address. */
function MicroHero({
  photo,
  name,
  address,
  kicker
}) {
  return /*#__PURE__*/React.createElement("section", {
    id: "overview",
    style: heroStyles.hero
  }, /*#__PURE__*/React.createElement("img", {
    src: photo,
    style: heroStyles.photo,
    alt: ""
  }), /*#__PURE__*/React.createElement("div", {
    style: heroStyles.scrim
  }), /*#__PURE__*/React.createElement("div", {
    style: heroStyles.content
  }, /*#__PURE__*/React.createElement("div", {
    style: heroStyles.kicker
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      color: '#69BE28',
      fontWeight: 700
    }
  }, "::"), "\xA0 ", kicker), /*#__PURE__*/React.createElement("h1", {
    style: heroStyles.name
  }, name), /*#__PURE__*/React.createElement("div", {
    style: heroStyles.address
  }, address)), /*#__PURE__*/React.createElement("div", {
    style: heroStyles.scrollHint
  }, "Scroll\xA0\xA0\u2193"));
}
const heroStyles = {
  hero: {
    position: 'relative',
    height: '100vh',
    minHeight: 600,
    overflow: 'hidden',
    color: '#fff',
    fontFamily: "'Jost',sans-serif"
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
    background: 'linear-gradient(180deg, rgba(0,0,0,.45) 0%, rgba(0,0,0,.05) 35%, rgba(0,0,0,.65) 100%)'
  },
  content: {
    position: 'absolute',
    left: '5%',
    right: '5%',
    bottom: '14%',
    maxWidth: 900
  },
  kicker: {
    fontSize: 12,
    letterSpacing: '.22em',
    textTransform: 'uppercase',
    marginBottom: 14,
    opacity: 0.9
  },
  name: {
    fontSize: 'clamp(48px, 7vw, 110px)',
    fontWeight: 300,
    lineHeight: 1.0,
    letterSpacing: '-0.02em',
    margin: '0 0 18px'
  },
  address: {
    fontSize: 14,
    letterSpacing: '.18em',
    textTransform: 'uppercase',
    opacity: 0.85
  },
  scrollHint: {
    position: 'absolute',
    bottom: 30,
    right: 36,
    fontSize: 10,
    letterSpacing: '.30em',
    textTransform: 'uppercase',
    opacity: 0.7
  }
};
window.MicroHero = MicroHero;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/microsite/MicroHero.jsx", error: String((e && e.message) || e) }); }

// ui_kits/microsite/MicroLocation.jsx
try { (() => {
/* MicroLocation.jsx — Dark location band: a schematic map panel beside a
   copy column. Uses rich black as the premium "flip" surface. */
function MicroLocation({
  address,
  neighborhood
}) {
  return /*#__PURE__*/React.createElement("section", {
    id: "location",
    style: locStyles.wrap
  }, /*#__PURE__*/React.createElement("div", {
    style: locStyles.map
  }, /*#__PURE__*/React.createElement("div", {
    style: locStyles.grid
  }), /*#__PURE__*/React.createElement("div", {
    style: locStyles.pin
  }, /*#__PURE__*/React.createElement("span", {
    style: locStyles.dot
  })), /*#__PURE__*/React.createElement("img", {
    src: "../../assets/cropped-c-reverse.svg",
    style: locStyles.croppedC,
    alt: ""
  })), /*#__PURE__*/React.createElement("div", {
    style: locStyles.copy
  }, /*#__PURE__*/React.createElement("div", {
    style: locStyles.marker
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      color: '#69BE28',
      fontWeight: 700
    }
  }, "::"), "\xA0 LOCATION"), /*#__PURE__*/React.createElement("h2", {
    style: locStyles.h2
  }, neighborhood), /*#__PURE__*/React.createElement("p", {
    style: locStyles.addr
  }, address), /*#__PURE__*/React.createElement("p", {
    style: locStyles.body
  }, "Positioned along the 101 Corridor with immediate freeway access, a deep executive-housing base, and a diverse regional employer pool across healthcare, biotech, and financial services."), /*#__PURE__*/React.createElement("div", {
    style: locStyles.stats
  }, /*#__PURE__*/React.createElement("div", {
    style: locStyles.stat
  }, /*#__PURE__*/React.createElement("div", {
    style: locStyles.sv
  }, "6\xA0min"), /*#__PURE__*/React.createElement("div", {
    style: locStyles.sl
  }, "to US-101")), /*#__PURE__*/React.createElement("div", {
    style: locStyles.stat
  }, /*#__PURE__*/React.createElement("div", {
    style: locStyles.sv
  }, "18\xA0min"), /*#__PURE__*/React.createElement("div", {
    style: locStyles.sl
  }, "to LAX Van Nuys")), /*#__PURE__*/React.createElement("div", {
    style: locStyles.stat
  }, /*#__PURE__*/React.createElement("div", {
    style: locStyles.sv
  }, "1,200+"), /*#__PURE__*/React.createElement("div", {
    style: locStyles.sl
  }, "residential units within 1 mi")))));
}
const locStyles = {
  wrap: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    background: '#00011F',
    color: '#fff',
    fontFamily: "'Jost',sans-serif"
  },
  map: {
    position: 'relative',
    minHeight: 460,
    background: 'linear-gradient(135deg,#0b1c2c,#12324a)',
    overflow: 'hidden'
  },
  grid: {
    position: 'absolute',
    inset: 0,
    backgroundImage: 'linear-gradient(rgba(255,255,255,.06) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.06) 1px, transparent 1px)',
    backgroundSize: '40px 40px'
  },
  pin: {
    position: 'absolute',
    left: '46%',
    top: '44%',
    width: 26,
    height: 26,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center'
  },
  dot: {
    width: 16,
    height: 16,
    borderRadius: '50%',
    background: '#69BE28',
    boxShadow: '0 0 0 8px rgba(105,190,40,.25)'
  },
  croppedC: {
    position: 'absolute',
    right: '-6%',
    bottom: '-18%',
    width: '38%'
  },
  copy: {
    padding: '72px 8% 72px 64px',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'center'
  },
  marker: {
    fontSize: 12,
    letterSpacing: '.22em',
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,.6)',
    marginBottom: 18
  },
  h2: {
    fontSize: 48,
    fontWeight: 300,
    margin: '0 0 10px',
    letterSpacing: '-0.01em'
  },
  addr: {
    fontSize: 13,
    letterSpacing: '.14em',
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,.7)',
    margin: '0 0 20px'
  },
  body: {
    fontSize: 15,
    lineHeight: 1.6,
    color: 'rgba(255,255,255,.82)',
    maxWidth: 460,
    margin: '0 0 32px'
  },
  stats: {
    display: 'flex',
    gap: 44
  },
  stat: {
    borderTop: '2px solid #69BE28',
    paddingTop: 10
  },
  sv: {
    fontSize: 26,
    fontWeight: 300,
    fontVariantNumeric: 'tabular-nums'
  },
  sl: {
    fontSize: 11,
    letterSpacing: '.06em',
    color: 'rgba(255,255,255,.6)',
    marginTop: 4
  }
};
window.MicroLocation = MicroLocation;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/microsite/MicroLocation.jsx", error: String((e && e.message) || e) }); }

// ui_kits/microsite/MicroNav.jsx
try { (() => {
/* MicroNav.jsx — Fixed top nav that goes from transparent-over-hero to
   a blurred white bar on scroll (the only place the brand permits
   backdrop-blur per README). Swaps to the reversed wordmark over the hero. */
function MicroNav({
  propertyName
}) {
  const [scrolled, setScrolled] = React.useState(false);
  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 60);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  return /*#__PURE__*/React.createElement("nav", {
    style: {
      ...microNavStyles.nav,
      background: scrolled ? 'rgba(255,255,255,.92)' : 'transparent',
      borderBottom: scrolled ? '1px solid #EAEAEA' : '1px solid transparent',
      backdropFilter: scrolled ? 'blur(8px)' : 'none',
      color: scrolled ? '#00011F' : '#fff'
    }
  }, /*#__PURE__*/React.createElement("img", {
    src: scrolled ? '../../assets/cbre-logo.svg' : '../../assets/cbre-logo-reverse.svg',
    style: {
      height: 22
    },
    alt: "CBRE"
  }), /*#__PURE__*/React.createElement("div", {
    style: microNavStyles.title
  }, propertyName), /*#__PURE__*/React.createElement("div", {
    style: microNavStyles.links
  }, /*#__PURE__*/React.createElement("a", {
    style: {
      color: 'inherit'
    },
    href: "#overview"
  }, "Overview"), /*#__PURE__*/React.createElement("a", {
    style: {
      color: 'inherit'
    },
    href: "#gallery"
  }, "Gallery"), /*#__PURE__*/React.createElement("a", {
    style: {
      color: 'inherit'
    },
    href: "#location"
  }, "Location"), /*#__PURE__*/React.createElement("a", {
    style: {
      color: 'inherit'
    },
    href: "#contact"
  }, "Contact"), /*#__PURE__*/React.createElement("button", {
    style: microNavStyles.cta
  }, "Download OM")));
}
const microNavStyles = {
  nav: {
    position: 'fixed',
    top: 0,
    left: 0,
    right: 0,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '18px 36px',
    zIndex: 50,
    transition: 'all 200ms cubic-bezier(.2,.7,.2,1)',
    fontFamily: "'Jost',sans-serif"
  },
  title: {
    fontSize: 11,
    letterSpacing: '.20em',
    textTransform: 'uppercase'
  },
  links: {
    display: 'flex',
    gap: 28,
    alignItems: 'center',
    fontSize: 12,
    letterSpacing: '.10em',
    textTransform: 'uppercase'
  },
  cta: {
    background: '#006A4D',
    color: '#fff',
    border: 0,
    padding: '10px 18px',
    fontSize: 11,
    letterSpacing: '.16em',
    textTransform: 'uppercase',
    fontFamily: "'Jost',sans-serif",
    cursor: 'pointer'
  }
};
window.MicroNav = MicroNav;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/microsite/MicroNav.jsx", error: String((e && e.message) || e) }); }

// ui_kits/om/OMCover.jsx
try { (() => {
/* OMCover.jsx — Cover page of an Offering Memorandum.
   Full-bleed architectural photo with the wordmark reversed out of the
   lower right and the :: section marker upper-left. Models the 2011
   guide's Capital Markets OM cover (p.21): "Property Name / ADDRESS /
   :: A CLASS A ... INVESTMENT OPPORTUNITY / Capital Markets | Group". */
function OMCover({
  photo,
  propertyName,
  address,
  kicker,
  group
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: omCoverStyles.page
  }, /*#__PURE__*/React.createElement("img", {
    src: photo,
    style: omCoverStyles.photo,
    alt: ""
  }), /*#__PURE__*/React.createElement("div", {
    style: omCoverStyles.scrim
  }), /*#__PURE__*/React.createElement("div", {
    style: omCoverStyles.markerTL
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      color: '#69BE28',
      fontWeight: 700
    }
  }, "::"), "\xA0 OFFERING MEMORANDUM"), /*#__PURE__*/React.createElement("div", {
    style: omCoverStyles.strap
  }, "C\xA0O\xA0M\xA0M\xA0E\xA0R\xA0C\xA0I\xA0A\xA0L \xA0 R\xA0E\xA0A\xA0L \xA0 E\xA0S\xA0T\xA0A\xA0T\xA0E"), /*#__PURE__*/React.createElement("div", {
    style: omCoverStyles.content
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      ...omCoverStyles.markerTL,
      position: 'static',
      marginBottom: 14
    }
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      color: '#69BE28',
      fontWeight: 700
    }
  }, "::"), "\xA0 ", kicker || 'A CLASS A INVESTMENT OPPORTUNITY'), /*#__PURE__*/React.createElement("div", {
    style: omCoverStyles.address
  }, address), /*#__PURE__*/React.createElement("h1", {
    style: omCoverStyles.name
  }, propertyName), /*#__PURE__*/React.createElement("div", {
    style: omCoverStyles.group
  }, "Capital Markets\xA0 |\xA0 ", group || 'Institutional Group')), /*#__PURE__*/React.createElement("img", {
    src: "../../assets/cbre-logo-reverse.svg",
    style: omCoverStyles.logo,
    alt: "CBRE"
  }), /*#__PURE__*/React.createElement("img", {
    src: "../../assets/cropped-c-reverse.svg",
    style: omCoverStyles.croppedC,
    alt: ""
  }));
}
const omCoverStyles = {
  page: {
    position: 'relative',
    width: '100%',
    aspectRatio: '11/8.5',
    background: '#000',
    overflow: 'hidden',
    color: '#fff',
    fontFamily: "'Jost',sans-serif"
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
    background: 'linear-gradient(135deg, rgba(0,0,0,.55) 0%, rgba(0,0,0,.15) 50%, rgba(0,106,77,.45) 100%)'
  },
  markerTL: {
    position: 'absolute',
    top: 30,
    left: 36,
    fontSize: 11,
    letterSpacing: '.20em',
    textTransform: 'uppercase',
    color: '#fff',
    fontWeight: 500,
    zIndex: 3
  },
  strap: {
    position: 'absolute',
    top: 30,
    right: 36,
    fontSize: 9,
    letterSpacing: '.30em',
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,.85)',
    fontWeight: 500,
    zIndex: 3
  },
  content: {
    position: 'absolute',
    left: 36,
    right: 36,
    bottom: '18%',
    zIndex: 3
  },
  address: {
    fontSize: 13,
    letterSpacing: '.18em',
    textTransform: 'uppercase',
    opacity: 0.85,
    marginBottom: 6
  },
  name: {
    fontSize: 64,
    fontWeight: 300,
    lineHeight: 1,
    letterSpacing: '-0.01em',
    margin: '0 0 18px'
  },
  group: {
    fontSize: 11,
    letterSpacing: '.18em',
    textTransform: 'uppercase',
    opacity: 0.85
  },
  logo: {
    position: 'absolute',
    bottom: 30,
    right: 36,
    height: 34,
    zIndex: 4
  },
  croppedC: {
    position: 'absolute',
    right: '-8%',
    bottom: '-30%',
    width: '46%',
    zIndex: 2
  }
};
window.OMCover = OMCover;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/om/OMCover.jsx", error: String((e && e.message) || e) }); }

// ui_kits/om/OMFactsPage.jsx
try { (() => {
/* OMFactsPage.jsx — Property facts + financial summary spread. */
function OMFactsPage({
  photo,
  name,
  address,
  facts,
  financials
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: factsStyles.page
  }, /*#__PURE__*/React.createElement("header", {
    style: factsStyles.header
  }, /*#__PURE__*/React.createElement("span", null, /*#__PURE__*/React.createElement("span", {
    style: {
      color: '#69BE28',
      fontWeight: 700
    }
  }, "::"), "\xA0 THE OFFERING"), /*#__PURE__*/React.createElement("span", null, "02\xA0 / \xA0Property Highlights")), /*#__PURE__*/React.createElement("div", {
    style: factsStyles.body
  }, /*#__PURE__*/React.createElement("div", {
    style: factsStyles.left
  }, /*#__PURE__*/React.createElement("img", {
    src: photo,
    style: factsStyles.photo,
    alt: ""
  }), /*#__PURE__*/React.createElement("div", {
    style: factsStyles.caption
  }, name, " \xB7 ", address)), /*#__PURE__*/React.createElement("div", {
    style: factsStyles.right
  }, /*#__PURE__*/React.createElement("h3", {
    style: factsStyles.h3
  }, "The Property"), /*#__PURE__*/React.createElement("table", {
    style: factsStyles.table
  }, /*#__PURE__*/React.createElement("tbody", null, facts.map(([k, v]) => /*#__PURE__*/React.createElement("tr", {
    key: k
  }, /*#__PURE__*/React.createElement("td", {
    style: factsStyles.tdK
  }, k), /*#__PURE__*/React.createElement("td", {
    style: factsStyles.tdV
  }, v))))), /*#__PURE__*/React.createElement("h3", {
    style: {
      ...factsStyles.h3,
      marginTop: 24
    }
  }, "Financial Summary"), /*#__PURE__*/React.createElement("table", {
    style: factsStyles.table
  }, /*#__PURE__*/React.createElement("tbody", null, financials.map(([k, v]) => /*#__PURE__*/React.createElement("tr", {
    key: k
  }, /*#__PURE__*/React.createElement("td", {
    style: factsStyles.tdK
  }, k), /*#__PURE__*/React.createElement("td", {
    style: factsStyles.tdV
  }, v))))))), /*#__PURE__*/React.createElement("footer", {
    style: factsStyles.footer
  }, /*#__PURE__*/React.createElement("span", null, "\xA92011 CB Richard Ellis, Inc. The information above has been obtained from sources believed reliable. While we do not doubt its accuracy, we have not verified it."), /*#__PURE__*/React.createElement("span", null, "Page\xA0 4")));
}
const factsStyles = {
  page: {
    position: 'relative',
    width: '100%',
    aspectRatio: '11/8.5',
    background: '#fff',
    padding: '30px 36px 22px',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    fontFamily: "'Jost',sans-serif",
    color: '#00011F'
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontSize: 11,
    letterSpacing: '.18em',
    textTransform: 'uppercase',
    color: '#818A8F',
    paddingBottom: 12,
    borderBottom: '1px solid #EAEAEA'
  },
  body: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 32,
    paddingTop: 22,
    flex: 1
  },
  left: {
    display: 'flex',
    flexDirection: 'column'
  },
  photo: {
    width: '100%',
    aspectRatio: '4/3',
    objectFit: 'cover'
  },
  caption: {
    fontSize: 11,
    color: '#818A8F',
    letterSpacing: '.04em',
    marginTop: 8
  },
  right: {},
  h3: {
    fontSize: 11,
    letterSpacing: '.22em',
    textTransform: 'uppercase',
    fontWeight: 500,
    color: '#006A4D',
    margin: '0 0 10px',
    paddingBottom: 8,
    borderBottom: '2px solid #006A4D'
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: 13
  },
  tdK: {
    padding: '8px 0',
    borderBottom: '1px solid #EAEAEA',
    color: '#818A8F',
    letterSpacing: '.04em',
    width: '52%'
  },
  tdV: {
    padding: '8px 0',
    borderBottom: '1px solid #EAEAEA',
    fontWeight: 500,
    fontVariantNumeric: 'tabular-nums',
    textAlign: 'right'
  },
  footer: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    fontSize: 8,
    color: '#818A8F',
    borderTop: '1px solid #EAEAEA',
    paddingTop: 8,
    marginTop: 14,
    gap: 24
  }
};
window.OMFactsPage = OMFactsPage;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/om/OMFactsPage.jsx", error: String((e && e.message) || e) }); }

// ui_kits/om/OMFinancialPage.jsx
try { (() => {
/* OMFinancialPage.jsx — Five-year pro forma / NOI summary spread. */
function OMFinancialPage({
  rows,
  summary
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: finStyles.page
  }, /*#__PURE__*/React.createElement("header", {
    style: finStyles.header
  }, /*#__PURE__*/React.createElement("span", null, /*#__PURE__*/React.createElement("span", {
    style: {
      color: '#69BE28',
      fontWeight: 700
    }
  }, "::"), "\xA0 FINANCIAL ANALYSIS"), /*#__PURE__*/React.createElement("span", null, "03\xA0 / \xA0Pro Forma Summary")), /*#__PURE__*/React.createElement("h2", {
    style: finStyles.h2
  }, "Five-Year Net Operating Income"), /*#__PURE__*/React.createElement("p", {
    style: finStyles.lead
  }, "Stabilized cash flow underwritten on in-place leases plus market-rate renewals at expiration."), /*#__PURE__*/React.createElement("table", {
    style: finStyles.table
  }, /*#__PURE__*/React.createElement("thead", null, /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("th", {
    style: finStyles.thFirst
  }, "Line Item"), ['Year 1', 'Year 2', 'Year 3', 'Year 4', 'Year 5'].map(y => /*#__PURE__*/React.createElement("th", {
    key: y,
    style: finStyles.th
  }, y)))), /*#__PURE__*/React.createElement("tbody", null, rows.map(r => /*#__PURE__*/React.createElement("tr", {
    key: r.label,
    style: r.bold ? finStyles.trBold : null
  }, /*#__PURE__*/React.createElement("td", {
    style: finStyles.tdLabel
  }, r.label), r.values.map((v, i) => /*#__PURE__*/React.createElement("td", {
    key: i,
    style: r.bold ? finStyles.tdValueBold : finStyles.tdValue
  }, v)))))), /*#__PURE__*/React.createElement("div", {
    style: finStyles.summary
  }, summary.map(s => /*#__PURE__*/React.createElement("div", {
    key: s.label,
    style: finStyles.sumBlock
  }, /*#__PURE__*/React.createElement("div", {
    style: finStyles.sumLabel
  }, s.label), /*#__PURE__*/React.createElement("div", {
    style: finStyles.sumValue
  }, s.value)))), /*#__PURE__*/React.createElement("footer", {
    style: finStyles.footer
  }, /*#__PURE__*/React.createElement("span", null, "\xA92011 CB Richard Ellis, Inc. The information above has been obtained from sources believed reliable."), /*#__PURE__*/React.createElement("span", null, "Page\xA0 6")));
}
const finStyles = {
  page: {
    position: 'relative',
    width: '100%',
    aspectRatio: '11/8.5',
    background: '#fff',
    padding: '30px 36px 22px',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    fontFamily: "'Jost',sans-serif",
    color: '#00011F'
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: 11,
    letterSpacing: '.18em',
    textTransform: 'uppercase',
    color: '#818A8F',
    paddingBottom: 12,
    borderBottom: '1px solid #EAEAEA'
  },
  h2: {
    fontSize: 28,
    fontWeight: 300,
    margin: '24px 0 4px',
    letterSpacing: '-0.01em'
  },
  lead: {
    fontSize: 12,
    color: '#818A8F',
    marginBottom: 16
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: 11,
    marginBottom: 18
  },
  thFirst: {
    textAlign: 'left',
    padding: '8px 6px',
    borderBottom: '2px solid #00011F',
    fontSize: 9,
    letterSpacing: '.14em',
    textTransform: 'uppercase',
    color: '#818A8F'
  },
  th: {
    textAlign: 'right',
    padding: '8px 6px',
    borderBottom: '2px solid #00011F',
    fontSize: 9,
    letterSpacing: '.14em',
    textTransform: 'uppercase',
    color: '#818A8F'
  },
  tdLabel: {
    padding: '7px 6px',
    borderBottom: '1px solid #EAEAEA'
  },
  tdValue: {
    padding: '7px 6px',
    borderBottom: '1px solid #EAEAEA',
    textAlign: 'right',
    fontVariantNumeric: 'tabular-nums'
  },
  trBold: {
    background: '#F5F5F5'
  },
  tdValueBold: {
    padding: '7px 6px',
    borderBottom: '1px solid #EAEAEA',
    textAlign: 'right',
    fontVariantNumeric: 'tabular-nums',
    fontWeight: 700,
    color: '#006A4D'
  },
  summary: {
    display: 'grid',
    gridTemplateColumns: 'repeat(4, 1fr)',
    gap: 1,
    background: '#EAEAEA',
    border: '1px solid #EAEAEA',
    marginTop: 'auto'
  },
  sumBlock: {
    background: '#fff',
    padding: '12px 14px'
  },
  sumLabel: {
    fontSize: 9,
    letterSpacing: '.16em',
    textTransform: 'uppercase',
    color: '#818A8F'
  },
  sumValue: {
    fontSize: 22,
    fontWeight: 300,
    marginTop: 2,
    color: '#006A4D',
    fontVariantNumeric: 'tabular-nums'
  },
  footer: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: 8,
    color: '#818A8F',
    borderTop: '1px solid #EAEAEA',
    paddingTop: 8,
    marginTop: 14
  }
};
window.OMFinancialPage = OMFinancialPage;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/om/OMFinancialPage.jsx", error: String((e && e.message) || e) }); }

// ui_kits/om/OMMarketPage.jsx
try { (() => {
/* OMMarketPage.jsx — Submarket overview with key stats and a bar chart.
   Chart uses CBRE Green for the primary series (the chart-accent palette
   is reserved for multi-series data). */
function OMMarketPage({
  market,
  stats,
  bars
}) {
  const max = Math.max(...bars.map(b => b.value));
  return /*#__PURE__*/React.createElement("div", {
    style: mkStyles.page
  }, /*#__PURE__*/React.createElement("header", {
    style: mkStyles.header
  }, /*#__PURE__*/React.createElement("span", null, /*#__PURE__*/React.createElement("span", {
    style: {
      color: '#69BE28',
      fontWeight: 700
    }
  }, "::"), "\xA0 MARKET OVERVIEW"), /*#__PURE__*/React.createElement("span", null, "05\xA0 / \xA0", market, " Submarket")), /*#__PURE__*/React.createElement("div", {
    style: mkStyles.body
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("h2", {
    style: mkStyles.h2
  }, market), /*#__PURE__*/React.createElement("p", {
    style: mkStyles.lead
  }, "The ", market, " submarket has demonstrated sustained absorption and rental growth, supported by a deep employer base and constrained new supply."), /*#__PURE__*/React.createElement("div", {
    style: mkStyles.statGrid
  }, stats.map(s => /*#__PURE__*/React.createElement("div", {
    key: s.label,
    style: mkStyles.stat
  }, /*#__PURE__*/React.createElement("div", {
    style: mkStyles.statLabel
  }, s.label), /*#__PURE__*/React.createElement("div", {
    style: mkStyles.statValue
  }, s.value), /*#__PURE__*/React.createElement("div", {
    style: mkStyles.statTrend
  }, s.trend))))), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    style: mkStyles.chartTitle
  }, "Avg. Asking Rent \xB7 PSF / Year"), /*#__PURE__*/React.createElement("div", {
    style: mkStyles.chart
  }, bars.map(b => /*#__PURE__*/React.createElement("div", {
    key: b.year,
    style: mkStyles.col
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      ...mkStyles.bar,
      height: `${b.value / max * 100}%`
    }
  }), /*#__PURE__*/React.createElement("div", {
    style: mkStyles.colVal
  }, "$", b.value), /*#__PURE__*/React.createElement("div", {
    style: mkStyles.colYear
  }, b.year)))), /*#__PURE__*/React.createElement("div", {
    style: mkStyles.legend
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      color: '#818A8F'
    }
  }, "Source:"), "\xA0 CBRE Research, Q4"))), /*#__PURE__*/React.createElement("footer", {
    style: mkStyles.footer
  }, /*#__PURE__*/React.createElement("span", null, "\xA92011 CB Richard Ellis, Inc. The information above has been obtained from sources believed reliable."), /*#__PURE__*/React.createElement("span", null, "Page\xA0 10")));
}
const mkStyles = {
  page: {
    position: 'relative',
    width: '100%',
    aspectRatio: '11/8.5',
    background: '#fff',
    padding: '30px 36px 22px',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    fontFamily: "'Jost',sans-serif",
    color: '#00011F'
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: 11,
    letterSpacing: '.18em',
    textTransform: 'uppercase',
    color: '#818A8F',
    paddingBottom: 12,
    borderBottom: '1px solid #EAEAEA'
  },
  body: {
    display: 'grid',
    gridTemplateColumns: '1fr 1.1fr',
    gap: 32,
    paddingTop: 22,
    flex: 1
  },
  h2: {
    fontSize: 34,
    fontWeight: 300,
    margin: '0 0 8px',
    letterSpacing: '-0.01em'
  },
  lead: {
    fontSize: 13,
    color: '#5C5C5C',
    lineHeight: 1.5,
    marginBottom: 24,
    maxWidth: 380
  },
  statGrid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: 16
  },
  stat: {
    borderTop: '2px solid #006A4D',
    paddingTop: 10
  },
  statLabel: {
    fontSize: 9,
    letterSpacing: '.16em',
    textTransform: 'uppercase',
    color: '#818A8F'
  },
  statValue: {
    fontSize: 26,
    fontWeight: 300,
    fontVariantNumeric: 'tabular-nums',
    letterSpacing: '-0.01em'
  },
  statTrend: {
    fontSize: 10,
    color: '#69BE28',
    fontWeight: 500,
    letterSpacing: '.04em'
  },
  chartTitle: {
    fontSize: 11,
    letterSpacing: '.14em',
    textTransform: 'uppercase',
    color: '#818A8F',
    marginBottom: 12
  },
  chart: {
    display: 'grid',
    gridTemplateColumns: 'repeat(5, 1fr)',
    gap: 14,
    height: 260,
    alignItems: 'end'
  },
  col: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'stretch',
    height: '100%'
  },
  bar: {
    background: '#006A4D',
    marginTop: 'auto'
  },
  colVal: {
    fontSize: 11,
    fontWeight: 500,
    fontVariantNumeric: 'tabular-nums',
    textAlign: 'center',
    marginTop: 6
  },
  colYear: {
    fontSize: 10,
    color: '#818A8F',
    textAlign: 'center',
    letterSpacing: '.06em'
  },
  legend: {
    fontSize: 10,
    marginTop: 14,
    letterSpacing: '.04em'
  },
  footer: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: 8,
    color: '#818A8F',
    borderTop: '1px solid #EAEAEA',
    paddingTop: 8,
    marginTop: 14
  }
};
window.OMMarketPage = OMMarketPage;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/om/OMMarketPage.jsx", error: String((e && e.message) || e) }); }

// ui_kits/om/OMRentRollPage.jsx
try { (() => {
/* OMRentRollPage.jsx — Tenant rent roll table. */
function OMRentRollPage({
  tenants,
  totals
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: rrStyles.page
  }, /*#__PURE__*/React.createElement("header", {
    style: rrStyles.header
  }, /*#__PURE__*/React.createElement("span", null, /*#__PURE__*/React.createElement("span", {
    style: {
      color: '#69BE28',
      fontWeight: 700
    }
  }, "::"), "\xA0 TENANT PROFILE"), /*#__PURE__*/React.createElement("span", null, "04\xA0 / \xA0Rent Roll")), /*#__PURE__*/React.createElement("h2", {
    style: rrStyles.h2
  }, "Rent Roll"), /*#__PURE__*/React.createElement("p", {
    style: rrStyles.lead
  }, "As of the date of this Memorandum. Subject to confirmation by buyer."), /*#__PURE__*/React.createElement("table", {
    style: rrStyles.table
  }, /*#__PURE__*/React.createElement("thead", null, /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("th", {
    style: rrStyles.th
  }, "Tenant"), /*#__PURE__*/React.createElement("th", {
    style: rrStyles.th
  }, "Suite"), /*#__PURE__*/React.createElement("th", {
    style: rrStyles.thR
  }, "SF"), /*#__PURE__*/React.createElement("th", {
    style: rrStyles.thR
  }, "% NRA"), /*#__PURE__*/React.createElement("th", {
    style: rrStyles.thR
  }, "Base Rent PSF"), /*#__PURE__*/React.createElement("th", {
    style: rrStyles.thR
  }, "Annual Rent"), /*#__PURE__*/React.createElement("th", {
    style: rrStyles.th
  }, "Lease Exp."))), /*#__PURE__*/React.createElement("tbody", null, tenants.map(t => /*#__PURE__*/React.createElement("tr", {
    key: t.suite
  }, /*#__PURE__*/React.createElement("td", {
    style: rrStyles.td
  }, t.name), /*#__PURE__*/React.createElement("td", {
    style: rrStyles.td
  }, t.suite), /*#__PURE__*/React.createElement("td", {
    style: rrStyles.tdR
  }, t.sf), /*#__PURE__*/React.createElement("td", {
    style: rrStyles.tdR
  }, t.pct), /*#__PURE__*/React.createElement("td", {
    style: rrStyles.tdR
  }, t.psf), /*#__PURE__*/React.createElement("td", {
    style: rrStyles.tdR
  }, t.annual), /*#__PURE__*/React.createElement("td", {
    style: rrStyles.td
  }, t.exp))), /*#__PURE__*/React.createElement("tr", {
    style: rrStyles.totalRow
  }, /*#__PURE__*/React.createElement("td", {
    style: rrStyles.tdTot,
    colSpan: 2
  }, "Total / Average"), /*#__PURE__*/React.createElement("td", {
    style: rrStyles.tdTotR
  }, totals.sf), /*#__PURE__*/React.createElement("td", {
    style: rrStyles.tdTotR
  }, totals.pct), /*#__PURE__*/React.createElement("td", {
    style: rrStyles.tdTotR
  }, totals.psf), /*#__PURE__*/React.createElement("td", {
    style: rrStyles.tdTotR
  }, totals.annual), /*#__PURE__*/React.createElement("td", {
    style: rrStyles.tdTot
  }, "WALT ", totals.walt)))), /*#__PURE__*/React.createElement("footer", {
    style: rrStyles.footer
  }, /*#__PURE__*/React.createElement("span", null, "\xA92011 CB Richard Ellis, Inc. The information above has been obtained from sources believed reliable."), /*#__PURE__*/React.createElement("span", null, "Page\xA0 8")));
}
const rrStyles = {
  page: {
    position: 'relative',
    width: '100%',
    aspectRatio: '11/8.5',
    background: '#fff',
    padding: '30px 36px 22px',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    fontFamily: "'Jost',sans-serif",
    color: '#00011F'
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: 11,
    letterSpacing: '.18em',
    textTransform: 'uppercase',
    color: '#818A8F',
    paddingBottom: 12,
    borderBottom: '1px solid #EAEAEA'
  },
  h2: {
    fontSize: 28,
    fontWeight: 300,
    margin: '24px 0 4px',
    letterSpacing: '-0.01em'
  },
  lead: {
    fontSize: 12,
    color: '#818A8F',
    marginBottom: 16
  },
  table: {
    width: '100%',
    borderCollapse: 'collapse',
    fontSize: 11
  },
  th: {
    textAlign: 'left',
    padding: '8px 6px',
    borderBottom: '2px solid #00011F',
    fontSize: 9,
    letterSpacing: '.14em',
    textTransform: 'uppercase',
    color: '#818A8F'
  },
  thR: {
    textAlign: 'right',
    padding: '8px 6px',
    borderBottom: '2px solid #00011F',
    fontSize: 9,
    letterSpacing: '.14em',
    textTransform: 'uppercase',
    color: '#818A8F'
  },
  td: {
    padding: '7px 6px',
    borderBottom: '1px solid #EAEAEA'
  },
  tdR: {
    padding: '7px 6px',
    borderBottom: '1px solid #EAEAEA',
    textAlign: 'right',
    fontVariantNumeric: 'tabular-nums'
  },
  totalRow: {
    background: '#F5F5F5'
  },
  tdTot: {
    padding: '9px 6px',
    borderTop: '2px solid #006A4D',
    fontWeight: 700,
    color: '#006A4D'
  },
  tdTotR: {
    padding: '9px 6px',
    borderTop: '2px solid #006A4D',
    fontWeight: 700,
    color: '#006A4D',
    textAlign: 'right',
    fontVariantNumeric: 'tabular-nums'
  },
  footer: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: 8,
    color: '#818A8F',
    borderTop: '1px solid #EAEAEA',
    paddingTop: 8,
    marginTop: 'auto'
  }
};
window.OMRentRollPage = OMRentRollPage;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/om/OMRentRollPage.jsx", error: String((e && e.message) || e) }); }

// ui_kits/om/OMSectionDivider.jsx
try { (() => {
/* OMSectionDivider.jsx — Tab-divider page between OM sections.
   Per the 2011 guide, landscape OMs use tab dividers with a green
   vertical bar and the section name; here the Cropped C fills the
   upper-right as the dominant graphic. */
function OMSectionDivider({
  number,
  title,
  kicker
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: dividerStyles.page
  }, /*#__PURE__*/React.createElement("img", {
    src: "../../assets/cropped-c-light.svg",
    style: dividerStyles.croppedC,
    alt: ""
  }), /*#__PURE__*/React.createElement("div", {
    style: dividerStyles.bar
  }), /*#__PURE__*/React.createElement("div", {
    style: dividerStyles.content
  }, /*#__PURE__*/React.createElement("div", {
    style: dividerStyles.number
  }, String(number).padStart(2, '0')), /*#__PURE__*/React.createElement("div", {
    style: dividerStyles.kicker
  }, /*#__PURE__*/React.createElement("span", {
    style: {
      color: '#69BE28',
      fontWeight: 700
    }
  }, "::"), "\xA0 ", kicker || 'SECTION'), /*#__PURE__*/React.createElement("h2", {
    style: dividerStyles.title
  }, title)), /*#__PURE__*/React.createElement("img", {
    src: "../../assets/cbre-logo.svg",
    style: dividerStyles.logo,
    alt: "CBRE"
  }));
}
const dividerStyles = {
  page: {
    position: 'relative',
    width: '100%',
    aspectRatio: '11/8.5',
    background: '#fff',
    overflow: 'hidden',
    fontFamily: "'Jost',sans-serif",
    color: '#00011F'
  },
  bar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 8,
    background: '#006A4D'
  },
  croppedC: {
    position: 'absolute',
    right: '-10%',
    top: '-14%',
    width: '48%'
  },
  content: {
    position: 'absolute',
    left: '10%',
    top: '50%',
    transform: 'translateY(-50%)',
    maxWidth: '70%'
  },
  number: {
    fontSize: 120,
    fontWeight: 300,
    lineHeight: 1,
    color: '#69BE28',
    letterSpacing: '-0.04em',
    marginBottom: 20
  },
  kicker: {
    fontSize: 12,
    letterSpacing: '.22em',
    textTransform: 'uppercase',
    color: '#818A8F',
    marginBottom: 8
  },
  title: {
    fontSize: 48,
    fontWeight: 300,
    lineHeight: 1.05,
    margin: 0,
    letterSpacing: '-0.01em'
  },
  logo: {
    position: 'absolute',
    bottom: 30,
    right: 36,
    height: 24
  }
};
window.OMSectionDivider = OMSectionDivider;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/om/OMSectionDivider.jsx", error: String((e && e.message) || e) }); }

// ui_kits/om/OMTeamPage.jsx
try { (() => {
/* OMTeamPage.jsx — Transaction team page with headshots + contacts.
   Opens with the guide's "For more information, please contact:" voice. */
function OMTeamPage({
  team
}) {
  return /*#__PURE__*/React.createElement("div", {
    style: teamStyles.page
  }, /*#__PURE__*/React.createElement("header", {
    style: teamStyles.header
  }, /*#__PURE__*/React.createElement("span", null, /*#__PURE__*/React.createElement("span", {
    style: {
      color: '#69BE28',
      fontWeight: 700
    }
  }, "::"), "\xA0 TRANSACTION TEAM"), /*#__PURE__*/React.createElement("span", null, "06\xA0 / \xA0Contacts")), /*#__PURE__*/React.createElement("div", {
    style: teamStyles.intro
  }, /*#__PURE__*/React.createElement("h2", {
    style: teamStyles.h2
  }, "For more information, please contact:"), /*#__PURE__*/React.createElement("p", {
    style: teamStyles.lead
  }, "CBRE\u2019s Capital Markets team is exclusively retained to advise on this opportunity. All inquiries should be directed to the professionals listed below.")), /*#__PURE__*/React.createElement("div", {
    style: teamStyles.grid
  }, team.map(p => /*#__PURE__*/React.createElement("div", {
    key: p.email,
    style: teamStyles.person
  }, /*#__PURE__*/React.createElement("div", {
    style: {
      ...teamStyles.av,
      backgroundImage: `url(${p.avatar})`
    }
  }), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    style: teamStyles.name
  }, p.name), /*#__PURE__*/React.createElement("div", {
    style: teamStyles.title
  }, p.title), /*#__PURE__*/React.createElement("div", {
    style: teamStyles.contact
  }, /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
    style: teamStyles.lbl
  }, "T"), " ", p.phone), /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("span", {
    style: teamStyles.lbl
  }, "@"), " ", p.email)))))), /*#__PURE__*/React.createElement("footer", {
    style: teamStyles.footer
  }, /*#__PURE__*/React.createElement("span", null, "\xA92011 CB Richard Ellis, Inc. Capital Markets \xB7 Institutional Group"), /*#__PURE__*/React.createElement("span", null, "Page\xA0 12")));
}
const teamStyles = {
  page: {
    position: 'relative',
    width: '100%',
    aspectRatio: '11/8.5',
    background: '#fff',
    padding: '30px 36px 22px',
    boxSizing: 'border-box',
    display: 'flex',
    flexDirection: 'column',
    fontFamily: "'Jost',sans-serif",
    color: '#00011F'
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    fontSize: 11,
    letterSpacing: '.18em',
    textTransform: 'uppercase',
    color: '#818A8F',
    paddingBottom: 12,
    borderBottom: '1px solid #EAEAEA'
  },
  intro: {
    padding: '30px 0 22px',
    maxWidth: '70%'
  },
  h2: {
    fontSize: 30,
    fontWeight: 300,
    margin: '0 0 8px',
    letterSpacing: '-0.01em'
  },
  lead: {
    fontSize: 13,
    color: '#818A8F',
    lineHeight: 1.5,
    margin: 0
  },
  grid: {
    display: 'grid',
    gridTemplateColumns: '1fr 1fr',
    gap: '18px 32px',
    flex: 1
  },
  person: {
    display: 'flex',
    gap: 14,
    padding: '14px 0',
    borderTop: '2px solid #006A4D'
  },
  av: {
    width: 72,
    height: 72,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    filter: 'grayscale(1)',
    flexShrink: 0
  },
  name: {
    fontSize: 15,
    fontWeight: 700,
    lineHeight: 1.1
  },
  title: {
    fontSize: 11,
    color: '#818A8F',
    letterSpacing: '.06em',
    margin: '4px 0 10px'
  },
  contact: {
    fontSize: 11,
    lineHeight: 1.5
  },
  lbl: {
    color: '#818A8F',
    display: 'inline-block',
    width: 14
  },
  footer: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: 8,
    color: '#818A8F',
    borderTop: '1px solid #EAEAEA',
    paddingTop: 8,
    marginTop: 14
  }
};
window.OMTeamPage = OMTeamPage;
})(); } catch (e) { __ds_ns.__errors.push({ path: "ui_kits/om/OMTeamPage.jsx", error: String((e && e.message) || e) }); }

})();
