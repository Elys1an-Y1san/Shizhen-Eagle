'use strict'
function mediaEvent(video, type) {
  return new Promise((resolve, reject) => {
    const done = (evt) => {
      clearTimeout(timer)
      video.removeEventListener(type, done)
      video.removeEventListener('error', done)
      if (evt?.type === type) resolve()
      else reject(Error('浏览器无法解码这段视频'))
    }
    const timer = setTimeout(done, 7500)
    video.addEventListener(type, done, { once: true })
    video.addEventListener('error', done, { once: true })
  })
}
async function toGif(file) {
  const video = document.createElement('video'),
    url = URL.createObjectURL(file)
  video.muted = true
  video.preload = 'auto'
  video.playsInline = true
  document.body.append(video)
  try {
    const ready = mediaEvent(video, 'loadeddata')
    video.src = url
    await ready
    const { videoWidth: w, videoHeight: h, duration: dt } = video
    if (!w || !h || !Number.isFinite(dt) || dt <= 0 || dt > 30) throw Error('不支持的动图时长')
    const frames = Math.min(240, Math.max(2, Math.round(dt * 12)))
    const s = Math.min(1, 480 / Math.max(w, h), Math.sqrt(13500000 / (w * h * frames)))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(w * s))
    canvas.height = Math.max(1, Math.round(h * s))
    const ctx = canvas.getContext('2d', { willReadFrequently: true, alpha: false })
    const encoder = new LoopGif(canvas.width, canvas.height)
    const start = performance.now()
    for (let i = 0; i < frames; i++) {
      if (performance.now() - start > 70000) throw Error('转换耗时过长')
      if (i) {
        const next = mediaEvent(video, 'seeked')
        video.currentTime = (i * dt) / frames
        await next
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
      const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      encoder.frame(
        rgba,
        Math.max(2, Math.round(((i + 1) * dt * 100) / frames) - Math.round((i * dt * 100) / frames)),
      )
    }
    return encoder.blob()
  } finally {
    video.removeAttribute('src')
    video.load()
    video.remove()
    URL.revokeObjectURL(url)
  }
}
async function downloadMP4(url, sink) {
  const res = await Transfer.open(
    url,
    {
      cache: 'no-store',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(48000),
    },
    sink,
  )
  if (!res.ok || !res.body) throw Error('无法取得视频，请检查浏览器网络或打开原帖播放')
  const max = 24 * 1024 * 1024
  const expected = expectedFileSize(res)
  if (expected > max) {
    await res.body.cancel()
    return null
  }
  const reader = Transfer.reader(res, sink, 'video'),
    blocks = []
  let size = 0
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    size += value.length
    if (size > max) {
      await reader.cancel()
      return null
    }
    blocks.push(value)
  }
  const file = new Blob(blocks, { type: 'video/mp4' })
  if ((expected && expected !== size) || !completeMP4(new Uint8Array(await file.arrayBuffer())))
    throw Error('没有收到完整的 MP4 文件')
  return file
}
function encode(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = () => reject(Error('视频读取失败'))
    r.readAsDataURL(file)
  })
}
async function processFile(msg) {
  let url = Pick.valid(msg.url)
  if (!url || !url.startsWith('https://video.twimg.com/')) throw Error('不支持的来源')
  let file
  try {
    const source = await Pick.read(url, msg.alternates, (src) => downloadMP4(src, msg.key))
    file = source.file
    url = source.url
    if (!file) return { safeFallback: true, url }
  } catch (e) {
    throw Error(e.name === 'TypeError' ? '浏览器无法连接视频源，请检查网络' : e.message)
  }
  if (msg.wantGif) {
    try {
      await Transfer.report(msg.key, 'gif')
      file = await toGif(file)
    } catch {
      return { safeFallback: true, url }
    }
  }
  await Transfer.report(msg.key, 'save')
  const body = await encode(file)
  const check = await chrome.runtime.sendMessage({ type: 'verify-destination', destination: msg.destination })
  if (!check?.ok) throw Error(check?.error || '未确认目标素材库')
  if (url !== msg.url)
    msg.meta.annotation = msg.meta.annotation.replace('媒体直链 ' + msg.url, () => '媒体直链 ' + url)
  if (!check.links) msg.meta.annotation = msg.meta.annotation.split('\n\n媒体直链 ')[0]
  if (LocalFiles.is(msg.destination.folder))
    await LocalFiles.save(msg.destination, body, msg.meta, msg.wantGif ? 'GIF' : '视频')
  else await Eagle.add(body, msg.meta)
  return {
    ok: true,
    notice: url === msg.url ? '' : '已切换到同一视频的备用版本',
    format: msg.wantGif ? 'GIF' : 'MP4',
  }
}
let queue = Promise.resolve()
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || sender.tab || msg?.to !== 'offscreen' || msg.type !== 'convert')
    return
  queue = queue.then(() => processFile(msg)).then(reply, (e) => reply({ ok: false, error: e.message }))
  return true
})
