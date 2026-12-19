export const PROJECT_ICONS = [
  ["folder", "文件夹"], ["flags", "旗帜"], ["calendar-classic", "日历"],
  ["people-body", "人物"], ["timeline", "时间线"], ["tag", "标签"],
] as const;

export const THEME_PAGES: { name: string; colors: (string | null)[] }[] = [
  { name: "鲜艳颜色", colors: ["#E5484D", "#F76B15", "#FFC53D", "#46A758", "#12A594", "#0090FF", "#3E63DD", "#8E4EC6", "#D6409F"] },
  { name: "柔和颜色", colors: ["#F4C2C2", "#F8D5B5", "#F6E7A8", "#C8E6C0", "#B8E3DC", "#BBD8F2", "#C9C8F2", "#DCC6EE", "#F1C4DD"] },
  { name: "中性色", colors: [null, "#FFFFFF", "#E4E4E4", "#C4C4C4", "#9C9C9C", "#747474", "#4E4E4E", "#2C2C2C", "#000000"] },
];

type RGB = [number, number, number];

const FALLBACK_COLOR = "#90C9C2";
const DETAIL_BG = "#FAFBFB";

function parseHex(hex: string | null): RGB | null {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return null;
  return [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
}

function toHex([r, g, b]: RGB): string {
  return "#" + [r, g, b]
    .map((value) => Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

function mixHex(a: string, b: string, weightA: number): string {
  const left = parseHex(a) ?? parseHex(FALLBACK_COLOR)!;
  const right = parseHex(b) ?? parseHex(FALLBACK_COLOR)!;
  const weight = Math.min(1, Math.max(0, weightA));
  return toHex(left.map((value, index) => value * weight + right[index] * (1 - weight)) as RGB);
}

function rgbToHsl([r, g, b]: RGB): [number, number, number] {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const lightness = (max + min) / 2;
  const delta = max - min;
  if (delta === 0) return [0, 0, lightness];
  const saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let hue: number;
  if (max === red) hue = ((green - blue) / delta) % 6;
  else if (max === green) hue = (blue - red) / delta + 2;
  else hue = (red - green) / delta + 4;
  return [(hue * 60 + 360) % 360, saturation, lightness];
}

function hslToHex(hue: number, saturation: number, lightness: number): string {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const second = chroma * (1 - Math.abs(((hue / 60) % 2) - 1));
  const offset = lightness - chroma / 2;
  let red = 0;
  let green = 0;
  let blue = 0;
  if (hue < 60) [red, green, blue] = [chroma, second, 0];
  else if (hue < 120) [red, green, blue] = [second, chroma, 0];
  else if (hue < 180) [red, green, blue] = [0, chroma, second];
  else if (hue < 240) [red, green, blue] = [0, second, chroma];
  else if (hue < 300) [red, green, blue] = [second, 0, chroma];
  else [red, green, blue] = [chroma, 0, second];
  return toHex([(red + offset) * 255, (green + offset) * 255, (blue + offset) * 255]);
}

function relativeLuminance(hex: string): number {
  return (parseHex(hex) ?? [0, 0, 0])
    .map((channel) => channel / 255)
    .map((value) => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4)
    .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
}

function contrastRatio(a: string, b: string): number {
  const high = Math.max(relativeLuminance(a), relativeLuminance(b));
  const low = Math.min(relativeLuminance(a), relativeLuminance(b));
  return (high + .05) / (low + .05);
}

function accessibleAccent(base: string, background: string, target = 4.6): string {
  if (contrastRatio(base, background) >= target) return toHex(parseHex(base) ?? [0, 0, 0]);
  const [hue, saturation, lightness] = rgbToHsl(parseHex(base) ?? [0, 0, 0]);
  const toneSaturation = saturation < .08 ? saturation : Math.min(saturation, .78);
  for (let next = lightness; next >= 0; next -= .005) {
    const candidate = hslToHex(hue, toneSaturation, next);
    if (contrastRatio(candidate, background) >= target) return candidate;
  }
  return "#111111";
}

function accessibleTone(theme: string, seed: string, background: string, target: number): string {
  const candidate = mixHex(theme, seed, .08);
  if (contrastRatio(candidate, background) >= target) return candidate;
  const [hue, saturation, lightness] = rgbToHsl(parseHex(candidate) ?? [0, 0, 0]);
  for (let next = lightness; next >= 0; next -= .005) {
    const tone = hslToHex(hue, saturation, next);
    if (contrastRatio(tone, background) >= target) return tone;
  }
  return "#111111";
}

function rgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHex(hex) ?? [0, 0, 0];
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function readableColor(color: string | null): string {
  return color && /^#[0-9a-f]{6}$/i.test(color) ? color : FALLBACK_COLOR;
}

export function projectTheme(color: string | null) {
  const background = readableColor(color);
  const lightContrast = 1.05 / (relativeLuminance(background) + .05);
  const darkContrast = (relativeLuminance(background) + .05) / (relativeLuminance("#111111") + .05);
  return { "--space-color": background, "--space-text": lightContrast > darkContrast ? "#FFFFFF" : "#111111" };
}

// 项目详情页的整套配色：背景、表面、边框、文字和强调色均由当前项目主题色派生。
export function projectDetailTheme(color: string | null): Record<string, string> {
  const base = toHex(parseHex(readableColor(color)) ?? parseHex(FALLBACK_COLOR)!);
  const background = mixHex(base, DETAIL_BG, .05);
  const accent = accessibleAccent(base, background);
  const [, baseSaturation] = rgbToHsl(parseHex(base)!);
  const tintSource = baseSaturation < .06 ? accent : base;

  const surface = mixHex(tintSource, background, .06);
  const surfaceStrong = mixHex(tintSource, background, .11);
  const surfaceHover = mixHex(tintSource, background, .15);
  const borderSoft = mixHex(accent, background, .10);
  const border = mixHex(accent, background, .18);
  const borderStrong = mixHex(accent, background, .30);
  const accentSoft = mixHex(accent, background, .14);
  const accentSoftStrong = mixHex(accent, background, .22);
  const accentHover = mixHex(accent, "#000000", .85);
  const accentStrong = mixHex(accent, "#000000", .80);
  const onAccent = contrastRatio("#FFFFFF", accent) >= contrastRatio("#111111", accent) ? "#FFFFFF" : "#111111";

  return {
    "--pd-bg": background,
    "--pd-surface": surface,
    "--pd-surface-strong": surfaceStrong,
    "--pd-surface-hover": surfaceHover,
    "--pd-border-soft": borderSoft,
    "--pd-border": border,
    "--pd-border-strong": borderStrong,
    "--pd-text": accessibleTone(base, "#202126", background, 10),
    "--pd-text-2": accessibleTone(base, "#4B5359", background, 6.2),
    // 次级与辅助文字按实际承载表面校验，保证悬停、输入框和面板内仍达到 4.5:1。
    "--pd-text-3": accessibleTone(base, "#5A6268", surfaceHover, 4.6),
    "--pd-text-faint": accessibleTone(base, "#6A7379", surfaceStrong, 4.5),
    "--pd-accent": accent,
    "--pd-accent-hover": accentHover,
    "--pd-accent-strong": accentStrong,
    "--pd-accent-soft": accentSoft,
    "--pd-accent-soft-strong": accentSoftStrong,
    "--pd-on-accent": onAccent,
    "--pd-focus": accent,
    "--pd-shadow": `0 8px 28px ${rgba(accent, .16)}`,
    "--pd-shadow-strong": `0 16px 48px ${rgba(accent, .28)}`,
    "--pd-tint-soft": rgba(accent, .06),
    "--pd-tint": rgba(accent, .11),
    "--pd-tint-strong": rgba(accent, .18),
  };
}
