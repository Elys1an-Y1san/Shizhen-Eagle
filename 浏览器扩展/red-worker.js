'use strict'
// Read only the selected gallery. No account data is returned.
function redSlideSources(id) {
  const entry = window.__INITIAL_STATE__?.note?.noteDetailMap?.[id]?.note
  if (!entry || (entry.noteId && entry.noteId !== id)) return null
  const images = entry.imageList
  if (!Array.isArray(images) || images.length > 80) return null
  return images.map((img) => {
    const info = Array.isArray(img?.infoList) ? img.infoList.slice(0, 6) : []
    return [
      img?.urlOriginal,
      img?.urlOrigin,
      img?.urlDefault,
      img?.url,
      ...info.filter((t) => t?.imageScene === 'WB_DFT').map((t) => t.url),
      img?.urlPre,
    ].filter((s) => typeof s === 'string' && s.length <= 4096 && s.startsWith('https://'))
  })
}
const RedCollector = (() => {
  function mime(bytes) {
    const at = (i, s) => [...s].every((c, j) => bytes[i + j] === c.charCodeAt(0))
    if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg'
    if (at(0, '\x89PNG\r\n\x1a\n')) return 'image/png'
    if (at(0, 'RIFF') && at(8, 'WEBP')) return 'image/webp'
    if (at(0, 'GIF87a') || at(0, 'GIF89a')) return 'image/gif'
    if (at(4, 'ftyp') && (at(8, 'avif') || at(8, 'avis'))) return 'image/avif'
    return ''
  }
  async function readPicture(url, dy, platform, sink) {
    if (
      ['pin', 'bili'].includes(platform)
        ? !Sources.media(url, platform)
        : dy
          ? !Douyin.media(url, 'image')
          : !Xhs.image(url) && !Xhs.xPhoto(url)
    )
      throw Error('图片来源不受支持')
    const max = 12 * 1024 * 1024
    let r
    try {
      r = await Transfer.open(
        url,
        {
          credentials: 'omit',
          cache: 'no-store',
          redirect: 'error',
          referrerPolicy: 'no-referrer',
          signal: AbortSignal.timeout(24000),
        },
        sink,
      )
    } catch {
      throw Error('图片读取失败，请检查网络和站点访问权限')
    }
    if (!r.ok || !r.body) throw Error('无法读取图片，请刷新作品后重试（' + r.status + '）')
    const expected = expectedFileSize(r)
    if (expected > max) {
      await r.body.cancel()
      return url
    }
    const reader = Transfer.reader(r, sink, 'image'),
      parts = []
    let size = 0
    try {
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        size += value.byteLength
        if (size > max) {
          await reader.cancel()
          return url
        }
        parts.push(value)
      }
    } catch {
      throw Error('图片传输中断，请检查网络后重试')
    }
    if (expected && size !== expected) throw Error('图片传输不完整，未发送')
    const body = new Blob(parts)
    const type = mime(new Uint8Array(await body.slice(0, 16).arrayBuffer()))
    if (!type || size < 32) throw Error('没有收到有效图片，请重新打开作品')
    // Keep the exact file bytes, so Eagle can import even when a signed URL expires.
    return new Promise((resolve, reject) => {
      const f = new FileReader()
      f.onload = () => resolve(f.result)
      f.onerror = () => reject(Error('图片读取失败'))
      f.readAsDataURL(body.slice(0, size, type))
    })
  }
  return { readPicture, mime }
})()
