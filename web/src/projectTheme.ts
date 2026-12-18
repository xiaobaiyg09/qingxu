export const PROJECT_ICONS = [
  ["folder", "文件夹"], ["flags", "旗帜"], ["calendar-classic", "日历"],
  ["people-body", "人物"], ["timeline", "时间线"], ["tag", "标签"],
] as const;

export const THEME_PAGES: { name: string; colors: (string | null)[] }[] = [
  { name: "鲜艳颜色", colors: ["#E5484D", "#F76B15", "#FFC53D", "#46A758", "#12A594", "#0090FF", "#3E63DD", "#8E4EC6", "#D6409F"] },
  { name: "柔和颜色", colors: ["#F4C2C2", "#F8D5B5", "#F6E7A8", "#C8E6C0", "#B8E3DC", "#BBD8F2", "#C9C8F2", "#DCC6EE", "#F1C4DD"] },
  { name: "中性色", colors: [null, "#FFFFFF", "#E4E4E4", "#C4C4C4", "#9C9C9C", "#747474", "#4E4E4E", "#2C2C2C", "#000000"] },
];

function luminance(hex: string): number {
  const channels = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255)
    .map((value) => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
  return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
}

export function projectTheme(color: string | null) {
  const background = color && /^#[0-9a-f]{6}$/i.test(color) ? color : "#90C9C2";
  const lightContrast = 1.05 / (luminance(background) + .05);
  const darkContrast = (luminance(background) + .05) / (luminance("#111111") + .05);
  return { "--space-color": background, "--space-text": lightContrast > darkContrast ? "#FFFFFF" : "#111111" };
}
