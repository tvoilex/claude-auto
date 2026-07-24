// Page geometry facts mirrored from compose.mjs's layout CSS (lines ~206-241) at 96dpi.
// If compose.mjs's paddings/gap change, update here and re-run calibration.

export const PAGE_W_PX = 816; // 8.5in
export const PAGE_H_PX = 1056; // 11in
export const PAD_Y_PX = 57.6; // --page-pad-y: 0.6in
export const PAD_X_PX = 62.4; // --page-pad-x: 0.65in
export const GAP_PX = 34; // .page flex gap between sections
export const FOOT_PAD_PX = 38.4; // .has-foot adds 0.4in bottom padding

/** Free vertical space for section content on a plain page. */
export const USABLE_PX = PAGE_H_PX - 2 * PAD_Y_PX; // 940.8
/** Same, when the brand chrome running footer reserves its band. */
export const USABLE_WITH_FOOT_PX = USABLE_PX - FOOT_PAD_PX; // 902.4

/** quality_check.mjs measures fill on an "honest scale": content bottom over full page
 * height, chrome excluded — a genuinely full page reads ~0.85, and the gate's under-fill
 * warning fires below 0.45. Convert planner-scale fill (0..1 of usable) with these. */
export const QUALITY_FULL_FILL = 0.85;
export const QUALITY_FILL_MIN = 0.45;

/** Achromatic default token set — verbatim from lib-core.mjs DEFAULT_TOKENS (calibration
 * renders brand-neutral so height models hold across design systems). */
export const DEFAULT_TOKENS = `:root{
  --tpl-ink:#1c1c22; --tpl-heading:#111116; --tpl-muted:#6b6b76;
  --tpl-accent:#2b2b31; --tpl-accent-ink:#ffffff;
  --tpl-accent-2:var(--tpl-accent); --tpl-accent-2-ink:var(--tpl-accent-ink); --tpl-font-mono:var(--tpl-font-body);
  --tpl-surface:#f4f4f5; --tpl-surface-2:#ececee; --tpl-line:#dcdce0;
  --tpl-dark:#17171b; --tpl-dark-ink:#f5f5f7; --tpl-page-bg:#ffffff;
  --tpl-radius:0px; --tpl-space:24px;
  --tpl-font-body:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;
  --tpl-font-display:var(--tpl-font-body);
}`;
