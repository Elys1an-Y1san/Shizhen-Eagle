'use strict'
function selectedMP4(mark, id) {
  const el = document.querySelector('[data-sz-media="' + mark + '"]')
  if (!el || el.tagName !== 'VIDEO' || el.mediaKeys) return []
  const urls = [el.currentSrc, el.src, ...Array.from(el.querySelectorAll('source'), (s) => s.src)]
  if (location.hostname.endsWith('bilibili.com')) {
    const state = window.__INITIAL_STATE__?.videoData
    const data = window.__playinfo__?.data
    if (
      state &&
      id === state.bvid &&
      data?.durl?.length === 1 &&
      (!data.cid || String(data.cid) === String(state.cid))
    )
      urls.push(data.durl[0]?.url)
  }
  return urls.filter((x) => typeof x === 'string' && x.length <= 8192).slice(0, 16)
}
async function extraCollect({ mark, note }, sender) {
  const tabId = sender.tab?.id
  const platform = Sources.site(sender.url)
  if (
    !platform ||
    tabId == null ||
    sender.frameId !== 0 ||
    Sources.site(sender.tab.url || sender.url) !== platform ||
    !/^[a-f0-9-]{36}$/.test(mark)
  )
    throw Error('请在作品页操作')
  const src = Sources.source(note?.website, platform)
  if (!src) throw Error('请打开原作品详情')
  const all = await settings(),
    opts = { ...all[platform], links: all.links }
  const ctx = { tabId, mark, progress: async () => {} }
  if (note.mode === 'frame') {
    if (
      typeof note.frame !== 'string' ||
      note.frame.length > 12 * 1024 * 1024 ||
      !note.frame.startsWith('data:image/jpeg;base64,/9j/') ||
      !Number.isSafeInteger(note.at) ||
      note.at < 0
    )
      throw Error('画面无效')
    const { title, author } = note
    return Tasks.run(
      {
        ...src,
        platform,
        opts,
        title: Xhs.clean(title, 90),
        author: Xhs.clean(author, 42),
        mode: 'frame',
        kind: '截图',
        items: [{ id: src.id + '@' + note.at, i: 0, frame: note.frame, at: note.at }],
      },
      ctx,
    )
  }
  if (note.mode === 'video') {
    const result = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [0] },
      world: 'MAIN',
      func: selectedMP4,
      args: [mark, src.id],
    })
    note.url = result[0]?.result?.map((s) => Sources.media(s, platform, true)).find(Boolean)
  }
  return Tasks.run(Sources.plan(note, platform, opts), ctx)
}
async function directClip(url, platform) {
  if (!Sources.media(url, platform, true)) throw Error('视频来源已失效')
  const response = await fetch(url, {
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(45000),
  })
  if (!response.ok || !response.body) throw Error('视频暂不可读，请播放后重试')
  let checked = false
  const size = expectedFileSize(response),
    reader = response.body.getReader(),
    parts = []
  let bytes = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      parts.push(value)
      bytes += value.length
      if (bytes >= 12) {
        if (!checked && (await new Blob(parts).slice(4, 8).text()) !== 'ftyp')
          throw Error('未检测到 MP4 文件')
        checked = true
        if (size > 24 * 1024 * 1024 || bytes > 24 * 1024 * 1024) return url
      }
    }
  } finally {
    await reader.cancel().catch(() => {})
  }
  const blob = new Blob(parts, { type: 'video/mp4' })
  if ((size && bytes !== size) || !completeMP4(new Uint8Array(await blob.arrayBuffer())))
    throw Error('仅收到片段，已停止')
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(r.result)
    r.onerror = () => reject(Error('读取失败'))
    r.readAsDataURL(blob)
  })
}
