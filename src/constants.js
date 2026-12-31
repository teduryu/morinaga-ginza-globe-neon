/**
 * Historical & geometric constants for the Ginza Morinaga Globe Neon
 * (1953 Original by Misao Yokoyama & 1960s-1983 Remodeled Version by Nitto Kokoku Kogyo)
 * and the 8-story Ginza Fujikoshi Building (Ginza 5-5-4, Tokyo).
 */

export const SPHERE_R = 5.455; // 直径36尺 = 10.91 m
export const SPHERE_CY = 9.15; // 塔高49尺 = 14.85 m 準拠
export const BAND_R = 6.85;    // 1953年初代 実物写真実測 BAND_D / SPHERE_D = 1.256
export const LETTER_H = 2.75;
export const N_MERIDIANS = 36;
export const LAT_DEGS = [
  -80, -70, -60, -50, -40, -30, -20, -10, 0,
  10, 20, 30, 40, 50, 60, 70, 80,
];

// 1960s-1983 Remodeled Version (日東広告工業改修版) constants
export const N_STRIPES_1960S = 24;   // 全周24条（半周12本視認・15°ピッチ）山形スイカ縦じま
export const BAND_R_1960S = 6.36;    // 赤道白ネオン帯 実測比 BAND_D / SPHERE_D ≈ 1.14
export const BAND_H_1960S = 2.38;    // 赤道白ネオン帯 高さ
export const LETTER_H_1960S = 1.72;  // 赤道白帯上の赤色立体文字高さ

// 7 Authentic 1953 Neon Colors (濃赤, 赤, 青, 濃青, 白, 黄, 緑) + 1960s archival colors
export const NEON_PALETTE = {
  deepRed:    0xff0e06,
  crimson:    0xff0408,
  rosePink:   0xff2b55,
  red:        0xff200c,
  blue:       0x33b8ff,
  deepBlue:   0x1d52ff,
  white:      0xfff8e8,
  coolWhite:  0xf2fbff,
  mintWhite:  0xd4fff0,
  warmGold:   0xffd268,
  emerald:    0x1ce880,
  yellow:     0xffdc2e,
  warmCrown:  0xffe694,
  green:      0x24ff66,
};

export const CAMERA_PRESETS = {
  bldg:     { theta: 0.72,  phi: 1.54, radius: 56.0, target: [0.4,  -3.2,  0.0]  },
  ginza:    { theta: 0.42,  phi: 1.66, radius: 29.5, target: [1.2,  10.1,  0.0]  },
  front:    { theta: 0.0,   phi: 1.50, radius: 30.5, target: [1.2,   9.7,  0.0]  },
  caramel:  { theta: 0.05,  phi: 1.55, radius: 10.2, target: [0.4,  10.2,  6.2]  },
  choco:    { theta: 3.14,  phi: 1.55, radius: 10.5, target: [0.0,  10.2, -6.2]  },
  truss:    { theta: 0.58,  phi: 1.38, radius: 8.6,  target: [1.8,   2.3,  1.8]  },
  spire:    { theta: 0.45,  phi: 1.24, radius: 8.2,  target: [0.0,  17.5,  0.0]  },
  slipring: { theta: 0.65,  phi: 1.38, radius: 3.4,  target: [0.0,  10.0,  0.0]  },
  macro:    { theta: 0.16,  phi: 1.48, radius: 2.35, target: [0.65, 10.35, 6.72] },
  maint:    { theta: -0.92, phi: 1.32, radius: 9.2,  target: [0.5,   4.6,  0.2]  },
  gear:     { theta: 0.72,  phi: 1.28, radius: 4.1,  target: [1.15,  9.65, 0.0]  },
};
