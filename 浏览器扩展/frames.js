'use strict'

// MediaStream players cannot seek. Retain only three recent decoded frames in memory.
const streamHistory = new WeakMap()
function watchStream(root) {
  let last
  function clear() {
    if (!last) return
    for (const item of streamHistory.get(last) || []) item.image.close()
    streamHistory.delete(last)
    last = null
  }
  const timer = setInterval(() => {
    const v = root.querySelector('video')
    if (v !== last || !v?.srcObject || document.hidden || !root.isConnected) clear()
    if (!v?.srcObject || document.hidden || v.paused || v.readyState < 2 || !root.isConnected) return
    const rect = v.getBoundingClientRect()
    if (rect.bottom <= 0 || rect.top >= innerHeight) return clear()
    last = v
    const rows = streamHistory.get(v) || []
    const prev = rows.at(-1)
    if (prev && prev.stream === v.srcObject && v.currentTime >= prev.time && v.currentTime - prev.time < 0.08)
      return
    try {
      rows.push({ image: new VideoFrame(v), time: v.currentTime, stream: v.srcObject })
      if (rows.length > 3) rows.shift().image.close()
      streamHistory.set(v, rows)
    } catch {}
  }, 50)
  return () => {
    clearInterval(timer)
    clear()
  }
}

function framePicker(start, practice = false, english = false) {
  const host = document.createElement('div')
  const shadow = host.attachShadow({ mode: 'closed' })
  const style = document.createElement('style')
  style.textContent = `
    dialog{box-sizing:border-box;width:min(740px,94vw);max-height:94vh;padding:16px;border:none;border-radius:18px;background:#151c20;color:white;font:14px system-ui}
    dialog::backdrop{background:#070b10bd}
    header,footer,section{display:flex;gap:6px;align-items:center}
    header,footer{justify-content:space-between}
    img{display:block;object-fit:contain;background:#080b0e;width:100%;height:48vh;border-radius:9px;margin:12px 0}
    section{margin-bottom:14px;overflow:auto;padding:2px}
    button{font:inherit;color:inherit;background:#30383e;border:none;border-radius:8px;padding:8px 14px;cursor:pointer}
    section button{flex:1;min-width:62px;padding:3px;font-size:12px}
    button img{height:clamp(44px,10vh,90px);margin:0 0 4px;border-radius:5px}
    button:hover{background:#455058}
    [aria-pressed=true]{outline:2px solid #ffb291;color:#ffb291}
    footer button{background:#ffb291;color:#25160f;white-space:nowrap;font-weight:600}
    footer button:hover{background:#ffcab3}
    small{color:#c5cdd2}
  `
  const dialog = document.createElement('dialog')
  dialog.innerHTML =
    '<header><strong>选择要收藏的画面</strong><button>取消</button></header><img alt="选中画面"><section></section><footer><small role="status">正在读取画面…</small><button disabled>收藏这一帧</button></footer>'
  if (practice) {
    dialog.querySelector('strong').textContent = english
      ? 'Practice · Choose a frame'
      : '选帧练习 · 不会保存文件'
    dialog.querySelector('header button').textContent = english ? 'Cancel' : '取消'
    dialog.querySelector('footer button').textContent = english ? 'Use this frame' : '收藏这一帧'
  }
  shadow.append(style, dialog)
  document.documentElement.append(host)
  const preview = dialog.querySelector('img'),
    strip = dialog.querySelector('section')
  const status = dialog.querySelector('small'),
    save = dialog.querySelector('footer button')
  const frames = new Map()
  let selected = 0
  function select(offset) {
    selected = offset
    preview.src = frames.get(offset).frame
    for (const b of strip.children) {
      const active = Number(b.value) === offset
      b.setAttribute('aria-pressed', String(active))
      if (active) b.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
    status.textContent =
      (frames.get(offset).at / 1000).toFixed(3) +
      (english ? ' s · ' : ' 秒 · ') +
      (save.disabled
        ? '读取相邻画面中…'
        : frames.size === 1
          ? '仅当前画面可用'
          : english
            ? '← → Switch'
            : '← → 切换')
  }
  function add(offset, frame) {
    frames.set(offset, { frame, at: Math.round(start * 1000) + offset })
    const b = document.createElement('button'),
      thumb = new Image()
    thumb.src = frame
    b.value = offset
    b.append(thumb, offset ? (offset > 0 ? '+' : '') + offset + ' ms' : english ? 'Now' : '当前')
    b.onclick = () => select(offset)
    strip.insertBefore(b, Array.from(strip.children).find((el) => Number(el.value) > offset) || null)
    select(selected)
  }
  dialog.querySelector('header button').onclick = () => dialog.close()
  save.onclick = () => dialog.close('save')
  dialog.onkeydown = (e) => {
    e.stopPropagation()
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return
    e.preventDefault()
    if (!frames.size) return
    const offsets = [...frames.keys()].sort((a, b) => a - b)
    select(offsets[offsets.indexOf(selected) + (e.key === 'ArrowLeft' ? -1 : 1)] ?? selected)
  }
  for (const type of ['click', 'pointerdown', 'pointerup', 'keyup'])
    dialog.addEventListener(type, (e) => e.stopPropagation())
  dialog.showModal()
  const closed = new Promise(
    (resolve) =>
      (dialog.onclose = () => {
        host.remove()
        resolve(dialog.returnValue === 'save' ? frames.get(selected) : undefined)
      }),
  )
  function ready() {
    save.disabled = false
    select(selected)
    return closed
  }
  return { dialog, add, ready, host }
}

async function chooseFrame(player, current) {
  if (!player || player.readyState < 2 || player.seeking) throw Error('请等画面播放稳定后再选帧')
  const start = player.currentTime,
    source = player.currentSrc,
    stream = player.srcObject,
    resume = !player.paused
  const valid = () =>
    current() && player.isConnected && player.currentSrc === source && player.srcObject === stream
  const { dialog, add, ready, host } = framePicker(start)
  let video = player,
    moved = false,
    timer
  function capture(offset, image = video) {
    const c = document.createElement('canvas')
    c.width = video.videoWidth
    c.height = video.videoHeight
    if (!c.width || c.width * c.height > 16777216) throw Error('无法读取此视频尺寸')
    c.getContext('2d').drawImage(image, 0, 0)
    const frame = c.toDataURL('image/jpeg', 0.96)
    c.width = 0
    if (!frame.startsWith('data:image/jpeg') || frame.length > 12 * 1024 * 1024)
      throw Error('画面过大，无法保存')
    add(offset, frame)
  }
  function wait(event, action) {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(fail, 2500)
      function finish(error) {
        clearTimeout(timeout)
        video.removeEventListener(event, done)
        video.removeEventListener('error', fail)
        dialog.removeEventListener('close', fail)
        if (error) reject(Error('播放器限制了画面读取，请换一个视频重试'))
        else resolve()
      }
      function done() {
        finish(false)
      }
      function fail() {
        finish(true)
      }
      video.addEventListener(event, done)
      video.addEventListener('error', fail)
      dialog.addEventListener('close', fail)
      try {
        action()
      } catch {
        fail()
      }
    })
  }
  try {
    timer = setInterval(() => {
      if (!valid()) dialog.close()
    }, 200)
    if (!stream) player.pause()
    try {
      capture(0)
    } catch (e) {
      if (e.name !== 'SecurityError') throw e
      if (!source.startsWith('https://')) throw Error('此播放器不允许读取画面')
      video = document.createElement('video')
      video.crossOrigin = 'anonymous'
      video.muted = true
      await wait('loadeddata', () => (video.src = source))
      if (start) await wait('seeked', () => (video.currentTime = start))
      capture(0)
    }
    if (stream) {
      for (const row of streamHistory.get(player) || []) {
        const delta = Math.round((row.time - start) * 1000)
        if (row.stream === stream && delta < -15 && delta >= -450) capture(delta, row.image)
      }
      if (resume) {
        for (let i = 0; i < 3 && valid() && dialog.open; i++) {
          await new Promise((resolve) => setTimeout(resolve, 100))
          if (!valid() || !dialog.open) return
          const delta = Math.round((player.currentTime - start) * 1000)
          if (delta > 0 && delta < 1000) capture(delta)
        }
        if (valid()) player.pause()
      }
    } else
      for (const offset of [-300, -200, -100, 100, 200, 300]) {
        const t = start + offset / 1000
        if (!valid() || !dialog.open) return
        if (
          t < 0 ||
          t >= video.duration ||
          !Array.from({ length: video.seekable.length }, (_, i) => i).some(
            (i) => video.seekable.start(i) <= t && t < video.seekable.end(i),
          )
        )
          continue
        try {
          moved = true
          await wait('seeked', () => (video.currentTime = t))
          if (valid() && dialog.open && Math.abs(video.currentTime - t) < 0.04) capture(offset)
        } catch {
          break
        }
      }
    if (!dialog.open || !valid()) return
    const choice = await ready()
    if (valid()) return choice
  } catch (e) {
    if (dialog.open) throw e
  } finally {
    clearInterval(timer)
    host.remove()
    if (video !== player) {
      video.removeAttribute('src')
      video.load()
    }
    if (valid()) {
      if (video === player && moved) player.currentTime = start
      if (resume) player.play().catch(() => {})
    }
  }
}
