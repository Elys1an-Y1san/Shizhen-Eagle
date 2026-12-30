'use strict'
// Executed only on a real click, in the selected tab's main world.
// Read the selected player's own display data. Never read request headers or account state.
function inspectPlayer(mark) {
  if (/^\/(messages|i\/chat)(\/|$)/.test(location.pathname)) return null
  let host
  if (mark) host = document.querySelector('[data-shizhen-pick="' + mark + '"]')
  else {
    // A popup check only considers visible players. Prefer the one playing.
    const visible = Array.from(
      document.querySelectorAll('.shizhen-mount[data-sz-build]'),
      (el) => el.parentElement,
    ).filter((el) => {
      const r = el.getBoundingClientRect()
      return r.width && r.height && r.bottom > 0 && r.top < innerHeight && r.left < innerWidth && r.right > 0
    })
    host =
      visible.find((el) => el.querySelector('video')?.paused === false) ||
      visible.find((el) => el.querySelector('video')) ||
      visible[0]
  }
  if (!host) return null
  const post = host.closest('article,[data-testid="tweet"]')
  const player = host.querySelector('video')
  const time = post?.querySelector('time')?.closest('a[href]')
  const statusRE = /\/(?:[\w]+|i\/web)\/status\/(\d+)/
  const link =
    host.closest('a[href*="/status/"]')?.href ||
    time?.href ||
    post?.querySelector('a[href*="/status/"]')?.href ||
    location.href
  const text = post?.querySelector('[data-testid="tweetText"]')?.innerText?.slice(0, 700) || ''
  const image = host.querySelector('img[src*="_video_thumb/"],img[src*="pbs.twimg.com/media/"]')
  const bg = host.querySelector('[style*="_thumb/"]')?.style.backgroundImage || ''
  const poster =
    player?.poster ||
    image?.currentSrc ||
    image?.src ||
    bg.match(/https:\/\/pbs\.twimg\.com\/[^'") ]+/)?.[0] ||
    ''
  const direct = [
    player?.currentSrc,
    player?.src,
    ...Array.from(player?.querySelectorAll('source') || [], (s) => s.src),
    image?.src,
  ]
  const media = []
  function record(url, rate, gif, origin, preview, near) {
    if (
      media.length >= 150 ||
      typeof url !== 'string' ||
      url.length > 4096 ||
      !/^https:\/\/(?:video|pbs)\.twimg\.com\//i.test(url)
    )
      return
    media.push({
      url,
      rate: Number(rate) || 0,
      gif: !!gif,
      origin: typeof origin === 'string' ? origin.slice(0, 350) : '',
      preview: typeof preview === 'string' ? preview.slice(0, 450) : '',
      near: !!near,
    })
  }
  for (const src of direct) record(src, 0, false, link, poster, true)
  // Only a resource with the selected poster's exact media key can be relevant.
  const id = poster.match(
    /^https:\/\/pbs\.twimg\.com\/(ext_tw_video|amplify_video|tweet_video)_thumb\/([\w-]+)(?=[/.?#]|$)/,
  )
  if (id) {
    const base = 'https://video.twimg.com/' + id[1] + '/' + id[2]
    for (const { name } of performance.getEntriesByType('resource').slice(-400)) {
      if (
        (name.startsWith(base + '/') || name.startsWith(base + '.mp4')) &&
        /\.mp4(?:\?|$)/i.test(name) &&
        !/\/(pl|seg|init|hls)\//i.test(name)
      )
        record(name, 0, false, link, poster, true)
    }
  }
  const seen = new WeakSet(),
    fibers = new WeakSet()
  const keys = [
    'source',
    'sources',
    'videoSource',
    'playback',
    'playbackInfo',
    'video',
    'videoInfo',
    'video_info',
    'media',
    'mediaDetails',
    'mediaEntities',
    'extendedEntities',
    'extended_entities',
    'entities',
    'mediaEntity',
    'mediaInfo',
    'media_info',
    'videoData',
    'tweet',
    'tweetResult',
    'tweet_results',
    'result',
    'legacy',
    'props',
    'item',
    'content',
    'player',
    'playerConfig',
    'data',
    'media_items',
    'videoConfig',
    'mediaData',
    'children',
  ]
  let budget = 1400
  function visit(obj, depth, origin, preview, kind, near) {
    if (!obj || typeof obj !== 'object' || depth > 9 || --budget < 0 || seen.has(obj) || obj instanceof Node)
      return
    seen.add(obj)
    if (Array.isArray(obj)) {
      for (const v of obj.slice(0, 15)) visit(v, depth + 1, origin, preview, kind, near && obj.length === 1)
      return
    }
    const src = obj.expanded_url || obj.expandedUrl || obj.permalink || origin
    const thumb = obj.media_url_https || obj.mediaUrlHttps || obj.preview_image_url || obj.poster || preview
    const gif = kind || obj.type === 'animated_gif' || obj.mediaType === 'animated_gif' || obj.isGif === true
    for (const variants of [obj.variants, obj.videoVariants, obj.playbackVariants, obj.sources]) {
      if (!Array.isArray(variants)) continue
      for (const v of variants.slice(0, 32)) {
        if (!v) continue
        record(v.url || v.src || v.uri || v, v.bitrate || v.bit_rate || v.bitRate, gif, src, thumb, near)
      }
    }
    record(
      obj.src || obj.url || obj.uri || obj.source,
      obj.bitrate || obj.bitRate || obj.bit_rate,
      gif,
      src,
      thumb,
      near,
    )
    for (const k of keys) {
      const val = Object.getOwnPropertyDescriptor(obj, k)?.value
      if (val && typeof val === 'object')
        visit(
          val,
          depth + 1,
          src,
          thumb,
          gif,
          near && !['tweet', 'entities', 'extended_entities', 'legacy'].includes(k),
        )
    }
  }
  const roots = [player, image, host]
  for (let el = host.parentElement; el && el !== document.body && roots.length < 15; el = el.parentElement) {
    roots.push(el)
    if (el === post) break
  }
  for (const el of roots.filter(Boolean)) {
    for (const key of Object.keys(el)) {
      try {
        if (key.startsWith('__reactProps$')) visit(el[key], 0, '', '', false, host.contains(el))
        if (!key.startsWith('__reactFiber$') && !key.startsWith('__reactInternalInstance$')) continue
        let fiber = el[key]
        for (let k = 0; fiber && k < 37 && !fibers.has(fiber); k++, fiber = fiber.return) {
          fibers.add(fiber)
          const props = fiber.memoizedProps || fiber.pendingProps
          if (!props) continue
          visit(props, 0, '', '', false, host.contains(el) && k < 15)
          if (fiber.type === 'article' || props['data-testid'] === 'tweet') break
        }
      } catch {
        /* malformed component, try the next ancestor */
      }
    }
  }
  return {
    link: statusRE.test(link) ? link : location.href,
    text,
    poster: poster.slice(0, 640),
    media,
    duration: player?.duration || 0,
    gifLabel: /(^|\s)GIF(\s|$)/i.test(host.innerText || ''),
    multi: (post?.querySelectorAll('video').length || 0) > 1,
    streaming:
      direct.some((url) => /^(blob:)|\.m3u8(?:\?|$)/i.test(url)) ||
      media.some((m) => /\.m3u8(?:\?|$)/i.test(m.url)),
  }
}

const Pick = (() => {
  const status = parsePost
  function key(src) {
    if (typeof src !== 'string') return ''
    const m = src.match(
      /\/(ext_tw_video|amplify_video|tweet_video)(?:_thumb)?\/([a-zA-Z0-9_-]+)(?=\/|\.|[?#]|$)/,
    )
    return m ? m[1] + '/' + m[2] : ''
  }
  function valid(raw) {
    if (typeof raw !== 'string' || raw.length > 4096) return null
    try {
      const u = new URL(raw)
      if (u.username || u.password || u.hash || u.port || u.protocol !== 'https:') return null
      if (
        u.hostname === 'video.twimg.com' &&
        !/\/(?:pl|hls|seg|init)\/|\/\d+\/\d+\/[^/]+\.mp4$|\/init\.mp4$/i.test(u.pathname) &&
        /^\/(?:ext_tw_video|amplify_video|tweet_video)\/[\w-]+(?:\/[\w.-]+)*\.mp4$/i.test(u.pathname)
      )
        return u.href
      if (
        u.hostname === 'pbs.twimg.com' &&
        /^\/media\/[\w-]+(?:\.gif)?$/i.test(u.pathname) &&
        (/\.gif$/i.test(u.pathname) || u.searchParams.get('format') === 'gif')
      )
        return u.href
    } catch {}
    return null
  }
  function choose(payload, quality = 'max') {
    if (!payload || !Array.isArray(payload.media)) throw Error('播放器已更新，请再点一次')
    const posterId = key(payload.poster)
    const byUrl = new Map()
    const add = (item) => {
      const url = valid(item?.url)
      if (!url) return
      const id = key(url)
      if (posterId && posterId !== id) return
      const size = url.match(/\/(\d{2,5})x(\d{2,5})\//)
      const prev = byUrl.get(url)
      const gif = !!(
        item.gif ||
        prev?.gif ||
        id.startsWith('tweet_video/') ||
        url.startsWith('https://pbs.twimg.com/')
      )
      byUrl.set(url, {
        url,
        id: id || url.split('?')[0],
        short: size ? Math.min(+size[1], +size[2]) : 0,
        pixels: size ? +size[1] * +size[2] : 0,
        rate: Math.max(prev?.rate || 0, Number(item.rate) || 0),
        gif,
        near: !!(prev?.near || item.near),
        source: status(item.origin) || prev?.source,
      })
    }
    payload.media.slice(0, 150).forEach(add)
    if (posterId.startsWith('tweet_video/') && !byUrl.size)
      add({ url: 'https://video.twimg.com/' + posterId + '.mp4', gif: true, near: true })
    let items = [...byUrl.values()]
    if (!items.length) {
      const error = Error(
        payload.streaming
          ? '播放器使用流式地址，未找到独立 MP4。请打开原帖播放后重试。'
          : '未找到完整视频，请打开原帖播放后再试',
      )
      error.missing = true
      throw error
    }
    if (!posterId) {
      const near = items.filter((x) => x.near)
      if (near.length) items = near
      if (new Set(items.map((x) => x.id)).size > 1 || (payload.multi && !near.length))
        throw Error('有多段视频，请点开要保存的那一段再试')
    }
    items.sort((a, b) => b.pixels - a.pixels || b.rate - a.rate)
    const variants = items
      .filter((v) => v.short && v.id === items[0].id)
      .map((v) => ({
        short: v.short,
        codec: v.url.includes('/avc1/') ? 'H.264' : 'MP4',
        size: Math.round((v.rate * Number(payload.duration)) / 8) || 0,
      }))
    items = Transfer.prefer(items, quality)
    const pick = items[0]
    const post = status(payload.link)
    const source = pick.source?.author
      ? pick.source
      : items.find((x) => x.source?.author)?.source || post || pick.source
    if (!source) throw Error('找不到推文链接，请打开原帖再采集')
    pick.gif ||= payload.gifLabel === true || items.some((x) => x.gif)
    const text =
      source.id === post?.id && typeof payload.text === 'string'
        ? payload.text
            .replace(/https:\/\/t\.co\/\w+/g, '')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 500)
        : ''
    const name = [
      source.author ? '@' + source.author : 'X',
      Array.from(text).slice(0, 43).join('') || (pick.gif ? '动图' : '视频'),
      source.id,
    ]
      .join(' · ')
      .replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    const alternates = items
      .slice(1)
      .filter((item) => item.id === pick.id)
      .slice(0, 2)
      .map((item) => item.url)
    return { ...pick, variants, alternates, name, website: source.url, annotation: text }
  }
  // Retry reads only. Never repeat a library write after an uncertain response.
  async function read(url, alternates, fetchFile) {
    if (!valid(url)) throw Error('不支持的来源')
    const id = key(url)
    const candidates = [url]
    if (id && Array.isArray(alternates)) {
      for (const raw of alternates.slice(0, 2)) {
        const alt = valid(raw)
        if (alt && key(alt) === id && !candidates.includes(alt)) candidates.push(alt)
      }
    }
    let failure
    for (const src of candidates) {
      try {
        return { url: src, file: await fetchFile(src) }
      } catch (e) {
        failure = e
      }
    }
    throw failure
  }
  return { status, valid, choose, key, read }
})()
if (typeof module !== 'undefined') module.exports = { Pick, inspectPlayer }
