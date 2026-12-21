import { defaults, wordColorFor } from '../settings/settings.js';

export const wordBackground = 'color-mix(in srgb,var(--at-word-color,transparent) var(--at-word-opacity,100%),transparent)';
export const wordCSS = `
  .at-word[data-at-word]{display:inline!important;background-color:${wordBackground}!important;background-image:none!important;cursor:pointer!important;filter:none!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;-webkit-box-decoration-break:clone;box-decoration-break:clone;border-radius:var(--at-word-radius)!important;padding:0!important;margin:0!important;line-height:inherit!important;font-size:inherit!important;color:inherit!important}
  .at-word.at-word-glass[data-at-word]{border:0 solid #30343b!important;background-image:linear-gradient(140deg,rgba(255,255,255,.75),rgba(181,181,181,.25) 50%,rgba(181,181,181,.25) 50%,rgba(255,255,255,.25))!important;box-shadow:inset 1px 1px 1px rgba(255,255,255,.25),inset -1px -1px 1px rgba(55,55,55,.22),0 1px 2px rgba(35,35,35,.1)!important}
  .at-word.at-word-night[data-at-word]{border:0 solid #e2e7ed!important}
  .at-word.at-word-glass.at-word-night[data-at-word]{background-image:linear-gradient(140deg,rgba(255,255,255,.25),rgba(255,255,255,0) 50%,rgba(255,255,255,0) 50%,rgba(255,255,255,.07))!important;box-shadow:inset 1px 1px 1px rgba(255,255,255,.26),inset -1px -1px 1px rgba(0,0,0,.22),1px 1px 2px rgba(0,0,0,.10)!important}
  .at-word[data-at-word]:hover, .at-word:focus-visible {outline: 1px solid currentColor;outline-offset: 1px;}
  .at-word-active:not([data-at-underline]){text-decoration-line:underline!important;text-decoration-thickness:2px!important;text-underline-position:under left!important;text-underline-offset:.08em!important}
  /* Paint outside the inline box without changing line breaks or the glass background. */
  .at-word[data-at-word][data-at-underline] {
    --at-line: var(--at-pos-line, color-mix(in srgb, currentColor 60%, transparent));
    --at-weight: 1px;
    --at-stops: transparent var(--at-start-gap, .1em), var(--at-line) var(--at-start-gap, .1em) calc(100% - var(--at-end-gap, .1em)), transparent 0;
    border-image: linear-gradient(to right, var(--at-stops)) 0 0 1 0 / 0 0 var(--at-weight) 0 / 0 0 .17em 0 !important;
  }
  .at-word[data-at-word][data-at-underline="left"] {
    border-image: linear-gradient(to bottom, var(--at-stops)) 0 0 0 1 / 0 0 0 var(--at-weight) / 0 0 0 .17em !important;
  }
  .at-word.at-word-active[data-at-underline] { --at-line: color-mix(in srgb, var(--at-pos-line, currentColor) 60%, currentColor); --at-weight: 2px; }
  .at-word ruby{display:ruby!important;ruby-position:over;font:inherit!important;line-height:inherit!important;background:none!important;color:inherit!important}
  .at-word rt{display:ruby-text!important;font-size:.5em!important;line-height:1!important;background:none!important;color:inherit!important;opacity:.60!important;user-select:none}
  .at-word-source-reading-hidden{display:none!important}
`;

export function wordAppearance(settings, paragraph) {
  const radius = (settings.posRadius ?? defaults.posRadius) / 100 + 'em';
  const vertical = settings.posUnderline && /^(vertical|sideways)/.test(paragraph.ownerDocument.defaultView.getComputedStyle(paragraph).writingMode);
  return span => {
    const pos = span.dataset.atPos;
    span.classList.toggle('at-word-glass', settings.posGlass !== false && pos !== '記号');
    span.classList.toggle('at-word-night', Boolean(settings.nightMode));
    span.style.setProperty('--at-word-color', wordColorFor(settings, pos));
    span.style.setProperty('--at-word-radius', radius);
    const underline = settings.posUnderline && pos !== '記号';
    if (underline) span.dataset.atUnderline = vertical ? 'left' : 'bottom';
    else delete span.dataset.atUnderline;
    // The line can identify the part of speech even on a uniform or clear base.
    if (underline && settings.posUnderlineByPos) span.style.setProperty('--at-pos-line', wordColorFor(settings, pos, false));
    else span.style.removeProperty('--at-pos-line');
  };
}
