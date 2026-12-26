# 轻序 · 品牌与图标

轻序 / qīng xù。轻盈、现代，有秩序但不制造压迫感。

标语：**轻松理清，从容推进。**

## 视觉方向

采用用户确认的 01「事项成序」精修版：两张圆角卡片轻微错位，前卡展示方框和任务线。深松绿 `#234D46`、鼠尾草绿 `#A6BFA2` 与暖白 `#FAF8F2`。相同几何结构用于组合标、侧栏、关于页、网页及桌面图标。

## 文件

- `../../../web/public/brand/logo-horizontal.svg`：横版组合标，中文字标已转轮廓。
- `../../../web/public/brand/mark.svg`：透明底双色图形。
- `../../../web/public/brand/mark-mono.svg`、`mark-reverse.svg`：深色单色和反白图形。
- `../../../web/public/brand/app-icon.svg`、`favicon.svg`、`apple-touch-icon.png`：网页图标。
- `../../../build/qingxu/icon.svg`、`icon.png`、`icon.icns`：桌面图标，含 1024px PNG 与 macOS 多尺寸 ICNS。
- `concept.png`：imagegen 生成的概念图，实际交付以矢量资产为准。
- `preview.html`：可打开、可下载 SVG 的品牌预览。

## 制作与提示词

概念使用内置 imagegen 生成，随后按图形结构整理为独立 SVG 路径，并使用系统 AppKit 导出 PNG、iconutil 生成 ICNS；没有新增项目依赖。字标基于本机 Hiragino Sans GB W6 字形转轮廓，并未重新设计字体。

核心提示词：为轻序（Qingxu）设计克制、高级的个人任务与时间管理品牌；轻盈、有秩序但没有压力；开放 Q 形和两三条舒展流线；深松绿、鼠尾草绿、暖白；宽松留白、现代中文无衬线字标；展示主标、macOS 图标、单色及小尺寸应用；避免勾选、清单、钟面和繁杂细节。准确文字：轻序、qīng xù、轻松理清，从容推进。

用户已确认事项卡片精修设计并授权替换。当前项目资产已更新，已纳入 v0.2.0 发布范围，发布结果以 GitHub Release 为准。

当前图形以 `task-icon-refined-v4.png` 为批准的视觉参考，已整理为 SVG 并导出 PNG、ICNS。上面的 Q 形提示词只对应早期概念稿。
