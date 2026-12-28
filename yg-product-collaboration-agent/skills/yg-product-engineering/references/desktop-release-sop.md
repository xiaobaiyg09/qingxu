# 桌面应用打包与 GitHub 发布 SOP

## 1. 目的和适用范围

本 SOP 是新项目可复用的桌面发布基线。工程师先填写项目发布参数，再按通用发布步骤接入 GitHub Actions、生成安装包、发布 GitHub Release，并验证安装与更新。它覆盖仓库权限和发布治理；具体打包命令、资产格式和更新元数据由所选桌面框架决定。

发布前先确认两个独立目标：

1. **源码仓库**：保存应用代码和 GitHub Actions 工作流。
2. **Release 仓库**：保存安装包、更新元数据和版本说明。它可以与源码仓库相同，也可以是另一个仓库。

仓库可以公开或私有。必须分别确认 Actions 是否有发布权限，以及最终用户是否有权下载更新。Actions 有权限上传文件，不代表安装后的应用也能读取私有 Release。

### 1.1 新项目发布参数卡

立项或开始接入桌面发布时，先复制并填写下表。未确定项标为“待确认”，并由技术架构师确认是否阻塞发布设计。

| 参数 | 项目值 |
|---|---|
| 应用名称 / 稳定应用 ID | 待填写 |
| 桌面框架及版本 | 待填写 |
| 源码仓库 `owner/repo` / 可见性 | 待填写 |
| Release 仓库 `owner/repo` / 可见性 | 待填写 |
| 发布 channel（stable/beta/内测） | 待填写 |
| 版本来源 / tag 格式 | 待填写，建议使用单一版本源及 `vX.Y.Z` |
| 目标操作系统 / 最低版本 | 待填写 |
| CPU 架构 | 待填写，例如 macOS arm64/x64、Windows x64、Linux x64 |
| 安装包格式 | 待填写，由目标系统和框架决定 |
| 代码签名 / 公证要求 | 待填写，按平台、分发渠道和框架核验 |
| 应用内更新方式 / 更新访问权限 | 待填写；私有 Release 必须说明安全认证方案 |
| Actions 授权方式 / Secret 名 | 待填写 |
| 发布资产和更新元数据 | 待填写，按框架列出完整清单 |
| 数据迁移、备份和回滚 | 待填写 |
| 维护人 / token 与证书轮换人 | 待填写 |

发布参数卡应与 PRD 的技术架构蓝图一致。平台、架构、私有更新授权或数据迁移任一项未定且影响发布时，先完成方案验证再进入正式发布。

## 2. 仓库可见性和更新访问决策

| 源码仓库 | Release 仓库 | Actions 发布凭证 | 用户下载/应用内更新 | 说明 |
|---|---|---|---|---|
| 公开或私有 | 同一个公开仓库 | `GITHUB_TOKEN`，授权 `contents: write` | 公开访问 | 最简单的公开发布方式；源码可见性不影响公开 Release 下载 |
| 公开或私有 | 另一个公开仓库 | 目标 Release 仓库专用凭证，如 fine-grained PAT `RELEASES_REPO_TOKEN`，仅授予目标仓库 `Contents: Read and write` | 公开访问 | 适合源码私有、发布产物公开 |
| 公开或私有 | 同一个私有仓库 | `GITHUB_TOKEN`，授权 `contents: write` | 需要用户身份验证 | Actions 可发布，但未认证的客户端无法读取私有 Release |
| 公开或私有 | 另一个私有仓库 | 只对目标 Release 仓库授权的 PAT 或 GitHub App 凭证 | 需要用户身份验证 | 发布成功不等于桌面端可更新；需要实现用户登录/授权或受控更新服务 |

### 私有 Release 的硬性要求

- 不得把有仓库读取/写入能力的 PAT、GitHub App 私钥或其他共享长期凭证打进 `.app`、安装包、`app-update.yml`、源码或公开日志。
- `electron-updater` 读取私有 GitHub Release 需要认证。若产品没有安全的用户身份认证和客户端凭证获取方案，不能把“Actions 上传成功”描述成“应用内自动更新已支持”。
- 私有发布的产品必须在架构设计阶段确定安全的客户端更新访问方式，例如经身份验证的更新服务或受控存储返回短时下载地址；需要先做可运行验证，再承诺自动更新体验。
- 若目标用户只需手动下载，可将“私有仓库发布”作为内部交付，但必须说明用户需要有仓库访问权并登录 GitHub，应用内自动更新另行处理。

### GitHub Actions 凭证规则

- 同一仓库发布：使用 `${{ github.token }}` / `GITHUB_TOKEN`，并在 workflow 顶层或 job 级声明 `permissions: contents: write`。
- 跨仓库发布：`GITHUB_TOKEN` 默认只对当前源码仓库有权限。使用专门的 secret，例如 `RELEASES_REPO_TOKEN`，并将权限限制在目标 Release 仓库的 Contents 读写；Actions 运行时只通过环境变量传入。
- 组织仓库按组织策略选择 fine-grained PAT 或 GitHub App。优先限定单一目标仓库和最少权限；设置可控有效期和轮换责任人。
- 不把任何 token 写入命令参数、日志、截图、PR 描述、提交记录、配置文件或桌面客户端。
- 证书和公证凭证按目标平台分别配置。未签名安装包的构建和手动分发，与 updater 能否在应用内安装更新是不同的验收项；不要把前者成功当成后者成功。

## 3. 发布前检查

### 3.1 确认发布目标

填写 1.1 参数卡，并复核以下信息：

- 源码仓库 `owner/repo` 和 Release 仓库 `owner/repo`。
- 两个仓库的公开/私有状态，以及最终用户的下载权限。
- 是否需要应用内自动更新；若 Release 私有，先确认安全认证路径。
- 目标平台、CPU 架构、最低操作系统版本、是否签名/公证。
- 本次版本号、发布说明和回滚/修复策略。
- 稳定版、测试版和内测版的 channel 隔离方式；确认候选版本不会被稳定版客户端误读。

### 3.2 核对版本和打包配置

- `package.json` 的 `version` 必须与准备创建的 tag 去掉 `v` 后完全一致，例如 `package.json` 为 `0.2.0`，tag 为 `v0.2.0`。
- 若仓库还有其他版本字段或锁文件版本，按项目实际约定保持一致。
- Electron 的 `appId` 应保持稳定，避免升级被识别成另一个应用。
- 应用 bundle/package ID 应保持稳定，避免系统把升级识别为另一个应用；具体字段按框架确认。
- 若使用 Electron/electron-builder，`build.publish.owner/repo` 必须指向桌面端更新器实际读取的 Release 仓库。
- workflow 中用于 GitHub CLI 上传的 Release 仓库必须与桌面框架的发布配置对齐；若设计为不同地址，需确认更新器的真实更新源并做端到端验证。
- 核对平台产物配置、架构参数、原生模块重建方式和用户数据目录。升级不得覆盖或删除用户数据库。

### 3.3 执行发布前验证

在与目标平台和架构相符的环境中执行项目规定的验证。Electron 应用至少检查：

1. 依赖安装可重复：`npm ci`。
2. 类型检查通过：`npm run typecheck`（若项目提供）。
3. 项目规定的自动化测试通过。
4. Web 资源构建和 Electron 主进程编译通过。
5. 目标平台安装包可以启动；检查本地服务、数据库路径和退出清理。
6. 检查更新器配置对应正确的 Release 仓库。

若暂时没有 Developer ID 证书，可显式采用 ad-hoc 签名（electron-builder 的 `mac.identity: "-"`），不要直接跳过签名而残留无效的链接器签名。应用完成打包后、生成 ZIP/DMG 前运行 `codesign --verify --deep --strict`，失败应终止构建；对解压后的最终 ZIP 再校验一次。ad-hoc 签名只保证签名结构和文件完整性，不提供受信任的开发者身份，不替代 Apple 公证或下载隔离检查。

本机预打包命令应只生成本地安装包，不应意外创建正式 Release。记录该项目的实际命令和产物路径。对于 npm/Electron 项目，命令通常会先构建 Web 和主进程，再调用 electron-builder；其他框架按其 CLI 与更新机制配置。

### 3.4 平台与架构矩阵

为每个目标组合显式列出 runner、架构、安装包格式、签名要求和更新元数据。不得默认一个 runner 可以产出所有目标系统的原生安装包。

| 目标 | 必须确认的内容 |
|---|---|
| macOS | Intel/Apple Silicon 架构、最低 macOS、DMG/ZIP/pkg 等格式、Developer ID 签名和公证、更新元数据与签名要求 |
| Windows | x64/arm64、最低 Windows 版本、安装程序格式、代码签名、更新包和差分文件要求 |
| Linux | 目标发行版、x64/arm64、AppImage/deb/rpm 等格式、依赖和更新渠道 |

按矩阵建立 Actions job 或 matrix。若打包依赖特定操作系统、原生模块或签名工具，就在相应 GitHub-hosted/self-hosted runner 上构建。每个 job 只上传其目标平台资产；同一版本的多个平台资产应汇总到同一个 Release，或明确采用独立的 channel/repository 结构。

## 4. 配置 GitHub Actions

### 4.1 触发方式

建议通过推送匹配版本格式（例如 `v*`）的 Git tag 触发发布 workflow。workflow 必须存在于该 tag 指向的 commit 中。发版前先把版本修改和 workflow 变更合并/推送到预期分支，再创建 tag。若使用手动 `workflow_dispatch` 或候选版本流程，仍要保证最终发布版本、tag 和安装包版本一致。

### 4.2 同仓库和跨仓库的必要差异

- **同仓库发布**：workflow 上传目标应为 `${{ github.repository }}`，并有 `contents: write` 权限。不要为了方便同时保留不必要的跨仓库 PAT。
- **跨仓库发布**：workflow 设置明确的 `RELEASES_REPO`，通过 `RELEASES_REPO_TOKEN` 做 `gh release view/create/upload`；token 的授权仓库必须与变量值一致。
- 若使用 `electron-builder`，其发布配置和 workflow 的上传目标必须指向同一 Release 仓库。任何修改仓库地址后，都要同时检查构建器、workflow 和客户端更新访问方式。
- 使用私有 Release 时，workflow 权限只解决 CI 上传；另做客户端身份认证设计，不得复用 Actions 的发布 token 到桌面客户端。

### 4.3 新项目 workflow 接入清单

每个新项目至少建立以下步骤，并将尖括号项目替换为真实配置：

1. 校验 tag 格式与项目版本字段完全一致。
2. 安装锁定依赖并运行项目要求的检查。
3. 在目标 runner 和架构上构建桌面安装包。
4. 检查该平台要求的签名、公证和更新签名。
5. 创建或复用指定 Release，上传完整资产；重复运行时采用可审计、明确的覆盖策略。
6. 检查资产非空、更新元数据引用有效，输出发布摘要。

工作流配置应将以下值集中在 env/repository variables，避免散落硬编码：`RELEASES_REPO`、tag/channel、平台和架构、产物路径。凭证只放 GitHub Actions Secrets。跨仓库发布应明确给目标 repository 授权；同仓库发布不要额外使用长期 PAT。

### 4.4 凭证设置操作

1. **同仓库发布**：在 workflow 声明 `permissions: contents: write`，上传步骤使用 `GH_TOKEN: ${{ github.token }}`，`RELEASES_REPO: ${{ github.repository }}`。不创建 PAT secret。
2. **跨仓库发布**：为 Release 仓库创建仅授权该仓库的 fine-grained PAT，授予 `Contents: Read and write`；在源码仓库的 `Settings → Secrets and variables → Actions` 中新增与 workflow 一致的 secret 名（例如 `RELEASES_REPO_TOKEN`）；上传步骤将其映射到 `GH_TOKEN`，并设置精确的 `RELEASES_REPO: owner/repo`。
3. 如果使用 GitHub App，安装范围只包括需要访问的 Release 仓库，并验证 Actions 获取的短期 token 具备创建 Release 和上传资产所需权限。
4. 在 workflow 日志里只确认凭证变量存在及上传结果，不输出 token 内容。首次配置后用候选版本或独立测试仓库验证权限，再切换正式发布 channel。
5. 如果 Release 私有，另外验证客户端认证。Actions secret 只供 workflow 使用，不能复制到客户端配置。
6. 若同时发布 stable、beta 或内测版本，使用明确的 tag/channel 规则，并确认 GitHub prerelease 标记、更新器 channel 和安装包来源一致。

## 5. 创建版本并触发发布

以下为 npm/Electron 项目的示例。新项目必须用自己的版本管理、构建脚本和包管理器替换具体命令，但保留“准备版本 → 本地验证 → 提交 → 推送分支 → 创建带注释 tag → 推送 tag → 观察 Actions”的顺序。

```bash
APP_RELEASE_VERSION=0.2.0
npm version "$APP_RELEASE_VERSION" --no-git-tag-version
npm ci
npm run typecheck
npm run desktop:package
git status --short
git add package.json package-lock.json
git commit -m "chore: prepare desktop release v$APP_RELEASE_VERSION"
git push origin main
git tag -a "v$APP_RELEASE_VERSION" -m "Release v$APP_RELEASE_VERSION"
git push origin "v$APP_RELEASE_VERSION"
```

如果项目默认分支不是 `main`，替换分支名。若项目没有 `typecheck` 或 `desktop:package` 脚本，使用该项目规定的等价检查和打包命令。任何检查失败都先停止，不推 tag。不要把私钥或 token 放进本地命令历史。

推送 tag 后，在源码仓库 Actions 页面确认对应 workflow 已运行。检查工作流使用了预期 commit、版本号、目标仓库和架构。不要在未确认 tag 指向的情况下重复创建同名 tag。

## 6. 框架专用打包和发布步骤

以下两套步骤分别用于 Electron 和 Tauri。先按技术架构决定采用哪套，再只执行对应的框架步骤；两套不能混用配置和更新元数据。

### 6.1 Electron

#### 本机接入和配置

1. 安装 Electron 和打包器：项目使用 npm 时，通常把 `electron`、`electron-builder` 加入开发依赖。需要应用内更新时，再把 `electron-updater` 加入应用依赖。
2. 建立 Electron 主进程入口，创建应用窗口并加载已构建的前端。系统能力通过 preload 暴露窄接口；保持 `contextIsolation: true`，不要开启 renderer 的 Node 直接访问。
3. 在 `package.json` 的 `build` 字段或 `electron-builder.yml` 中设置稳定的 `appId`、产品名、应用文件清单、原生模块重建/解包规则、目标平台、图标和发布 provider。
4. 为 `desktop:package` 建立项目脚本，先构建前端及 Electron 主进程，再运行 electron-builder。设置 `--publish never` 让本机预打包不上传 Release。
5. 先用 `--dir` 生成未安装的应用目录检查文件清单，再生成目标安装包并在目标系统安装启动。检查 SQLite 等 native module 是否针对目标 Electron 版本和 CPU 架构重建。

npm 项目的命令形态示例：

```bash
npx electron-builder --dir --publish never
npx electron-builder --mac dmg zip --arm64 --publish never
npx electron-builder --win nsis --x64 --publish never
npx electron-builder --linux AppImage deb --x64 --publish never
```

以上平台和架构要在对应系统的原生 runner 上验证。electron-builder 有跨平台构建能力，但原生依赖、签名和安装器工具会限制可用组合；不要把一次 Mac 构建当成 Windows/Linux 已验收。

#### Electron 自动更新

1. 安装 `electron-updater`，在 `build.publish` 中配置 GitHub Releases 或其他更新源。
2. 在主进程使用 `autoUpdater`，将检查、下载、进度、错误和安装状态通过受控 IPC 通知界面。
3. electron-builder 为各平台生成更新 metadata；GitHub Release 必须包含 metadata 指向的精确文件名及全部更新文件。用安装后的旧版测试更新，不只检查 CI 是否绿色。
4. macOS 使用 `electron-updater` 做应用内更新时，应用必须有有效代码签名。未签名 macOS 安装包可以单独构建并发布供用户手动安装，但不能验收为“Electron macOS 应用内自动更新已支持”。签名类型与公证要求按分发方式决定，并在目标 Mac 实测。
5. 私有 GitHub 更新源还需要客户端认证。electron-builder 文档将 private GitHub provider 标为特殊场景；不要把 Actions 的 PAT 放进应用。若没有安全的每用户凭证方案，使用公开 Release 或认证更新服务。

#### Electron GitHub Actions

1. 用 `macos-*`、`windows-*`、`ubuntu-*` runner 按发布参数卡建立 job/matrix。每个 job 运行 `npm ci`、检查、前端/主进程构建和平台打包。
2. 可选择 electron-builder 直接发布（通过 `GH_TOKEN` 和 `--publish always`），或先用 `--publish never` 打包，再用 `gh release create/upload` 上传。跨仓库时确认发布命令确实读取了 `RELEASES_REPO_TOKEN`，并指向目标仓库。
3. 多平台 job 并行时，避免多个 job 同时创建同一个 Release。可先由单独 release job 创建，再让各平台上传；或使用“先构建、后统一创建/复用并上传”的流程。
4. macOS 自动更新资产常见为 DMG、ZIP、blockmap 和 `latest-mac.yml`；Windows NSIS 与 Linux AppImage 等更新资产另有对应 installer、blockmap 或 metadata。以本次打包器实际生成的更新文件为准。

### 6.2 Tauri

#### 本机环境和初始化

Tauri 除前端工具链外还需要 Rust stable 和目标系统构建依赖。使用 JavaScript 前端时还要安装 Node.js。Windows 构建需要 Microsoft C++ Build Tools 和 WebView2；macOS 桌面构建需要 Xcode 或 Command Line Tools；Linux 需要对应发行版的 WebKitGTK、编译器和系统开发库。将所需依赖写进 CI 安装步骤并固定验证。

新项目可通过官方模板开始：

```bash
npm create tauri-app@latest
```

已有前端项目可加入 Tauri CLI 并初始化：

```bash
npm install --save-dev @tauri-apps/cli
npx tauri init
npx tauri dev
```

初始化时填写前端开发命令、构建命令、开发服务器地址和静态资源目录。核对 `src-tauri/tauri.conf.json` 中稳定的 `identifier`、`version`、`build.beforeBuildCommand`、`build.frontendDist`、应用图标和 `bundle.targets`。配置构建后先运行开发版，再运行正式打包：

```bash
npx tauri build
```

产物通常位于 `src-tauri/target/release/bundle/` 下，具体目录和格式取决于操作系统及 `bundle.targets`。Tauri 版本应由 `tauri.conf.json` 作为统一版本来源；如果同时保留 `package.json`/`Cargo.toml` 版本字段，要让 CI 校验它们和 Git tag 一致。

#### Tauri 自动更新

1. 添加 Tauri updater plugin，并在 Rust Builder 中注册；前端按项目使用的 JS binding 调用检查、下载、安装和重启接口。
2. 用 `tauri signer generate` 创建 updater 密钥对。把公钥写入 `tauri.conf.json` 的 updater 配置；私钥和密码只存于受限的 Actions Secrets，并在打包 job 设置 `TAURI_SIGNING_PRIVATE_KEY` 和需要的 `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` 环境变量。
3. 开启 `bundle.createUpdaterArtifacts: true`，设置 updater endpoints。Tauri updater 的更新签名是强制校验，不能关闭；私钥丢失会阻断已安装客户端的后续更新，因此要加密备份并定义保管人与轮换方案。
4. Tauri updater 文件和签名由 build 产生；静态 GitHub Release feed 还需要 updater 能读取的 `latest.json`。确保其 `version`、平台/架构键、下载 URL 和 signature 与上传资产一一匹配。
5. Tauri updater 签名与 macOS/Windows 操作系统代码签名是两件事。Tauri macOS 无 Apple 证书时可使用 ad-hoc 签名降低“应用已损坏”问题，但仍可能要求用户到隐私与安全设置中允许；对外稳定分发和公证要求按 Apple 规则单独评估。
6. 私有 Release 的客户端下载也要有认证方案。不能将 GitHub Actions token 或 updater 私钥放进客户端；可用经验证的更新服务返回短时下载 URL，并继续校验 Tauri updater 签名。

#### Tauri GitHub Actions

1. 每个操作系统使用相应 runner；Linux job 先安装 Tauri 官方列出的系统依赖。配置 Rust stable、目标 target 和 Rust build cache；有前端时配置 Node、前端依赖 cache。
2. 同仓库发布可用 `tauri-apps/tauri-action` 构建并创建/更新 GitHub Release，workflow 至少授权 `contents: write`。若触发方式为显式版本 tag，确保 action 的 `tagName` 与应用版本一致，避免 action 另建 tag。
3. Release 仓库与源码仓库分离时，先核实 tauri-action 的目标 Release 行为。必要时改为在 runner 用 `npx tauri build` 生成资产，再用有目标仓库权限的发布步骤上传。不得假设只上传 `.msi/.dmg/AppImage` 已完成 Tauri updater 发布；同时要构建并发布 `latest.json` 和所有 `.sig`。
4. Tauri 常见 updater 资产：macOS `.app.tar.gz` + `.sig`；Windows NSIS/MSI installer 或 updater bundle + `.sig`；Linux AppImage + `.sig`；静态 feed `latest.json`。DMG 等手动安装器可同时发布，但不是 updater feed 的替代品。以当前 Tauri v2 配置生成的文件为准。
5. 如果应用不启用 Tauri updater，仍可发布普通安装包，但需要明确由用户手动安装新版本；不要求生成 Tauri updater signing key 或 `latest.json`。

### 6.3 两种方案的发布差异

| 项目 | Electron | Tauri |
|---|---|---|
| 主要构建工具 | Electron + electron-builder | Rust + Tauri CLI / tauri-action |
| 通常必需的 CI 组件 | Node.js、目标平台 runner | Rust stable；前端项目还需 Node.js；目标系统依赖 |
| 更新源常见元数据 | `latest.yml`、`latest-mac.yml`、`latest-linux.yml` | `latest.json` 或动态 updater server response |
| updater 签名 | 按平台和 updater 要求；electron-updater 的 macOS 自动更新要求 app code signing | Tauri updater bundle 签名强制，需持久保管 updater 私钥 |
| 私有 Release | 客户端仍需安全认证；私有 GitHub provider 仅适合特殊场景 | endpoint/下载资产仍需安全认证；静态 feed 不会自动赋予私有仓库访问权 |

打包方式、签名和自动更新是三个独立开关。每个项目分别写清：能否生成安装包、能否被目标用户安装、能否应用内更新。一个环节成功不能代替另两个环节的验收。

### 6.4 原生系统能力对照

Electron 和 Tauri 都可以访问桌面系统能力。常见功能及实现入口如下：

| 系统能力 | Electron 常用入口 | Tauri 常用入口 | 需要留意 |
|---|---|---|---|
| 系统通知 | `Notification`、Web Notifications | `@tauri-apps/plugin-notification` | 需要操作系统授权；Electron macOS 通知要求应用代码签名；Tauri Windows 通知只在安装后的应用中正常显示 |
| 选文件/保存文件/消息框 | 主进程 `dialog` | `@tauri-apps/plugin-dialog` | Tauri 要在 capability 中授权 dialog 权限 |
| 应用菜单/上下文菜单 | `Menu`、`MenuItem`、`Menu.setApplicationMenu` | `@tauri-apps/api/menu`、上下文菜单插件 | macOS 菜单惯例与 Windows/Linux 菜单位置不同，需逐平台检查 |
| 系统托盘 | `Tray` | Tauri `tray` API / system-tray 功能 | Linux 桌面环境行为不完全一致；图标、点击和菜单要在目标桌面环境验收 |
| 快捷键 | 菜单 accelerator；全局快捷键用 `globalShortcut` | 窗口内快捷键由前端处理；全局快捷键用 `@tauri-apps/plugin-global-shortcut` | 全局快捷键可能被系统或其他应用占用；Linux Wayland 等环境有额外限制 |
| 文件系统 | 主进程 Node `fs`，通过 IPC 提供受限接口 | `@tauri-apps/plugin-fs`，或 Rust 文件 API | Tauri 默认按 capability/scope 限制访问路径；不要为了方便开放整个磁盘 |
| 剪贴板 | `clipboard` | `@tauri-apps/plugin-clipboard-manager` | 可用格式和权限提示可能随系统不同；按需求确认文本/图片等范围 |
| 打开网址/文件及启动外部程序 | `shell.openExternal`、`shell.openPath`；启动进程需单独审查 | `@tauri-apps/plugin-opener`；启动进程用 `plugin-shell` | 只开放需要的命令或 URL；外部命令参数必须校验 |
| 窗口控制/多窗口 | `BrowserWindow` | `@tauri-apps/api/window`、`webviewWindow` | Tauri 修改窗口的能力需显式配置 capability 权限 |
| 开机启动/单实例 | `app` 生命周期，自行实现或使用插件 | `plugin-autostart`、`plugin-single-instance` | 首次启用需符合平台体验和用户预期；要覆盖登录、重启和重复启动场景 |
| URL Scheme / 深链 | `protocol` API 加平台安装注册 | `@tauri-apps/plugin-deep-link` | 安装包必须注册协议；分别验收从浏览器和系统打开链接的行为 |
| 应用内更新 | `electron-updater` | `@tauri-apps/plugin-updater` | Electron 和 Tauri 的 metadata、签名和更新包格式不同，不能共用发布文件 |
| 系统信息/电源事件 | `app`、`systemPreferences`、`powerMonitor` 等 API | `@tauri-apps/plugin-os`、Rust 系统接口 | 只在确实需要时接入，并核对操作系统版本与权限差异 |

这些能力不是“装上桌面壳就自动拥有”。Electron 通常由主进程调用 API，再通过 preload/IPC 暴露给界面；Tauri 通常安装插件或编写 Rust command，并在 capability 文件里逐项授权。Tauri 权限配置是运行能力的一部分，默认拒绝未授权操作。

新项目按产品需求逐行标注“需要 / 不需要 / 待确认”，只实现需要的能力。对列为“需要”的能力，记录实现入口、目标平台、权限/签名条件及验收步骤；不要仅凭插件名称判定所有平台行为一致。

## 7. 打包产物和 Release 内容

资产清单按框架、平台和更新方案确定。每个目标至少记录安装包、更新包、签名/校验文件、更新元数据和版本说明。常见 Electron macOS 更新流程包括：

- `.dmg`：用户手动安装包。
- `.zip`：electron-updater 下载和差分更新使用的压缩应用包。
- `.dmg.blockmap` 和 `.zip.blockmap`：更新器用于差分下载的映射文件。
- `latest-mac.yml`：macOS 更新版本、下载文件名和校验信息的元数据。

Electron Windows/Linux 和 Tauri 的文件格式及更新机制可能不同。不得照抄 macOS 文件清单；按实际 updater 生成结果核对。Tauri updater 等机制可能要求更新包签名，即使安装包本身能构建，也不能省略 updater 签名。

Release 中的文件名必须和更新元数据引用的文件名一致。不要手动编辑或重命名已经生成的元数据文件。工作流可以把带有中文产品名的 electron-builder 输出改成稳定的英文文件名，但必须同步处理对应 blockmap，并保持元数据引用有效。

推荐 workflow 先完成所有目标构建和资产校验，再创建或复用 Release，最后上传本次完整资产集。`--clobber` 这类覆盖选项只用于明确的同版本重跑；复跑前确认 tag、目标仓库和构建内容，避免错误构建覆盖正式资产。

## 8. 发布验收

### 8.1 GitHub Release 检查

- Release 位于预期 `owner/repo`，tag、标题和版本一致。
- Release 可见性符合目标：公开发布可匿名打开；私有发布只能由授权账号访问。
- 参数卡中为每个平台列出的安装包、更新包、签名/校验文件和更新元数据均存在且非空。
- 下载资产大小合理；文件名与更新元数据一致。
- Actions 日志没有 token、证书或个人凭证泄露。

### 8.2 桌面端安装和更新检查

使用干净的测试账号或测试机，至少验证：

1. 下载并安装本次版本；确认未签名提示与发布说明一致。
2. 首次启动成功，数据库创建/导入符合约定。
3. 已安装旧版本时，应用能发现新版本、下载并安装，重启后版本号更新。
4. 更新前后的任务数据保留；应用退出时本地服务正常关闭。
5. 更新失败、无新版本和无网络时，界面有可理解的状态反馈。
6. 私有 Release 场景中，未授权用户不能获取安装包；授权用户的下载和更新链路按设计工作。未实现安全客户端认证时，不验收“应用内自动更新已支持”。

验收必须覆盖产品实际采用的交互路径：自动下载或用户确认下载、自动安装或用户重启安装。不要把框架默认行为当作已验收行为。

### 8.3 发布结论记录

分别记录 CI 构建结果、资产检查、干净安装、应用内更新和数据保留结果。仅当实际链路通过后，才写“桌面自动更新发布验收通过”。CI 绿色或 Release 资产齐全，只能证明构建/上传成功，不能代替客户端更新验收。

## 9. 常见失败处理

| 现象 | 优先检查 |
|---|---|
| 推 tag 后没有 Actions 运行 | tag 是否匹配 `v*`；workflow 是否存在于 tag 指向的 commit；tag 是否推送到了正确源码仓库 |
| 版本检查失败 | tag 去掉版本前缀后是否与项目版本字段完全一致；确认 workflow 检出的是 tag commit |
| 缺少 token 或 403 | 跨仓库 secret 名称是否准确；fine-grained PAT 是否授权目标 repo 的 Contents 写入；token 是否过期/被组织策略阻止 |
| Release 创建成功但上传失败 | Release 仓库地址是否正确；上传账号是否有写权限；资产是否存在且非空；检查 GitHub Release 的资产限制 |
| 422 或 Release 已存在 | workflow 是否先查询并复用 Release；tag 是否已经用于不同内容；确认是否可以安全地替换同名资产 |
| 应用提示没有更新 | Release 是否包含框架要求的更新元数据；元数据里的版本和资产文件名是否正确；更新源是否指向发布仓库；客户端能否访问该仓库 |
| 私有 Release 在 CI 上传成功但应用下载失败 | 这是 CI 凭证与客户端身份权限不同导致；不能把 Actions token 打进客户端。补齐安全用户认证/更新服务后再验收 |
| macOS 提示无法确认开发者或应用被阻止 | 检查发布是否未签名、公证；按发布说明使用系统允许方式。不要将绕过 Gatekeeper 描述为签名 |
| 新版本覆盖或破坏用户数据 | 停止继续发布；检查数据库是否误放安装目录、升级是否删除用户数据，并用旧版数据库副本复现/恢复 |

修复正式版本缺陷时优先发布新的补丁版本和新 tag。除明确确认资产未被用户使用且更新元数据一致外，不移动或重写已发布 tag。

## 10. 当前项目示例：轻序

源码、桌面构建和 Release 统一到 `xiaobaiyg09/qingxu`，公开前已备份并从分支和标签历史清理参考资料；主仓库承担源码与 Release。旧 `ai-native-task-manager-releases` 仅保留历史下载，迁移完成后不再作为新版本主发布入口。

workflow 使用 `permissions: contents: write` 和 `${{ github.token }}`，上传目标为 `${{ github.repository }}`，不再需要跨仓库 PAT。`package.json` 的 `build.publish` 指向主仓库，新客户端从主仓库读取更新。旧客户端仍指向原仓库，第一次迁移建议手动安装，不能假定其更新源自动改变。

macOS arm64 使用 ad-hoc 签名（identity 为 `-`）、afterSign 严格校验和最终 ZIP 解压校验；没有 Developer ID 签名及公证。临时签名不等于系统信任，自动安装更新仍未验收。构建先上传草稿资产；仓库为 PUBLIC 时才公开为最新版本，否则保留草稿，避免私有更新源被当作已公开发布。

### 本项目配置文件

- workflow：`.github/workflows/release-desktop.yml`
- 版本、安装包和 `publish` 仓库配置：`package.json`
- Electron 更新检查、用户数据目录和安装行为：`electron/main.ts`
- 安全 preload 更新接口：`electron/preload.ts`
- 自动更新/发布变更记录：`docs/features/feat-001-AI原生任务管理工具/changes/chg-20261224-001-桌面应用自动更新与发布流程.md`
- 未签名发布变更记录：`docs/features/feat-001-AI原生任务管理工具/changes/chg-20261224-002-发布未签名桌面版本.md`

## 11. 官方框架文档

新项目接入时重新核对所用框架版本的官方文档，尤其是 runner、产物名称、签名和 updater 规则。不要沿用过时的环境变量或 action 版本。

- [electron-builder v26 CLI 与构建目标](https://www.electron.build/v26/docs/cli/)
- [electron-builder v26 GitHub Actions](https://www.electron.build/v26/docs/features/github-actions/)
- [electron-builder v26 自动更新](https://www.electron.build/v26/docs/features/auto-update/)
- [electron-builder v26 跨平台构建](https://www.electron.build/v26/docs/features/multi-platform-build/)
- [Tauri v2 系统前置依赖](https://v2.tauri.app/start/prerequisites/)
- [Tauri v2 CLI](https://v2.tauri.app/reference/cli/)
- [Tauri v2 GitHub Actions 发布](https://v2.tauri.app/distribute/pipelines/github/)
- [Tauri v2 updater plugin](https://v2.tauri.app/plugin/updater/)
- [Tauri v2 macOS 签名和公证](https://v2.tauri.app/distribute/sign/macos/)
- [Tauri v2 Windows 签名](https://v2.tauri.app/distribute/sign/windows/)
- [Electron Notification API](https://www.electronjs.org/docs/latest/api/notification)
- [Electron dialog API](https://www.electronjs.org/docs/latest/api/dialog)
- [Electron globalShortcut API](https://www.electronjs.org/docs/latest/api/global-shortcut/)
- [Electron Tray API](https://www.electronjs.org/docs/latest/api/tray/)
- [Electron clipboard API](https://www.electronjs.org/docs/latest/api/clipboard)
- [Electron protocol API](https://www.electronjs.org/docs/latest/api/protocol/)
- [Tauri 官方插件和平台支持表](https://v2.tauri.app/plugin/)
- [Tauri JavaScript API](https://v2.tauri.app/reference/javascript/api/)
- [Tauri dialog plugin](https://v2.tauri.app/plugin/dialog/)
- [Tauri notifications plugin](https://v2.tauri.app/plugin/notification/)
- [Tauri global shortcut plugin](https://v2.tauri.app/plugin/global-shortcut/)
- [Tauri clipboard plugin](https://v2.tauri.app/plugin/clipboard/)
- [Tauri autostart plugin](https://v2.tauri.app/plugin/autostart/)
- [Tauri opener plugin](https://v2.tauri.app/plugin/opener/)
