<div align="center">

<img src="浏览器扩展/icon128.png" alt="" width="76">

# 拾帧 · Shizhen

**把网页上的一张图、一段视频或一帧画面，存进 Eagle 或本地文件夹。**

Save images, clips and still frames to Eagle or a folder on your computer.

[下载安装包 · Download](https://github.com/Elys1an-Y1san/Shizhen-Eagle/releases/latest)　·　[安装教程](#install)　·　[新手引导](#start)　·　[插件内更新](#updates)　·　[更新日志 · Changelog](#changelog)　·　[English](#english)

</div>

---

<img align="right" src="设置预览.png" width="285" alt="拾帧采集设置，示例素材库 / Example library">

### 从一条作品开始

打开作品详情，在图片、播放器或 B 站视频标题旁选择需要的素材。每个平台可以使用不同的保存目录、标签、命名和画质。

| 平台 | 采集内容 |
| --- | --- |
| 抖音 · 小红书 | 当前图、整组图文、视频 |
| X | 视频、GIF、静态图 |
| 哔哩哔哩 | 封面、动态图片、当前帧、直链视频、分轨合并及 MP4 下载 |
| Pinterest | 图片、当前帧、直链视频 |

**任务中心** 显示最近 40 条记录。整组采集遇到失效图片时可先保存其他图片，稍后回到原作补采。切换素材库后，请先点右上角重新检测。

**[1.5.1](#changelog)**　点平台图标，选保存位置，再试一次采集。新版三步引导和任务详情支持键盘操作与减弱动态效果。

**1.5.0**　视频与图片可分别选画质，任务中心显示下载进度并可批量重试。弹窗底部新增「快捷键」和「采集诊断」。

<br clear="all">

<a id="install"></a>
## 安装教程

**已经装了 1.4.1 至 1.5.0？** 打开拾帧 → 更新 → 检查更新 → 立即更新。选择当前加载的「浏览器扩展」目录，验证通过后自动重载。不要卸载旧版。[查看更新说明](#updates)

1. **解压安装包**　从 [Releases](https://github.com/Elys1an-Y1san/Shizhen-Eagle/releases/latest) 下载 **Shizhen-Eagle-v1.5.1.zip**。完整解压到一个长期保留的位置。双击 **安装指南.html** 可离线查看本教程、复制管理地址和本机目录。两个 Install 启动器只是快捷入口，打不开也可以直接使用 HTML。
2. **打开扩展管理页**　按下表复制对应地址，粘贴到浏览器地址栏并回车。
3. **加载目录**　打开「开发者模式」或「开发人员模式」，点「加载已解压的扩展程序」或「加载解压缩的扩展」。选择 **浏览器扩展** 这一层，里面直接能看到 `manifest.json`。不要选 ZIP 或外层的 Shizhen-Eagle 文件夹。
4. **确认启用**　看到拾帧 1.5.1 卡片后，从工具栏的扩展菜单中固定拾帧。保留原目录和开发者模式。刷新安装前已打开的作品页。

| 浏览器 | 粘贴到地址栏 |
| --- | --- |
| Chrome | `chrome://extensions/` |
| Edge | `edge://extensions/` |
| Brave | `brave://extensions/` |
| 其他 Chromium 浏览器 | 从菜单进入「扩展程序 → 管理扩展程序」 |

<a id="start"></a>
## 新手引导 · 第一次采集

首次安装会打开引导页。可以直接跳过，或在弹窗底部点击 **新手引导**。任务中心没有记录时也可以点 **跟着引导采集**。重看不会重置原有设置。

1. **选平台**　点击小红书等平台图标，再点「选择保存位置」。点击顶部进度可查看全部步骤。五个平台可分别设置保存位置，其他平台仍可正常使用。
2. **选保存位置**　打开 Eagle 桌面端和素材库，选择目标文件夹并点「保存并继续」。没有 Eagle 时，选「选择本地文件夹…」，点「选择并保存位置」并允许编辑。请选择专门的素材目录，与插件安装目录分开。此处会保存实际设置。
3. **试一次**　点「打开小红书」，进入图文笔记，将鼠标移到大图上，点左上角「收当前图」。引导页保留打开时会显示采集结果。在「任务中心」查看来源和位置。本地保存后到指定目录查看，发送给 Eagle 后请到素材库确认。

<details>
<summary>遇到问题？查看安装与首次采集排查</summary>

| 现象 | 处理方法 |
| --- | --- |
| 提示清单缺失 | 完整解压后选中直接含有 manifest.json 的「浏览器扩展」目录。 |
| 找不到引导页 | 打开工具栏上的拾帧，点底部「新手引导」。升级不会自动弹出。 |
| Eagle 未连接 | 打开桌面端和素材库，点「重新检测 Eagle」，也可直接选本地文件夹。 |
| 没有采集按钮 | 刷新并打开作品详情，等待媒体加载后悬停。X 静态图需要开启「显示静态图采集按钮」。 |
| 目录授权失效 | 在「保存位置」重新授权素材目录。更新时请授权浏览器详情页列出的扩展目录。 |

</details>

> 从 1.4.0 或更早版本升级时，先将新版「浏览器扩展」内的文件覆盖到原先加载的同一目录，再点扩展卡片上的重新加载。若浏览器要求确认新增权限，请先核对。

### 画质、快捷键与故障排查

点击「视频画质」选择偏好的短边分辨率。优先使用不超过目标的最高档，如果所有已知档位都超出目标，则选最低档。未提供尺寸时沿用可读取的来源，不做放大或转码。B 站合并仍受下方大小限制。图片画质在同一面板底部设置，Pinterest 在主界面设置。

| 操作 | Windows / Linux | macOS |
| --- | --- | --- |
| 收视频 | Alt + Shift + V | ⌥ ⇧ V |
| 收图片或封面 | Alt + Shift + S | ⌥ ⇧ S |
| 收当前帧（B 站、Pinterest） | Alt + Shift + F | ⌥ ⇧ F |

快捷键优先选择鼠标所在的作品，输入文字时暂停。冲突时打开「快捷键 → 自定义快捷键」。进度按当前文件或音视频轨道计算。任务失败先检查保存位置，再从「任务中心」重试。会话已失效时点标题回到原作品。需要反馈时使用「采集诊断 → 复制报告」，可先核对内容再分享。

### 采集范围与隐私

- X 静态图按钮需要在设置中开启。Pinterest 需独立 MP4。B 站支持普通 MP4 和可读取的 DASH 视频与 AAC 音轨。仅在点选后读取该分 P 的播放信息，音视频在浏览器内合并，请保持原页打开。不支持受保护内容、试看、直播或 HLS。当前帧受播放器跨域和内容保护限制。
- B 站分轨合并到本地或直接下载上限 2 GiB，合并后中转到 Eagle 上限 96 MiB。其他本地保存上限 256 MiB，重名自动编号。标签和备注用于 Eagle。若目录授权失效，重新选择原文件夹。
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

**Shizhen** is a Chromium extension for collecting media into Eagle or a local folder. The extension interface is in Chinese. The offline installation guide and first-run walkthrough both have an English switch.

| Source | Supported media |
| --- | --- |
| Douyin and Xiaohongshu | Single images, galleries and videos |
| X | Videos, GIFs and optional still images |
| Bilibili | Covers, post images, frames, direct MP4 and DASH video with AAC audio |
| Pinterest | Images, video frames and direct MP4 files |

### Install or upgrade

1. Download the named ZIP from [Releases](https://github.com/Elys1an-Y1san/Shizhen-Eagle/releases/latest). Extract it to a permanent directory. Open **安装指南.html** and select **English**. The optional macOS and Windows launchers also reveal the folder.
2. Open `chrome://extensions/`, `edge://extensions/` or your browser’s extensions page. Enable **Developer mode**, click **Load unpacked** and select **浏览器扩展**, the directory containing manifest.json. Keep Developer mode enabled. The browser requires confirmation on first install.
3. Pin Shizhen and refresh existing posts. Start Eagle or authorize a local directory under **保存位置**. Hover over media to capture it. Choose destination, naming, tags and quality per platform.
4. To upgrade manually, copy the new extension files into the **same loaded directory**, then click **Reload**. Removing the extension can erase its settings.

### Your first capture

The walkthrough opens once on a fresh install. Select **English** in the upper right. Skip at any time and reopen it with **新手引导** at the bottom of the extension popup. Upgrades do not reopen the walkthrough.

1. Select a platform icon, then click **Choose destination**. Click the progress indicator to see all three steps. This sets up one source at a time.
2. Choose an Eagle folder or **Choose a local folder…** and grant access to a dedicated media folder. Keep it separate from the installed extension. The choice is saved when you confirm it.
3. Open a gallery post, hover over the full-size image and click **收当前图** at the top left. Keep the walkthrough tab open to see the result. Check **任务中心** for the source and destination.

If the manifest is missing, select the inner **浏览器扩展** folder containing manifest.json. If Eagle is offline, start the desktop app, open your library and retry, or use local storage. If controls are missing, refresh the post and wait for the media to load.

### Quality, shortcuts and troubleshooting

Open **视频画质** to set the preferred short edge. The highest known rendition within the target wins. If every known rendition exceeds it, the smallest is preferred. Unknown sizes use available sources. The extension does not upscale video. Set image quality in the same panel, or on the main screen for Pinterest.

Use **Alt + Shift** (Mac **Option + Shift**) with **V** for video, **S** for an image or cover and **F** for a frame on Bilibili or Pinterest. Hover over the desired work first. Shortcuts pause while typing. Check or remap them under **快捷键**. Progress is per file or track. Retry under **任务中心**, or reopen the post if the session expired. **采集诊断 → 复制报告** copies only the displayed diagnostic fields.

### Limits and privacy

On Bilibili, play the selected part and use **收视频** to save to your configured destination or **下载 MP4** to download directly. The extension reads playback information for that part on click and combines compatible DASH video and AAC audio in your browser. Keep the tab open. Merged downloads and local saves are capped at 2 GiB. Eagle transfers of merged files are capped at 96 MiB. Pinterest requires a direct MP4. HLS, live streams, previews and protected playback are unsupported. Frame capture depends on browser access to the video. Other local saves are limited to 256 MiB per file. Name collisions get numbered suffixes. Only Eagle receives tags and notes.

Settings and the latest 40 jobs stay in the browser. Retry URLs use session storage. Disabling direct links in notes keeps the source page. Clearing history clears checkpoints. The extension accesses supported websites, their media hosts, the local Eagle API and user-selected directories. Update checks contact GitHub without sending your capture history.

### In-extension updates

Shizhen checks GitHub once per normal browser profile startup. Opening another tab, window or popup does not run another check. An **↑** badge means a stable release is available. You can also check manually under **更新 → 检查更新**.

Click **更新 → 立即更新**. On first use, select the **浏览器扩展** directory your browser actually loads and grant editing access. This is separate from your media folder. Once verified, the unpacked extension updates in place and reloads with its settings intact. Keep the browser open while it writes. If the browser retains permission, subsequent updates take one click. Startup checks alone never write extension files.

No additional software is needed. Upgrades from 1.4.0 or earlier require one manual installation in place. Use the ZIP fallback for added permissions, interrupted updates or browsers without directory access or Ed25519 support. The extension stops on invalid signatures or an incorrect directory.

<a id="changelog"></a>
## 更新日志 · Changelog

### 1.5.1 · 交互动效与新手引导

- **采集设置**　切换平台、图片选项和工作台标签时，选中背景或下划线平滑跟随。连续点击可以中途换向，文字和点击区域保持原位。
- **任务中心**　已完成任务可展开查看保存位置和采集详情。进度随实收字节更新，网页按钮增加进度线和完成反馈。采集诊断显示检测状态，结果分行出现。
- **三步引导**　点选平台图标，确认 Eagle 或本地目录，再打开作品试采。顶部可展开步骤。插画随选择展开、归档，只有匹配平台和保存位置的真实新增采集才显示完成。支持中英切换、跳过和重看。
- **操作与兼容**　保留键盘焦点，响应系统减弱动态效果。无新增权限、外部字体、远程脚本或更新助手。
- **升级**　已安装 1.4.1 至 1.5.0 的用户可在「更新」中操作，或用 ZIP 覆盖原加载目录后重新加载。不要卸载旧版。升级后点底部「新手引导」查看新界面。

### 1.5.1 · Motion and first capture

- **Popup** — Selection backgrounds and tab underlines follow quick changes without moving text or click targets.
- **Tasks** — Expand completed items to check their destination and details. Page buttons show a progress line for known lengths and acknowledge completion. Diagnostic results appear as the checks finish.
- **Three-step setup** — Pick a platform icon, confirm an Eagle or local folder and try a capture. Expand the progress indicator to review the steps. Illustrated prints fold into a folder. Only a new capture matching the selected source and destination completes setup. Switch languages, skip or replay at any time.
- **Accessibility and compatibility** — Keyboard focus and reduced motion are supported. No new permissions, external fonts, remote scripts or updater app.
- **Upgrade** — Use 更新 from 1.4.1–1.5.0 or replace the files in the original loaded directory and reload. Keep the current extension installed. Select 新手引导 to replay the new flow.

### 1.5.0 · 画质选择、下载进度与采集诊断

- **画质分开设置**　抖音、小红书、X 和 B 站可分别设置视频与图片偏好。视频提供最高可用和 360p 至 2160p 六档优先级，抖音、小红书和 B 站还可跟随页面。打开 B 站或 X 视频的画质菜单，可查看识别到的版本，信息充分时显示编码和估算大小。Pinterest 保留完整 MP4 和图片选项。
- **下载进度**　任务中心显示当前阶段、已读字节和平均速度。已知总大小时显示百分比，速度稳定后估算剩余时间。B 站视频、音频和合并分开显示。交给 Eagle 或浏览器后的最终结果请到对应位置查看。
- **快捷键**　默认按 Alt + Shift + V 收视频，S 收图片或封面，F 收当前帧。三组都使用 Alt + Shift，Mac 使用 ⌥ + ⇧。当前帧支持 B 站和 Pinterest。弹窗底部可查看实际绑定并重新分配。
- **失败重试**　网络连接失败或部分临时服务器错误会自动重试读取一次。任务中心支持单项续采，有两个以上符合条件的失败任务时可确认后批量重试。跳过已完成项，不自动重复写入。
- **诊断和界面**　检查页面控件、保存位置、快捷键和近期失败类别。复制报告时不包含标题、账号、路径或链接。优化画质面板、进度条、按压和完成反馈，适配深色、窄窗口及减弱动态效果。
- **原位升级**　1.4.1 至 1.4.5 可在「更新」中检查并安装。手动升级请覆盖原先加载的「浏览器扩展」目录并重新加载，保留设置。无需新增权限或更新助手。

### 1.5.0 · Video quality, progress and diagnostics

- **Separate preferences** for video and images on Douyin, Xiaohongshu, X and Bilibili. Pick the highest available rendition or a preferred short edge from 360p to 2160p. Follow-page mode is also available outside X. The Bilibili and X quality menus list detected renditions, with codec and size estimates when available. Pinterest keeps its direct MP4 and image options.
- **Live progress** shows bytes read and average speed. A known length enables percentages and time estimates. Bilibili reports video, audio and merging separately. Check Eagle or the browser download list after handoff.
- **Shortcuts** default to Alt + Shift + V for video, Alt + Shift + S for the image or cover and Alt + Shift + F for the current frame on Bilibili and Pinterest. Use Option + Shift on Mac. Check or remap assignments under 快捷键.
- **Retries** repeat a failed connection or eligible temporary server response once. Resume one failed task or confirm a batch of two or more eligible tasks. Completed items are skipped. Writes are never retried automatically.
- **Diagnostics and layout** cover page controls, destination access, shortcuts and recent failure categories. Copied reports exclude titles, accounts, paths and links. The popup supports dark colors, narrow windows, keyboard focus and reduced motion.
- **Upgrade in place** from 1.4.1–1.4.5 under 更新. For manual upgrades, overwrite the contents of the same loaded 浏览器扩展 folder and reload. Settings are preserved. No new permissions or updater app are required.

### 1.4.5 · B 站音画合并与直接下载

- **收视频**　现在支持将当前分 P 的普通 DASH 视频轨与 AAC 音轨在浏览器内合并为 MP4，保存到原来设置的 Eagle 或本地文件夹。独立 MP4 仍可采集。
- **下载 MP4**　新按钮位于视频标题旁。直接使用浏览器下载，无需打开 Eagle，也不会更改默认保存位置。请保持原视频页打开，完成后到浏览器下载列表确认。
- **适用范围**　仅使用当前页面提供且允许读取的清晰度与轨道。优先尝试同一轨道的备用来源。音视频时长不符或音轨读取失败时停止。暂不支持加密、试看、直播或 HLS。
- **大小限制**　拾帧为合并后发送到 Eagle 的文件设置了 96 MiB 中转上限，可能改用较低画质。长视频建议用「下载 MP4」或本地文件夹，分轨合并上限为 2 GiB。实际可处理大小还取决于浏览器资源。
- **更新后**　刷新已打开的 B 站页面，再播放要保存的分 P。无需安装额外工具，无新增权限。

### 1.4.5 · Bilibili MP4 downloads

- **收视频** combines supported DASH video and AAC audio from the selected part into an MP4 in your browser. The original Eagle or local folder destination is preserved. Direct MP4 capture remains available.
- **下载 MP4** starts a browser download without Eagle or a settings change. Keep the video tab open and confirm completion in the browser's download list.
- Only accessible page-provided tracks are used. Failed reads can retry a mirror of the same track. The extension stops on missing audio data or mismatched durations. Encrypted media, previews, live streams and HLS are unsupported.
- The extension caps merged Eagle transfers at 96 MiB and may select a smaller rendition. For longer clips use browser download or a local folder. The merge limit is 2 GiB, subject to available browser resources.
- Refresh existing Bilibili tabs after updating. No additional software or new permissions are required.

### 1.4.4 · B 站顶部导航与深色模式

- **顶部导航**　修复部分视频页加载时首页入口、搜索框和头像区域消失的问题。拾帧会等页面初始化完成后再添加采集控件，并跳过导航栏里的图片和视频。
- **深色模式**　标题旁的按钮按页面背景切换明暗配色。默认、悬停、键盘聚焦、采集中、成功和失败状态都使用独立的文字与背景色。
- **更新后**　刷新之前打开的 B 站页面一次。采集按钮仍在标题旁，网页全屏和原生全屏时隐藏。

### 1.4.4 · Bilibili navigation and dark mode

- **Navigation** — Fixed an issue that could leave the top bar empty on video pages. Shizhen waits for page initialization before inserting controls and skips media in the navigation bar.
- **Dark mode** — Title controls follow the page background. Normal, hover, keyboard focus, progress, success and error states now have explicit text and background colors.
- **After updating** — Refresh existing Bilibili tabs once. The controls remain beside the title and hide in both web and native fullscreen.

### 1.4.3 · B 站标题栏与 X 视频采集

- **哔哩哔哩**　「收视频」「收封面」「收当前帧」移到视频标题旁。有封面时才显示封面按钮。网页全屏和原生全屏时隐藏控件，退出后恢复。
- **X / Chrome**　改进对延迟加载、嵌套播放器和 `blob:` 播放地址的识别。首选链接失效时，在写入前尝试同一视频的备用版本。封面与播放器重叠时合并按钮，并排视频可分别采集。
- **检测视频**　先在 X 原帖中播放视频，再打开拾帧 → X → 检测视频。检测只识别链接，不下载、不入库。若只有流媒体分片，仍无法保存完整视频。已识别链接但 Eagle 下载失败时，可尝试开启「用浏览器中转视频」。

### 1.4.3 · Bilibili controls and X videos

- **Bilibili** — Capture video, cover art when available, or a still frame beside the title. Controls hide in both web and native fullscreen and return on exit.
- **X in Chrome** — Improved detection for delayed players, nested video sources and `blob:` playback. When a source fails, Shizhen can try another rendition of the same video before writing. Overlapping posters and players share a button. Separate tiles keep their own buttons.
- **Check video** — Play the original post, then open **X → 检测视频**. This checks for a link without downloading or saving media. A link alone does not guarantee delivery. Segment-only streams remain unsupported. If Eagle cannot fetch a detected link, try **用浏览器中转视频**.

[历史版本 · Previous releases](https://github.com/Elys1an-Y1san/Shizhen-Eagle/releases)

### Development

Use Node.js 20+, Playwright with Chromium and, for the browser tests only, FFmpeg with libx264 and ffprobe. Tests use simulated sites, an isolated browser profile, generated media and a mock Eagle API.

The optional Bilibili merger loads the bundled `浏览器扩展/mux.js` locally. It contains selected exports of [Mediabunny 1.66.8](https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.8.tgz) by Vanilagy and contributors ([MPL 2.0](https://mozilla.org/MPL/2.0/)). To rebuild it in a temporary directory, install `mediabunny@1.66.8` and `esbuild@0.28.2`, then run the following command and copy the resulting file into the extension.

```sh
echo "export {Input,BlobSource,Mp4InputFormat,EncodedPacketSink,EncodedVideoPacketSource,EncodedAudioPacketSource,Output,Mp4OutputFormat,StreamTarget} from 'mediabunny'" | ./node_modules/.bin/esbuild --bundle --format=iife --global-name=ShizhenMP4 --platform=browser --target=chrome116 --minify --legal-comments=eof --banner:js='/*! Mediabunny 1.66.8 | MPL-2.0 | https://registry.npmjs.org/mediabunny/-/mediabunny-1.66.8.tgz */' --outfile=mux.js
```

Run tests from the repository root.

```sh
node --test tests/core.cjs
node tests/browser.cjs
```

[Chrome distribution](https://developer.chrome.com/docs/extensions/how-to/distribute) · [Edge sideloading](https://learn.microsoft.com/en-us/microsoft-edge/extensions/getting-started/extension-sideloading) · [Chrome setup](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world)
