# dsh-fl-bash

把 **fl_bash**（Windows x64 上的 Bash 兼容 shell 工具）做成 DSH 标准插件（bundle）：在 DSH 的「插件 → 添加插件」里填 GitHub 地址安装、打开开关后，在 **所有内置 Agent 模式**里都能直接调用 `fl_bash`，并让它替代原来的 PowerShell 工具。

- 工具名：`fl_bash`（不占用 `bash` / `pwsh` / `run_code`）
- 平台：**Windows x64**（包内自带 `flash-sh.exe`，不依赖 Git Bash / WSL / MSYS2）
- 运行时依赖：无；安装脚本：无
- 兼容的 DSH：`^0.4.0-rc.2`（本仓库在 DSH `0.4.0-rc.2` 上实测）
- 上游实现：基于 [LarryE135/dsh-flash-presets](https://github.com/LarryE135/dsh-flash-presets) 的 `plugins/flash-sh`（fl-bash `1.2.3`，解释器 flash-sh `1.2.3`，MIT）

## 安装（在 DSH 里输入 GitHub 地址）

### 插件页（推荐）

1. 打开 DSH → 侧边栏 **插件** → **添加插件**。
2. 输入下面任意一个地址：
   - `https://github.com/desmond111/dsh-fl-bash`
   - `github:desmond111/dsh-fl-bash`
   - `https://github.com/desmond111/dsh-fl-bash.git`
3. 点 **安装** 并等它完成（页面弹出「已安装 / 版本 1.0.0」）。
4. **打开启用开关**：DSH 对第三方插件默认先装不启用——点安装弹窗里的 **立即启用**，或在下方「已安装插件」里找到 **「fl-bash 全模式 Bash 工具」** 卡片，把右侧开关拨到开。
   - 开关打开后，bundle 会追加进 profile `package.json` 的 `dsh.profile.bundles` 列表末尾，排在官方 `@deepseek-ai/dsh-web-app` 之后，从而覆盖官方预设。
   - 启用 HMR 的 Web profile 会**立即生效、无需重启**：点进详情页，「包含的组件」应显示 `共 1 个 · 1 运行中`。没有 HMR 或桌面端提示需要重启时，完全退出后重新打开即可。
5. 新开一个会话，无论选标准、聊天、PTC、极简还是 Cordis 模式（以及生成补丁时本机已安装且兼容的 Claude Code 模式），模型都能看到并调用 `fl_bash`。

> 固定到某个提交：`https://github.com/desmond111/dsh-fl-bash#<40 位 commit SHA>`。
>
> **GitHub 连不上时**：DSH 安装 Git 来源的插件会让 pnpm 走 `git` 拉取仓库，安装前还有一道 `git ls-remote` 预检查（默认 5 秒超时）。这台机器必须能通过 git 访问 GitHub。如果 `github.com` 直连不通，DSH 的 git 安全检查会过滤 `GIT_CONFIG_*` 环境变量，所以要把加速映射写进 git 配置（第三方加速，自担风险）：
>
> ```powershell
> git config --global url."https://ghproxy.net/https://github.com/".insteadOf "https://github.com/"
> # 用完后取消：
> # git config --global --unset url."https://ghproxy.net/https://github.com/".insteadOf
> ```

### 命令行

```powershell
dsh plugin --profile web add https://github.com/desmond111/dsh-fl-bash
```

（`dsh plugin` 会把参数转发给 profile 目录里的 pnpm；profile 名换成你自己的。）

### 关闭或卸载后，会自动换回 PowerShell 吗？

**用整个插件的开关关闭、或卸载，都会自动换回 PowerShell。** 三种操作的区别如下：

| 操作 | 作用位置 | 关闭/卸载后 |
|---|---|---|
| 关闭插件卡片上的大开关（或详情页右上角开关） | 从 `package.json` 的 `dsh.profile.bundles` 移除本 bundle | `cordis.patch.yml` 和 `presets.patch.yml` 两层补丁一起退出组合 → 各预设回退到官方默认，**PowerShell 自动恢复**，`fl_bash` 消失；包文件保留在磁盘，随时可再打开开关 |
| 卸载（详情页「卸载」按钮，或命令行 `dsh plugin --profile web remove dsh-fl-bash`） | 先从 `dsh.profile.bundles` 移除并卸载运行时，再执行 `pnpm remove` | 同上，**PowerShell 自动恢复**，包文件一并删除 |
| 只关详情页「包含的组件」里 `dsh-fl-bash` 那一行的小开关 | 只往 profile 的 `cordis.patch.yml` 写一条 `disabled: true` | **不会换回 PowerShell！** 工具不注册了，但 `presets.patch.yml` 仍在禁用 PowerShell，结果会变成 `fl_bash` 和 `pwsh` **都用不了**。请用上面整个插件的开关 |

生效时机：

- **启用了 HMR 的环境（如默认 Web profile）**：重组合立即发生；但**已经开始过的旧会话保留原工具集**，**新开会话**（或在空白未发消息的会话里重选模式）才会看到 PowerShell 回来、`fl_bash` 消失。
- **未启用 HMR 或桌面端启动期加载的 bundle**：需要**完全退出并重启 DSH** 才会恢复。

两个例外（如果你的环境做过以下改动，恢复可能被挡住）：

1. **在「设置 → Agent 预设」里用编辑器保存过这些预设，或手改过 profile 的 `cordis.patch.yml`**：DSH 会把完整 `config.plugins` 写进 profile 的 `cordis.patch.yml`，而 profile 补丁层优先级高于任何 bundle。卸载后这份用户层覆盖仍在，里面若固化了 `tool-pwsh: disabled: true`，PowerShell 就不会自动回来——到 `profiles/<你的 profile>/cordis.patch.yml` 里把对应的 `preset-*` 覆盖段删掉即可恢复。
2. 若 profile 的 `cordis.patch.yml` 里残留了一条只针对 `id: dsh-fl-bash` 的 `{ id: dsh-fl-bash, disabled: ... }` 小开关记录，插件卸载后 DSH 只会打一条“找不到该条目”的 warning 并跳过，不影响运行，也可以顺手删掉。

## 安装后发生了什么

本包是一个 DSH bundle，`package.json` 的 `dsh.bundle.patch` 指向两份补丁：

| 补丁 | 作用 |
|---|---|
| `cordis.patch.yml` | 插入 Host 行 `dsh-fl-bash`（name `dsh-fl-bash`），`config.enabled: true`（bundle 开关打开即启用 fl_bash） |
| `presets.patch.yml` | 由 `scripts/sync-presets.mjs` 从当前 DSH 官方预设生成：给 Chat 的白名单加 `fl_bash`，并禁用各模式里的 PowerShell shell 行，让 `fl_bash` 成为唯一 shell |

`presets.patch.yml` 由 DSH `0.4.0-rc.2` 自带的 5 个预设生成，覆盖这 5 个内置模式（若生成时 profile 里装有 `dsh-claude-preset`，也会一并生成 `preset-claude-code`）：

| Agent 模式 | 预设行 | 如何接上 fl_bash | 原 PowerShell shell |
|---|---|---|---|
| 标准 | `preset-standard` | 继承 Host 的 native 根注册表 | `tool-pwsh` 已禁用 |
| 聊天 | `preset-chat` | 预设的 `tool-registry-native` 白名单加入 `fl_bash` | 本来就没有 |
| PTC | `preset-ptc` | PTC 根把 Host 工具生成为 SDK 绑定 `fl_bash` | `tool-pwsh` 已禁用 |
| 极简 | `preset-minimal` | 继承 Host 的 native 根注册表 | `persistent-pwsh` 已禁用（终端后端保留） |
| Cordis | `preset-cordis` | 继承 Host 的 native 根注册表 | `tool-pwsh` 已禁用 |
| Claude Code（可选，需已安装 `dsh-claude-preset`） | `preset-claude-code` | 继承 Host 的 native 根注册表 | `tool-pwsh` 已禁用 |

补充说明：

- **自定义 / 第三方预设**：没有 `allow` 白名单的预设会自动继承 Host 注册的 `fl_bash`，无需改动；如果某个自定义预设像 Chat 一样用 `allow: [...]` 限定工具，需要把 `fl_bash` 加进那个列表（照 `presets.patch.yml` 里 `preset-chat` 的写法）；如果它还带自己的 pwsh 行，想让 `fl_bash` 成为唯一 shell 就照其它预设那样把那一行 `disabled: true`。
- **你在 profile 里自己改过的预设优先**：DSH 的 profile 补丁层最后应用。如果你在 `cordis.patch.yml` 里改过某个预设，你的版本会覆盖本 bundle 的版本（这时该模式可能仍是 pwsh + fl_bash 并存）。
- **Claude Code 模式**：只有在运行 `sync-presets.mjs` 时 `--profile-dir` 指向的 profile 里装了 `dsh-claude-preset`，补丁才会包含 `preset-claude-code`（旧版 `dsh-claude-preset` 引用的 `dsh-workflow-ptc` 等包在 DSH 0.4 已移除，需搭配兼容 DSH 0.4 的版本）。没装该预设时不生成对应条目，DSH 也不会产生找不到行的 warning。
- **和上游 `fl-bash` / `dsh-flash-presets` 共存**：本包沿用上游的进程内协调器（同一个 `fl_bash` 只会注册一次；`dsh-flash-presets` 的 fl-bash 组件行优先，本包的行会让位并写日志）。同时安装时本包的行 id `dsh-fl-bash` 不会和上游的 `fl-bash-standalone` 撞 id。

## 配置

配置写在 profile 的 `cordis.patch.yml`（注意 DSH 的 patch 会**整体替换**该行的 `config`，要保留的字段需一起写上）：

```yaml
- id: dsh-fl-bash
  config:
    enabled: true
    timeoutMs: 120000
    maxTimeoutMs: 600000
    maxOutputBytes: 30000
    approval: sandboxed
    approvalMemory: session
    sandbox: auto
```

| 字段 | 默认 | 说明 |
|---|---|---|
| `enabled` | 行配置里是 `true`（安装即启用） | 总开关；环境变量 `DSH_FL_BASH=0` / `1` 覆盖它（旧名 `DSH_FLASH_SH` 仍认） |
| `binPath` | 包内 `vendor/win32-x64/flash-sh.exe` | 换用别的 flash-sh 可执行文件（也可用环境变量 `DSH_FL_BASH_BIN`）；空字符串 = 用内置 exe |
| `timeoutMs` | `120000` | 单次调用默认超时；到点整棵进程树被杀，退出码 124 |
| `maxTimeoutMs` | `600000` | 模型可请求的最大超时 |
| `maxOutputBytes` | `30000` | stdout / stderr 各自回传上限：保留开头和结尾各一半（按 UTF-8 字符边界），中间写明省略了多少字节；完整输出写到临时文件并回传路径 |
| `encoding` | `utf-8` | 控制工具如何返回输出。默认校验 UTF-8，`raw` 返回原始字节；调用时的同名参数优先，只对本次生效 |
| `approval` | `sandboxed` | 何时请求审批：`sandboxed`＝会话权限不是「完全访问」时；`read-only`＝只在会话为只读时；`off`＝从不（风险见下文） |
| `approvalMemory` | `session` | `session`＝同一会话里批准过的命令名与特征不再问，纯只读命令免问（危险命令除外）；`off`＝每次都问 |
| `sandbox` | `auto` | `auto`＝有 DSH 沙箱（`ctx.sandbox`）时在沙箱里运行，审批对齐 DSH 原生 shell；沙箱不可用时自动退回按命令审批。`off`＝始终按命令审批、不进沙箱。环境变量 `DSH_FL_BASH_SANDBOX=0` / `1` 覆盖 |
| `exitDrainGraceMs` | `400` | 根进程退出后的静默等待时间（毫秒）。可用 `DSH_FL_BASH_EXIT_DRAIN_GRACE_MS` 覆盖 |
| `exitDrainMaxMs` | `2000` | 根进程退出后总共最多等待的毫秒数。可用 `DSH_FL_BASH_EXIT_DRAIN_MAX_MS` 覆盖 |
| `allowNonWindows` | `false` | 仅供开发验证：非 Windows x64 也注册（需配 `binPath`）；普通用户不要开 |

`DSH_FL_BASH=0` 可以强制关闭工具；不要把 `DSH_*` 变量写进 `.env`（DSH 启动器拒绝 `.env` 里出现任何 `DSH_*` 变量）。默认启用单预热待命进程（`flash-sh --standby`，60 秒无调用自动退出），设 `DSH_FL_BASH_NO_STANDBY=1` 可关闭。

## 安全提示与审批

- **默认 `sandbox: auto`**：存在 DSH 沙箱提供者时，每次执行都通过 `ctx.sandbox.confine(...)` 包一层再启动，和原生 shell 用同一套会话沙箱策略；只读 / 工作区可写 / 完全访问下的文件效果与审批流程和原生 pwsh 一致。
- **默认 `approval: sandboxed`、`approvalMemory: session`**：非完全访问会话里，需要升级沙箱权限的命令、写会被当代码/配置执行的路径、解包、`sh -c`/`eval`/命令替换等会请你审批；纯只读命令免问，批准按命令名在会话内记忆（升级审批只对当次生效）。
- **`approval: off` 有风险**：在沙箱不可用时命令会在沙箱外直接运行且不问；`sandbox: off` 则完全按命令审批、不进沙箱。
- 输出超过 `maxOutputBytes` 时只回传头尾，中间省略；完整输出在临时 spill 文件里（24 小时后清理）。
- 分类器覆盖的命令很广，完整名单和已知差异见上游 README：<https://github.com/LarryE135/dsh-flash-presets/blob/main/plugins/flash-sh/README.md>。

## 兼容性与升级

- `engines.dsh` 是 `^0.4.0-rc.2`：DSH 0.4.x 可以安装，0.3.x 或 0.5.0 及以上会被 DSH 的版本检查拒绝，避免把新版预设声明套到旧版本上。
- `presets.patch.yml` 是**从某个 DSH 版本生成**的快照。升级 DSH 后，在装了新版 DSH 的机器上重新生成并发布：

  ```powershell
  node scripts/sync-presets.mjs --dsh "<DSH 安装目录>\cli\node_modules\@deepseek-ai\dsh" --profile-dir "<DSH_HOME>\profiles\web"
  node scripts/sync-presets.mjs ... --check   # 只检查是否最新，不写文件
  ```

  如果是桌面版（Desktop），DSH 包在 `app.asar` 归档里，普通 `node` 读不到，要用 DSH 自带的 Electron 以 Node 模式运行：

  ```powershell
  $env:ELECTRON_RUN_AS_NODE = "1"
  & "<DeepSeek Harness.exe 路径>" scripts/sync-presets.mjs --dsh "<...>\app.asar\dsh\node_modules\@deepseek-ai\dsh" --profile-dir "$env:USERPROFILE\.dsh\profiles\desktop"
  Remove-Item Env:\ELECTRON_RUN_AS_NODE
  ```

  脚本直接读取已安装 DSH 自带的 `dsh-web-app/presets/*.patch.yml`（以及可选的 `dsh-claude-preset`），不会把预设硬编码在脚本里。生成后按需更新 `package.json` 的 `engines.dsh` 并重新提交。
- 包声明了 `os: ["win32"]`、`cpu: ["x64"]` 与 `dsh.bundle.platforms: ["win32"]`；非 Windows x64 宿主上 DSH 会拒绝激活，不会注册任何工具。
- 本包没有运行时依赖、没有 `install` / `prepare` / `postinstall` 脚本，不会触发 pnpm 的 `allowBuilds` 拦截。

## 开发

```powershell
# 单元 / 对抗 / 沙箱 / 输出等自测（Windows x64 会顺带测随包引擎）
node test/run.mjs

# 加上真实 DSH 宿主包的注册与执行自测
$env:DSH_HOST_NM = "<DSH 安装目录>\cli\node_modules"
$env:FLASH_SH_TEST_BIN = (Resolve-Path ".\vendor\win32-x64\flash-sh.exe").Path
node test/run.mjs
```

桌面版（Desktop）要在 `app.asar` 上跑完整自测时，同样需用 DSH 自带的 Electron 以 Node 模式执行（同时设好上面两个变量，`DSH_HOST_NM` 指向 `...\app.asar\dsh\node_modules`；不要提前用 `Resolve-Path` 解析 asar 内部路径，也不要用 `&` 而不加 `Start-Process -Wait` 调用 GUI 子系统的 Electron）。

目录：

| 路径 | 内容 |
|---|---|
| `lib/index.js`、`lib/fl-bash/` | 上游 fl-bash 1.2.3 插件实现（原样保留，仅作为 `dsh-fl-bash` 的入口导出） |
| `vendor/win32-x64/flash-sh.exe` | 上游随包的 flash-sh 1.2.3 解释器（Windows x64）及 `.sha256` |
| `cordis.patch.yml` | Host 启用行 |
| `presets.patch.yml` | 由脚本生成的预设补丁（勿手改） |
| `scripts/sync-presets.mjs` | 从已安装 DSH 重新生成 `presets.patch.yml` |
| `locale/zh.json`、`locale/en.json` | 插件页标题与简介 |
| `icon.svg` | 原创图标（终端 + 闪电） |
| `test/` | 自测（来自上游，包结构断言按本仓库改写） |
| `LICENSE`、`NOTICE`、`THIRD_PARTY_*` | 上游 MIT 许可与第三方组件声明 |

## 致谢与许可

- fl-bash / flash-sh 的作者是 [LarryE135](https://github.com/LarryE135)，原始仓库：[LarryE135/fl-bash](https://github.com/LarryE135/fl-bash)、[LarryE135/dsh-flash-presets](https://github.com/LarryE135/dsh-flash-presets)。
- 本仓库保留上游的 MIT `LICENSE`、`NOTICE` 与第三方许可文本；打包、全模式预设接线和图标为本仓库新增。
- 许可证：MIT。
