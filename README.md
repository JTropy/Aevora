# Aevora

[English](README.en.md)

Aevora 是一款以全球五千年历史为背景的战棋模拟游戏。2026 年 12 月 26 日正式立项，当前可体验交互地图原型，涵盖地形、城邑、政权疆域和技术变迁。完整战棋玩法尚在规划中。

Aevora 按 [GPL v3](LICENSE) 开源，欢迎一起创作。改代码、校勘史料、做模型、提玩法都可以，先看[参与创作](CONTRIBUTING.md)。新玩法做成可开关的模组，见[模组指南](docs/模组指南.md)。

## 运行

需要 Node.js 22.12 以上版本和 Google Chrome，已在 macOS 验证。

```bash
npm ci
npm run build
```

然后用 Chrome 打开生成的 `Aevora.html`。macOS 也可以双击 [打开Aevora.command](打开Aevora.command)，它会自动安装依赖并构建。

默认离线启动。仓库不含[全球离线包](docs/全球离线包.md) `AtlasData/`，没有它也能运行，只是关中以外的近景较粗。已有离线包时，把它与 HTML 放在一起。手动开启联网精细地图后才会按视野请求 AWS 高程与 OpenFreeMap 矢量地图。

「近景」入口会列出本机已有的高程档位。选勃朗峰或马丘比丘山谷，点「近看此地」继续放大，按 T 切换俯视。详见[精细地形与安装进度](docs/精细地形.md)。

![Aevora 全球地图](docs/Aevora.jpg)

## 功能模组

凤翔府、大散关、关中村县和名木都是模组，在「图层」→「功能模组」里开关。关掉后存档保留。别人新做的模组先进实验区，默认关闭。

## 凤翔府城原型

在大地图上对准凤翔府一直放大，就到街坊和院落，城和河、路、田野建在同一片地形上。也可以点「近景」里的「北宋关中」，再点「近看城中街坊」。可以点选每座民居，断粮、放火、建仓并看到后果。详见[凤翔府城原型](docs/凤翔府原型.md)。

![凤翔府全城](docs/凤翔府全城.jpg)

## 大散关攻防

搜索「大散关」，点「指挥大散关攻防」，或在大地图上一直放大到关城。守关或攻关任选，守军要撑到第四日攻军退走。山谷是真实地形，战事是虚构的。详见[大散关攻防](docs/大散关攻防.md)。

![大散关攻城](docs/大散关攻城.jpg)

凤翔府可以送粮、出兵支援大散关，队伍沿路走约 56 公里，步兵次日到，粮车第三日到。胜负会影响府城。详见[两地相连](docs/两地相连.md)。沿路的村可以征粮、驻兵、设伏和烧毁，渭河可以架桥，见[沿路山河村落](docs/沿路山河村落.md)。树木随地方和季节变化，险段的林子可以伐、可以烧，见[树木山林](docs/树木山林.md)。关中各州县和村子也能调粮调兵，民房可以揭开屋顶看，见[关中村县](docs/关中村县.md)。

## 全球近景

打开后先看 1100 年世界地图。点「近景」跳到山谷、河口或城市。地形快捷项沿用当前年份，城市快捷项会切换到标出的年份。也可以直接滚轮放大，或按 `/` 输入十进制经度和纬度，例如 `18.41, -33.96`。西经和南纬取负值。右侧 3D 或 T 键切换俯视和倾斜视角。桌面右下角和「图层」中可查看当前网格与河网加载状态。

![马丘比丘山谷](docs/马丘比丘山谷.jpg)

更多实机图有[勃朗峰雪脊](docs/勃朗峰.jpg)、[亚马孙河支汊](docs/亚马孙河.jpg)与[罗马城郭](docs/罗马近景.jpg)。参见[全球高程](docs/全球高程.md)、[全球水系](docs/全球水系.md)、[地表色调](docs/地表色调.md)与[全球城邑棋子](docs/全球城邑.md)。高程网格间距随纬度和缩放变化，数据源的测量误差还取决于当地原始资料。

## 近看关中与秦岭

「近景」里的「北宋关中」可回到凤翔府。点「太白山立体地形」看山脊和河谷。点「中国」回到开封所在的东亚视图。

![太白山立体地形](docs/太白山立体.jpg)

[原来的 20 千米比例尺画面](docs/近景改造前.jpg)与[改造后的同倍率同位置](docs/同倍率关中.jpg)均为 Chrome 离线截图。[城郭近景](docs/凤翔府城郭.jpg)和[山地最大倍率](docs/太白山近景.jpg)分别演示程序建模与高程重绘。数据来源、精度和边界详见[近景说明](docs/近景说明.md)。

## 看开封一百年间的变化

1. 在 1100 年点「中国」回到 [1100 年的东京开封府](docs/地图预览.jpg)。在左侧点“境内”，可以定位城邑和一级政区，也可以看水运仪象台等技术记录。
2. 点左下角年份，选 1200 年，再点“对照”。白色虚线是 1100 年的边界。左边会列出开封在两期的政权、政区和城名。对照框可另选年份。
3. 点“此地沿革”，查看同一坐标历期的记录。第一遍会在后台解压，之后点别处能复用空间索引。点一行就能跳到那一期。
4. 点“地块”，观察选中格和相邻格。放大后格子变细，切换政权与年份不改变同一层级的地块编号。
5. 在左上角切到“全球”，时间轴会换成公元前 3000 年至 2012 年的全球分期。点年份可输入“前221”等任意有效年份，公元前 1 年之后直接到公元 1 年。

![1100 年与 1200 年对照](docs/开封百年.jpg)

拖动平移，滚轮缩放。按 `/` 搜索，左右键切换有图的时期，空格播放或暂停。左下的资料标注能打开读图说明和许可。时间轴刻度按可切换的地图档位等距排列，每档跨越的实际年数不同。

## 数据边界

| 可查看的内容 | 当前覆盖 |
| --- | --- |
| [全球地图](docs/疆域数据.md) | 54 个年份。地理覆盖、年代可靠性和颗粒度均不一致。两图之间用较早的一期，并显示实际取图年份。 |
| [中国与周边](docs/东亚数据.md) | 前 403 年至 1948 年，233 期。按时期加载政权外轮廓和一级政区，周边地区覆盖随时期变化。 |
| [历史地名](docs/城邑.md) | 基础地名 454 条，另有 60 个[关中近景标注](docs/关中地名.md)。六座城市另有[五个断面考证](docs/定点考证.md)，带出处。 |
| [技术记录](docs/技术史.md) | 64 条。按年代、类别和地点筛选，含来源。境内列表要求记录当年与当前的地图标注相符。 |
| [地图精度](docs/校勘.md) | 早期可能仅有文化区或聚落。点位考证不替代对边界的校勘。地形、水系和海岸线取自现代测绘。 |

本版已实现地图、空间查询、按年回放和地块邻接。地块细度只表示空间划分能力。战斗只在大散关一处。完整的政权继承关系、技术树与扩散、道路通行和玩家改写历史尚未实现。没有审图号，历史边界为近似示意，见[地图说明](docs/数据许可.md#地图说明)。

## 工程

- [core.mjs](web/core.mjs) 处理纪年、分期、候选面、地名和校勘。[domain.mjs](web/domain.mjs) 连接同名相邻分期、技术点、城邑和政区。同名区域的连续出现只说明图中同名，不能据此推断政权延续。跨期玩法应另设持久政权 ID。
- [map.mjs](web/map.mjs) 把镜头与渲染交给 MapLibre GL JS 6.23.1。地形、海域、政权、一级区划、水系、参考线、网格是独立图层。[labels.mjs](web/labels.mjs) 在 Canvas 绘制中文标签与可点击标记。
- [surface.mjs](web/surface.mjs) 从分级高程包重建连续高度场。[relief-worker.mjs](web/relief-worker.mjs) 为地形网格提供高程，并调用 [WebGL 绘制器](web/paint.mjs) 按当前倍率生成地表。[town.mjs](web/town.mjs) 以城名为种子生成建筑几何。几何与着色独立于历史数据和兵棋格。
- [past.mjs](web/past.mjs) 在独立 Worker 内按需索引当前范围的所有时期。主界面缓存最近四份地图，切换时按请求序号忽略过期结果。
- [grid.mjs](web/grid.mjs) 在视野内生成 H3 0–7 级网格，可查地块中心、面积、父级和邻居。每格按点坐标查询历史信息，边境处的格子可能跨界。后续兵棋存档可按固定层级地址保存控制和部队信息。
- [build.mjs](tools/build.mjs) 将代码、许可、索引和地图打包为独立 HTML。已整理的数据随源码保存。构建不需要重新抓取上游文件。开发环境使用 Node.js 22.12 或更新版本及 npm 锁文件。`build` 生成交互文件，`test` 测试数据和查询，`smoke` 用隔离的 Google Chrome 离线检查操作和截图。

## 地形、代码与许可

数据核对日为 2026-12-26。全球历史图和中国历史图的来源清单及 GPL v3 许可分别在 [history](web/data/history) 与 [east](web/data/east)。中国图来自 [江山时序](https://github.com/DeanChensj/jiangshan-map/tree/42da477e41883c320f02c636edbacbed5597b651)，© 2026 DeanChensj。只取政权和一级政区，未引入受限的 prefecture 层。全球图来自 [André Ourednik](https://github.com/aourednik/historical-basemaps/tree/2bc211ee968eef5706857a171e68c199ae47c80f)。各份数据的许可汇总在[数据许可](docs/数据许可.md)。

- [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) 公有领域底图。[10m 分层设色地形](https://www.naturalearthdata.com/downloads/10m-raster-data/10m-cross-blend-hypso/) 中的 HYP_HR_SR_OB_DR 由 [relief.cpp](tools/relief.cpp) 使用 libtiff 和 libwebp 重投影成 0–5 级金字塔。10m 指 1∶1000 万制图比例尺。
- [Natural Earth 矢量 v5.1.2](https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2/geojson) 的 ne_10m_ocean、ne_10m_lakes 与 ne_10m_rivers_lake_centerlines 分别作为 `.work/ocean.json`、`.work/lakes.json` 和 `.work/rivers_lake_centerlines.json` 输入 [water.mjs](tools/water.mjs)。[ocean.cpp](tools/ocean.cpp) 用 libwebp 把输出的 `.work/sea.bits` 转为带透明度的海洋瓦片。两个 C++ 工具均使用 C++17，参数依次为输入、输出 .bin、输出 .json。
- [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) 提供[离线高程](docs/离线高程.md)和按视野读取的全球在线高程。提供方包括 USGS、SRTM、GMTED2010 等，完整[署名清单](web/lib/Terrain-Tiles.md)随包附带。
- [Natural Earth I](https://www.naturalearthdata.com/downloads/50m-raster-data/50m-natural-earth-1/) 为游戏提供地表色调参考。[OpenFreeMap](https://openfreemap.org/) 供交互浏览，使用 [© OpenMapTiles](https://openmaptiles.org/) 和 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 数据。未将在线矢量图块打进应用。
- [关中河网](docs/关中河网.md) 取自 [Geofabrik 陕西快照](https://download.geofabrik.de/asia/china/shaanxi.html)，[© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，以 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 许可单独保存为 `web/data/streams.json.gz`。近景海洋轮廓从上述 Natural Earth 海洋矢量经 [coast.mjs](tools/coast.mjs) 整理。
- [MapLibre GL JS](https://github.com/maplibre/maplibre-gl-js/releases/tag/v6.23.1) 使用 [BSD 三条款](web/lib/LICENSE.txt)。[H3 JS](https://github.com/uber/h3-js/tree/v4.5.0) 采用 Apache-2.0。打包时包含许可和 NOTICE。
