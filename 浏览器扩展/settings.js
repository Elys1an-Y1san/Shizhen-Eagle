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
