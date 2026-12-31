'use strict'
const Platforms = { dy: '抖音', red: '小红书', x: 'X', bili: '哔哩哔哩', pin: 'Pinterest' }
async function settings() {
  const old = await chrome.storage.local.get({
    folder: '',
    tags: 'X',
    quality: 'max',
    gif: 'gif',
    relay: false,
    xPhotos: false,
    links: true,
    dy: null,
    red: null,
    x: null,
    bili: null,
    pin: null,
    lastPlatform: 'dy',
  })
  if (typeof old.tags !== 'string') old.tags = 'X'
  const result = { links: old.links, lastPlatform: old.lastPlatform }
  for (const id of Object.keys(Platforms)) {
    const tags =
      id === 'x'
        ? old.tags
        : old.tags
            .split(/[,，;；\n]/)
            .filter((t) => t.trim() !== 'X')
            .join(', ')
    result[id] = {
      folder: old.folder,
      tags,
      naming: 'title',
      quality: id === 'x' ? old.quality : 'page',
      ...(id === 'x' ? { gif: old.gif, relay: old.relay, xPhotos: old.xPhotos } : {}),
      ...old[id],
    }
    const o = result[id]
    if (
      id !== 'pin' &&
      !['360', '480', '720', '1080', '1440', '2160', 'max', 'page'].includes(o.videoQuality)
    )
      o.videoQuality =
        id === 'x' ? (o.quality === '720' ? '720' : 'max') : o.quality === 'max' ? 'max' : 'page'
    for (const k of ['folder', 'tags']) if (typeof result[id][k] !== 'string') result[id][k] = ''
  }
  return result
}
function metadata(meta, opts, source, index) {
  const title = Xhs.clean(source.title || source.desc, 46) || Platforms[source.platform] + '素材'
  const author = source.author ? '@' + source.author.replace(/^@/, '') : ''
  const suffix = index == null ? '' : String(index + 1).padStart(2, '0')
  const parts =
    opts.naming === 'id'
      ? [source.id, suffix]
      : opts.naming === 'author'
        ? [author, title, source.id, suffix]
        : [title, author, source.id, suffix]
  meta.name = parts
    .filter(Boolean)
    .join(' · ')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ')
    .trim()
  meta.tags = [
    ...new Set([
      Platforms[source.platform],
      source.kind,
      ...opts.tags
        .split(/[,，;；\n]/)
        .map((s) => Xhs.clean(s, 48))
        .filter(Boolean)
        .slice(0, 14),
    ]),
  ]
  meta.annotation = Xhs.annotate(
    [...new Set([source.title, source.desc].filter(Boolean))].join('\n'),
    meta.website,
    opts.links ? source.url : null,
  )
  return meta
}

// Keep the form and its focus synchronous. Only outgoing text is duplicated during a fade.
function fadeText(fn, ids) {
  if (document.documentElement.dataset.keyboard || matchMedia('(prefers-reduced-motion: reduce)').matches)
    return fn()
  const old = ids.map((id) => {
    const el = document.getElementById(id),
      rect = el.getBoundingClientRect(),
      css = getComputedStyle(el)
    const copy = document.createElement('div')
    copy.setAttribute('aria-hidden', 'true')
    copy.textContent = el.textContent
    Object.assign(copy.style, {
      position: 'fixed',
      pointerEvents: 'none',
      left: rect.left + 'px',
      top: rect.top + 'px',
      width: rect.width + 'px',
      height: rect.height + 'px',
      overflow: 'hidden',
      font: css.font,
      fontFamily: css.fontFamily,
      fontSize: css.fontSize,
      fontWeight: css.fontWeight,
      lineHeight: css.lineHeight,
      letterSpacing: css.letterSpacing,
      color: css.color,
      textWrap: css.textWrap,
    })
    return { copy, el }
  })
  fn()
  for (const { el, copy } of old) {
    if (el.textContent === copy.textContent) continue
    document.body.append(copy)
    copy
      .animate([{ opacity: 0.85 }, { opacity: 0, transform: 'translateY(-4px)' }], {
        duration: 125,
        fill: 'forwards',
      })
      .finished.finally(() => copy.remove())
    el.animate(
      [
        { opacity: 0, transform: 'translateY(6px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 225, delay: 75, fill: 'backwards', easing: 'ease-out' },
    )
  }
}
