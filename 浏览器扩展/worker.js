'use strict'
importScripts(
  'transfer.js',
  'links.js',
  'sources.js',
  'local.js',
  'updates.js',
  'extra-worker.js',
  'media.js',
  'eagle.js',
  'red.js',
  'mp4.js',
  'red-video.js',
  'douyin.js',
  'dy-worker.js',
  'red-worker.js',
  'settings.js',
  'tasks.js',
)
let opening,
  closing,
  users = 0
async function ensureOffscreen() {
  if (closing) await closing
  if (!chrome.offscreen) throw Error('当前浏览器不支持动图转换，建议选择原始 MP4')
  if (!opening) {
    opening = (async () => {
      const contexts = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })
      if (!contexts.length)
        await chrome.offscreen.createDocument({
          url: 'convert.html',
          reasons: ['BLOBS'],
          justification: '在本机内存将 X 短动图转为 GIF 并发送给 Eagle',
        })
    })().finally(() => {
      opening = undefined
    })
  }
  await opening
}
async function convert(url, wantGif, meta, destination, alternates, key) {
  users++
  try {
    await ensureOffscreen()
    return await chrome.runtime.sendMessage({
      type: 'convert',
      to: 'offscreen',
      key,
      url,
      wantGif,
      alternates,
      meta,
      destination,
    })
  } finally {
    if (--users === 0 && chrome.offscreen) {
      closing = chrome.offscreen
        .closeDocument()
        .catch(() => {})
        .finally(() => {
          closing = undefined
        })
      await closing
    }
  }
}
function pageAllowed(raw, platform) {
  if (platform === 'dy') return Douyin.site(raw)
  if (platform === 'red') return !!Xhs.site(raw)
  try {
    const u = new URL(raw)
    return (
      /^https:\/\/(?:www\.)?(?:x|twitter)\.com$/.test(u.origin) &&
      !/^\/(messages|i\/chat)(\/|$)/.test(u.pathname)
    )
  } catch {
    return false
  }
}
async function findXVideo(tabId, mark, quality) {
  async function inspect() {
    const result = await chrome.scripting
      .executeScript({
        target: { tabId, frameIds: [0] },
        world: 'MAIN',
        func: inspectPlayer,
        args: [mark],
      })
      .catch(() => {
        throw Error('无法读取 X 页面，请检查扩展的网站访问权限，刷新原帖后再试')
      })
    return result?.[0]?.result
  }
  const first = await inspect()
  if (!first && !mark) throw Error('未找到可见播放器，请打开 X 原帖并播放视频')
  try {
    return Pick.choose(first, quality)
  } catch (e) {
    if (!mark || !e.missing || !Pick.status(first.link) || (first.multi && !Pick.key(first.poster))) throw e
    await new Promise((resolve) => setTimeout(resolve, 650))
    const next = await inspect()
    if (
      Pick.status(next?.link)?.id !== Pick.status(first.link).id ||
      (Pick.key(first.poster) && Pick.key(first.poster) !== Pick.key(next?.poster))
    )
      throw Error('作品已切换，请重新选择')
    return Pick.choose(next, quality)
  }
}
// Probe direct delivery only when the selected video offers a fallback.
async function probeMP4(url, sink) {
  const res = await Transfer.open(
    url,
    {
      headers: { Range: 'bytes=0-31' },
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(7000),
    },
    sink,
  )
  const reader = res.body?.getReader()
  try {
    if (!res.ok || !reader || /^text\//i.test(res.headers.get('content-type') || ''))
      throw Error('视频链接不可用，请刷新原帖后重试')
    const header = []
    while (header.length < 8) {
      const { done, value } = await reader.read()
      if (done) break
      header.push(...value.slice(0, 8 - header.length))
    }
    if (String.fromCharCode(...header.slice(4)) !== 'ftyp') throw Error('未收到 MP4，请刷新原帖后重试')
  } finally {
    await reader?.cancel().catch(() => {})
  }
}
async function collect(msg, sender) {
  const { tab, url, frameId } = sender
  const { type, mark, note: raw } = msg
  const mode = type === 'collect' ? 'video' : msg.mode
  const platform = type === 'dy-save' ? 'dy' : type === 'collect' || mode === 'xphoto' ? 'x' : 'red'
  const current = tab?.url || url
  if (
    tab?.id == null ||
    frameId !== 0 ||
    !pageAllowed(url, platform) ||
    !pageAllowed(current, platform) ||
    !/^[a-f0-9-]{36}$/.test(mark)
  )
    throw Error('请在原作品页面点击采集')
  const progress = (label) =>
    chrome.tabs
      .sendMessage(
        tab.id,
        { type: type === 'collect' ? 'progress' : 'red-progress', mark, label },
        { frameId: 0 },
      )
      .catch(() => {})
  const all = await settings()
  const opts = { ...all[platform], links: all.links }
  if (mode === 'video') opts.quality = opts.videoQuality
  const ctx = { tabId: tab.id, mark, progress, resume: mode === 'all' ? msg.resume : null }
  const base = { platform, opts, mode }
  if (mode === 'frame') {
    const { id, frame, at } = raw || {}
    const dy = platform === 'dy'
    const pageId = dy ? Douyin.pageId(current) : Xhs.noteId(current)
    if (
      typeof id !== 'string' ||
      !(dy ? Douyin.validId(id) : /^[a-f\d]{24}$/.test(id)) ||
      (pageId && pageId !== id) ||
      !Number.isSafeInteger(at) ||
      at < 0 ||
      typeof frame !== 'string' ||
      frame.length > 12 * 1024 * 1024 ||
      !frame.startsWith('data:image/jpeg;base64,/9j/')
    )
      throw Error('画面无效或作品已切换')
    return Tasks.run(
      {
        ...base,
        id,
        kind: '截图',
        title: Xhs.clean(raw.title, 90),
        author: Xhs.clean(raw.author, 42),
        desc: Xhs.clean(raw.desc, 600),
        website: (dy ? 'https://www.douyin.com/video/' : 'https://www.xiaohongshu.com/explore/') + id,
        items: [{ id: id + '@' + at, i: 0, frame, at }],
      },
      ctx,
    )
  }
  if (type === 'collect') {
    const media = await findXVideo(tab.id, mark, opts.quality)
    const post = Pick.status(media.website)
    const kind = media.gif ? 'GIF' : '视频'
    const item = {
      i: 0,
      id: media.id + '|' + (media.gif ? opts.gif : opts.quality),
      url: media.url,
      alternates: media.alternates,
    }
    return Tasks.run(
      {
        ...base,
        id: post.id,
        author: post.author,
        desc: media.annotation,
        website: post.url,
        kind,
        items: [item],
      },
      ctx,
    )
  }
  if (platform === 'dy') {
    const work = await DyCollector.resolve(tab.id, mark, raw, mode, opts.quality)
    const { id, desc, author } = work.note
    const website = 'https://www.douyin.com/' + (mode === 'video' ? 'video/' : 'note/') + id
    return Tasks.run(
      {
        ...base,
        id,
        desc,
        author,
        website,
        kind: mode === 'video' ? '视频' : '图片',
        items: work.items,
        videos: work.videos,
        hasPlayer: work.hasPlayer,
      },
      ctx,
    )
  }
  const note = Xhs.check(raw, mode)
  if (platform === 'red' && mode !== 'cover' && Xhs.noteId(current) && Xhs.noteId(current) !== note.id)
    throw Error('笔记刚刚切换，请在当前笔记重试')
  if (mode === 'xphoto' && !opts.xPhotos) throw Error('请先开启 X 静态图片采集')
  if (
    ['one', 'all'].includes(mode) &&
    (opts.quality === 'max' || (mode === 'all' && note.map.size < note.total) || !note.map.has(note.active))
  ) {
    const results = await chrome.scripting
      .executeScript({
        world: 'MAIN',
        target: { tabId: tab.id, frameIds: [0] },
        func: redSlideSources,
        args: [note.id],
      })
      .catch(() => null)
    Xhs.supplement(note, results?.[0]?.result, opts.quality === 'max')
  }
  let videos
  if (mode === 'video') {
    await progress('正在识别视频…')
    videos = await RedVideo.inspect(tab.id, note.id, mark, opts.quality)
    note.map.set(0, videos[0].url)
  }
  const items = Xhs.selection(note, mode)
  if (mode === 'video') items[0].id = note.id + '|' + opts.quality
  if (mode === 'xphoto' && opts.quality === 'max') {
    const item = items[0],
      u = new URL(item.url)
    u.searchParams.set('name', 'orig')
    item.fallback = item.url
    item.url = u.href
  }
  const website = note.x?.website || 'https://www.xiaohongshu.com/explore/' + note.id
  return Tasks.run(
    {
      ...base,
      id: note.id,
      title: note.title,
      author: note.x?.author || note.author,
      desc: note.desc,
      website,
      kind: mode === 'cover' ? '封面' : mode === 'video' ? '视频' : '图片',
      items,
      videos,
    },
    ctx,
  )
}
async function deliver(plan, item, job, ctx, progress) {
  const { platform, mode, opts, kind } = plan
  const target = { library: job.library, folder: job.folder }
  let url = item.url,
    file = url,
    notice = '',
    format = ''
  if (platform === 'bili' && mode === 'download') {
    ctx.writing = true
    await mergedClip(plan, ctx.tabId, progress)
    return { format: 'MP4', notice: '请在浏览器下载列表中确认进度' }
  }
  if (mode === 'frame') {
    file = item.frame
    url = null
  } else if (mode !== 'video') {
    try {
      try {
        file = await RedCollector.readPicture(url, platform === 'dy', platform, progress.receive)
      } catch (e) {
        if (!item.fallback || item.fallback === url) throw e
        url = item.fallback
        file = await RedCollector.readPicture(url, platform === 'dy', platform, progress.receive)
        notice = '原图不可用，已使用页面图片'
      }
    } catch (e) {
      e.readFailure = true
      throw e
    }
  } else if (platform === 'bili' && plan.dash) {
    file = await mergedClip(plan, ctx.tabId, progress)
    format = 'MP4'
    notice = plan.dash.lower
      ? '为适应文件大小上限，已使用较低画质'
      : plan.dash.audio.length
        ? '已合并音视频'
        : '页面未提供音轨，已保存无声视频'
  } else if (['bili', 'pin'].includes(platform)) {
    await progress('检查视频…')
    file = await directClip(url, platform, progress.receive)
    format = 'MP4'
  } else if (platform !== 'x') {
    await progress('正在读取视频…')
    const picked =
      platform === 'dy'
        ? await DyCollector.prepare(plan, ctx.tabId, ctx.mark, plan.id, progress)
        : await RedVideo.prepare(plan.videos, progress.receive)
    url = picked.url
    file = picked.file
    format = 'MP4'
  }
  if (platform === 'x' && mode === 'video' && !opts.relay && kind === '视频' && item.alternates?.length) {
    await progress('检查视频…')
    const source = await Pick.read(url, item.alternates, (src) => probeMP4(src, progress.receive)).catch(
      () => {
        throw Error('无法读取视频，请检查网络或刷新原帖后重试')
      },
    )
    if (source.url !== url) notice = '已切换到同一视频的备用版本'
    file = url = source.url
  }
  if (opts.links && (await chrome.storage.local.get('links')).links === false) opts.links = false
  const meta = metadata(
    { website: plan.website, ...(opts.folder ? { folderId: opts.folder } : {}) },
    opts,
    { ...plan, url },
    kind === '图片' ? item.i : null,
  )
  if (mode === 'frame') meta.name += ' · ' + item.at + 'ms'
  if (mode === 'video' && platform === 'x') {
    const rawGif = url.startsWith('https://pbs.twimg.com/')
    const wantGif = kind === 'GIF' && !rawGif && opts.gif === 'gif'
    format = rawGif ? 'GIF' : 'MP4'
    if (wantGif || (opts.relay && !rawGif)) {
      await progress(wantGif ? '正在转 GIF…' : '正在读取视频…')
      ctx.writing = true
      const result = await Transfer.relay(null, progress.receive, (key) =>
        convert(url, wantGif, meta, target, item.alternates, key),
      )
      if (result?.ok) return { format: result.format, notice: result.notice }
      if (!result?.safeFallback) throw Error(result?.error || '转换中断，请先检查素材库')
      if (result.url && result.url !== url) {
        file = result.url
        meta.annotation = meta.annotation.replace('媒体直链 ' + url, () => '媒体直链 ' + file)
      }
      notice = wantGif
        ? '转换受限，已改发 MP4'
        : LocalFiles.is(target.folder)
          ? '已改为直接下载'
          : '文件超过中转上限，已交给 Eagle 下载'
    }
  }
  if (mode === 'video') await progress(LocalFiles.is(target.folder) ? '写入本地文件夹…' : '发送给 Eagle…')
  ctx.writing = true
  if (LocalFiles.is(target.folder)) {
    if (file instanceof Blob && plan.dash) await LocalFiles.saveMP4(target, file, meta)
    else await LocalFiles.save(target, file, meta, kind, progress.receive)
    return { notice, format }
  }
  Eagle.verify(await Eagle.library(), target)
  await Eagle.add(file, meta)
  return { notice, format }
}
async function handle(msg, sender) {
  if (sender.id !== chrome.runtime.id) throw Error('无效来源')
  if (
    Updates.applying &&
    ['collect', 'dy-save', 'red-save', 'extra-save', 'retry', 'retry-many'].includes(msg.type)
  )
    throw Error('更新中，请稍后再试')
  if (msg.type === 'extra-save') return extraCollect(msg, sender)
  if (['collect', 'red-save', 'dy-save'].includes(msg.type)) return collect(msg, sender)
  if (msg.type === 'verify-destination' && sender.url === chrome.runtime.getURL('convert.html')) {
    if (!LocalFiles.is(msg.destination.folder)) Eagle.verify(await Eagle.library(), msg.destination)
    return { links: (await chrome.storage.local.get('links')).links !== false }
  }
  if (
    msg.type === 'update-apply' &&
    [
      chrome.runtime.getURL('location.html#update'),
      chrome.runtime.getURL('location.html'),
      chrome.runtime.getURL('popup.html'),
    ].includes(sender.url)
  )
    return Updates.apply(msg.version)
  const guide = msg.type === 'check' && sender.url?.split('#')[0] === chrome.runtime.getURL('welcome.html')
  if (!guide && sender.url !== chrome.runtime.getURL('popup.html')) throw Error('无效来源')
  switch (msg.type) {
    case 'diagnose':
      return diagnose(msg.site)
    case 'qualities':
      return qualityInfo(msg.site)
    case 'x-check': {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
      if (!tab?.id || !pageAllowed(tab.url, 'x')) throw Error('请先打开 X 视频原帖，再点检测视频')
      const video = await findXVideo(tab.id, '', (await settings()).x.videoQuality)
      return {
        hint:
          '已识别 ' +
          (video.short ? video.short + 'p ' : '') +
          (video.gif ? '动图' : 'MP4 链接') +
          '，未下载文件。',
      }
    }
    case 'create-folder':
      return Eagle.create(msg)
    case 'update-check':
      return Updates.check()
    case 'settings':
      return { opts: await settings() }
    case 'check': {
      const [version, lib] = await Promise.all([Eagle.info(), Eagle.library(msg.refresh === true)])
      return { version, key: lib.key, list: lib.list, name: lib.name, identified: lib.identified }
    }
    case 'history':
      return { rows: await Tasks.history() }
    case 'retry-many':
      return Tasks.retryMany(msg.ids)
    case 'retry':
      return Tasks.retry(msg.uid)
    case 'clear':
      await Tasks.clear()
      return {}
  }
}
chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (msg?.type === 'transfer') return Transfer.receive(msg, sender, respond)
  if (
    ![
      'collect',
      'x-check',
      'diagnose',
      'qualities',
      'extra-save',
      'create-folder',
      'update-check',
      'update-apply',
      'check',
      'settings',
      'verify-destination',
      'red-save',
      'dy-save',
      'history',
      'retry',
      'retry-many',
      'clear',
    ].includes(msg?.type)
  )
    return
  handle(msg, sender)
    .then((data) => respond({ ok: true, ...data }))
    .catch((e) => {
      if (
        sender.id === chrome.runtime.id &&
        ['collect', 'extra-save', 'dy-save', 'red-save'].includes(msg.type)
      ) {
        const site = activeSite(sender.url)
        if (site)
          chrome.storage.session
            .set({ ['failure:' + site]: { time: Date.now(), reason: issueCode(e?.message) } })
            .catch(() => {})
      }
      respond({ ok: false, resume: e?.resume, error: String(e?.message || '采集失败').slice(0, 220) })
    })
  return true
})

// Restore the extension's own UI in already open supported tabs. Do not reload user pages.
async function refreshOpenTabs() {
  const manifest = chrome.runtime.getManifest()
  for (const group of manifest.content_scripts) {
    const tabs = await chrome.tabs.query({ url: group.matches })
    for (const tab of tabs) {
      if (
        !tab.id ||
        !tab.url ||
        tab.discarded ||
        ![Sources.site(tab.url), ...['red', 'dy', 'x'].map((p) => pageAllowed(tab.url, p))].some(Boolean)
      )
        continue
      try {
        const target = { tabId: tab.id, frameIds: [0] }
        const [current] = await chrome.scripting.executeScript({
          target,
          func: () => globalThis.__shizhenVersion,
        })
        if (current?.result !== manifest.version)
          await chrome.scripting.executeScript({ target, files: group.js })
      } catch {
        /* A closed, navigating or restricted tab will initialize on its next load. */
      }
    }
  }
}
async function welcome({ reason }) {
  if (!['install', 'update'].includes(reason)) return
  // Increment only when an existing user should see a new walkthrough.
  const revision = 2
  const { welcomeRevision = 0 } = await chrome.storage.local.get('welcomeRevision')
  if (welcomeRevision >= revision) return
  await chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') })
  await chrome.storage.local.set({ welcomeSeen: true, welcomeRevision: revision })
}
chrome.runtime.onInstalled.addListener((details) => {
  refreshOpenTabs().catch(() => {})
  welcome(details).catch(() => {})
})

function activeSite(url) {
  return Sources.site(url) || ['x', 'dy', 'red'].find((site) => pageAllowed(url, site))
}
async function shortcut(mode, tab) {
  if (!['video', 'image', 'frame'].includes(mode) || !tab?.id || !activeSite(tab.url)) return false
  const target = await chrome.tabs
    .sendMessage(tab.id, { type: 'shortcut', mode }, { frameId: 0 })
    .catch(() => null)
  return !!target?.ok
}
chrome.commands.onCommand.addListener((mode, tab) => shortcut(mode, tab).catch(() => {}))

// Diagnostic fields come from a closed vocabulary. Never forward arbitrary page,
// library, network or exception strings to the clipboard.
function issueCode(error) {
  if (!error) return '无'
  const codes = [
    [/受保护|试看/, '受保护或试看内容'],
    [/未找到|未提供|临时播放|流式|只检测到/, '缺少可用来源，请播放原作品'],
    [/素材库已切换|目标文件夹|目录|授权|文件夹/, '保存位置需确认'],
    [/Eagle|未确认/, '检查素材库与写入结果'],
    [/分片|片段|部分|不完整|中断/, '媒体不完整'],
    [/权限|失效|403|刷新/, '页面权限或链接失效'],
    [/超时|网络|读取/, '网络或来源读取失败'],
    [/上限|超过/, '超出大小限制'],
    [/切换|变化/, '作品已切换'],
  ]
  return codes.find(([pattern]) => pattern.test(error))?.[1] || '采集未完成'
}
async function diagnose(site) {
  if (!Object.hasOwn(Platforms, site)) throw Error('请先选择平台')
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  const current = activeSite(tab?.url)
  const controls =
    current &&
    (await chrome.tabs.sendMessage(tab.id, { type: 'inspect-controls' }, { frameId: 0 }).catch(() => null))
  const { folder } = (await settings())[site]
  const local = LocalFiles.is(folder)
  let destination
  try {
    const library = local ? await LocalFiles.library(folder) : await Eagle.library(true)
    destination = !folder || library.list.some((f) => f.id === folder) ? '可用' : '请重新选择目录'
  } catch {
    destination = local ? '请重新授权目录' : '无法连接，请启动 Eagle'
  }
  const history = (await Tasks.history()).filter((j) => j.platform === site)
  const failed = history.filter((j) => ['failed', 'paused'].includes(j.state))
  const key = 'failure:' + site
  const recent = (await chrome.storage.session.get(key))[key]
  const commands = (await chrome.commands.getAll()).filter((c) =>
    ['video', 'image', 'frame'].includes(c.name),
  )
  const version = chrome.runtime.getManifest().version
  return {
    lines: [
      ['拾帧', version + '  ' + Platforms[site]],
      ['当前页面', Platforms[current] || '不支持或未授权'],
      [
        '页面控件',
        !current
          ? '请打开作品页'
          : controls?.version === version
            ? '可见 ' + controls.count + ' 处'
            : '请检查访问权限并刷新',
      ],
      [local ? '本地目录' : 'Eagle', destination],
      ['快捷键', commands.filter((c) => c.shortcut).length + ' / 3 已绑定'],
      ['待处理', failed.length + ' / ' + history.length],
      [
        '最近异常',
        recent?.time >= (history[0]?.time || 0)
          ? recent.reason
          : failed.length
            ? issueCode(failed[0].error || '中断')
            : '无',
      ],
    ],
  }
}

async function qualityInfo(site) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (!tab?.id || activeSite(tab.url) !== site) return { variants: [] }
  if (site === 'x') return { variants: (await findXVideo(tab.id, '', 'max')).variants }
  if (site !== 'bili') return { variants: [] }
  const src = Sources.source(tab.url, 'bili')
  if (!src) return { variants: [] }
  const [row] = await chrome.scripting.executeScript({
    target: { tabId: tab.id, frameIds: [0] },
    world: 'MAIN',
    func: selectedMP4,
    args: ['', src.id],
  })
  if (row?.result?.error) throw Error(row.result.error)
  return { variants: biliTracks(row?.result, 'max', true)?.variants || [] }
}
