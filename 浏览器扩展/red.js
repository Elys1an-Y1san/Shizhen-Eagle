'use strict'
// Both the content script and the service worker check the picked note.
const Xhs = (() => {
  function site(raw) {
    try {
      const u = new URL(raw)
      if (
        !u.username &&
        !u.password &&
        /^https:\/\/(?:www\.)?xiaohongshu\.com$/.test(u.origin) &&
        !/^\/(?:message|messages|chat|im|notification)(?:\/|$)/.test(u.pathname)
      )
        return u
    } catch {}
  }
  function noteId(raw) {
    return (
      site(raw)
        ?.pathname.match(
          /^\/(?:explore|discovery\/item|search_result|user\/profile\/[\w-]+)\/([a-f\d]{24})(?:\/|$)/i,
        )?.[1]
        ?.toLowerCase() || ''
    )
  }
  function xLink(raw) {
    const p = parsePost(raw)
    return p ? { id: p.id, author: p.author, website: p.url } : null
  }
  function xPhoto(raw) {
    try {
      const u = new URL(raw)
      if (u.username || u.password || u.hash || u.origin !== 'https://pbs.twimg.com' || u.href.length > 4096)
        return ''
      const m = u.pathname.match(/^\/media\/[\w-]+(?:\.(png|jpe?g|webp|avif))?$/i)
      return m && /^(?:png|jpe?g|webp|avif)$/i.test(m[1] || u.searchParams.get('format') || 'jpg')
        ? u.href
        : ''
    } catch {
      return ''
    }
  }
  function video(raw) {
    if (typeof raw !== 'string' || raw.length > 4096) return ''
    try {
      const u = new URL(raw.startsWith('//') ? 'https:' + raw : raw)
      if (
        !/^https?:$/.test(u.protocol) ||
        u.username ||
        u.password ||
        u.hash ||
        u.port ||
        !/^(?:(?:[a-z0-9-]+\.)+xhscdn\.com|sns-video[-\w]*\.xhscdn\.net|rcdn\.xiaohongshu\.com)$/.test(
          u.hostname,
        )
      )
        return ''
      if (
        /\/(?:hls|dash|segments?)\/|\/(?:init|chunk|seg(?:ment)?)[-_]?\d*\.mp4$|\.(?:m4s|m3u8|ts|mpd)(?:$|\/)/i.test(
          u.pathname,
        )
      )
        return ''
      if (
        !/^\/.+\.mp4$/i.test(u.pathname) &&
        !/^\/(?:stream|spectrum)\/(?:[\w-]+\/)*[\w-]{12,}$/.test(u.pathname)
      )
        return ''
      u.protocol = 'https:'
      return u.href
    } catch {
      return ''
    }
  }
  function image(raw) {
    if (typeof raw !== 'string' || raw.length > 4096) return ''
    try {
      const u = new URL(raw)
      if (
        u.protocol !== 'https:' ||
        u.port ||
        u.username ||
        u.password ||
        u.hash ||
        !/^([a-z0-9-]+\.)+xhscdn\.com$/i.test(u.hostname)
      )
        return ''
      if (u.pathname === '/' || /\.(?:mp4|m3u8|js|svg)$/i.test(u.pathname)) return ''
      return u.href
    } catch {
      return ''
    }
  }
  function key(url) {
    if (!image(url) && !xPhoto(url) && !video(url)) return ''
    const p = new URL(url).pathname.split('!')[0]
    return p
  }
  function clean(s, n = 100) {
    return typeof s === 'string'
      ? Array.from(
          s
            .replace(/[\u0000-\u001f\u007f]+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim(),
        )
          .slice(0, n)
          .join('')
      : ''
  }
  function check(note, mode) {
    const x = mode === 'xphoto' ? xLink(note?.website) : null
    if (
      !['one', 'all', 'cover', 'video', 'xphoto'].includes(mode) ||
      (mode === 'xphoto' ? !x || x.id !== note?.id : !/^[a-f\d]{24}$/.test(note?.id)) ||
      !Array.isArray(note.rows) ||
      note.rows.length > 80 ||
      !Number.isInteger(note.total) ||
      note.total < 1 ||
      note.total > 80
    )
      throw Error('请打开一篇图文笔记后重试')
    const map = new Map()
    for (const row of note.rows) {
      if (!Number.isInteger(row?.i) || row.i < 0 || row.i >= note.total)
        throw Error('图片顺序不明确，请刷新笔记重试')
      const url = x ? xPhoto(row.url) : mode === 'video' ? video(row.url) : image(row.url)
      if (url) map.set(row.i, url)
    }
    if (!Number.isInteger(note.active) || note.active < 0 || note.active >= note.total) {
      if (mode !== 'all') throw Error('请等图片切换完成后再点一次')
    }
    if (x && map.size !== 1) throw Error('请等待图片加载后再试')
    if (mode === 'video' && (note.active !== 0 || note.total !== 1)) throw Error('请重新打开这篇视频笔记')
    return {
      id: note.id,
      total: note.total,
      active: note.active,
      map,
      x,
      title: clean(note.title, 90),
      author: clean(note.author, 42),
      desc: clean(note.desc, 600),
    }
  }
  // Fill lazy slides only if the current note and the displayed pictures agree.
  function supplement(note, list, best = false) {
    if (!Array.isArray(list) || list.length < note.total || list.length > 80 || !note.map.size) return
    for (const [i, url] of note.map) {
      if (!Array.isArray(list[i]) || !list[i].some((x) => key(x) === key(url))) return
    }
    note.total = list.length
    for (const [i, urls] of list.entries()) {
      if ((best || !note.map.has(i)) && Array.isArray(urls)) {
        const u = urls.map(image).find(Boolean)
        if (u) {
          if (note.map.has(i)) {
            note.fallback ??= new Map()
            note.fallback.set(i, note.map.get(i))
          }
          note.map.set(i, u)
        }
      }
    }
  }
  function selection(note, mode) {
    const seen = new Set(),
      items = []
    for (let i = 0; i < note.total; i++) {
      if (mode !== 'all' && i !== note.active) continue
      const url = note.map.get(i),
        id = key(url)
      if (!url || !id) throw Error('第 ' + (i + 1) + ' 张还没加载，请翻到该图后重试')
      if (seen.has(id)) continue
      seen.add(id)
      items.push({ i, url, id: key(note.fallback?.get(i) || url), fallback: note.fallback?.get(i) })
    }
    if (!items.length) throw Error('没有找到笔记图片')
    return items
  }
  function annotate(text, website, url) {
    return [text, '来源网页 ' + website, url && '媒体直链 ' + url].filter(Boolean).join('\n\n')
  }
  return { site, noteId, xLink, xPhoto, image, video, key, clean, check, supplement, selection, annotate }
})()
if (typeof module !== 'undefined') module.exports = Xhs
