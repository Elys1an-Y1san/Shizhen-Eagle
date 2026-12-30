<div align="center">

<img src="浏览器扩展/icon128.png" alt="" width="76">

# 拾帧 · Shizhen

**把网页上的一张图、一段视频或一帧画面，存进 Eagle 或本地文件夹。**

Save images, clips and still frames to Eagle or a folder on your computer.

[下载安装包 · Download](https://github.com/Elys1an-Y1san/Shizhen-Eagle/releases/latest)　·　[安装](#install)　·　[插件内更新](#updates)　·　[English](#english)

</div>

---

<img align="right" src="设置预览.png" width="285" alt="拾帧采集设置，示例素材库 / Example library">

### 从一条作品开始

打开作品详情，鼠标移到图片或播放器上，选择需要的素材。每个平台可以使用不同的保存目录、标签、命名和画质。

| 平台 | 采集内容 |
| --- | --- |
| 抖音 · 小红书 | 当前图、整组图文、视频 |
| X | 视频、GIF、静态图 |
| 哔哩哔哩 | 封面、动态图片、当前帧、直链视频 |
| Pinterest | 图片、当前帧、直链视频 |

**任务中心** 显示最近 40 条记录。整组采集遇到失效图片时可先保存其他图片，稍后回到原作补采。切换素材库后，请先点右上角重新检测。

**1.4.1** 在浏览器启动时检查稳定版，支持在插件内确认更新。控件支持按压、忙碌、成功和失败反馈，并跟随系统的深色模式和减少动态效果设置。

<br clear="all">

<a id="install"></a>
## 安装与升级

1. 从 [Releases](https://github.com/Elys1an-Y1san/Shizhen-Eagle/releases/latest) 下载 **Shizhen-Eagle-v1.4.1.zip** 并解压到长期保留的目录。直接打开 **安装指南.html**，或双击对应系统的 Install 启动器，同时定位扩展目录。
2. 在 Chrome 打开 `chrome://extensions/`，Edge 打开 `edge://extensions/`，Brave 打开 `brave://extensions/`。其他 Chromium 浏览器请使用自身的扩展管理页。
3. 启用开发者模式，点 **加载已解压的扩展程序**，选择 **浏览器扩展** 文件夹。固定拾帧，刷新已打开的作品页。首次加载必须经浏览器确认，请保留开发者模式和原目录。
4. 启动 Eagle 桌面端并打开目标素材库。也可在 **保存位置** 选择本地目录并授权。新建 Eagle 文件夹时，当前选中的文件夹是父目录，未分类对应根目录。

> **保留旧设置**　不要卸载。将新版「浏览器扩展」中的文件覆盖到原先加载的同一路径，再点扩展卡片上的重新加载。从 1.4.0 升到 1.4.1 请先手动覆盖一次。新版移除了定时器和本机通信权限，增加 GitHub 发布附件域名，用于获取签名包。

### 采集范围与隐私

- X 静态图按钮需要在设置中开启。B 站和 Pinterest 视频需页面提供可访问的独立 MP4，不合并 DASH 音视频或 HLS 分片。当前帧受播放器跨域和内容保护限制。
- 本地模式仅写入媒体文件，单个文件上限 256 MiB，重名自动编号。标签和备注用于 Eagle。若目录授权失效，重新选择原文件夹。
- 设置和任务记录保存在当前浏览器。重试所用的媒体地址临时保存在浏览器会话内。关闭「在备注中保留媒体直链」仍会保留来源网页。清空记录也会清除断点。
- 扩展在支持的网站注入采集控件，读取相关媒体域名，使用本机 Eagle 接口或授权文件夹。更新检查访问 GitHub，采集设置和历史不会随检查发送。只采集你有权保存的素材。

<a id="updates"></a>
## 插件内更新 · In-extension updates

每次正常启动浏览器配置时，拾帧从 GitHub 检查一次稳定版。新开窗口、标签页或反复打开插件不会额外检查。工具栏出现 **↑** 时才有新版。也可在「更新」页手动检查并查看上次检查时间。

1. 打开 **更新 → 立即更新**，在首次使用时选中浏览器实际加载的 **浏览器扩展** 文件夹，允许编辑。不要选择素材保存目录。若有多份副本，可在扩展管理页的「详情」中核对路径。
2. 插件从本仓库的发布附件下载签名包，验证发布签名、版本、权限和目录。验证通过后写入变更文件，自动重载并保留设置。更新期间请保持浏览器运行。
3. 浏览器保留授权时，下次只需点 **立即更新**。若授权过期，可重新选择目录。无需安装其他软件。

启动检查不会自动写入文件。采集进行中、签名不符或需要新增权限时不会安装。若浏览器不支持目录写入、Ed25519 验签，或更新被中断，请下载完整 ZIP 覆盖原位置并重新加载。该流程适用于自行加载的解压版。

---

<a id="english"></a>
## English

**Shizhen** is a Chromium extension for collecting media into Eagle or a local folder. The extension interface is in Chinese. The offline setup guide includes an English switch.

| Source | Supported media |
| --- | --- |
| Douyin and Xiaohongshu | Single images, galleries and videos |
| X | Videos, GIFs and optional still images |
| Bilibili | Covers, post images, video frames and direct MP4 files |
| Pinterest | Images, video frames and direct MP4 files |

### Install or upgrade

1. Download the named ZIP from [Releases](https://github.com/Elys1an-Y1san/Shizhen-Eagle/releases/latest). Extract it to a permanent directory. Open **安装指南.html** and select **English**. The optional macOS and Windows launchers also reveal the folder.
2. Open `chrome://extensions/`, `edge://extensions/` or your browser’s extensions page. Enable **Developer mode**, click **Load unpacked** and select **浏览器扩展**, the directory containing manifest.json. Keep Developer mode enabled. The browser requires confirmation on first install.
3. Pin Shizhen and refresh existing posts. Start Eagle or authorize a local directory under **保存位置**. Hover over media to capture it. Choose destination, naming, tags and quality per platform.
4. To upgrade manually, copy the new extension files into the **same loaded directory**, then click **Reload**. Removing the extension can erase its settings.

### Limits and privacy

Bilibili and Pinterest require a direct MP4 for video capture. Split DASH streams, HLS playlists and protected playback are unsupported. Frame capture depends on browser access to the video. Local saves are limited to 256 MiB per file. Name collisions get numbered suffixes. Only Eagle receives tags and notes.

Settings and the latest 40 jobs stay in the browser. Retry URLs use session storage. Disabling direct links in notes keeps the source page. Clearing history clears checkpoints. The extension accesses supported websites, their media hosts, the local Eagle API and user-selected directories. Update checks contact GitHub without sending your capture history.

### In-extension updates

Shizhen checks GitHub once per normal browser profile startup. Opening another tab, window or popup does not run another check. An **↑** badge means a stable release is available. You can also check manually under **更新 → 检查更新**.

Click **更新 → 立即更新**. On first use, select the **浏览器扩展** directory your browser actually loads and grant editing access. This is separate from your media folder. Once verified, the unpacked extension updates in place and reloads with its settings intact. Keep the browser open while it writes. If the browser retains permission, subsequent updates take one click. Startup checks alone never write extension files.

No additional software is needed. Upgrades from 1.4.0 require one manual installation in place. Use the ZIP fallback for added permissions, interrupted updates or browsers without directory access or Ed25519 support. The extension stops on invalid signatures or an incorrect directory.

### Development

Use Node.js 20+ and Playwright with Chromium installed. Browser tests use simulated sites, an isolated browser profile, a silent MP4 fixture and a mock Eagle API.

```sh
node --test tests/core.cjs
node tests/browser.cjs
```

[Chrome distribution](https://developer.chrome.com/docs/extensions/how-to/distribute) · [Edge sideloading](https://learn.microsoft.com/en-us/microsoft-edge/extensions/getting-started/extension-sideloading) · [Native messaging](https://developer.chrome.com/docs/extensions/develop/concepts/native-messaging)
