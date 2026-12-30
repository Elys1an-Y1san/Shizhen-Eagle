'use strict'
// Run only when the user clicks. Only the marked player and this work's presentation
// props are inspected. Do not read page-level stores, network requests or account state.
function inspectDyPlayer(mark, expected, mode, quality) {
  const box = document.querySelector('[data-shizhen-dy="' + mark + '"]')
  if (!box || !box.isConnected) return null
  const idOf = (v) => (typeof v === 'string' && /^\d{14,22}$/.test(v) ? v : '')
  const host = box.closest('[data-e2e-vid],[data-aweme-id]') || box
  const own =
    idOf(host.getAttribute('data-e2e-vid')) ||
    idOf(host.getAttribute('data-aweme-id')) ||
    idOf(String(box.className).match(/(?:^|\s)video_(\d+)(?:\s|$)/)?.[1])
  const byUrl =
    idOf(new URL(location.href).searchParams.get('modal_id')) ||
    idOf(location.pathname.match(/^\/(?:video|note)\/(\d+)/)?.[1])
  if ([own, byUrl].some((i) => i && expected && i !== expected)) return null
  const target = own || byUrl || expected
  const video = box.querySelector('video')
  const main =
    mode === 'video'
      ? video
      : box.querySelector('.dySwiperSlide img,.swiper-slide img,img[src*="aweme-images"]')
  const visited = new WeakSet()
  let item = null,
    mismatch = false
  function tryProps(p) {
    if (!p || typeof p !== 'object') return
    for (const o of [
      p.awemeInfo,
      p.itemData,
      p.awemeDetail,
      p.aweme,
      p.videoData,
      p.videoInfo,
      p.data,
      p.item,
      p,
    ]) {
      const id = idOf(o?.awemeId) || idOf(o?.aweme_id)
      if (!id || (!o.video && !Array.isArray(o.images))) continue
      if (target && target !== id) {
        mismatch = true
        continue
      }
      item = o
      return
    }
  }
  for (let el = main || box; el && !item && el !== document.body; el = el.parentElement) {
    try {
      for (const key of Object.keys(el)) {
        if (key.startsWith('__reactProps$')) tryProps(el[key])
        if (!key.startsWith('__reactFiber$') && !key.startsWith('__reactInternalInstance$')) continue
        let f = el[key]
        for (let n = 0; f && !item && n < 34 && !visited.has(f); f = f.return, n++) {
          visited.add(f)
          tryProps(f.memoizedProps || f.pendingProps)
        }
      }
    } catch {}
    if (el === box.parentElement) break
  }
  if (mismatch && !item) return null
  const id = idOf(item?.awemeId) || idOf(item?.aweme_id) || target
  if (!id || (expected && expected !== id)) return null
  const author =
    item?.author?.nickname ||
    item?.authorInfo?.nickname ||
    item?.authorInfo?.nickName ||
    item?.author?.nickName
  const result = {
    id,
    desc: typeof item?.desc === 'string' ? item.desc.slice(0, 600) : '',
    author: typeof author === 'string' ? author.slice(0, 48) : '',
    videos: [],
    images: [],
    segmented: false,
  }
  function urls(obj, limit = 6) {
    const list = []
    const read = (v, n) => {
      if (!v || n > 4 || list.length >= limit) return
      if (typeof v === 'string') {
        if (v.length <= 8192 && /^(?:https?:)?\/\//.test(v) && !list.includes(v)) list.push(v)
      } else if (Array.isArray(v)) v.slice(0, limit).forEach((k) => read(k, n + 1))
      else if (typeof v === 'object')
        for (const k of ['src', 'url', 'urlList', 'url_list', 'urls', 'playAddr', 'play_addr'])
          read(v[k], n + 1)
    }
    read(obj, 0)
    return list
  }
  if (mode === 'video') {
    const add = (s, score, dimensions = s) => {
      const short = Math.min(
        Number(dimensions?.width || dimensions?.videoWidth) || 0,
        Number(dimensions?.height || dimensions?.videoHeight) || 0,
      )
      for (const u of urls(s)) {
        if (/\.(?:m3u8|mpd|m4s)(?:[?#]|$)|\/(?:dash|hls)\//i.test(u)) result.segmented = true
        if (!/^(?:https?:)?\/\/[\w-]+\.douyinvod\.com\//i.test(u)) {
          if (score >= 77 && /^https:\/\/www\.douyin\.com\/aweme\/v1\/play\/?\?/.test(u))
            result.hasPlayer = true
          continue
        }
        const existing = result.videos.find((t) => t.url === u)
        if (existing) {
          existing.score = Math.max(existing.score, score)
          existing.short ||= short
        } else if (result.videos.length < 48) result.videos.push({ url: u, score, short })
      }
    }

    if (video) {
      add(video.currentSrc, 80, video)
      add(video.src, 79)
      for (const source of video.querySelectorAll('source')) add(source.src, 77)
    }
    const v = item?.video
    add(v?.playAddr, 70)
    add(v?.play_addr, 70)
    const rates = v?.bitRate || v?.bit_rate || v?.bitRateList
    if (Array.isArray(rates))
      for (const rate of rates.slice(0, 10)) {
        if (rate && !rate.isH265 && !rate?.is_h265 && !rate?.isDash && !rate?.is_dash)
          add(
            rate.playAddr || rate.play_addr,
            quality !== 'page' ? 100 + (Number(rate.bitRate || rate.bit_rate || rate.bitrate) || 0) : 50,
          )
      }
  } else if (Array.isArray(item?.images) && item.images.length <= 80) {
    result.images = item.images.map((img) =>
      urls(quality === 'max' ? [img?.originImage, img?.origin_image, img?.original, img] : img, 6),
    )
  }
  return result
}
// Serialized by executeScript for the isolated world. Only extension scripts
// (mp4.js, douyin.js) share this world. Never relay file bytes through the site.
async function readDyClip(url, mark, id, timeout, range, sink) {
  const page = typeof document !== 'undefined'
  const player = url === null
  if (player ? !page : !url || Douyin.clipUrl(url, id) !== url) return { error: 'invalid' }
  if (page) {
    const box = document.querySelector('[data-shizhen-dy="' + mark + '"]')
    if (!Douyin.site(location.href) || !box?.querySelector('video')) return { error: 'changed' }
    try {
      const current = Douyin.read(box, 'video').id
      if (current && current !== id) return { error: 'changed' }
      if (player) {
        url = Douyin.playerSource(box.querySelector('video'), id, location.origin)
        if (!url) return { error: 'unavailable' }
      }
    } catch {
      return { error: 'changed' }
    }
  }
  const limit = 24 * 1024 * 1024
  let r
  try {
    // Keep the tab's ordinary request context. Never copy cookies or override its origin.
    r = await Transfer.open(
      url,
      {
        credentials: 'omit',
        redirect: player ? 'follow' : 'error',
        cache: 'no-store',
        ...(range ? { headers: { Range: 'bytes=0-' } } : {}),
        ...(page ? {} : { referrerPolicy: 'no-referrer' }),
        signal: AbortSignal.timeout(timeout),
      },
      sink,
    )
    const stop = async (error) => {
      await r.body?.cancel().catch(() => {})
      return { error }
    }
    if (range && r.status === 416) return stop('range')
    if (!r.ok || !r.body) return stop(r.status)
    // A play link may redirect only to a verified Douyin media file. The worker
    // never follows page redirects and only receives the final CDN address.
    const source = player ? Douyin.clipUrl(r.url, id) : url
    if (!source || (player && !r.redirected)) return stop('invalid')
    if (range && r.status === 206 && !r.headers.has('content-range')) return stop('range')
    let expected
    try {
      expected = expectedFileSize(r)
    } catch {
      return stop('partial')
    }
    const reader = Transfer.reader(r, sink, 'video'),
      chunks = []
    let len = 0,
      valid = false
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value)
      len += value.byteLength
      if (!valid && len >= 12) {
        valid = (await new Blob(chunks).slice(4, 8).text()) === 'ftyp'
        if (!valid) {
          await reader.cancel()
          return { error: 'invalid' }
        }
      }
      if (valid && (len > limit || expected > limit)) {
        await reader.cancel()
        return { large: true, source }
      }
    }
    if (expected && len !== expected) return { error: 'partial' }
    const file = new Blob(chunks, { type: 'video/mp4' })
    if (!valid || !completeMP4(new Uint8Array(await file.arrayBuffer()))) return { error: 'invalid' }
    const payload = await new Promise((resolve, reject) => {
      const f = new FileReader()
      f.onload = () => resolve(f.result)
      f.onerror = () => reject(Error('read'))
      f.readAsDataURL(file)
    })
    return { file: payload, source }
  } catch (e) {
    return { error: e.name === 'TimeoutError' ? 'timeout' : r ? 'interrupted' : 'network' }
  }
}
const DyCollector = (() => {
  async function resolve(tabId, mark, raw, mode, quality) {
    if (
      !['one', 'all', 'video'].includes(mode) ||
      !raw ||
      !Array.isArray(raw.rows) ||
      raw.rows.length > 80 ||
      !Number.isInteger(raw.total) ||
      raw.total < 1 ||
      raw.total > 80 ||
      (raw.id && !Douyin.validId(raw.id))
    )
      throw Error('请打开抖音图文或视频详情后再试')
    const r = await chrome.scripting
      .executeScript({
        world: 'MAIN',
        target: { tabId, frameIds: [0] },
        func: inspectDyPlayer,
        args: [mark, raw.id || '', mode, quality],
      })
      .catch(() => {
        throw Error('请允许拾帧访问抖音，并刷新作品页面')
      })
    const data = r?.[0]?.result
    if (!Douyin.validId(data?.id) || (raw.id && data.id !== raw.id))
      throw Error('没有确认当前作品，请在作品详情页重试')
    const map = new Map()
    const note = {
      id: data.id,
      active: raw.active,
      total: raw.total,
      map,
      author: Xhs.clean(data.author || raw.author, 42).replace(/^@/, ''),
      desc: Xhs.clean(data.desc || raw.desc, 600),
    }
    if (mode === 'video') {
      const found = new Map()
      const choices = Transfer.prefer(
        (Array.isArray(data.videos) ? data.videos.slice(0, 48) : []).filter((r) =>
          Douyin.clipUrl(r?.url, note.id),
        ),
        quality,
      )
      for (const row of choices) {
        const url = Douyin.clipUrl(row?.url, note.id)
        if (url) found.set(url, Math.max(found.get(url) || 0, Number(row.score) || 0))
      }
      const hasPlayer = data.hasPlayer === true && !(Number(quality) && choices[0]?.short)
      if (!found.size && !hasPlayer)
        throw Error(
          data.segmented
            ? '只检测到分片播放，目前需要完整 MP4'
            : '未找到可用的 MP4，请在抖音作品详情页播放后重试',
        )
      const edge = (url) => choices.find((r) => Douyin.clipUrl(r.url, note.id) === url)?.short || 0
      const videos = [...found.keys()].sort(
        (a, b) => (Number(quality) && edge(b) - edge(a)) || found.get(b) - found.get(a),
      )
      return { note, items: [{ i: 0, id: note.id + '|' + quality }], videos, hasPlayer }
    }
    for (const row of raw.rows) {
      if (!Number.isInteger(row?.i) || row.i < 0 || row.i >= raw.total)
        throw Error('图集顺序不明确，请稍后再试')
      const url = Douyin.media(row.url, 'image')
      if (url) map.set(row.i, url)
    }
    const alt =
      Array.isArray(data.images) && data.images.length <= 80
        ? data.images.map((list) =>
            Array.isArray(list) ? list.map((u) => Douyin.media(u, 'image')).filter(Boolean) : [],
          )
        : []
    // Match the visible image by its storage path before completing lazy slides.
    if (alt.length && map.size) {
      const index = new Map()
      for (const [i, u] of map) {
        const j = alt.findIndex((list) => list.some((t) => Douyin.imageId(t) === Douyin.imageId(u)))
        if (j >= 0) index.set(i, j)
      }
      if (index.size === map.size && alt.length >= raw.total) {
        const ordered = new Map()
        for (const [i, j] of index) ordered.set(j, map.get(i))
        for (let j = 0; j < alt.length; j++) if (!ordered.has(j) && alt[j][0]) ordered.set(j, alt[j][0])
        note.active = index.get(raw.active) ?? raw.active
        note.total = alt.length
        note.map = ordered
      } else if (mode === 'all' && alt.length > raw.total) throw Error('图集正在加载，请稍后重试，或逐张采集')
    }
    if (mode === 'one' && (!Number.isInteger(note.active) || note.active < 0 || note.active >= note.total))
      throw Error('请等翻页动画结束后再收当前图')
    const items = [],
      seen = new Set()
    for (let i = 0; i < note.total; i++) {
      if (mode === 'one' && i !== note.active) continue
      const url = note.map.get(i),
        id = Douyin.imageId(url)
      if (!id) throw Error('第 ' + (i + 1) + ' 张还没加载，请翻到这张图再试')
      if (!seen.has(id)) {
        const best = quality === 'max' && note.map !== map ? alt[i]?.[0] : null
        items.push({ i, url: best || url, id, fallback: best ? url : null })
        seen.add(id)
      }
    }
    if (!items.length) throw Error('没有找到作品图片，请在图集详情页再试')
    return { note, items }
  }
  async function prepare({ videos, hasPlayer, opts }, tabId, mark, id, progress) {
    const target = { tabId, frameIds: [0] },
      deadline = Date.now() + 45000
    const remaining = () => Math.max(1, Math.min(24000, deadline - Date.now()))
    const changed = '作品已切换，请在当前作品上重新点击'
    const errors = new Set()
    const candidates = videos.slice(0, 5)
    // null asks the isolated script to use the selected player's native link.
    if (hasPlayer) {
      if (opts?.quality === 'max') candidates.splice(1, 0, null)
      else candidates.unshift(null)
    }
    for (const [index, url] of candidates.entries()) {
      if (Date.now() >= deadline) {
        errors.add('timeout')
        break
      }
      if (url === null) await progress('读取网页播放地址…')
      else if (index) await progress('尝试其他播放源 ' + (index + 1) + ' / ' + candidates.length)
      const fromTab = async (range) =>
        Transfer.relay(tabId, progress.receive, async (key) => {
          const replies = await chrome.scripting
            .executeScript({
              world: 'ISOLATED',
              target,
              func: readDyClip,
              args: [url, mark, id, remaining(), range, key],
            })
            .catch(() => null)
          return replies?.[0]?.result || { error: 'changed' }
        })
      let result = await fromTab(true)
      if (result.error === 'range') result = await fromTab(false)
      if (result.error === 'changed') throw Error(changed)
      // A browser CORS failure can still leave a public file readable to the worker.
      // For large clips only forward a URL when a separate direct read works.
      if ((url && result.error === 'network') || result.large) {
        const directUrl = Douyin.clipUrl(result.large ? result.source : url, id)
        if (!directUrl) {
          errors.add('invalid')
          continue
        }
        const direct = await readDyClip(directUrl, mark, id, remaining(), false, progress.receive)
        if (result.large && direct.error) errors.add('large')
        result = direct
      }
      if (result.file || result.large) {
        const source = Douyin.clipUrl(result.source, id)
        if (!source) {
          errors.add('invalid')
          continue
        }
        const check = await chrome.scripting
          .executeScript({ world: 'MAIN', target, func: inspectDyPlayer, args: [mark, id, 'video'] })
          .catch(() => null)
        if (check?.[0]?.result?.id !== id) throw Error(changed)
        return { url: source, file: result.large ? source : result.file }
      }
      errors.add(result.error)
    }
    if (errors.has('large')) throw Error('视频超过 24 MB，播放地址无法由 Eagle 直接读取')
    if (errors.has('timeout')) throw Error('读取抖音视频超时，请稍后重试')
    if (errors.has('partial') || errors.has('interrupted'))
      throw Error('视频传输不完整，未发送给 Eagle，请重新播放后重试')
    if (errors.has(401) || errors.has(403))
      throw Error(
        '抖音拒绝了视频读取（' + (errors.has(403) ? 403 : 401) + '），请刷新作品详情并确认能正常播放',
      )
    if (errors.has('network')) throw Error('无法连接抖音视频源，请检查网络和站点权限')
    if (errors.has('invalid')) throw Error('没有读取到完整的 MP4，请在作品页播放后重试')
    throw Error('播放地址暂不可用，请重新打开作品后重试')
  }
  return { resolve, prepare }
})()
