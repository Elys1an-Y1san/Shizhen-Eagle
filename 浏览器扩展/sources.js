'use strict'
const Sources = (() => {
  function site(raw) {
    try {
      const u = new URL(raw)
      if (
        u.protocol !== 'https:' ||
        u.port ||
        u.username ||
        u.password ||
        /^\/(messages?|inbox|conversation|chat|settings|passport)(\/|$)/i.test(u.pathname)
      )
        return ''
      if (/^(www\.|t\.|space\.|m\.)?bilibili\.com$/.test(u.hostname)) return 'bili'
      if (/^(www\.|[a-z]{2}\.)?pinterest\.com$/.test(u.hostname)) return 'pin'
    } catch {}
    return ''
  }
  function source(raw, platform) {
    if (site(raw) !== platform) return null
    const u = new URL(raw)
    if (platform === 'pin') {
      const id = u.pathname.match(/^\/pin\/(?:[\w-]+--)?(\d{5,30})(?:\/|$)/)?.[1]
      if (id) return { id, website: 'https://www.pinterest.com/pin/' + id + '/' }
    } else {
      const id = u.pathname.match(/^\/video\/(BV[\da-z]+|av\d+)(?:\/|$)/i)?.[1]
      if (id) {
        const part = u.searchParams.get('p')
        const p = /^[1-9]\d{0,3}$/.test(part) && part !== '1' ? part : ''
        return {
          id: id + (p ? '-p' + p : ''),
          website: 'https://www.bilibili.com/video/' + id + '/' + (p ? '?p=' + p : ''),
        }
      }
      const post = (
        u.hostname === 't.bilibili.com'
          ? u.pathname.match(/^\/(\d{5,25})(?:\/|$)/)
          : u.pathname.match(/^\/opus\/(\d{5,25})(?:\/|$)/)
      )?.[1]
      if (post) return { id: post, website: 'https://www.bilibili.com/opus/' + post }
      const article = u.pathname.match(/^\/read\/(cv\d+)/)?.[1]
      if (article) return { id: article, website: 'https://www.bilibili.com/read/' + article }
    }
    return null
  }
  function media(raw, platform, video = false) {
    if (typeof raw !== 'string' || raw.length > 8192) return ''
    try {
      const u = new URL(raw.startsWith('//') ? 'https:' + raw : raw)
      if (u.protocol !== 'https:' || u.port || u.username || u.password || u.hash) return ''
      const pattern =
        platform === 'pin'
          ? video
            ? /^[\w-]+\.pinimg\.com$/
            : /^i\.pinimg\.com$/
          : platform === 'bili'
            ? video
              ? /^(?:[a-z0-9-]+\.)+bilivideo\.(com|cn)$/
              : /^i\d+\.hdslb\.com$/
            : null
      if (!pattern?.test(u.hostname)) return ''
      if (video) {
        if (
          !/\.mp4$/i.test(u.pathname) ||
          /\/(dash|hls|segments?|audio)\/|(?:init|chunk|seg)[-_]?\d*\.mp4$/i.test(u.pathname)
        )
          return ''
      } else if (
        !/\.(jpe?g|png|webp|gif|avif)(?:@[^/]+)?$/i.test(u.pathname) ||
        /\/(face|avatars?|emote|emoji|icon)\//i.test(u.pathname)
      )
        return ''
      return u.href
    } catch {
      return ''
    }
  }
  function biliTrack(raw, cid, kind) {
    if (typeof raw !== 'string' || raw.length > 8192 || !/^\d{1,24}$/.test(cid)) return ''
    try {
      const u = new URL(raw.startsWith('//') ? 'https:' + raw : raw)
      if (
        u.protocol !== 'https:' ||
        u.port ||
        u.username ||
        u.password ||
        u.hash ||
        !/^(?:[a-z0-9-]+\.)+bilivideo\.(?:com|cn)$/.test(u.hostname)
      )
        return ''
      const match = u.pathname.match(/\/(\d+)\/(\d+)-\d+-(\d+)(?:-[\w-]+)?\.m4s$/)
      if (!match || match[1] !== cid || match[2] !== cid || /^302/.test(match[3]) !== (kind === 'audio'))
        return ''
      return u.href
    } catch {
      return ''
    }
  }
  function original(url, platform) {
    const u = new URL(url)
    u.pathname =
      platform === 'pin'
        ? u.pathname.replace(/^\/(?:\d+x(?:\d+)?|\d+x\d+_[a-z]+)\//i, '/originals/')
        : u.pathname.split('@')[0]
    return media(u.href, platform) || url
  }
  function plan(raw, platform, opts) {
    const src = source(raw?.website, platform)
    if (!src || !['one', 'cover', 'video'].includes(raw.mode)) throw Error('未识别到原作品，请打开详情页')
    const video = raw.mode === 'video'
    const fallback = media(raw.url, platform, video)
    if (!fallback)
      throw Error(video ? '该播放器没有提供独立完整的 MP4，可保存封面或当前帧' : '没有找到可用图片')
    const url = video || opts.quality !== 'max' ? fallback : original(fallback, platform)
    const id = video ? src.id : new URL(original(fallback, platform)).pathname
    return {
      ...src,
      platform,
      opts,
      mode: raw.mode,
      kind: video ? '视频' : raw.mode === 'cover' ? '封面' : '图片',
      title: Xhs.clean(raw.title, 90),
      author: Xhs.clean(raw.author, 42),
      desc: Xhs.clean(raw.desc, 450),
      items: [{ i: 0, id, url, fallback }],
    }
  }
  return { site, source, media, original, plan, biliTrack }
})()
