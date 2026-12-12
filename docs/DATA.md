# 资料与测绘说明

数据整理于 2026 年 12 月 12 日。每个方案有初始、现状、规划三个视图。内置地图的 X 向东增加，Z 向南增加，Y 是相对标高。施工原点用于计算图纸偏移量，可放在台阶、桥头等明确的地标处。

## 区域底图

| 区域 | 规划画布（格） | 地表样本 | 参考图 |
| --- | --- | --- | --- |
| 干巴巴荒野 | 240 × 240 | 30 × 30 | [Serebii](https://www.serebii.net/pokemonpokopia/locations/witheredwastelands.shtml) |
| 暗沉沉海边 | 272 × 272 | 34 × 34 | [Serebii](https://www.serebii.net/pokemonpokopia/locations/bleakbeach.shtml) |
| 凸隆隆山地 | 272 × 272 | 34 × 34 | [Serebii](https://www.serebii.net/pokemonpokopia/locations/rockyridges.shtml) |
| 亮晶晶空岛 | 352 × 352 | 44 × 44 | [Serebii](https://www.serebii.net/pokemonpokopia/locations/sparklingskylands.shtml) |
| 空空镇 | 384 × 384 | 48 × 48 | [Serebii](https://www.serebii.net/pokemonpokopia/locations/palettetown.shtml) |
| 冒泡泡海底 | 约 272 × 272 | 34 × 34 | [Serebii](https://www.serebii.net/pokemonpokopia/locations/bubblybasin.shtml) |
| 云岛示例 796261941 | 约 368 × 368 | 46 × 46 | [GameWith 岛屿样例](https://gamewith.jp/pocoapokemon/545334) |

画布尺寸参考[玩家测量记录](https://www.reddit.com/r/Pokopia/comments/1row28a/pokopia_maparea_sizes/)和 [Pokopia Planner](https://github.com/adamspecial/pokopia-planner)。亦可对照[社区地图](https://pokopia.mtwildwood.net/zh-hans/map/)。边缘含不可建设区域。不同云岛需分别校准。

`scripts/terrain.mjs` 按区域统计主要颜色，将采样结果归类为地表、水域、岩石、铺装、海床、边缘或未知，写入 `src/terrain.json`。红色标记的聚类中心是参考位置。地表类型映射到简化的初始高度，未见信息的格子不推断地下结构。俯视采样无法可靠判断窄路、小溪、洞穴及悬空层。未实测位置不能据此确定挖填量。

地图校准只调整截图的缩放和偏移。请使用北向、无透视变形的俯视图，尽量选择距离较远的两个地标。比例等于两点的实际直线格距除以底图像素间距。沿岸线、台阶和施工边界用 1 × 1 实测笔刷填入每格相对标高，平坦地块可用大笔刷。截图本身不含高程数据。独立套组室内暂以 10 × 8 格起步，可在校准中调整。

## 导入本地逐格地表

本私有仓库随附六张地图的 12 份地表 JSON，由本机 v2.0.1 游戏文件的固定地形片段整理而成。六张图依次为干巴巴荒野、暗沉沉海边、凸隆隆山地、亮晶晶空岛、空空镇和冒泡泡海底。每张图各有含水面和去除流体两个版本。云岛沿用公开预设。完整克隆后即可选图，无需手动导入。

点击顶栏「初始地图」或「地图 → 游戏初始地图」，选择本机区域和地表版本。预览图支持指向或点按格子查看坐标、顶面高度和材质。点击「新建方案」才会生成独立方案，已有方案保留。灰色网格表示缺少地表记录。

本机服务按 `src/terrain.json` 中的地图标识查找 `pokopia-assets/maps/<slug>/<slug>.json`（含水面）和 `pokopia-assets/maps/<slug>/<slug>-solid.json`（去除流体）。这两类文件均采用方案格式。预览按需读取 `spaces.world.initial`，其他图层和库存从空白开始。只显示有文件的区域，缺少的版本会禁用。新增或替换文件后重新打开「初始地图」即可。局域网分享服务不提供地表接口。

也可以使用「导入初始地表 JSON」手动选择带有 `spaces.world.initial` 的方案文件，保留其中已有的图层。每次导入会分配新的方案编号。室外界面以 X 向东、Y 向南、Z 向上显示。引擎及已有方块字段仍按 `x,z,y` 对应东、南、高。室内和内置预设沿用原坐标。新建普通方案无需这些文件。

`initial.format` 为 `xyz-v1`。`rows` 从北到南，每行从西到东，每格占五位小写十六进制字符。前两位为顶面 Z（1 至 127），后三位为材质编号。`00000` 表示没有记录。`materials` 使用十进制材质编号作键，值为原名 `name` 和显示用方块编号 `id`，水面用 0。比如 `26002` 表示顶面 Z 为 38，材质编号为 2。`datum` 是相机在缺口处使用的参考高度。没有记录的格子在俯视图中显示为灰色，先在「现状」中实测再建造。

每个方案只表示一个顶面，无法同时表示地表与地下结构。导入值属于初始参考，只有现状中标为实测的格子参与确认挖填量计算。方案备份包含导入数据。个人方案、存档、完整分层表及其他解包素材均不随仓库提供。

## 物品与计算

- [Xzonn《宝可梦 Pokopia》中文资料库](https://pokopia.xzonn.top/)提供物品名称、编号、尺寸、上色信息和制作配方。物品详情可以跳回来源，例如[木地板 1046](https://pokopia.xzonn.top/i/1046)。`src/facts.json` 对选取的条目进行字段抽取、格式转换及获取方式归类，按原资料的 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 条款署名、非商业性使用及相同方式共享。物品类别、示意颜色和显示范围见 `src/catalog.ts`。
- [52Poké 套组资料](https://wiki.52poke.com/wiki/物品列表（Pokopia）/套组)和 [Serebii 建造说明](https://www.serebii.net/pokemonpokopia/building.shtml)供核对占地、所需材料、协作特长、人数和工期。套组在本工具中使用负数索引，外观和高度仅作参考。
- 成品缺口为新增数量减已有数量，最低为零。配方按整批计算。例如需 126 块木地板、已有 16 块，每批用 2 份木材做 10 块，缺口为 110 块，需制作 11 批，共 22 份木材。原料库存再从合计数中扣减。已有套组仍需准备建造原料。
- 程序绘制的模型和材质参考[官方玩法展示](https://www.pocoapokemon.jp/sc/howtoplay/)。图鉴缩略图由同一套几何模型生成。仓库预览图来自本工具。原始资料图、游戏截图、角色、存档和用户数据未包含在仓库中。

## 更新数据

日常使用无需执行以下命令。维护数据时，另需 Bash、curl、Python 3 和 FFmpeg。应在有权使用的范围内遵守各来源的访问和许可条款。

```sh
bash scripts/sources.sh
python3 scripts/catalog.py
node scripts/terrain.mjs
npm test
npm run build
```

来源页面与参考图缓存在 `.cache/`。更新前保留原始快照，确认没有缺失文件，核对两份 JSON 的变更和各地图的未知区域。上游页面结构或图片尺寸改变时需要重新检查解析器。

## 字标和依赖

「poko」使用深绿 Fredoka，「maker」使用橙色 Nunito。字体由 Fontsource 随构建在本地提供，详见 [Fredoka 字体许可](../public/licenses/fredoka.txt)和 [Nunito 字体许可](../public/licenses/nunito.txt)。各第三方依赖遵循各自许可。Pokémon、Pokopia 及相关商标归各自权利人所有。
