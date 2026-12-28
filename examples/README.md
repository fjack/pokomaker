# 建筑示例与逐层施工图

按[运行说明](../README.md#在电脑上运行)启动本机服务后，点击下表中的建筑名。再次打开会回到这个浏览器中保存的方案。想从头修改，在「蓝图」里新建副本，或点「导入、导出与方案管理 → 导入 JSON」选择仓库中的备份。

| 建筑 | 可导入的备份 | 施工图 |
| --- | --- | --- |
| [海角灯塔餐厅](http://127.0.0.1:5186/?example=beacon) | [beacon.json](beacon/beacon.json) | 48 页，含地基、内装、外梯、[原址定位](beacon/location.png)和分色备料 |
| [圣诞礼盒屋](http://127.0.0.1:5186/?example=gift) | [gift-house.json](gift-house/gift-house.json) | 22 页，含备料、地表铺装和每层放置图 |

只想查看灯塔的成品图纸，可以从 [v1.1.0](https://github.com/fjack/pokomaker/releases/tag/v1.1.0) 下载施工包，解压后打开「海角灯塔餐厅-搭建解析.md」。在暗沉沉海边施工，请打开原址包里的「从这里开始.md」。原址方案以 Z 为高度，用[填挖图](http://127.0.0.1:5186/?example=beacon-site&view=works)查看待测格并导出 CSV。

## 从仓库生成 PDF

安装 Google Chrome 和支持简体中文的字体，在仓库根目录执行过 `npm ci` 后，运行下面任一命令。出图时无需启动本机服务。

```sh
npm run guide:beacon
npm run guide:gift
```

生成的文件为 `output/pdf/beacon-逐层施工图.pdf` 和 `output/pdf/gift-house-逐层施工图.pdf`。安装 Poppler 并确保命令行可运行 `pdftoppm` 后，可用 `npm run guide:beacon -- --png` 同时导出地基、内装和外梯的 300 dpi PNG。重复执行会覆盖同名输出。

## 给修改过的方案出图

1. 选择只有室外空间、按 Y 轴表示高度的方案。在「施工手册」中解决重叠等提示。
2. 点「导入、导出与方案管理 → 导出备份」，将下载的 JSON 放在 `output/` 中，例如 `output/my-house.json`。
3. 在仓库根目录执行以下命令。可在备份旁放置同名 PNG 或 WebP 作为封面，没有图片时自动绘制正面示意图。

```sh
node --import tsx scripts/layer-guide.mjs output/my-house.json
```

默认图纸会按实际摆放范围自动编号。灯塔专用的[说明配置](beacon/guide.json)包含原始布局、物品计数和固定视角，修改建筑后建议先用上面的通用命令。自定义出图可依次传入方案、说明配置和输出路径。配置中的 `image` 与 `location.path` 相对于配置文件所在目录解析。

```sh
node --import tsx scripts/layer-guide.mjs examples/beacon/beacon.json examples/beacon/guide.json output/pdf/beacon.pdf
```

灯塔参考 [May_orangeto 的搭建视频中文翻译版](https://www.bilibili.com/video/BV1VhsV6dEcM/)。物品与配方资料来自 [Xzonn 中文资料库](https://pokopia.xzonn.top/)，按 [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) 共享。尺寸、染色、供电与现场条件请在游戏中核对，详见[数据说明](../docs/DATA.md)。
