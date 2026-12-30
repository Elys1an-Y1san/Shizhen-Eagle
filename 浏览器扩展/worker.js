'use strict'
importScripts(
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
async function convert(url, wantGif, meta, destination, alternates) {
  users++
  try {
    await ensureOffscreen()
    return await chrome.runtime.sendMessage({
      type: 'convert',
      to: 'offscreen',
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
async function probeMP4(url) {
  const res = await fetch(url, {
    headers: { Range: 'bytes=0-31' },
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(7000),
  })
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
  const ctx = { tabId: tab.id, mark, progress, resume: mode === 'all' ? msg.resume : null }
  const base = { platform, opts, mode }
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
    await mergedClip(plan, ctx.tabId, progress)
    return { format: 'MP4', notice: '请在浏览器下载列表中确认进度' }
  }
  if (mode === 'frame') {
    file = item.frame
    url = null
  } else if (mode !== 'video') {
    try {
      try {
        file = await RedCollector.readPicture(url, platform === 'dy', platform)
      } catch (e) {
        if (!item.fallback || item.fallback === url) throw e
        url = item.fallback
        file = await RedCollector.readPicture(url, platform === 'dy', platform)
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
    file = await directClip(url, platform)
    format = 'MP4'
  } else if (platform !== 'x') {
    await progress('正在读取视频…')
    const picked =
      platform === 'dy'
        ? await DyCollector.prepare(plan, ctx.tabId, ctx.mark, plan.id, progress)
        : await RedVideo.prepare(plan.videos)
    url = picked.url
    file = picked.file
    format = 'MP4'
  }
  if (platform === 'x' && mode === 'video' && !opts.relay && kind === '视频' && item.alternates?.length) {
    await progress('检查视频…')
    const source = await Pick.read(url, item.alternates, probeMP4).catch(() => {
      throw Error('无法读取视频，请检查网络或刷新原帖后重试')
    })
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
      const result = await convert(url, wantGif, meta, target, item.alternates)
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
  if (LocalFiles.is(target.folder)) {
    if (file instanceof Blob && plan.dash) await LocalFiles.saveMP4(target, file, meta)
    else await LocalFiles.save(target, file, meta, kind)
    return { notice, format }
  }
  Eagle.verify(await Eagle.library(), target)
  await Eagle.add(file, meta)
  return { notice, format }
}
async function handle(msg, sender) {
  if (sender.id !== chrome.runtime.id) throw Error('无效来源')
  if (Updates.applying && ['collect', 'dy-save', 'red-save', 'extra-save', 'retry'].includes(msg.type))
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
    case 'x-check': {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
      if (!tab?.id || !pageAllowed(tab.url, 'x')) throw Error('请先打开 X 视频原帖，再点检测视频')
      const video = await findXVideo(tab.id, '', (await settings()).x.quality)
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
    case 'retry':
      return Tasks.retry(msg.uid)
    case 'clear':
      await Tasks.clear()
      return {}
  }
}
chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (
    ![
      'collect',
      'x-check',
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
      'clear',
    ].includes(msg?.type)
  )
    return
  handle(msg, sender)
    .then((data) => respond({ ok: true, ...data }))
    .catch((e) =>
      respond({ ok: false, resume: e?.resume, error: String(e?.message || '采集失败').slice(0, 220) }),
    )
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
  if (reason !== 'install') return
  const saved = await chrome.storage.local.get([
    'welcomeSeen',
    'lastPlatform',
    'folder',
    'tags',
    ...Object.keys(Platforms),
  ])
  if (Object.keys(saved).length) return
  await chrome.storage.local.set({ welcomeSeen: true })
  await chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') })
}
chrome.runtime.onInstalled.addListener((details) => {
  refreshOpenTabs().catch(() => {})
  welcome(details).catch(() => {})
})
