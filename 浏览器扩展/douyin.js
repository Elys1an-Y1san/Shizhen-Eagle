'use strict'
// URL validation shared by the isolated script and the service worker.
const Douyin = (() => {
  const player =
    '[data-e2e="player-container"],[data-e2e="feed-active-video"],#sliderVideo,.basePlayerContainer'
  const slide = '.dySwiperSlide,.swiper-slide,[data-e2e="image-slide"]'
  const excluded =
    '[data-e2e="feed-live"],[data-e2e="related-video"],[data-e2e="video-comment"],.LivePlayer_PreCreatePlayer,.LivePlayer_Preview,.__pre_create_player__,[data-e2e*="private-message"],[data-e2e="chat"]'
  const validId = (s) => typeof s === 'string' && /^\d{14,22}$/.test(s)
  function site(href) {
    try {
      const u = new URL(href)
      return (
        !u.username &&
        !u.password &&
        /^https:\/\/(?:www\.)?douyin\.com$/.test(u.origin) &&
        !/^\/(?:live|message|messages|chat|im|passport|pay)(?:\/|$)/i.test(u.pathname)
      )
    } catch {
      return false
    }
  }
  function pageId(raw) {
    if (!site(raw)) return ''
    const u = new URL(raw)
    const modal = u.searchParams.get('modal_id')
    if (validId(modal)) return modal
    return u.pathname.match(/^\/(?:video|note)\/(\d{14,22})(?:\/|$)/)?.[1] || ''
  }
  function media(raw, type) {
    if (typeof raw !== 'string' || !raw || raw.length > 8192) return ''
    try {
      const u = new URL(raw.startsWith('//') ? 'https:' + raw : raw)
      if (
        !/^https?:$/.test(u.protocol) ||
        u.username ||
        u.password ||
        u.port ||
        u.hash ||
        u.pathname === '/' ||
        /%0[ad]/i.test(raw)
      )
        return ''
      if (type === 'video') {
        if (!/^[a-z0-9-]+\.douyinvod\.com$/.test(u.hostname)) return ''
        if (
          /\.(ts|m3u8|m4s|mpd|flv|m4a|mp3|jpg|webp|png)(?:\/|$)|\/(dash|hls|audio|live|segments?)\/|\/(init|seg|chunk)[-_]?\d*\.mp4$/i.test(
            u.pathname,
          )
        )
          return ''
        if (/audio|mpegurl|dash/i.test(u.searchParams.get('mime_type') || '')) return ''
        if (
          !/\/video\/|\.mp4$/i.test(u.pathname) &&
          !/^video[/_]mp4$/i.test(u.searchParams.get('mime_type') || '')
        )
          return ''
      } else {
        if (
          !/^[a-z0-9-]+\.douyinpic\.com$/.test(u.hostname) ||
          /avatar|aweme-avatar|\.svg$|\.mp4$|\.m3u8$|\/emoji\//i.test(u.pathname)
        )
          return ''
      }
      u.protocol = 'https:'
      return u.href
    } catch {
      return ''
    }
  }
  // Only the chosen video's own, same-origin player link. Leave all request
  // parameters in the tab. Neither synthesize a play URL nor copy its query to Eagle.
  function playerSource(video, id, origin) {
    if (!video || !validId(id) || origin !== 'https://www.douyin.com') return ''
    for (const raw of [
      video.currentSrc,
      video.src,
      ...Array.from(video.querySelectorAll('source'), (s) => s.src).slice(0, 12),
    ]) {
      if (!raw || raw.length > 8192 || /%0[ad]/i.test(raw)) continue
      try {
        const u = new URL(raw)
        if (
          u.origin !== origin ||
          u.username ||
          u.password ||
          u.hash ||
          !/^\/aweme\/v1\/play\/?$/.test(u.pathname)
        )
          continue
        const ids = u.searchParams.getAll('__vid'),
          files = u.searchParams.getAll('video_id')
        if (ids.length === 1 && ids[0] === id && files.length === 1 && /^[\w-]{5,96}$/.test(files[0]))
          return u.href
      } catch {}
    }
    return ''
  }
  function clipUrl(raw, id) {
    const url = media(raw, 'video')
    if (!url || !validId(id)) return ''
    const u = new URL(url)
    if (u.searchParams.getAll('__vid').some((v) => v !== id)) return ''
    if (
      [...u.searchParams.keys()].some((k) =>
        /^(?:uifid|msToken|sessionid|sid_guard|passport_csrf_token)$/i.test(k),
      )
    )
      return ''
    return url
  }
  function imageId(raw) {
    const url = media(raw, 'image')
    if (!url) return ''
    return new URL(url).pathname.split('~')[0]
  }
  function domId(root) {
    const outer = root.closest('[data-e2e-vid],[data-aweme-id],[class*="video_"]')
    for (const el of [root, outer, root.closest('[data-e2e="feed-active-video"]')]) {
      if (!el) continue
      for (const s of [
        el.getAttribute('data-e2e-vid'),
        el.getAttribute('data-aweme-id'),
        el.className?.match?.(/(?:^|\s)video_(\d+)(?:\s|$)/)?.[1],
      ])
        if (validId(s)) return s
    }
    return ''
  }
  function getSlides(root) {
    const primary = root.querySelectorAll('.dySwiperSlide')
    if (primary.length) return Array.from(primary)
    return [...root.querySelectorAll(slide)].filter(
      (el) =>
        el.querySelector('img[src*="douyinpic.com"],img[data-src*="douyinpic.com"]') && !el.closest(excluded),
    )
  }
  function scan(wanted, nodes) {
    const choices = []
    for (const el of nodes) {
      if (el.closest(excluded) || el.closest('[data-active=false]') || el.closest('[aria-hidden=true]'))
        continue
      const r = el.getBoundingClientRect()
      const w = Math.min(innerWidth, r.right) - Math.max(0, r.left)
      const h = Math.min(innerHeight, r.bottom) - Math.max(0, r.top)
      if (
        w < 155 ||
        h < 130 ||
        getComputedStyle(el).visibility === 'hidden' ||
        Number(getComputedStyle(el).opacity) === 0
      )
        continue
      const active = el.closest('[data-e2e="feed-active-video"]')
      const modal = el.closest('[data-e2e="modal-video-container"],[role=dialog]')
      const single = !!pageId(location.href)
      const featured =
        location.pathname.startsWith('/jingxuan') &&
        el.closest('.discover-video-card-item[data-aweme-id]') &&
        domId(el)
      if (!active && !modal && !single && !featured && !el.closest('[data-active=true]')) continue
      let slides = getSlides(el)
      const image = slides.length || el.querySelector('img[src*="aweme-images"]')
      const video = el.querySelector('video')
      if (!image && !video) continue
      const rank =
        (modal ? 100 : 0) +
        (active ? 30 : 0) +
        (el.matches('[data-e2e="player-container"]') ? 12 : 0) +
        (el.matches('.basePlayerContainer') ? 4 : 0) +
        (domId(el) === pageId(location.href) && single ? 6 : 0) +
        (w * h) / (innerHeight * innerWidth)
      choices.push({ el, rank, mode: image ? 'one' : 'video' })
    }
    const best = choices.sort((a, b) => b.rank - a.rank)[0]
    if (best) wanted.set(best.el, best.mode)
  }
  function read(root, mode) {
    if (!root.isConnected || root.closest(excluded)) throw Error('请打开抖音作品后重试')
    const own = domId(root),
      page = pageId(location.href)
    if (own && page && own !== page) throw Error('正在切换作品，请等加载完成后重试')
    const id = own || page
    const container =
      root.closest(
        '[data-e2e="feed-active-video"],[data-e2e="video-detail"],[data-e2e="modal-video-container"]',
      ) || root
    const text = (sel) => container.querySelector(sel)?.textContent?.trim().slice(0, 600) || ''
    const meta = {
      id,
      author: text('[data-e2e="video-author"],[data-e2e="detail-user-name"],[data-e2e="feed-author"]'),
      desc:
        text(
          '[data-e2e="video-desc"],[data-e2e="video-detail-desc"],[data-e2e="detail-video-info"] h1,#video-info-wrap h1',
        ) ||
        (page && !new URL(location.href).searchParams.has('modal_id')
          ? document.title.replace(/\s*-\s*抖音.*$/, '').slice(0, 160)
          : ''),
    }
    if (mode === 'video') return { ...meta, active: 0, total: 1, rows: [] }
    let slides = getSlides(root)
    if (!slides.length) slides = [...root.querySelectorAll('img[src*="aweme-images"]')]
    if (!slides.length || slides.length > 160) throw Error('请打开图集并等待图片载入')
    const rect = root.getBoundingClientRect(),
      rows = [],
      map = new Map()
    let best = 0,
      active = -1,
      tie = false
    for (const el of slides) {
      const imgs = el.matches('img') ? [el] : el.querySelectorAll('img')
      const url =
        [...imgs]
          .flatMap((im) => [im.currentSrc, im.src, im.dataset.src])
          .map((v) => media(v, 'image'))
          .find(Boolean) || ''
      const idx = el.getAttribute('data-swiper-slide-index') ?? el.getAttribute('data-index')
      const key = imageId(url)
      const i =
        idx !== null && /^\d{1,2}$/.test(idx) ? +idx : key && map.has(key) ? map.get(key) : rows.length
      if (key) map.set(key, i)
      if (!rows[i]?.url) rows[i] = { i, url }
      const b = el.getBoundingClientRect(),
        s = getComputedStyle(el)
      if (s.visibility === 'hidden' || s.opacity === '0' || el.getAttribute('aria-hidden') === 'true')
        continue
      let area =
        Math.max(0, Math.min(rect.right, b.right) - Math.max(rect.left, b.left)) *
        Math.max(0, Math.min(rect.bottom, b.bottom) - Math.max(rect.top, b.top)) *
        Number(s.opacity)
      if (el.matches('.swiper-slide-active,[data-active=true],[aria-current=true]'))
        area += rect.width * rect.height
      if (area > best) {
        active = i
        best = area
        tie = false
      } else if (area === best && active !== i) tie = true
    }
    const total = rows.length
    return { ...meta, active: total === 1 ? 0 : tie ? -1 : active, total, rows: rows.filter(Boolean) }
  }
  return { validId, site, pageId, media, imageId, player, scan, read, domId, clipUrl, playerSource }
})()
if (typeof module !== 'undefined') module.exports = Douyin
