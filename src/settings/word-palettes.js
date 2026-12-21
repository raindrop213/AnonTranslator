export const posGroups = [
  { key: 'posNounColor', label: '名词', pos: ['名詞', '代名詞'] },
  { key: 'posVerbColor', label: '动词', pos: ['動詞'] },
  { key: 'posAdjectiveColor', label: '形容词', pos: ['形容詞', '形容動詞'] },
  { key: 'posAdverbColor', label: '副词 / 连体词', pos: ['副詞', '連体詞'] },
  { key: 'posParticleColor', label: '助词', pos: ['助詞'] },
  { key: 'posAuxiliaryColor', label: '助动词', pos: ['助動詞'] },
  { key: 'posOtherColor', label: '其他', pos: [] }
];

export const nightKey = key => 'night' + key[0].toUpperCase() + key.slice(1);

// Day and night rows follow posGroups. IDs stay stable when the menu is reordered.
function palette(id, name, day, night) {
  const light = day.split(' '), dark = night.split(' ');
  const colors = Object.fromEntries(posGroups.flatMap(({ key }, i) => [
    [key, '#' + light[i]], [nightKey(key), '#' + dark[i]]
  ]));
  return { id, name, colors };
}

// Keep the original values for identifying unedited colors in older installs.
const amberNight = '825917 64354f 7a3a1f 742925 606237 634536 665333';
export const originalPalette = palette('amber', '琥珀蔷薇',
  'e0aa52 b9799c d5815d cd6a65 b4b67c b88f7a bba277', amberNight);

export const wordPalettes = [
  // Original day colors at 75% over white, baked into the 100% day preset.
  palette(originalPalette.id, originalPalette.name,
    'e8bf7d cb9bb5 e0a186 da8f8c c7c89d caab9b ccb999', amberNight),
  palette('chestnut', '栗茶秋叶',
    'f0d8ac eeb6a4 c1d7cc d4cbac efe6d2 e6d3c9 dfded0',
    '684c23 793c32 2c554b 53562a 40382c 513630 3a3b32'),
  palette('olive', '橄榄红茶',
    'd2e5c5 f2d9a4 e8a5a2 d5d88a fff5da ebd2bf e1e4d1',
    '3c5630 72512a 79262b 565a09 3c3728 50352f 333b2a'),
  palette('almond', '杏仁奶霜',
    'f7dfc6 f1c6ae eecfc1 f6d7ab faf0e5 f3e2d6 efe6de',
    '5c412a 65392b 553b32 604826 3e342d 49382e 403833'),
  palette('rose', '烟灰玫瑰',
    'ffdbda c4d1d2 e59caa d5c5c8 f4eced ebd0d6 e2e5e6',
    '683744 354e54 803247 604d53 3b3034 51333e 303839'),
  palette('sprout', '林间新芽',
    'add6b5 ccdf91 a2bb89 e0e995 e6f4e9 cde8d4 e2e9ce',
    '285739 515e23 354f26 646027 233928 324b39 373e29'),
  palette('lake', '湖畔初夏',
    'c5dfb7 9bcac0 f6dbb4 dfe292 e8eed7 d2e2d9 ece4d2',
    '405d34 205858 735737 5d6027 333c2c 304541 413d32'),
  palette('glacier', '冰川奶霜',
    'a8d0ef fff2c4 99c3e4 c1e4f3 e3f1fb e7e7dc d4e8ef',
    '285478 625630 28426a 245766 233646 403e33 2a4149'),
  palette('lilac', '雾紫丁香',
    'ded1f7 c3cdf6 ebcfea c9b8eb f1edfa e3e5f5 e8e3ed',
    '514070 354776 673f62 50347a 332d43 34374e 3b3543'),
  palette('sage', '鼠尾草雾',
    'd6e6d6 bed9d1 e1e8cc c7dbbe eaf0e7 dce9e5 e4e9e4',
    '354e3e 254e49 485337 3a5036 29392f 30423e 343c36'),
  palette('ink', '雨后水墨',
    'd9e3ed c2d9d3 dcd1d4 d6d3e1 eeece6 e1dfdc e0e4e3',
    '33455a 284c48 553942 433e52 27282a 383537 363b40')
];

export const defaultPalette = wordPalettes.find(item => item.id === 'chestnut');
export const paletteFor = id => wordPalettes.find(item => item.id === id) ?? defaultPalette;
