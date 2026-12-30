'use strict'
// Executed on an explicit user click, scoped to the marked note and its own player.
// Return short-lived playback locators only. Do not scan responses or request headers.
function inspectRedVideo(id, mark) {
  const root = document.querySelector('[data-shizhen-video="' + mark + '"]')
  const v = root?.querySelector('video')
  if (!v) return null
  const panel = root.closest('#noteContainer,.note-container,.note-detail')
  const getId = (s) =>
    String(s || '')
      .match(
        /\/(?:explore|discovery\/item|search_result|user\/profile\/[\w-]+)\/([a-f\d]{24})(?:\/|$|[?#])/i,
      )?.[1]
      ?.toLowerCase()
  const current = getId(location.href)
  const local = panel?.getAttribute('data-note-id')?.toLowerCase()
  if ((current && current !== id) || (local && local !== id) || (!current && local !== id)) return null
  const found = [],
    seen = new Set()
  let playlist = false,
    blob = false
  function offer(raw, priority, variant = {}, codec = '') {
    if (typeof raw !== 'string' || raw.length > 4096 || !raw || found.length >= 80) return
    if (raw.startsWith('blob:')) {
      blob = true
      return
    }
    if (/\.(?:m3u8|mpd|m4s)(?:[?#]|$)/i.test(raw)) {
      playlist = true
      return
    }
    if (!/^(?:https?:)?\/\//i.test(raw)) return
    if (seen.has(raw)) {
      const row = found.find((r) => r.url === raw)
      if (row && variant.width)
        Object.assign(row, {
          width: +variant.width,
          height: +variant.height,
          rate: +variant.bitrate || +variant.avgBitrate || 0,
        })
      return
    }
    seen.add(raw)
    found.push({
      url: raw,
      priority,
      width: +variant.width || 0,
      height: +variant.height || 0,
      rate: +variant.bitrate || +variant.avgBitrate || 0,
      codec: String(codec).slice(0, 24),
    })
  }
  for (const src of [
    v.currentSrc,
    v.src,
    v.getAttribute('data-src'),
    v.getAttribute('data-url'),
    ...Array.from(v.querySelectorAll('source'), (s) => s.src),
  ])
    offer(src, 6)
  function inspectData(note, matched = false) {
    if (!note || typeof note !== 'object') return
    const noteId = note.noteId || note.note_id || note.id
    if (noteId ? noteId !== id : !matched) return
    const video = note.video || note.videoInfo
    if (!video) return
    for (const streams of [video.media?.stream, video.stream, video.media?.streams]) {
      if (!streams || typeof streams !== 'object') continue
      const groups = Array.isArray(streams) ? [['', streams]] : Object.entries(streams).slice(0, 10)
      for (const [codec, options] of groups) {
        for (const item of (Array.isArray(options) ? options : [options]).slice(0, 16)) {
          if (!item || typeof item !== 'object') continue
          const format = String(item.format || '')
          if (/hls|dash|m3u8/i.test(format)) {
            playlist = true
            continue
          }
          for (const url of [item.masterUrl, item.master_url, item.url, item.src])
            offer(url, 5, item, item.videoCodec || codec)
          const backups = item.backupUrls || item.backup_urls
          if (Array.isArray(backups))
            for (const url of backups.slice(0, 5)) offer(url, 4, item, item.videoCodec || codec)
        }
      }
    }
    for (const src of [video.url, video.masterUrl, video.media?.url, video.playUrl]) offer(src, 4)
  }
  function inspectState(state) {
    const map = state?.note?.noteDetailMap
    const entry = map?.[id] || map?.value?.[id]
    inspectData(entry?.note || entry?.noteCard || entry, true)
    inspectData(state?.noteData?.data?.noteData)
  }
  // A feed modal can have fresher note data than the initial page.
  try {
    const vue = document.querySelector('#app')?.__vue_app__
    inspectState(vue?.config?.globalProperties?.$pinia?.state?.value)
  } catch {}
  for (let el = v; el; el = el.parentElement) {
    try {
      let component = el.__vueParentComponent
      for (let i = 0; component && i < 5; i++, component = component.parent) {
        const p = component.props
        inspectData(p?.note)
        inspectData(p?.noteInfo)
        inspectData(p?.noteDetail?.note)
        if (p?.noteId === id) inspectData({ noteId: id, video: p.video || p.videoInfo })
      }
      const player = el.player || el.xgplayer
      if (player && (player.video === v || player.media === v)) {
        offer(player.config?.url, 5)
        offer(player.currentSrc, 5)
      }
    } catch {}
    if (el === panel) break
  }
  try {
    inspectState(window.__INITIAL_STATE__)
  } catch {}
  const canonical = getId(document.querySelector('link[rel="canonical"]')?.href)
  const og = getId(document.querySelector('meta[property="og:url"],meta[name="og:url"]')?.content)
  const landed = getId(performance.getEntriesByType('navigation')[0]?.name)
  if ((og || canonical || landed) === id && (!canonical || canonical === id) && (!og || og === id)) {
    for (const m of document.querySelectorAll(
      'meta[property="og:video"],meta[name="og:video"],meta[property="og:video:url"],meta[property="og:video:secure_url"],meta[name="twitter:player:stream"]',
    ))
      offer(m.content, 3)
  }
  // Use the browser's own resource timing list as a last resort on a dedicated note page only.
  // Reject ambiguous paths and never use a previous feed item's buffered resources.
  if (
    blob &&
    !playlist &&
    landed === id &&
    current === id &&
    document.querySelectorAll('video').length === 1
  ) {
    const candidates = new Map()
    for (const e of performance.getEntriesByType('resource')) {
      if (
        !/^(video|fetch|xmlhttprequest)$/.test(e.initiatorType) ||
        !/^https:\/\/sns-video[-\w]*\.xhscdn\.com\/stream\/[^?#]+\.mp4(?:\?|$)/i.test(e.name)
      )
        continue
      candidates.set(new URL(e.name).pathname, e.name)
    }
    if (candidates.size === 1) offer([...candidates.values()][0], 1)
  }
  return { id, found, playlist, blob }
}
const RedVideo = (() => {
  function candidates(data, id, quality) {
    if (!data || data.id !== id || !Array.isArray(data.found))
      throw Error('视频已切换，请在当前笔记上重新点击')
    const list = [],
      seen = new Set()
    for (const row of data.found.slice(0, 80)) {
      const url = Xhs.video(row?.url)
      if (!url || seen.has(url)) continue
      seen.add(url)
      list.push({
        url,
        priority: Number(row.priority) || 0,
        mp4: /\.mp4$/i.test(new URL(url).pathname),
        avc: /264|avc/i.test(row.codec),
        short: Math.min(Number(row.width) || 0, Number(row.height) || 0),
        pixels: (+row.width || 0) * (+row.height || 0),
        rate: +row.rate || 0,
      })
    }
    list.sort(
      (a, b) =>
        (quality === 'max' && (b.pixels - a.pixels || b.rate - a.rate)) ||
        b.priority - a.priority ||
        b.mp4 - a.mp4 ||
        b.avc - a.avc ||
        b.pixels - a.pixels ||
        b.rate - a.rate,
    )
    if (!list.length) {
      if (data.playlist) throw Error('这篇只检测到分片播放，暂时无法保存为完整 MP4')
      if (data.blob) throw Error('只检测到临时播放地址，请在新标签页单独打开这篇笔记，再试一次')
      throw Error('尚未读到视频来源，请等播放器加载后重试')
    }
    return Transfer.prefer(list, quality)
  }
  async function inspect(tabId, id, mark, quality) {
    const results = await chrome.scripting
      .executeScript({
        target: { tabId, frameIds: [0] },
        world: 'MAIN',
        func: inspectRedVideo,
        args: [id, mark],
      })
      .catch(() => {
        throw Error('无法读取视频，请确认扩展有小红书网站权限并刷新页面')
      })
    return candidates(results?.[0]?.result, id, quality)
  }
  async function prepare(list, sink) {
    // A directly linked MP4 can be sent to Eagle as-is. Blob players may expose
    // multiple short-lived variants. Check the selected file before any library write.
    const limit = 24 * 1024 * 1024
    let failure = '播放器未提供完整 MP4'
    for (const { url, mp4, priority } of list.slice(0, 5)) {
      if (mp4 && (priority === 6 || !new URL(url).hostname.endsWith('.xhscdn.com'))) return { url, file: url }
      if (!new URL(url).hostname.endsWith('.xhscdn.com')) continue
      try {
        const r = await Transfer.open(
          url,
          {
            credentials: 'omit',
            redirect: 'error',
            cache: 'no-store',
            referrerPolicy: 'no-referrer',
            signal: AbortSignal.timeout(20000),
          },
          sink,
        )
        if (!r.ok || !r.body) {
          failure = '视频地址不可用（' + r.status + '），请刷新笔记'
          await r.body?.cancel()
          continue
        }
        let size
        try {
          size = expectedFileSize(r)
        } catch {
          await r.body.cancel()
          failure = '只收到了部分视频数据'
          continue
        }
        if (size > limit && mp4) {
          await r.body.cancel()
          return { url, file: url }
        }
        const reader = Transfer.reader(r, sink, 'video'),
          chunks = []
        let len = 0
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          len += value.byteLength
          if (len > limit) {
            await reader.cancel()
            break
          }
          chunks.push(value)
        }
        if (len > limit) {
          if (mp4) return { url, file: url }
          failure = '无扩展名的视频超过 24 MB，无法在浏览器中转'
          continue
        }
        const file = new Blob(chunks, { type: 'video/mp4' })
        if ((size && len !== size) || !completeMP4(new Uint8Array(await file.arrayBuffer()))) {
          failure = '仅收到视频片段或不支持的文件格式'
          continue
        }
        const body = await new Promise((resolve, reject) => {
          const reader = new FileReader()
          reader.onload = () => resolve(reader.result)
          reader.onerror = () => reject(Error('本地读取视频失败'))
          reader.readAsDataURL(file)
        })
        return { url, file: body }
      } catch (e) {
        failure = '视频加载中断，请检查网络并刷新笔记'
        if (e.name === 'TimeoutError') break
      }
    }
    throw Error(failure)
  }
  return { candidates, inspect, prepare, completeMP4 }
})()
