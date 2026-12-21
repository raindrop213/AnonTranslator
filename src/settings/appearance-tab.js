import { wordAppearance, wordCSS } from '../reader/word-appearance.js';
import { nightKey, posGroups, wordPalettes } from './word-palettes.js';

const sample = [['青い', '形容詞'], ['鳥', '名詞'], ['が', '助詞'], ['そっと', '副詞'], ['飛ん', '動詞'], ['だ', '助動詞'], ['。', '記号']];

function swatches(colors, night) {
  const width = 100 / posGroups.length;
  const stops = posGroups.map(({ key }, i) =>
    colors[night ? nightKey(key) : key] + ' ' + (i * width) + '% ' + ((i + 1) * width) + '%');
  return 'linear-gradient(90deg,' + stops.join(',') + ')';
}

function wordSwitch(key, label, description = label) {
  return `<div class="word-switch" title="${description}">
    <label for="pref-${key}">${label}</label>
    <label class="switch"><input id="pref-${key}" data-pref="${key}" type="checkbox" role="switch" aria-label="${description}"><span class="switch-track" aria-hidden="true"></span></label>
  </div>`;
}

function wordRange(key, label, max) {
  return `<div class="range-setting">
    <div class="range-setting-label"><label for="pref-${key}">${label}</label><output for="pref-${key}" data-output="${key}" data-suffix="%"></output></div>
    <input id="pref-${key}" type="range" min="0" max="${max}" step="1" data-pref="${key}">
  </div>`;
}

export function createAppearanceTabs(ctx) {
  const e = ctx.escape;
  const colorGroups = [
    ['sentenceColor', '例句底色'], ['googleColor', 'Google 译文'], ['youdaoColor', '有道译文'], ['aiColor', 'AI 译文']
  ];
  const posRows = posGroups.map(({ key, label }) => [key, label]);
  const paletteOptions = wordPalettes.map(({ id, name, colors }) =>
    `<option value="${id}" data-swatches="${swatches(colors, false)}" data-night-swatches="${swatches(colors, true)}">${e(name)}</option>`
  ).join('');
  const colorRow = ([key, label], showModes = false) => `<div class="color-setting-row">
    <label for="pref-${key}">${e(label)}</label>
    <div class="color-pair">
      ${showModes ? '<span>日间</span>' : ''}<input type="color" id="pref-${key}" data-pref="${key}" aria-label="${e(label)} · 日间" title="${e(label)} · 日间">
      ${showModes ? '<span>夜间</span>' : ''}<input type="color" id="pref-${nightKey(key)}" data-pref="${nightKey(key)}" aria-label="${e(label)} · 夜间" title="${e(label)} · 夜间">
    </div>
  </div>`;
  const heading = (title, note = '') => `<div class="group-heading"><h3>${title}</h3>${note ? `<p>${note}</p>` : ''}</div>`;
  return [{
    id: 'appearance', name: '外观', subtitle: '调整面板与配色，让阅读更舒适。', icon: 'sun',
    css: wordCSS,
    html: `
      ${heading('查词窗')}
      <div class="settings-group glass" data-popup-appearance><div class="setting-row"><div class="setting-copy"><label for="pref-dictionaryPopupGlass">玻璃效果</label><p>叠加高光与背景模糊</p></div><label class="switch"><input id="pref-dictionaryPopupGlass" data-pref="dictionaryPopupGlass" type="checkbox" role="switch" aria-label="查词窗玻璃效果"><span class="switch-track" aria-hidden="true"></span></label></div><div class="range-setting"><div class="range-setting-label"><label for="pref-dictionaryPopupTransparency">背景透明度</label><output data-output="dictionaryPopupTransparency" data-suffix="%"></output></div><input id="pref-dictionaryPopupTransparency" type="range" min="0" max="100" step="1" data-pref="dictionaryPopupTransparency" aria-label="查词窗背景透明度"></div><div class="range-setting"><div class="range-setting-label"><label for="pref-dictionaryPopupBlur">玻璃模糊</label><output data-output="dictionaryPopupBlur" data-suffix=" px"></output></div><input id="pref-dictionaryPopupBlur" type="range" min="0" max="20" step="1" data-pref="dictionaryPopupBlur" aria-label="查词窗玻璃模糊"></div></div>
      ${heading('阅读与译文', '☀ 日间　 /　☾ 夜间')}
      <div class="settings-group glass color-settings">${colorGroups.map(row => colorRow(row)).join('')}</div>
      ${heading('分词样式')}
      <div class="inline-actions palette-actions">
        <div class="select-wrap"><select id="pref-posPalette" data-pref="posPalette" aria-label="配色方案">${paletteOptions}</select></div>
        <button type="button" class="pill-button" data-restore-colors title="重置当前方案的日间和夜间分词颜色">重置</button>
      </div>
      <div class="settings-group glass word-preview-settings">
        <div class="word-preview" lang="ja">${sample.map(([text, pos]) => `<span class="at-word" data-at-word data-at-pos="${pos}">${text}</span>`).join('')}</div>
        ${wordRange('posOpacity', '底色不透明度', 100)}
        ${wordRange('posRadius', '分词圆角', 50)}
      </div>
      <div class="settings-group glass word-effects">
        <div class="word-switches">
          ${wordSwitch('posGlass', '玻璃效果', '分词玻璃效果')}
          ${wordSwitch('posUniformColor', '统一底色', '分词统一底色')}
          ${wordSwitch('posUnderline', '分词下划线')}
          ${wordSwitch('posUnderlineByPos', '彩色下划线', '下划线跟随词性颜色')}
        </div>
        <div class="uniform-color" hidden>${colorRow(['posUniformColorValue', '统一颜色'], true)}</div>
      </div>
      <details class="settings-group glass word-colors">
        <summary>自定义词性颜色<svg viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4"/></svg><span class="color-pair"><span>日间</span><span>夜间</span></span></summary>
        ${posRows.map(row => colorRow(row)).join('')}
      </details>`,
    init(root) {
      const colors = root.querySelector('.word-colors');
      colors.addEventListener('toggle', () => {
        if (colors.open) colors.scrollIntoView({ block: 'nearest' });
      });
      root.querySelector('[data-restore-colors]').addEventListener('click', () => {
        ctx.set('posPalette', ctx.get('posPalette'), '已重置当前方案的分词颜色');
      });
    },
    refresh(root) {
      const opacityKey = ctx.get('nightMode') ? 'nightPosOpacity' : 'posOpacity';
      const opacity = root.querySelector('#pref-posOpacity');
      opacity.dataset.pref = opacityKey;
      opacity.value = String(ctx.get(opacityKey));
      const output = opacity.previousElementSibling.querySelector('output');
      output.dataset.output = opacityKey;
      output.textContent = ctx.get(opacityKey) + '%';
      root.querySelector('label[for="pref-posOpacity"]').textContent = '底色不透明度 · ' + (ctx.get('nightMode') ? '夜间' : '日间');
      root.querySelector('[data-pref="dictionaryPopupBlur"]').disabled = !ctx.get('dictionaryPopupGlass');
      root.querySelector('[data-pref="dictionaryPopupTransparency"]').disabled = !ctx.get('dictionaryPopupGlass') && !ctx.get('dictionaryPopupBackground');
      const underline = ctx.get('posUnderline');
      root.querySelector('#pref-posUnderlineByPos').disabled = !underline;
      const usePosColors = !ctx.get('posUniformColor') || (underline && ctx.get('posUnderlineByPos'));
      root.querySelector('.uniform-color').hidden = !ctx.get('posUniformColor');
      root.querySelector('.word-colors').hidden = !usePosColors;
      for (const [key] of posRows) for (const name of [key, nightKey(key)]) root.querySelector(`[data-pref="${name}"]`).disabled = !usePosColors;
      for (const name of ['posUniformColorValue', 'nightPosUniformColorValue']) root.querySelector(`[data-pref="${name}"]`).disabled = !ctx.get('posUniformColor');
      const preview = root.querySelector('.word-preview');
      preview.style.setProperty('--at-word-opacity', ctx.get(opacityKey) + '%');
      preview.querySelectorAll('.at-word').forEach(wordAppearance(ctx.values, preview));
    }
  }];
}
