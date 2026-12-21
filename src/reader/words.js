import { shortcutAction } from '../settings/settings.js';
import { wordAppearance, wordBackground, wordCSS } from './word-appearance.js';
import { createDictionaryPopup } from './dictionary-popup.js';
import { providerNames } from '../services/translate.js';

import { hiragana, readingParts } from './word-reading.js';
export { hiragana, readingParts } from './word-reading.js';

export function collectWordText(paragraph, group = null) {
  const entries = [], roots = group?.fragments || [paragraph]; let text = '';
  const visit = node => {
    if (node.nodeType === 3) { const start = text.length; text += node.textContent; if (node.textContent) entries.push({ node, start, end: text.length, ruby: node.parentElement?.closest('ruby') }); return; }
    if (node.nodeType !== 1 || node.matches('.at-translation,[data-at-ui],rt,rp,script,style')) return;
    if (node.tagName === 'BR') { text += '\n'; return; }
    node.childNodes.forEach(visit);
  };
  roots.forEach(visit); return { text, entries };
}

export function wordExample({ paragraph, group, text }, token) {
  // Token offsets already refer to the active sentence or the entire active paragraph.
  const sentenceOffset = text.length - text.trimStart().length;
  const sibling = group?.fragments.at(-1)?.nextElementSibling;
  const translationBox = group
    ? (sibling?.matches('.at-sentence-translation') ? sibling : null)
    : paragraph.querySelector(':scope > .at-paragraph-translation');
  const translationSources = {};
  for (const row of translationBox?.querySelectorAll('.at-translation-row[data-translated="true"]') || []) {
    if (providerNames.includes(row.dataset.provider) && row.textContent.trim()) translationSources[row.dataset.provider] = row.textContent;
  }
  return {
    sentence: text.trim(), selectedText: token.surface, sentenceOffset,
    sentenceRange: [token.start - sentenceOffset, token.end - sentenceOffset], translationSources
  };
}

function appendTextWithReading(doc, span, token, begin, end, furigana) {
  if (!furigana) { span.textContent = token.surface.slice(begin, end); return; }
  for (const part of readingParts(token.surface, token.reading)) {
    const left = Math.max(begin, part.start), right = Math.min(end, part.end);
    if (left >= right) continue;
    const text = token.surface.slice(left, right);
    // A reading belongs to the whole kanji run; don't invent readings when a
    // word crosses an author-provided element boundary inside that run.
    if (part.reading && left === part.start && right === part.end) {
      const ruby = doc.createElement('ruby'), rt = doc.createElement('rt');
      ruby.append(doc.createTextNode(text)); rt.textContent = part.reading; rt.setAttribute('data-at-generated-reading', ''); ruby.append(rt); span.append(ruby);
    } else span.append(doc.createTextNode(text));
  }
}

export function createWordReader(platform, getSettings, doc = document, { show = () => {}, onEscape = () => {}, onInteract = () => {} } = {}) {
  let generation = 0, destroyed = false, current = null, wordSheet = null;
  const records = [], annotations = [], spans = [];
  const style = doc.createElement('style'); style.setAttribute('data-at-ui', ''); style.textContent = wordCSS;
  try { wordSheet = new doc.defaultView.CSSStyleSheet(); wordSheet.replaceSync(wordCSS); doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, wordSheet]; }
  catch { doc.documentElement.append(style); }
  const popup = createDictionaryPopup(platform, getSettings, doc, { show, onEscape, onInteract,
    onRange(range) { spans.forEach(span => span.classList.toggle('at-word-active', !!range && Number(span.dataset.atWord) >= range[0] && Number(span.dataset.atWord) <= range[1])); }
  });
  function clear() {
    generation++;
    if (getSettings().pluginSwitch === false || getSettings().dictionaryEnabled === false) popup.close();
    else popup.clearSource();
    if (current && !current.hadTokenizedClass) current.paragraph.classList.remove('at-tokenized');
    current = null;
    for (const record of records.splice(0).reverse()) {
      // Restore the exact original text nodes; ancestor elements/listeners and
      // existing ruby annotations are never serialized or recreated.
      if (record.start.parentNode) {
        for (const node of record.generated) if (node.parentNode === record.start.parentNode) node.remove();
        record.start.replaceWith(record.node); record.end.remove();
      }
    }
    for (const annotation of annotations.splice(0)) if (!annotation.hadClass) annotation.node.classList.remove('at-word-source-reading-hidden');
    spans.length = 0;
  }
  async function render(paragraph, group = null) {
    clear(); if (destroyed || !getSettings().dictionaryEnabled || !paragraph?.isConnected) return;
    const run = generation, source = collectWordText(paragraph, group);
    if (!source.text.trim()) return;
    let data;
    try { data = await platform.send({ action: 'tokenize', text: source.text }); }
    catch (error) {
      if (destroyed || run !== generation || !paragraph.isConnected || !getSettings().dictionaryEnabled) return;
      throw error;
    }
    if (destroyed || run !== generation || !paragraph.isConnected || !getSettings().dictionaryEnabled) return;
    if (data?.error) throw new Error(data.error);
    const tokens = data?.tokens;
    if (!Array.isArray(tokens)) throw new Error('分词器未返回有效结果');
    // Stale DOM or malformed offsets must not remove any page text.
    if (source.entries.some(entry => !entry.node.isConnected || entry.node.textContent !== source.text.slice(entry.start, entry.end))) return;
    let previousEnd = 0;
    for (const token of tokens) {
      if (!Number.isInteger(token.start) || !Number.isInteger(token.end) || token.start < previousEnd || token.end <= token.start || source.text.slice(token.start, token.end) !== token.surface) throw new Error('分词结果与原文不一致');
      previousEnd = token.end;
    }
    current = { paragraph, group, tokens, text: source.text, hadTokenizedClass: paragraph.classList.contains('at-tokenized') };
    const settings = getSettings(), applyAppearance = wordAppearance(settings, paragraph);
    let tokenCursor = 0;
    for (const entry of source.entries) {
      while (tokenCursor < tokens.length && tokens[tokenCursor].end <= entry.start) tokenCursor++;
      const overlaps = [];
      for (let index = tokenCursor; index < tokens.length && tokens[index].start < entry.end; index++) overlaps.push({ token: tokens[index], index });
      if (!overlaps.length) continue;
      const replacement = doc.createDocumentFragment(), start = doc.createComment('at-word-start'), end = doc.createComment('at-word-end');
      replacement.append(start); let offset = entry.start;
      for (const { token, index } of overlaps) {
        const left = Math.max(token.start, entry.start), right = Math.min(token.end, entry.end);
        if (left > offset) replacement.append(doc.createTextNode(source.text.slice(offset, left)));
        const span = doc.createElement('span'); span.className = 'at-word'; span.dataset.atWord = String(index); span.dataset.atPos = token.pos || '';
        applyAppearance(span);
        // A single word may cross inline elements. Leave gaps only at its outer edges.
        if (left !== token.start) span.style.setProperty('--at-start-gap', '0px');
        if (right !== token.end) span.style.setProperty('--at-end-gap', '0px');
        // EPUB night themes may force transparent backgrounds with ID-scoped
        // !important rules. Keep the base protected while its variables update.
        span.style.setProperty('background-color', wordBackground, 'important');
        span.title = [token.pos, token.reading, token.base && token.base !== '*' && token.base !== token.surface ? `基本形：${token.base}` : ''].filter(Boolean).join(' · ');
        if (token.pos !== '記号') { span.setAttribute('role', 'button'); span.setAttribute('aria-label', token.surface); span.tabIndex = 0; }
        appendTextWithReading(doc, span, token, left - token.start, right - token.start, settings.dictionaryFurigana && !entry.ruby);
        replacement.append(span); spans.push(span); offset = right;
      }
      if (offset < entry.end) replacement.append(doc.createTextNode(source.text.slice(offset, entry.end)));
      const generated = [...replacement.childNodes].slice(1);
      replacement.append(end); records.push({ node: entry.node, start, end, generated }); entry.node.replaceWith(replacement);
    }
    if (!settings.dictionaryFurigana) {
      const originalRuby = new Set(source.entries.map(entry => entry.ruby).filter(Boolean));
      for (const ruby of originalRuby) for (const node of ruby.querySelectorAll('rt,rp')) { annotations.push({ node, hadClass: node.classList.contains('at-word-source-reading-hidden') }); node.classList.add('at-word-source-reading-hidden'); }
    }
    if (spans.length) paragraph.classList.add('at-tokenized');
  }
  function handleClick(event) {
    const span = event.target?.closest?.('.at-word');
    if (!span || !spans.includes(span) || !current || !getSettings().dictionaryEnabled) return false;
    onInteract();
    const index = Number(span.dataset.atWord), token = current.tokens[index];
    if (token?.pos !== '記号') {
      popup.open(current.tokens, index, current.text, span, { x: event.clientX, y: event.clientY }, {
        word: token.surface, reading: token.reading === '*' ? '' : hiragana(token.reading),
        ...wordExample(current, token), sourceURL: doc.location.href, sourceTitle: doc.title
      });
    }
    return true;
  }
  const keydown = event => {
    if (!['Enter', ' '].includes(event.key) || !spans.includes(event.target) || event.isComposing || event.defaultPrevented) return;
    // A focused word must not swallow a configured reading shortcut such as Space.
    if (shortcutAction(event, getSettings())) return;
    if (handleClick(event)) { event.preventDefault(); event.stopPropagation(); }
  };
  doc.addEventListener('keydown', keydown, true);
  return {
    render, clear, handleClick, stopVoice: popup.stopVoice,
    refresh() {
      if (current) spans.forEach(wordAppearance(getSettings(), current.paragraph));
      popup.refresh();
    },
    destroy() {
      if (destroyed) return; clear(); destroyed = true; popup.destroy(); style.remove(); doc.removeEventListener('keydown', keydown, true);
      if (wordSheet) doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter(sheet => sheet !== wordSheet);
    }
  };
}
