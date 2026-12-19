import { ANCHOR_SHADOW } from "../hook/anchor-size";
import { CONTROL_HEIGHT, COLORS, FONTS, RADIUS, TYPE } from "./tokens";

/**
 * Theme overrides accepted by Interlace UI components (`theme` prop).
 * Every field maps to a `--interlace-*` CSS custom property, so the same
 * look can be set from CSS instead, e.g. `:root { --interlace-accent: #6f42c1 }`.
 */
export interface InterlaceTheme {
  /** Primary actions, selection and focus. `--interlace-accent` */
  accentColor?: string;
  /** Hover state of accent buttons (derived from the accent when unset). `--interlace-accent-hover` */
  accentHoverColor?: string;
  /** Text drawn on the accent colour. `--interlace-accent-contrast` */
  accentContrastColor?: string;
  /** Main surface (component background). `--interlace-surface` */
  backgroundColor?: string;
  /** Raised/inset surfaces such as panels and the timeline. `--interlace-surface-raised` */
  surfaceColor?: string;
  /** Hairline borders. `--interlace-border` */
  borderColor?: string;
  /** Input and button borders. `--interlace-border-strong` */
  borderStrongColor?: string;
  /** Body text. `--interlace-text` */
  textColor?: string;
  /** Secondary text and labels. `--interlace-text-muted` */
  mutedTextColor?: string;
  /** Destructive actions and errors. `--interlace-danger` */
  dangerColor?: string;
  /** Warnings such as hooks that need attention. `--interlace-warning` */
  warningColor?: string;
  /** Body font stack. `--interlace-font-body` */
  fontFamily?: string;
  /** Heading font stack. `--interlace-font-display` */
  headingFontFamily?: string;
  /** Base corner radius, e.g. `8px` or `0`. `--interlace-radius` */
  radius?: string | number;
}

const THEME_VARIABLES: Record<keyof InterlaceTheme, string> = {
  accentColor: "--interlace-accent",
  accentHoverColor: "--interlace-accent-hover",
  accentContrastColor: "--interlace-accent-contrast",
  backgroundColor: "--interlace-surface",
  surfaceColor: "--interlace-surface-raised",
  borderColor: "--interlace-border",
  borderStrongColor: "--interlace-border-strong",
  textColor: "--interlace-text",
  mutedTextColor: "--interlace-text-muted",
  dangerColor: "--interlace-danger",
  warningColor: "--interlace-warning",
  fontFamily: "--interlace-font-body",
  headingFontFamily: "--interlace-font-display",
  radius: "--interlace-radius",
};

/**
 * Converts a theme into CSS custom properties, ready to spread into a
 * root element's `style`. Unset fields are omitted so CSS-level variables
 * set by the host still apply.
 */
export function themeToCssVariables(
  theme: InterlaceTheme | undefined,
): Record<string, string> {
  const vars: Record<string, string> = {};
  if (!theme) return vars;
  for (const key of Object.keys(THEME_VARIABLES) as (keyof InterlaceTheme)[]) {
    const value = theme[key];
    if (value === undefined || value === "") continue;
    vars[THEME_VARIABLES[key]] =
      key === "radius" && typeof value === "number"
        ? `${value}px`
        : String(value);
  }
  return vars;
}

const STYLE_ELEMENT_ID = "interlace-styles";

/**
 * Shared stylesheet for Interlace controls. Selectors use `:where()` (zero
 * specificity), so any host rule targeting the same `interlace-*` class
 * wins without `!important`.
 */
export const INTERLACE_STYLESHEET = `
:where(.interlace-btn){display:inline-flex;align-items:center;justify-content:center;gap:6px;box-sizing:border-box;min-height:${CONTROL_HEIGHT}px;padding:0 12px;border:1px solid transparent;border-radius:${RADIUS.sm};font-family:${FONTS.body};font-size:${TYPE.sm}px;font-weight:600;line-height:1.2;white-space:nowrap;cursor:pointer;text-decoration:none;transition:background-color 120ms ease,border-color 120ms ease,color 120ms ease}
:where(.interlace-btn:disabled){opacity:.55;cursor:not-allowed}
:where(.interlace-btn--primary){background:${COLORS.accent};color:${COLORS.accentContrast}}
:where(.interlace-btn--primary:hover:not(:disabled)){background:${COLORS.accentHover}}
:where(.interlace-btn--secondary){background:${COLORS.surface};color:${COLORS.text};border-color:${COLORS.borderStrong}}
:where(.interlace-btn--secondary:hover:not(:disabled)){border-color:${COLORS.accent};color:${COLORS.accent}}
:where(.interlace-btn--ghost){background:transparent;color:${COLORS.textMuted}}
:where(.interlace-btn--ghost:hover:not(:disabled)){background:${COLORS.accentLighter};color:${COLORS.text}}
:where(.interlace-btn--danger){background:${COLORS.surface};color:${COLORS.errorText};border-color:${COLORS.errorBorder}}
:where(.interlace-btn--danger:hover:not(:disabled)){background:${COLORS.errorBg}}
:where(.interlace-btn--icon){padding:0;width:${CONTROL_HEIGHT}px}
:where(.interlace-btn:focus-visible,.interlace-input:focus-visible,.interlace-choice:focus-within,.interlace-focusable:focus-visible){outline:2px solid ${COLORS.accent};outline-offset:2px}
:where(.interlace-field){display:flex;flex-direction:column;gap:4px;min-width:0}
:where(.interlace-label){font-family:${FONTS.body};font-size:${TYPE.sm}px;font-weight:600;color:${COLORS.text}}
:where(.interlace-btn--primary){font-weight:700}
:where(.interlace-hint){font-family:${FONTS.body};font-size:${TYPE.sm}px;color:${COLORS.textMuted};margin:0}
:where(.interlace-input){box-sizing:border-box;width:100%;min-height:${CONTROL_HEIGHT + 4}px;padding:6px 10px;border:1px solid ${COLORS.borderStrong};border-radius:${RADIUS.sm};background:${COLORS.surface};color:${COLORS.text};font-family:${FONTS.body};font-size:${TYPE.base - 1}px}
:where(.interlace-input::placeholder){color:${COLORS.textMuted};opacity:.8}
:where(.interlace-input[aria-invalid="true"]){border-color:${COLORS.errorText}}
:where(.interlace-choice){display:flex;align-items:flex-start;gap:10px;box-sizing:border-box;width:100%;padding:10px 12px;border:1px solid ${COLORS.borderStrong};border-radius:${RADIUS.md};background:${COLORS.surface};color:${COLORS.text};font-family:${FONTS.body};text-align:left;cursor:pointer}
:where(.interlace-choice:hover){border-color:${COLORS.accent}}
:where(.interlace-choice[aria-checked="true"],.interlace-choice:has(input:checked)){border-color:${COLORS.accent};background:${COLORS.accentLighter}}
:where(.interlace-badge){display:inline-flex;align-items:center;gap:4px;padding:2px 8px;border-radius:${RADIUS.pill};font-family:${FONTS.body};font-size:${TYPE.xs}px;font-weight:600;white-space:nowrap}
:where(.interlace-badge--warning){background:${COLORS.warningBg};color:${COLORS.warningText};border:1px solid ${COLORS.warningBorder}}
:where(.interlace-anchor-text){display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;text-align:center}
:where(.interlace-anchor-tip){position:absolute;left:0;bottom:calc(100% + 6px);display:none;box-sizing:border-box;width:max-content;max-width:min(320px,80vw);padding:6px 8px;border-radius:${RADIUS.sm};background:rgba(17,17,17,.92);color:#fff;font-family:${FONTS.body};font-size:${TYPE.sm}px;font-weight:500;line-height:1.35;text-align:left;white-space:normal;pointer-events:none;z-index:5}
:where(.interlace-anchor-tip--below){bottom:auto;top:calc(100% + 6px)}
:where(.interlace-anchor:hover .interlace-anchor-tip,.interlace-anchor:focus-visible .interlace-anchor-tip){display:block}
:where(.interlace-anchor:hover){filter:brightness(1.08)}
@keyframes interlace-anchor-pulse{0%{box-shadow:${ANCHOR_SHADOW},0 0 0 0 rgba(255,255,255,.9)}70%{box-shadow:${ANCHOR_SHADOW},0 0 0 14px rgba(255,255,255,0)}100%{box-shadow:${ANCHOR_SHADOW},0 0 0 0 rgba(255,255,255,0)}}
@media (prefers-reduced-motion:no-preference){:where(.interlace-anchor--pulse){animation:interlace-anchor-pulse 1.4s ease-out 2}}
:where(.interlace-dock-open:hover){filter:brightness(1.08)}
:where(.interlace-dock-close:hover){background:rgba(0,0,0,.4)}
:where(.interlace-dock-close:focus-visible,.interlace-dock-open:focus-visible){outline:2px solid #fff;outline-offset:-4px}
:where(.interlace-dock-title){overflow:hidden;overflow-wrap:anywhere}
:where(.interlace-dock--bottom .interlace-dock-title){white-space:nowrap;text-overflow:ellipsis}
:where(.interlace-dock--left .interlace-dock-title,.interlace-dock--right .interlace-dock-title){display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical}
@keyframes interlace-dock-in-bottom{from{transform:translateY(100%);opacity:0}to{transform:none;opacity:1}}
@keyframes interlace-dock-in-left{from{transform:translateX(-100%);opacity:0}to{transform:none;opacity:1}}
@keyframes interlace-dock-in-right{from{transform:translateX(100%);opacity:0}to{transform:none;opacity:1}}
@media (prefers-reduced-motion:no-preference){:where(.interlace-dock--bottom){animation:interlace-dock-in-bottom 320ms cubic-bezier(.2,.8,.2,1)}:where(.interlace-dock--left){animation:interlace-dock-in-left 320ms cubic-bezier(.2,.8,.2,1)}:where(.interlace-dock--right){animation:interlace-dock-in-right 320ms cubic-bezier(.2,.8,.2,1)}}
@media (prefers-reduced-motion:no-preference){:where(.interlace-dock--bottom.interlace-anchor--pulse){animation:interlace-dock-in-bottom 320ms cubic-bezier(.2,.8,.2,1),interlace-anchor-pulse 1.4s ease-out 320ms 2}:where(.interlace-dock--left.interlace-anchor--pulse){animation:interlace-dock-in-left 320ms cubic-bezier(.2,.8,.2,1),interlace-anchor-pulse 1.4s ease-out 320ms 2}:where(.interlace-dock--right.interlace-anchor--pulse){animation:interlace-dock-in-right 320ms cubic-bezier(.2,.8,.2,1),interlace-anchor-pulse 1.4s ease-out 320ms 2}}
@keyframes interlace-countdown{from{transform:scaleX(1)}to{transform:scaleX(0)}}
@media (prefers-reduced-motion:no-preference){:where(.interlace-countdown){animation:interlace-countdown linear forwards}}
@keyframes interlace-dock-out-bottom{to{transform:translateY(100%);opacity:0}}
@keyframes interlace-dock-out-left{to{transform:translateX(-100%);opacity:0}}
@keyframes interlace-dock-out-right{to{transform:translateX(100%);opacity:0}}
@keyframes interlace-fade-in{from{opacity:0}}
@keyframes interlace-fade-out{to{opacity:0}}
@keyframes interlace-card-in{from{opacity:0;transform:translateY(12px) scale(.98)}}
@keyframes interlace-card-out{to{opacity:0;transform:translateY(8px) scale(.98)}}
@media (prefers-reduced-motion:no-preference){:where(.interlace-fade-in){animation:interlace-fade-in 200ms ease-out}:where(.interlace-card-in){animation:interlace-card-in 240ms cubic-bezier(.2,.8,.2,1)}:where(.interlace-dock-out--bottom){animation:interlace-dock-out-bottom 200ms ease-in forwards}:where(.interlace-dock-out--left){animation:interlace-dock-out-left 200ms ease-in forwards}:where(.interlace-dock-out--right){animation:interlace-dock-out-right 200ms ease-in forwards}:where(.interlace-fade-out){animation:interlace-fade-out 180ms ease-in forwards}:where(.interlace-card-out){animation:interlace-card-out 180ms ease-in forwards}}
:where(.interlace-badge--neutral){background:${COLORS.surfaceRaised};color:${COLORS.textMuted};border:1px solid ${COLORS.border}}
`;

/**
 * Injects {@link INTERLACE_STYLESHEET} once per document. Safe to call
 * repeatedly; a no-op outside the browser.
 */
export function ensureInterlaceStyles(doc?: Document): void {
  const target =
    doc ?? (typeof document === "undefined" ? undefined : document);
  if (!target || target.getElementById(STYLE_ELEMENT_ID)) return;
  const style = target.createElement("style");
  style.id = STYLE_ELEMENT_ID;
  style.textContent = INTERLACE_STYLESHEET;
  // First in <head>: host stylesheets that come later win ties.
  target.head.insertBefore(style, target.head.firstChild);
}
