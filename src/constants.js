/**
 * Historical & geometric constants for the Ginza Morinaga Globe Neon
 * (1953 Original by Misao Yokoyama & 1960s-1983 Remodeled Version by Nitto Kokoku Kogyo)
 * and the Ginza Fujikoshi Building (1953 original 8-story / 1960-61 rebuilt 9-story SRC, Ginza 5-5-4, Tokyo).
 */

// ADR-001 (ACCEPTED): 1954 IEEJ primary paper (坂上達夫 p.993) + Apr 20, 1953 archival photo
export const SPHERE_R = 6.06;  // 直径40尺 = 12.12 m (ADR-001)
export const SPHERE_CY = 9.75; // 球体中心高（下部トラス架台クレードル整合）
// ADR-004: 1953年の写真からの実測（森永デジタルミュージアム、サン写真新聞 1953-04-20、建築写真文庫75）
export const BAND_R = 8.05;    // 文字の前面の半径。球の半径の約1.33倍（写真から測定）
export const LETTER_H = 2.95;  // 赤道文字の基準高さ。「キ」が約3.07 m = 球の半径の約0.5倍（写真から測定）
export const N_MERIDIANS = 36; // 経線36本（10°ピッチ）
export const LAT_DEGS = [
  -80, -70, -60, -50, -40, -30, -20, -10, 0,
  10, 20, 30, 40, 50, 60, 70, 80,
]; // 緯線17段（10°ピッチ）

// 1960s-1983 Remodeled Version (日東広告工業改修版) constants
export const N_STRIPES_1960S = 24;   // 全周24条（半周12本視認・15°ピッチ）山形スイカ縦じま
// ADR-005: 1967〜71年ごろの写真からの実測（1971年の夜景、1967年の昼、NEOS 137号）
export const BAND_R_1960S = 7.43;    // 帯の半径。球の半径の約1.23倍で、球から約1.4 m離れて回る
export const BAND_H_1960S = 2.00;    // 帯の高さ
export const LETTER_H_1960S = 2.05;  // 文字の高さ（帯いっぱいで、わずかにはみ出す）
export const ANGEL_W_1960S = 2.60;   // エンゼルの板の幅
export const ANGEL_H_1960S = 2.80;   // エンゼルの板の高さ（帯の約1.4倍）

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
  tealGreen:  0x1fd090, // 1960年代版の暗い縞（青緑）
  yellowGreen: 0x93c24a, // 1960年代版の暗い縞（黄緑）
  paleBlueWhite: 0xd6e8ff, // 1960年代版の白い帯の縁
};

export const CAMERA_PRESETS = {
  bldg:     { theta: 0.72,  phi: 1.54, radius: 56.0, target: [0.4,  -3.2,  0.0]  },
  ginza:    { theta: 0.42,  phi: 1.66, radius: 29.5, target: [1.2,  10.1,  0.0]  },
  front:    { theta: 0.0,   phi: 1.50, radius: 30.5, target: [1.2,   9.7,  0.0]  },
  caramel:  { theta: 0.05,  phi: 1.55, radius: 10.2, target: [0.4,  10.2,  6.2]  },
  choco:    { theta: 3.14,  phi: 1.55, radius: 10.5, target: [0.0,  10.2, -6.2]  },
  truss:    { theta: 0.58,  phi: 1.38, radius: 8.6,  target: [1.8,   2.3,  1.8]  },
  spire:    { theta: 0.45,  phi: 1.24, radius: 8.4,  target: [0.0,  18.6,  0.0]  },
  slipring: { theta: 0.65,  phi: 1.38, radius: 3.4,  target: [0.0,  10.0,  0.0]  },
  macro:    { theta: 0.16,  phi: 1.48, radius: 2.35, target: [0.72, 10.95, 7.28] },
  maint:    { theta: -0.92, phi: 1.32, radius: 9.2,  target: [0.5,   4.6,  0.2]  },
  gear:     { theta: 0.72,  phi: 1.28, radius: 4.1,  target: [1.15,  9.65, 0.0]  },
};
