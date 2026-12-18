# 画布式 Hub 模板（v5 定稿形态）

多页面原型的标准入口 `index.html` 模板。生成 Hub 时**复制本目录，不手写重建**。

## 使用步骤

1. **复制整个目录**到原型目录根部：`index.html` 放原型根，`js/pages.js` 随目录结构一起复制
2. **改 `js/pages.js`**：登记全部业务页（`group / title / desc / href / platform`，pc 页可选 `width / height` 声明真实尺寸）
3. **改 `index.html` 配置区**：`TITLE_TEXT`（标题）与 `DEFAULT_NOTES`（按 href 预填批注默认稿，可空）
4. 在原型目录运行 `python3 serve.py`——自动在 **8120-8140** 范围挑空闲端口、伺服当前目录并打开浏览器；F12 确认控制台**零自检报错**（`[Hub 自检]` 前缀）

> **不要直接双击 `index.html`（file:// 协议）**。
> file:// 下浏览器把每个页面当独立源，元素批注的框选无法进入 iframe，卡内跳转跟随同样失效。
> `serve.py` 是标准启动方式（自动在 8120-8140 内挑端口 + 禁缓存 + 自动开浏览器）；也可用 `python3 serve.py 8080` 指定端口、`--no-open` 只起服务。多个 Hub 同时打开时各占一个空闲端口，互不冲突。
> 备选：`python3 -m http.server 8080` 后手动访问 `http://localhost:8080`。

## 只允许改三处（白名单）

| # | 位置 | 内容 |
|---|---|---|
| 1 | `js/pages.js` | 页面清单 |
| 2 | `index.html` 配置区 | `TITLE_TEXT`、`DEFAULT_NOTES` |
| 3 | `index.html` 头部 | `<title>` 与顶部注释下方的标题文案 |

布局、交互、样式、实现脚本一律不动。需要形态调整时改模板本源（skill 仓库内），不要在生成产物里散改。

## 自检项（打开控制台核对）

- `pages.js` 已加载且清单非空
- 清单项必填字段齐全（`group/title/href`）
- 无 `hub-return.js` 引用（该机制已废弃）

## 不变量（违反即返工）

- Hub 只读业务页：`index.html` 通过 iframe 嵌入，**不修改任何业务 HTML**
- 业务页不加载 `pages.js`、不挂任何 Hub 脚本，单独打开零 Hub 痕迹
- 批注与卡片位置使用 Hub 侧 `localStorage` 缓存，并经 `serve.py` 落盘到同目录 `annotations.json`；不进业务页、不进清单

## 元素批注

进入框选后点击元素，按住 Shift 可跨卡片追加元素引用。输入框里的彩色标签可嵌入文字，删除标签会移除对应选区；已有文字时普通点击保留草稿并提示。Enter 保存，Shift+Enter 换行，Esc 取消草稿（再次 Esc 退出框选）。保存后点任一角标可回看和编辑全部关联元素。

元素批注列表支持单条/全量复制与二次确认清空。复制包括每个引用的页面、绝对文件路径、selector 和原文摘要，方便 Agent 定位。旧单元素批注自动兼容，页面批注（演示讲点）保持独立。

