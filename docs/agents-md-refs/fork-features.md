# Orca 个人版功能清单

适用于 Windows 桌面端，按 `QIzerofreeze/orca` 的 `2197de1ca0` 核对。编号方便选功能。下表记录源码行为和建议，未修改任何偏好，也未逐项运行测试。旧配置、主机能力和团队策略可能影响实际可见项。

## 先试原版已有的选项

打开左侧应用栏的「…」→「自定义」（Customize），同一菜单可以连续勾选多项。取消勾选只隐藏按钮，已打开的页面会保留。恢复时回到同一菜单勾选即可。若未启用应用栏，可从下表中的设置页调整相应选项。

| 编号 | 导航按钮           | 新配置默认值 | 原版设置键              | 隐藏后仍要留意                                                    |
| ---- | ------------------ | ------------ | ----------------------- | ----------------------------------------------------------------- |
| 01   | 任务 Tasks         | 显示         | `showTasksButton`       | 「外观」也能调。只想减少平台数量，见 07。                         |
| 02   | 自动化 Automations | 显示         | `showAutomationsButton` | 「外观」也能调。定时任务继续运行，Bot 等入口仍可能打开此页。      |
| 03   | 产物 Artifacts     | 隐藏         | `showArtifactsButton`   | 「产物」中另有分享开关。隐藏不会撤销已有链接。                    |
| 04   | 技能 Skills        | 隐藏         | `showSkillsButton`      | 「分享技能」也能调。保留已安装技能和 Agent 分享偏好。             |
| 05   | 插件 Plugins       | 隐藏         | `showPluginsButton`     | 桌面端仍可从「设置 → 插件」访问，已启用的插件仍可贡献命令和面板。 |
| 06   | 移动端 Mobile      | 隐藏         | `showMobileButton`      | 「外观」也能调。已配对设备、连接方式和模拟器各自独立。            |

依据：[按钮映射](../../src/renderer/src/components/app-rail/app-rail-destinations.ts)、[新配置默认值](../../src/shared/settings/default-global-settings.ts)、[传统侧栏](../../src/renderer/src/components/sidebar/chrome/SidebarNav.tsx)、[外观设置](../../src/renderer/src/components/settings/appearance/AppearanceWindowSidebarSection.tsx)、[自动化调度](../../src/main/orcad/host-runtime/orcad-automations.ts)。

## 哪些选项会改变行为

若只想清爽一些，优先试 01–06。下列操作会改变选择范围、运行状态或其他设备的体验。更改前记下原值，尤其是默认 Agent 和主机名称。

| 编号 | 功能                 | 可用控制及影响                                                                                                                                                                                                    | 恢复或替代方案                                                                                  |
| ---- | -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 07   | 任务平台             | [任务设置](../../src/renderer/src/components/settings/tasks/TasksPane.tsx) 用 `visibleTaskProviders` 筛选 GitHub、GitLab、Linear、Jira。至少保留一个，隐藏默认来源会切换默认项。                                  | 重新勾选并检查默认来源。全部不用可隐藏 01。                                                     |
| 08   | 终端 Agent 列表      | [Agent 设置](../../src/renderer/src/components/settings/agents/launch/AgentLaunchSettingsCatalog.tsx) 用 `disabledTuiAgents` 排除选择器和自动启动候选。命令检测仍在，原生聊天的模型列表另查。                     | 重新启用后检查 `defaultTuiAgent`。只想开空终端可以选 `blank`。                                  |
| 09   | 自动化执行           | 主机按任务的 `enabled` 状态调度。要暂停后续执行，逐项停用并单独检查当前运行。                                                                                                                                     | 重新启用原任务。删除会连运行历史一起删除。                                                      |
| 10   | Bots 与连接器        | [Bots 主机开关](../../src/renderer/src/components/settings/bots/BotSettingsGroups.tsx) 影响该主机所有配对设备的消息和自动化。文件、记忆和聊天保留。                                                               | 确认主机后再开，受团队策略限制。只想隐藏本机入口时不要改此开关。                                |
| 11   | 插件运行             | [插件设置](../../src/shared/plugins/plugin-system-settings.ts) 的 `disabledPlugins` 控制单个插件，`pluginSystemEnabled` 还影响发现和面板。                                                                        | 优先停单个插件，重新启用后核对权限、快捷键和面板。                                              |
| 12   | 应用栏与活动中心     | [应用栏开关](../../src/renderer/src/components/app-rail/AppRailExperimentalSetting.tsx) 关闭时也会关闭活动中心。只想节省宽度可用 `appRailAutoHide`。                                                              | 先恢复应用栏，再按原偏好恢复[活动中心](../../src/renderer/src/lib/activity-center-enabled.ts)。 |
| 13   | 桌面宠物             | [实验性设置](../../src/renderer/src/components/settings/advanced/ExperimentalPane.tsx) 的 `experimentalPet` 关闭时卸载宠物浮层。                                                                                  | 原处重新开启。                                                                                  |
| 14   | Agent 看板与协作面板 | `experimentalAgentDashboardPopout` 与 `experimentalOrchestrationPanel` 分别控制监控看板和协作面板，入口受版本和实验条件限制。                                                                                     | 各自恢复，不修改正在运行的 Agent 或审批规则。                                                   |
| 15   | 对外分享             | [产物分享](../../src/renderer/src/components/settings/artifacts/ArtifactsSettingsPane.tsx) 与[技能分享](../../src/renderer/src/components/settings/skills/sharing/ShareSkillsSettingsPane.tsx) 有独立权限和策略。 | 单独检查已分享链接和主机策略，不能依靠隐藏按钮收回权限。                                        |

[全局设置定义](../../src/shared/settings/global-settings-types.ts)记录了字段语义和旧版兼容逻辑。[终端 Agent 标识列表](../../src/shared/agent-launch/catalog/tui-agent.ts)列出可识别类型，本机实际可用项取决于安装和配置。

## 需要定制时，先选要隐藏的具体入口

以下是按用途归类的主要模块。**可隐藏**指可以考虑做局部显示偏好，仍需检查其他入口。**条件隐藏**指要先处理已有会话、依赖或回退页面。**保留**指建议保留基础能力。表中没有承诺每项都有现成总开关。

| 编号 | 功能与用途                          | 建议     | 依赖和边界                                                                      |
| ---- | ----------------------------------- | -------- | ------------------------------------------------------------------------------- |
| 16   | 项目、文件夹、工作区、Git 工作树    | 保留     | 新建、切换、恢复和清理共用工作区身份。普通文件夹也要能用。                      |
| 17   | 工作区卡片、分组、固定项、看板      | 可隐藏   | 可减少卡片字段和布局按钮，保留当前工作区入口和未读提示。                        |
| 18   | 文件树、搜索、编辑器、Markdown 预览 | 保留     | 文件跳转、差异审阅和 Agent 打开文件都依赖这些路径。可单独精简预览工具。         |
| 19   | Git、分支、提交、差异与审阅         | 保留     | 本地 Git 与在线任务平台分开处理。关闭 01 不影响本地 Git。                       |
| 20   | PR、检查结果、代码托管平台集成      | 条件隐藏 | 分开处理 PR 检查、工作区检查和代码审阅。隐藏面板不会停止后台刷新。              |
| 21   | 端口面板与本地服务                  | 可隐藏   | 保留终端进程、转发管理和浏览器打开链接的路径。                                  |
| 22   | 终端、Shell、快捷命令、浮动终端     | 保留     | 可单独精简快捷命令或浮窗。终端进程承载命令行 Agent，关闭标签可能结束任务。      |
| 23   | 原生聊天、模型、权限、会话历史      | 保留     | 可收起历史面板。保留工具审批、会话恢复、账号切换和错误提示。                    |
| 24   | AI 服务账号、用量与状态栏           | 条件隐藏 | 仅精简用量展示，保留登录、限额和认证失败提示。                                  |
| 25   | 内置浏览器、配置文件、网页操作      | 条件隐藏 | 可隐藏新建按钮。先检查已有网页标签、外链打开方式、Agent 浏览器命令和 SSH 路由。 |
| 26   | SSH 主机与远程 Orca 服务器          | 条件隐藏 | 两种连接分别判断。保留现有远程工作区的重连、断开与凭据管理路径。                |
| 27   | Windows 本机与 WSL                  | 条件隐藏 | 先核对默认运行环境、发行版、路径和账号位置。隐藏切换器不会迁移项目。            |
| 28   | 手机配对、远程访问、模拟器          | 条件隐藏 | 分开处理配对和模拟器。保留设备撤销入口，隐藏 06 不会断开设备。                  |
| 29   | MCP、工具与外部集成                 | 条件隐藏 | 先查 Agent、Bot 和插件引用。保留授权、撤销与故障提示。                          |
| 30   | 语音输入与电脑操作                  | 条件隐藏 | 分别检查快捷键、麦克风和系统权限。隐藏图标不改变授权状态。                      |
| 31   | 通知、活动提示、统计、引导          | 可隐藏   | 可先精简统计和引导，保留等待审批、失败和需要用户处理的提示。                    |
| 32   | 设置搜索、快捷键、隐私、更新与诊断  | 保留     | 为恢复隐藏项、处理更新和排障留入口，单独管理遥测与隐私偏好。                    |

## 后续改动怎么验收

1. 记录目标编号、当前值、要隐藏的位置和仍需保留的入口。只改开发版，未指定的功能沿用原行为。
2. 对照[设置导航](../../src/renderer/src/components/settings/navigation/useSettingsNavigationMetadata.ts)、[快捷键目录](../../src/renderer/src/components/settings/shortcuts/shortcut-definition-catalog.ts)、菜单、命令和页面跳转。只隐藏按钮时允许其他入口继续工作。若要求禁用执行，另查主进程和主机服务。
3. 检查[右栏项目](../../src/renderer/src/components/right-sidebar/activity-bar/right-sidebar-default-activity-items.ts)与[上下文过滤](../../src/renderer/src/components/right-sidebar/activity-bar/use-right-sidebar-activity-items.ts)。每种上下文至少留一个有效标签，否则[标签回退逻辑](../../src/renderer/src/components/right-sidebar/activity-bar/right-sidebar-effective-tab.ts)会抛错。覆盖普通文件夹、Git 工作树及受影响的远程或 Bot 页面。
4. 在独立开发配置里验证开启、隐藏、重启和恢复。恢复时只清除对应定制，保留用户原有选择、授权和数据。同步上游后复查默认值、条件和新增入口。

示例选择：隐藏 01、02，08 只显示 Codex 和 Claude Code，保留 25，26 仅隐藏新建连接入口。该示例不会自动生效。

## 本地定制功能

「设置 → 统计和使用情况」在本机桌面端只显示新版「用量」，不加载旧概览、单个 Agent 统计页和 Orca 统计卡片。远程主机和没有本机扫描接口的客户端保留原版页面。要恢复原版，移除 [StatsPane](../../src/renderer/src/components/stats/StatsPane.tsx) 中的 UsageDashboard 分支和对应导入即可。

[用量面板](../../src/renderer/src/components/stats/dashboard/UsageDashboard.tsx) 可按服务商、时间和模型查看最近 90 天的数据。[后台扫描器](../../src/main/stats/local-usage/scan.ts) 只读本机 Agent 日志，按请求去重后按小时汇总。数据包括其他客户端写入相同目录的会话。无需安装 T3 Code。费用优先使用日志金额，其次使用离线模型价格估算，无价格的用量单独标记。

再次进入时先显示上次汇总。60 秒内复用结果，超过 60 秒或进入下一个整点后在后台更新，手动刷新可立即检查日志。重启后会先读取最近 24 小时内生成的汇总。开发配置的 `local-usage` 目录保存汇总和逐文件用量缓存，不保存聊天内容。Codex、Claude、Grok 日志支持从完整行续读，其他来源按文件更新。关闭应用后只移除该目录即可重建缓存。

Antigravity 的 Gemini 4 Neon、Hydrogen、Carbon、Argon 按基础模型估算 API 费用，明细保留日志中的推理档位。更新离线价表后会重新计算汇总，无需清空会话缓存。费用仅供对比，不代表订阅扣费。

## 侧栏无项目对话

桌面版在搜索下方提供“新建对话”，也可以点“无项目”右侧的加号。使用已启用的本机聊天智能体，优先使用默认智能体。新建但尚未发送任何消息的对话作为草稿保留，不会出现在左侧「无项目」列表中；切换到其他会话、关闭草稿标签或重启应用后再点“新建对话”，会复用同一个未开始的空白会话并从 IndexedDB 恢复输入框中已输入的内容（且并发点击去重，不会在数据库中堆积空记录），直到发出第一条消息后才成为左侧列表中的独立对话。选中项目或点击返回箭头可切回工作区，关闭最后一个无项目对话会自动返回工作区。无项目对话下也可打开右侧边栏，仅显示通用面板（会话历史与已安装的插件面板），隐藏文件树、Git、PR 检查和端口等依赖工作区的标签，切回项目时自动恢复原标签状态。

[无项目分组](../../src/renderer/src/components/sidebar/chrome/ProjectlessChatSection.tsx) 紧贴“项目”下方，与“项目”同级，两者均可独立折叠（桌面端即使隐藏 Bots 时“项目”也可折叠）；“项目”栏与隐藏项目列表将原彩色双字母图标改为单色文件夹图标，项目行悬停时采用与工作树卡片一致的圆角高亮样式，并将工作树名称起点与所属项目名称起点对齐（[SectionHeader](../../src/renderer/src/components/sidebar/worktree-list/rows/SectionHeader.tsx)、[HiddenProjectsSectionSurface](../../src/renderer/src/components/sidebar/hidden-projects/HiddenProjectsSectionSurface.tsx)、[indentation](../../src/renderer/src/components/sidebar/worktree-list/rows/indentation.ts)）；侧栏内 Bots、项目与无项目对话按统一整体滚动，不再出现局部嵌套滚动条。无项目对话（含已归档列表）默认分批渲染（每批 25 条），滚动接近侧栏底部时自动继续加载，也可点击底部按钮手动展开。按新建时间倒序显示打开和已保存的无项目对话（包括关闭标签和重启后保留的历史会话）。标题和智能体图标沿用原生聊天信息。点击标题打开或恢复同一会话，点击分组名折叠，新建对话会自动展开。关闭标签页后该对话保留在侧栏中；未悬停时行尾像项目卡片一样显示距离上次对话的相对时间，鼠标悬停或键盘聚焦该行时切换为删除（×，靠左）与归档（已归档项显示恢复，靠最右）两个图标按钮：归档仅收起空闲标签并从默认列表隐藏（保存在本机配置 `localStorage` 中），运行中任务会提示先等待或停止；通过「无项目」标题栏右侧的筛选按钮可勾选「显示已归档对话」，开启后已归档对话以偏灰偏暗的标题样式一同列出，点击即可重新打开并自动取消归档；删除会强制二次确认、停止对应智能体并从 Orca 永久删除会话记录，同时保留 `Default` 目录中的 Markdown 副本和工作文件。右侧「智能体」会话历史同步该归档状态：仅当无项目对话处于已归档状态时才显示「恢复对话」按钮，点击后取消归档回到左侧「无项目」栏。要隐藏分组可移除 [Sidebar](../../src/renderer/src/components/sidebar/index.tsx) 中的 `ProjectlessChatSection` 及其导入。搜索下方的入口由 [SidebarNav](../../src/renderer/src/components/sidebar/chrome/SidebarNav.tsx) 中的 `ProjectlessChatButton` 控制。

- [新对话目录](../../src/main/runtime/repositories/projectless-chat-directory.ts) 使用与“新建项目”相同的本机父目录，支持本机路径覆盖。在该目录下创建或复用 `Default`，不注册项目、不初始化 Git，也不改浮动终端设置。新对话共用工作文件，已有会话保留启动时的路径。
- [对话文本副本](../../src/main/runtime/agent-session/installation/projectless-chat-transcripts.ts) 在每轮结束后将用户和助手的文字写入 `Default/projectless-<会话 ID>/<序号>.md`。不复制附件、工具输出或推理块。副本是明文，其他能访问该目录的程序也能读取，删除原会话不会自动删除副本。Orca 仍从原生会话数据库恢复对话。

## 每轮对话用量

原生聊天在每轮最终回复下方显示 [Token 用量和平均速度](../../src/renderer/src/components/native-chat/usage/NativeChatTurnUsage.tsx)。Claude 读取结果帧，并合并本轮内转发的子智能体消息用量（按消息 ID 去重，无转发消息时回退到 `task_notification` 汇总）；Codex 按同一轮主线程与子智能体线程的用量变化分别做差合并（上下文占用环仍只统计主线程）；ACP（含 Antigravity）使用支持该字段的智能体返回的用量，并在轮次结束时将当前会话激活模型写入 `turnTokens.model` 以供模型展示与离线计费。总量包含主会话与子智能体的输入和输出，详情浮层在存在子智能体消耗时额外显示「子智能体」明细；多模型协作（如主线程与子智能体使用不同模型）按各模型分别套用[离线价表](../../src/shared/diagnostics/usage-pricing.ts)后求和估算费用。速度使用输出 Token 除以整轮耗时（包括工具等待）。点击用量按钮展开或收起模型、缓存、子智能体、速度与费用明细。多次调用按平均输入量选择价格档位。缺少模型价格或本轮用量时显示“—”。没有用量时，按可见回复文字粗估输出并标注，缺少有效时长则隐藏速度。该显示不扫描本机日志。要隐藏它，移除原生聊天助手行中的 `NativeChatTurnUsage`，同时移除对应的高度预留。

## 禁用官方应用内自动更新

个人魔改版通过 Git 同步上游更新，[updater-service.ts](../../src/main/updater/updater-service.ts) 中的 `DISABLE_IN_APP_AUTO_UPDATE = true` 禁用了本机桌面端的官方自动更新检查、下载、安装和版本列表拉取，防止官方安装包覆盖本地魔改。手动点击检查更新会直接返回无更新状态，不影响远程主机更新接口。要恢复官方更新，将该常量改回 `false` 即可。

## 底部使用量栏优先显示 5h 额度

底部状态栏与使用量浮层的精简视图（[usage-headline-sections.ts](../../src/renderer/src/components/status-bar/usage/usage-headline-sections.ts)）在存在 5 小时额度窗口（`windowMinutes === 300`，如 Codex、Claude、Antigravity Gemini 的 5h 窗口）时优先展示 5h 额度及其重置倒计时，不再被更高消耗比例的周额度覆盖；无 5h 窗口的服务商仍按原逻辑显示最紧张窗口。
