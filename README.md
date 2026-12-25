# Aseprite Viewer for Orca

一个 Orca 自定义编辑器插件，用来直接预览 `.aseprite` / `.ase` 文件，无需离开 Orca 或安装 Aseprite。

## 功能

- **帧时间轴**：底部显示每一帧的缩略图、帧序号和时长，点击任意帧跳转；当前帧高亮并在播放时自动滚动到可见位置。
- **Tag 支持**：
  - 列出文件内所有 Tag（颜色、名称、帧范围），也可切换回「全部帧」。
  - 支持 Aseprite 的四种播放方向：正向循环、反向循环、乒乓循环、反向乒乓循环。
  - 选中 Tag 后时间轴会用 Tag 颜色标出对应帧范围。
- **播放控制**：播放/暂停、上一帧/下一帧、Home/End 跳到首尾、0.25×–4× 播放速度；按每帧自身时长播放并循环。
- **画布背景切换**：棋盘格 / 深色 / 浅色三种背景，选择会记住。
- **画布缩放**：适应窗口、放大/缩小、`Ctrl/⌘ + 滚轮` 缩放，使用最近邻采样保持像素风清晰。
- **图层开关**：侧栏列出图层和分组，可勾选/取消以临时显示或隐藏图层（不会修改文件）。
- **只读预览**：以二进制方式读取文件，遵循 Orca 的明暗主题；支持本地和远程（SSH / paired host）文件。
- **纯前端实现**：无第三方依赖，无网络请求；内置 Aseprite 二进制解析器。

## 支持的 Aseprite 格式

- 32bpp RGBA、16bpp Grayscale、8bpp Indexed（含新旧调色板）
- Raw / ZLIB 压缩的 cel、Linked Cel
- 图层、图层组、不透明度、混合模式（Canvas 支持的混合模式；Subtract/Divide 退化为 Normal）
- Tag、Frame duration、Tag 颜色（来自 User Data）
- 暂不支持：Tilemap 图层 / Tilemap cel 的像素渲染（会跳过并显示警告）、Slice、Tileset 编辑

## 开发与安装

插件目录就是一个普通文件夹；`orca` 命令会自动写入类型文件到 `.orca/types/`。

```sh
cd /Users/boysheo/orca/projects/orca-aseprite-viewer

# 校验 manifest 和静态检查编辑器入口
orca plugin validate .
orca plugin check .

# 运行解析器单元测试
orca plugin test .

# 在 Orca 中作为开发插件加载（首次需要批准 fingerprint）
orca plugin dev load .
```

开发时可以用自带示例文件验证：

```sh
orca plugin dev watch . --check
orca plugin open local.aseprite-viewer --editor "$PWD/examples/demo.aseprite"
```

## 使用

1. 安装/加载插件后，在 Orca 的文件树中双击 `.aseprite` 或 `.ase` 文件（或在标签页的视图切换中选择 **Aseprite**）。
2. 工具栏控制播放、速度、背景和缩放；右侧 Tags / 图层；底部时间轴。
3. 快捷键：
   - `空格`：播放 / 暂停
   - `←` / `→`：上一帧 / 下一帧
   - `Home` / `End`：当前播放序列的第一帧 / 最后一帧
   - `Ctrl/⌘ + 滚轮`：缩放

## 目录结构

```
orca-plugin.json          Manifest（sandboxed-ui，自定义编辑器，bytes 内容）
editor/
  main.ts                 界面、交互、播放、主题与文档同步
  parser.ts               Aseprite 二进制格式解析
  render.ts               图层树、混合模式、Canvas 合成、缩略图
  styles.ts               界面样式（跟随 Orca CSS 变量）
  parser.test.ts          解析器测试（无 DOM 依赖）
examples/
  demo.aseprite            供预览/测试的 8 帧示例动画
```

## 发布

发布前把文件夹初始化为独立 Git 仓库，提交后按 Orca 插件目录要求打 tag 并使用：

```sh
orca plugin release-entry .
```

插件权限仅需 `sandboxed-ui`（`customEditors`），没有声明任何宿主 capabilities。

## 许可证

本项目采用 [MIT + No Capture License (MITNC-1.1)](https://github.com/the-shop/mitnc/blob/v1.1/LICENSE)，SPDX 标识为 `LicenseRef-MITNC-1.1`。完整条款见 [`LICENSE`](LICENSE)。

