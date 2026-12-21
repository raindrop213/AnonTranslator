import test from 'node:test';
import assert from 'node:assert/strict';
import { createSettingsStore, defaults, normalizeSettings, retiredSettingKeys } from '../src/settings/settings.js';
import { defaultPalette, originalPalette, wordPalettes } from '../src/settings/word-palettes.js';
import { migratePanelPreferences } from '../src/settings/material.js';
import { createSiteUI } from '../src/platform/site-ui.js';

const settle = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
};

function memory(initial = {}) {
  const saved = { ...initial }, listeners = new Set();
  const emit = patch => { for (const listener of listeners) listener(patch); };
  const storage = { saved, listeners, error: null, acknowledge: null };
  storage.platform = {
    async getSettings() { return { ...saved }; },
    async setSettings(patch) {
      if (storage.error) throw storage.error;
      Object.assign(saved, patch); emit(patch);
      await storage.acknowledge?.(patch);
    },
    async removeSettings(keys) {
      if (storage.error) throw storage.error;
      for (const key of keys) delete saved[key];
      emit(Object.fromEntries(keys.map(key => [key, undefined])));
    },
    watchSettings(listener) { listeners.add(listener); return () => listeners.delete(listener); }
  };
  return storage;
}

function widget() {
  return {
    opened: 0, dismissed: 0, destroyed: 0,
    open() { this.opened++; },
    dismiss() { this.dismissed++; },
    destroy() { this.destroyed++; }
  };
}

async function visit(t, storage, siteURL = 'https://novel.example/chapter/1', factory) {
  const store = createSettingsStore(storage.platform, { siteURL }), widgets = [];
  await store.init();
  const ui = createSiteUI(store, async () => {
    const item = factory ? await factory() : widget();
    widgets.push(item);
    return item;
  });
  const destroy = () => { ui.destroy(); store.destroy(); };
  t.after(destroy);
  await ui.ready;
  return { store, ui, widgets, destroy };
}

test('word palette selection and reset apply both themes while preserving unrelated preferences', async t => {
  const storage = memory({ posGlass: false, posOpacity: 0, nightPosOpacity: 35, posRadius: 0,
    posUnderline: true, posUnderlineByPos: true, posUniformColor: true, sentenceColor: '#abcdef' });
  const { store } = await visit(t, storage);
  assert.equal(defaultPalette.name, '栗茶秋叶');
  assert.equal(store.values.posPalette, defaultPalette.id);
  assert.equal(store.values.posNounColor, '#f0d8ac');
  const other = await visit(t, storage);
  assert.equal(new Set(wordPalettes.map(item => item.id)).size, 11);
  for (const { id, colors } of wordPalettes) {
    await store.set('posPalette', id);
    assert.equal(other.store.values.posUniformColor, false);
    assert.equal(Object.keys(colors).length, 14);
    for (const [key, value] of Object.entries(colors)) {
      assert.match(value, /^#[a-f0-9]{6}$/);
      assert.equal(other.store.values[key], value);
    }
  }
  await store.set('posNounColor', '#123456');
  await store.set('nightPosVerbColor', '#345678');
  const fresh = await visit(t, storage);
  assert.equal(fresh.store.values.posNounColor, '#123456');
  await fresh.store.set('posPalette', fresh.store.values.posPalette);
  const expected = wordPalettes.at(-1).colors;
  assert.equal(store.values.posNounColor, expected.posNounColor);
  assert.equal(store.values.nightPosVerbColor, expected.nightPosVerbColor);
  assert.equal(store.values.sentenceColor, '#abcdef');
  assert.equal(store.values.posOpacity, 0);
  assert.equal(store.values.nightPosOpacity, 35);
  assert.equal(store.values.posGlass, false);
  assert.equal(store.values.posRadius, 0);
  assert.equal(store.values.posUnderlineByPos, true);
  await assert.rejects(store.set('posPalette', 'invalid'));
  await assert.rejects(store.set('posRadius', 51));
});

test('amber at full day opacity matches the old 75% blend and keeps custom colors on upgrade', async t => {
  const amber = wordPalettes.find(item => item.id === 'amber');
  const storage = memory({ ...originalPalette.colors, posPalette: 'amber', posVerbColor: '#abcdef', nightPosNounColor: '#123456' });
  const { store } = await visit(t, storage);
  assert.equal(store.values.posOpacity, 100);
  assert.equal(store.values.nightPosOpacity, 75);
  assert.equal(storage.saved.posNounColor, '#e8bf7d');
  assert.equal(store.values.posVerbColor, '#abcdef');
  assert.equal(store.values.nightPosNounColor, '#123456');
  await store.set('posPalette', 'amber');
  for (const [key, value] of Object.entries(originalPalette.colors)) {
    const expected = key.startsWith('night') ? value : value.replace(/[0-9a-f]{2}/g, hex =>
      Math.round(parseInt(hex, 16) * 0.75 + 255 * 0.25).toString(16));
    assert.equal(amber.colors[key], expected);
    assert.equal(store.values[key], expected);
  }
});

test('legacy default colors upgrade to chestnut and partial customizations retain their original base', async t => {
  const { store } = await visit(t, memory(originalPalette.colors));
  assert.equal(store.values.posPalette, defaultPalette.id);
  assert.equal(store.values.nightPosVerbColor, defaultPalette.colors.nightPosVerbColor);
  const legacy = memory({ posNounColor: '#abcd12' });
  await visit(t, legacy);
  const { store: upgraded } = await visit(t, legacy);
  assert.equal(upgraded.values.posNounColor, '#abcd12');
  assert.equal(upgraded.values.nightPosVerbColor, '#64354f');
  assert.equal(upgraded.values.posPalette, originalPalette.id);
  const fresh = memory();
  const page = await visit(t, fresh);
  await page.store.set('posVerbColor', '#fefefe');
  const reload = await visit(t, fresh);
  assert.equal(reload.store.values.posPalette, defaultPalette.id);
  assert.equal(reload.store.values.posVerbColor, '#fefefe');
});

test('fresh installs and legacy global switches leave websites off without creating floating UI', async t => {
  for (const initial of [{}, { pluginSwitch: true }]) {
    const storage = memory(initial), page = await visit(t, storage);
    await storage.platform.setSettings({ pluginSwitch: true });
    await settle();
    assert.equal(page.store.values.pluginSwitch, false);
    assert.equal(page.widgets.length, 0);
    assert.equal(Object.hasOwn(storage.saved, 'at-site:novel.example'), false);
  }
});

test('voice selection persists independently of both reading triggers across reloads and tabs', async t => {
  const storage = memory(), page = await visit(t, storage);
  const choices = store => ['useWindowsTTS', 'useHuoshTTS', 'useVITS'].filter(key => store.values[key]);
  const triggers = store => [store.values.readOnSelect, store.values.readOnWord];
  assert.deepEqual(choices(page.store), []);
  assert.deepEqual(triggers(page.store), [false, false]);
  await page.store.set('useHuoshTTS', true);
  const other = await visit(t, storage);
  assert.deepEqual(choices(other.store), ['useHuoshTTS']);
  assert.deepEqual(triggers(other.store), [false, false]);
  await page.store.set('readOnWord', true);
  await page.store.set('useVITS', true);
  assert.deepEqual(choices(other.store), ['useVITS']);
  assert.deepEqual(triggers(other.store), [false, true]);
  await other.store.set('readOnSelect', true);
  assert.deepEqual(triggers(page.store), [true, true]);
  await page.store.set('readOnWord', false);
  assert.deepEqual(triggers(other.store), [true, false]);
  await page.store.set('readOnSelect', false);
  const fresh = await visit(t, storage);
  assert.deepEqual(choices(fresh.store), ['useVITS']);
  assert.deepEqual(triggers(fresh.store), [false, false]);
  await fresh.store.set('readOnWord', true);
  await fresh.store.set('useVITS', false);
  assert.deepEqual(choices(page.store), []);
  assert.deepEqual(triggers(page.store), [false, true]);
  const muted = await visit(t, storage);
  assert.deepEqual(choices(muted.store), []);
  assert.deepEqual(triggers(muted.store), [false, true]);
});

test('existing speech choices retain their click behavior without opting in to word playback', async t => {
  for (const key of ['useWindowsTTS', 'useHuoshTTS', 'useVITS']) {
    const storage = memory({ [key]: true });
    const { store } = await visit(t, storage);
    assert.equal(store.values[key], true);
    assert.equal(store.values.readOnSelect, true);
    assert.equal(store.values.readOnWord, false);
    await store.set('readOnSelect', false);
    const reload = await visit(t, storage);
    assert.equal(reload.store.values.readOnSelect, false);
    assert.equal(reload.store.values[key], true);
  }
  const muted = normalizeSettings({ useWindowsTTS: false, useVITS: false, useHuoshTTS: false });
  assert.equal(muted.readOnSelect, false);
  assert.equal(muted.readOnWord, false);
  assert.equal(muted.useWindowsTTS, false);
});

test('upgrading removes retired preferences after preserving current choices and panel appearance', async t => {
  assert.deepEqual(normalizeSettings({ ankiTranslationService: 'youdao' }).ankiTranslationServices, ['youdao']);
  assert.deepEqual(normalizeSettings({ ankiTranslationService: 'none' }).ankiTranslationServices, []);
  const storage = memory({
    pluginSwitch: true, 'at-site:novel.example': true,
    ankiWordAudio: true, ankiSentenceAudio: true, useVITS: true,
    ankiSentenceAudioService: 'none', ankiTranslationService: 'google', ankiTranslationServices: [],
    posOpacity: 0, ankiFront: '<main>{{Word}} · custom</main>', aiAPIKey: 'test-only-key',
    'at-widget-position': { glass: {} }, 'at-tokenizer-meta': { installed: true }
  });
  const page = await visit(t, storage);
  assert.equal(page.store.values.ankiWordAudioService, 'vits');
  assert.equal(page.store.values.ankiSentenceAudioService, 'none');
  assert.deepEqual(page.store.values.ankiTranslationServices, []);
  assert.equal(storage.saved.nightPosOpacity, 0);
  for (const key of retiredSettingKeys) {
    assert.equal(Object.hasOwn(defaults, key), false);
    assert.equal(Object.hasOwn(page.store.values, key), false);
    assert.equal(Object.hasOwn(storage.saved, key), false);
  }
  assert.equal(Object.hasOwn(storage.saved, 'pluginSwitch'), false);
  assert.equal(storage.saved['at-site:novel.example'], true);
  assert.equal(storage.saved.ankiFront, '<main>{{Word}} · custom</main>');
  assert.equal(storage.saved.aiAPIKey, 'test-only-key');
  assert.deepEqual(storage.saved['at-tokenizer-meta'], { installed: true });
  const raw = new Map([
    ['anon-glass-material-v3', JSON.stringify({ transparency: 41, blur: 7 })],
    ['anon-glass-background-options-v1', JSON.stringify({ fit: 'contain' })],
    ['anon-glass-floating-widget-v1', 'keep-position']
  ]);
  const widgetStorage = { getItem: key => raw.get(key) ?? null, removeItem: key => raw.delete(key) };
  await migratePanelPreferences(page.store, widgetStorage);
  assert.deepEqual([storage.saved.panelTransparency, storage.saved.panelBlur, storage.saved.panelBackgroundFit], [41, 7, 'contain']);
  assert.deepEqual([...raw], [['anon-glass-floating-widget-v1', 'keep-position']]);
  await page.store.set('panelTransparency', 23);
  await migratePanelPreferences(page.store, widgetStorage);
  assert.equal(storage.saved.panelTransparency, 23, 'Removed records must not reapply stale values');
  raw.set('anon-glass-material-v3', JSON.stringify({ transparency: 52 }));
  storage.error = new Error('save failed');
  await assert.rejects(migratePanelPreferences(page.store, widgetStorage), /save failed/);
  assert(raw.has('anon-glass-material-v3'), 'Failed upgrades must retain the original record for retry');
  storage.error = null;
  const failed = memory({ ankiWordAudio: true, useVITS: true });
  failed.error = new Error('upgrade failed');
  const failedStore = createSettingsStore(failed.platform, { siteURL: 'https://novel.example' });
  t.after(() => failedStore.destroy());
  await assert.rejects(failedStore.init(), /upgrade failed/);
  assert.equal(failed.saved.ankiWordAudio, true, 'Retired keys must survive an unsuccessful migration');
});

test('explicit opening remembers this hostname, restores it on later visits and leaves other sites off', async t => {
  const storage = memory(), page = await visit(t, storage);
  await page.ui.open();
  assert.equal(storage.saved['at-site:novel.example'], true);
  assert.equal(page.widgets[0].opened, 1);
  assert.equal(Object.hasOwn(storage.saved, 'pluginSwitch'), false);

  const revisit = await visit(t, storage, 'http://novel.example:8080/chapter/2');
  const other = await visit(t, storage, 'https://other.example');
  assert.equal(revisit.store.values.pluginSwitch, true);
  assert.equal(revisit.widgets.length, 1);
  assert.equal(revisit.widgets[0].opened, 0);
  assert.equal(other.store.values.pluginSwitch, false);
  assert.equal(other.widgets.length, 0);
});

test('closing removes the website record and floating UI, and refresh remains off until another explicit open', async t => {
  const storage = memory(), page = await visit(t, storage);
  await page.ui.open();
  await page.store.set('pluginSwitch', false);
  await settle();
  assert.equal(Object.hasOwn(storage.saved, 'at-site:novel.example'), false);
  assert.equal(page.widgets[0].dismissed, 1);
  assert.equal(page.widgets[0].destroyed, 1);
  page.destroy();

  const refresh = await visit(t, storage);
  assert.equal(refresh.store.values.pluginSwitch, false);
  assert.equal(refresh.widgets.length, 0);
  await refresh.ui.open();
  assert.equal(refresh.widgets[0].opened, 1);
  assert.equal(storage.saved['at-site:novel.example'], true);
});

test('reset restores preferences without closing the current settings panel or enabling a closed site', async t => {
  const storage = memory(), page = await visit(t, storage);
  await page.ui.open();
  for (const [key, value] of Object.entries({ panelBlur: 13, panelTransparency: 25, google: true, useVITS: true, readOnSelect: true, readOnWord: true,
    ai: true, aiAPIKey: 'test-only-key', aiPrompt: 'Translate {{text}}', aiStream: true,
    ankiEnabled: true, ankiFront: '<b>{{Word}}</b>', ankiTranslationServices: [],
    sentenceColor: '#123456', posGlass: false, posOpacity: 0, nightPosOpacity: 0,
    posUniformColor: true, posUniformColorValue: '#123456', nightPosUniformColorValue: '#456789',
    dictionaryPopupBackground: 'data:image/png;base64,YQ==', dictionaryPopupBackgroundFit: 'contain', dictionaryPopupGlass: false,
    dictionaryPopupTransparency: 100, dictionaryPopupBlur: 0, shortcutStop: 'Ctrl+KeyK', translationOrder: ['ai', 'google', 'youdao'] })) {
    await page.store.set(key, value);
  }
  await page.store.reset();
  await settle();
  assert.equal(page.store.values.panelBlur, defaults.panelBlur);
  assert.equal(page.store.values.google, false);
  const expected = normalizeSettings(defaults);
  for (const key of Object.keys(defaults)) if (key !== 'pluginSwitch') {
    assert.deepEqual(storage.saved[key], defaults[key], `saved ${key}`);
    assert.deepEqual(page.store.values[key], expected[key], `active ${key}`);
  }
  assert.equal(storage.saved['at-site:novel.example'], true);
  assert.equal(page.store.values.pluginSwitch, true);
  assert.equal(page.widgets[0].opened, 1);
  assert.equal(page.widgets[0].dismissed, 0);
  assert.equal(page.widgets[0].destroyed, 0);

  const closed = await visit(t, storage, 'https://closed.example');
  await closed.store.reset();
  assert.equal(closed.store.values.pluginSwitch, false);
  assert.equal(closed.widgets.length, 0);
});

test('same-site tabs synchronize opening and closing while another remembered website stays enabled', async t => {
  const storage = memory({ 'at-site:other.example': true });
  const first = await visit(t, storage), second = await visit(t, storage);
  const other = await visit(t, storage, 'https://other.example');
  await first.ui.open();
  await settle();
  assert.equal(second.store.values.pluginSwitch, true);
  assert.equal(second.widgets.length, 1);
  assert.equal(second.widgets[0].opened, 0);

  await second.store.set('pluginSwitch', false);
  await settle();
  for (const page of [first, second]) {
    assert.equal(page.store.values.pluginSwitch, false);
    assert.equal(page.widgets[0].destroyed, 1);
  }
  assert.equal(other.store.values.pluginSwitch, true);
  assert.equal(other.widgets[0].destroyed, 0);
  assert.equal(storage.saved['at-site:other.example'], true);
});

test('closing during mounting survives late storage acknowledgements and a fast reopen never reveals the old panel', async t => {
  const storage = memory(), acknowledgement = deferred(), oldMount = deferred(), newMount = deferred();
  let firstWrite = true, mounts = 0;
  storage.acknowledge = () => {
    if (firstWrite) { firstWrite = false; return acknowledgement.promise; }
  };
  const page = await visit(t, storage, undefined, () => ++mounts === 1 ? oldMount.promise : newMount.promise);
  const otherTab = await visit(t, storage);
  const firstOpen = page.ui.open();
  await settle();
  await otherTab.store.set('pluginSwitch', false);
  acknowledgement.resolve();
  await firstOpen;
  assert.equal(page.store.values.pluginSwitch, false);
  assert.equal(Object.hasOwn(storage.saved, 'at-site:novel.example'), false);

  const secondOpen = page.ui.open();
  await settle();
  const fresh = widget(), old = widget();
  newMount.resolve(fresh);
  await secondOpen;
  oldMount.resolve(old);
  await settle();
  assert.equal(mounts, 2);
  assert.equal(fresh.opened, 1);
  assert.equal(fresh.destroyed, 0);
  assert.equal(old.opened, 0);
  assert.equal(old.destroyed, 1);
  assert.equal(storage.saved['at-site:novel.example'], true);
});

test('failed saves leave the visible state truthful, allow retry and dispose listeners and widgets cleanly', async t => {
  const storage = memory(), page = await visit(t, storage);
  storage.error = new Error('storage unavailable');
  await assert.rejects(page.ui.open(), /storage unavailable/);
  assert.equal(page.store.values.pluginSwitch, false);
  assert.equal(page.widgets.length, 0);
  assert.deepEqual(storage.saved, {});

  storage.error = null;
  await page.ui.open();
  storage.error = new Error('storage unavailable');
  await assert.rejects(page.store.set('pluginSwitch', false), /storage unavailable/);
  assert.equal(page.store.values.pluginSwitch, true);
  assert.equal(storage.saved['at-site:novel.example'], true);
  assert.equal(page.widgets[0].destroyed, 0);
  storage.error = null;
  await page.store.set('pluginSwitch', false);
  await settle();
  page.destroy(); page.destroy();
  assert.equal(page.widgets[0].destroyed, 1);
  assert.equal(storage.listeners.size, 0);
  await storage.platform.setSettings({ 'at-site:novel.example': true });
  await settle();
  assert.equal(page.widgets.length, 1);
});
