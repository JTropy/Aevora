# Aevora 开发约定

Aevora 是跨越全球五千年的历史战略战棋游戏。当前交付物是可操作的地图原型。用户看重实机效果、放大后的地理细节，以及完整安装后无需联网的游戏体验。默认用简洁中文交流，开发、构建、验证由你执行。

## 接手时先看

1. [开发进度](docs/开发进度.md)说明已验证的版本、在做的工作、已知缺口和下一步。先看 `git status --short --branch` 与 `git log -5 --oneline`，确认工作区是否比交接记录更新。
2. [游戏设想与需求](docs/游戏设想与需求.md)区分用户决定与讨论提案。不要把参考游戏的全部玩法、候选架构或某个演示剧本当成用户已确认的规格。
3. [README](README.md)给出运行方式、地图操作、数据目录与许可。具体问题再查对应专题，尤其是[全球离线包](docs/全球离线包.md)、[校勘](docs/校勘.md)、[全球高程](docs/全球高程.md)、[全球水系](docs/全球水系.md)和[全球城邑](docs/全球城邑.md)。

## 工作范围

- 工程名 Aevora，字标 AEVORA，包名 `aevora`。旧名 EraAtlas 和山河纪仅见于历史记录、旧截图或兼容标识。高程缓存旧键保留用户已有数据。
- **不要修改 Kinora**，不依赖它的环境、工作台、素材库或远程流程。独立维护本项目。沿用[工作区目录约定](../AGENTS.md)，不要额外复制一套工程。
- 先辨认已有改动与正在执行的任务。`.work/` 可能有其他任务正在生成的资料，`AtlasData/` 可能是唯一的本地离线包。不要整目录清理、覆盖或把大包混入普通源码提交。只提交自己负责的路径。
- 仓库 https://github.com/JTropy/Aevora 按 GPL v3 公开，外部贡献走 PR，见[参与创作](CONTRIBUTING.md)。以下本机路径和其他项目的约定只适用于维护者的电脑。
- 外部资料记录来源、版本、覆盖与许可。遵守取数限制，禁止用在线地图服务拼抓全球离线包。推送、发布安装包、上传离线包或付费另需用户授权。

## 代码入口

| 修改目标 | 先读 |
| --- | --- |
| 界面、选点、时间轴、对照、快捷定位 | `web/app.mjs`、`layout.html`、`ui.css`、`destinations.mjs` |
| 地图图层、标注、区划线、城镇几何 | `web/map.mjs`、`labels.mjs`、`lines.mjs`、`town*.mjs` |
| 国家、分期、同点沿革、地块 | `web/core.mjs`、`domain.mjs`、`past.mjs`、`grid.mjs` |
| 地形、立体网格、近景绘制 | `web/terrain.mjs`、`relief-worker.mjs`、`surface.mjs`、`paint.mjs` |
| 高程与河网数据 | `web/highlands.mjs`、`tile-cache.mjs`、`hydro.mjs`、`world-water.mjs`。离线扩展查 `web/offline.mjs` 和 `tools/offline.mjs` |
| 近景地面、田林村落、州县城、人物模型 | `web/land/engine.mjs`、`people.mjs`（模型与关节）、`men.mjs`（人群绘制）、`ground.mjs`、`cover.mjs`、`features.mjs`、`towns.mjs`。推定道路由 `tools/roads.mjs` 生成 |
| 新增玩法、模组开关、总存档、公共时钟 | 先读[模组指南](docs/模组指南.md)。玩法一律放 `mods/<id>/`，从 `mods/_template/` 复制。宿主在 `web/host/`（`host.mjs`、`scope.mjs`、`saves.mjs`、`clock.mjs`、`roster.mjs`、`switches.mjs`），公用工具在 `web/kit/`。检查用 `npm run mods` 和 `tools/check-mods.mjs` |
| 城内玩法与近景 | `mods/fengxiang/`：`sim.mjs`（规则）、`scene.mjs`、`view.mjs`。街坊和建筑模型在 `web/kit/plan.mjs`、`mesh.mjs`。先读[凤翔府城原型](docs/凤翔府原型.md) |
| 大散关攻防 | `mods/sanguan/sim.mjs`（规则）、`ai.mjs`、`field.mjs`（战场与寻路）、`site.mjs`、`mesh.mjs`、`scene.mjs`、`view.mjs`。实玩检查用 `tools/check-pass.mjs`。先读[大散关攻防](docs/大散关攻防.md) |
| 凤翔府与大散关的来往 | `mods/guanzhong/sim.mjs`（共用时钟、派遣、结算）、`road.mjs`、`view.mjs`。每分钟的次序写在 `signUp`，登记到公共时钟 `web/host/clock.mjs`。实玩检查用 `tools/check-supply.mjs`，改动战局数值后用 `tools/balance.mjs` 重测难度。先读[两地相连](docs/两地相连.md) |
| 沿路村驿、渡口、险段、游兵 | `mods/guanzhong/country.mjs`（规则）、`web/land/props.mjs`（模型）、`cover.mjs`。勘测数据由 `tools/valley.mjs` 生成，实玩检查用 `tools/check-country.mjs`。先读[沿路山河村落](docs/沿路山河村落.md) |
| 树种、四季、名木、伐木与火攻 | `web/land/trees.mjs`、`cover.mjs`，`mods/ancient-trees/`（名木），`mods/guanzhong/woods.mjs`（规则）。实玩检查用 `tools/check-trees.mjs`，帧率单独跑 `rate`。先读[树木山林](docs/树木山林.md) |
| 关中州县、支路、远村、民房、崖壁 | `mods/guanzhong/plain.mjs`、`lines.mjs`（路网与名册）、`country.mjs`（规则）、`family.mjs`，`web/land/homes.mjs`（民房）、`rock.mjs`（崖壁）。勘测用 `tools/plain.mjs`，道路变动后先跑 `roads.mjs`、`valley.mjs`。先读[关中村县](docs/关中村县.md) |
| 数据与打包 | `web/data/`、`web/lib/`、`tools/build.mjs`、`tests/` |

同一行省略目录的文件都位于该行首个文件所在目录。`web/` 不得依赖具体模组。模组之间只能用对方的 `api.mjs`，并写进 `requires`。`mods/status.json` 的级别只由用户决定，不要自行提拔。改源码后重新构建，不直接编辑生成的 `Aevora.html`。

## 开发与验收

- 在项目根目录使用 Node.js 22.12 以上版本和 npm 锁文件。优先复用现有依赖，缺失时按 `打开Aevora.command` 的方式安装。启动器只在 HTML 缺失时构建，已有文件可能早于源码。
- 按修改范围验证。`npm test` 检查数据与逻辑，`npm run mods` 检查模组越界，`npm run build` 打包，`npm run smoke` 在独立的离线 Google Chrome 中加载刚构建的版本，操作并截图到 `.work/`。实际看受影响的截图，确认交互、控制台和网络。纯文档改动只需核对事实、链接与差异。
- 全球离线包有独立验收。先看 `AtlasData/` 中的清单、分区文件与打包时生成的 `index.js`。用 `node tools/verify-pack.mjs` 核对整包，再用 `node tools/check-offline.mjs` 专项检查本地加载。用空缓存、默认入口、断网运行，记录实际读到的地形与河网、缺失时的表现、安装体积。普通冒烟测试和联网截图都不能替代这项检查。
- 跨年代回归至少关注前 1 年到公元 1 年、开封 1100 与 1200 年、同一城市的不同时代。地图回归同时看关中与其他大洲，覆盖平原、山脉、河口、近景城镇和俯视/倾斜切换。
- 交付实机版本时给出可点开的本地入口、看效果的操作和实际验证范围。区分内置数据、邻接的离线包、浏览器缓存与在线补充。离线分区包不在 Git 中，换机前说明需要带走什么。

## 不要混淆的三组数据

- **史料与模拟**。年份无公元 0 年。全球按不晚于目标年的最近快照显示，中国按分期。历史面内的临时编号和同名标签都不能充当跨期政权 ID。未来的部队、占领、存档和 AI 逻辑应与历史参考图、镜头和渲染帧率分离。
- **显示与判定**。边线可平滑显示，归属按原始区域面与明确的点位校勘查询。H3 地块的层级和地址决定其身份。缩放改变显示层级时，不应迁移部队或改写控制权。
- **精度与表现**。显示网格间距、原始测绘精度、历史证据精度分别说明。现代河道、地表着色和示意城郭不能直接当作古代交通、地权、城市规模或防御力。

用户确认的新需求记入[设想与需求](docs/游戏设想与需求.md)，注明日期，只写结论，不抄用户原话。里程碑完成后更新[开发进度](docs/开发进度.md)，记录实际验证和遗留项。
