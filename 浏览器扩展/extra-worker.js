'use strict'
// Runs in the main world on a user click. Return only the selected part's media.
async function selectedMP4(mark, id) {
  const el = mark
    ? document.querySelector('[data-sz-media="' + mark + '"]')
    : document.querySelector(
        '#bilibili-player video,.bpx-player-container video,.bpx-player-video-wrap video,#bofqi video',
      )
  if (!el || el.tagName !== 'VIDEO') return { error: '播放器已切换，请重新选择' }
  if (el.mediaKeys) return { error: '受保护的播放内容无法保存' }
  const urls = [el.currentSrc, el.src, ...Array.from(el.querySelectorAll('source'), (s) => s.src)]
    .filter((x) => typeof x === 'string' && x.length <= 8192)
    .slice(0, 16)
  if (!/^(?:www\.|m\.)?bilibili\.com$/.test(location.hostname) || !/^\/video\//.test(location.pathname))
    return { urls }
  const part = Number(new URL(location.href).searchParams.get('p') || 1)
  const work = location.pathname.split('/')[2]
  if (!Number.isSafeInteger(part) || part < 1 || id !== work + (part > 1 ? '-p' + part : ''))
    return { error: '分 P 已切换，请重新选择' }
  const state = window.__INITIAL_STATE__?.videoData
  const page = state?.pages?.find((p) => Number(p.page) === part)
  const same = state && (state.bvid === work || 'av' + state.aid === work)
  const cid = same ? String(page?.cid || (part === 1 && state.cid)) : ''
  if (!/^\d+$/.test(cid)) return { urls }
  const stillHere = () =>
    el.isConnected &&
    (!mark || el.getAttribute('data-sz-media') === mark) &&
    !el.mediaKeys &&
    location.pathname.split('/')[2] === work &&
    Number(new URL(location.href).searchParams.get('p') || 1) === part
  let data = window.__playinfo__?.data
  if (String(data?.cid || state.cid) !== cid) data = null
  const resources = performance.getEntriesByType('resource')
  // Some players no longer publish __playinfo__. Use only their existing,
  // matching playback request. Never construct a quality or signature.
  if (!data?.dash && !data?.durl?.length) {
    const play = resources
      .slice()
      .reverse()
      .find(({ name }) => {
        if (!/^https:\/\/api\.bilibili\.com\/x\/player\/(?:wbi\/)?playurl\?/.test(name)) return false
        const q = new URL(name).searchParams
        return (
          q.get('cid') === cid &&
          (q.get('bvid') === state.bvid || (state.aid && q.get('avid') === String(state.aid)))
        )
      })
    if (play) {
      try {
        const response = await fetch(play.name, {
          credentials: 'include',
          redirect: 'error',
          signal: AbortSignal.timeout(10000),
        })
        const json = await response.json()
        if (json.code === 0 && (!json.data?.cid || String(json.data.cid) === cid)) data = json.data
      } catch {}
    }
  }
  if (!stillHere()) return { error: '视频已切换，请重新选择' }
  if (data?.is_drm || data?.drm_tech_type || data?.is_preview || data?.is_preview_video)
    return { error: '当前为试看或受保护内容，无法保存完整视频' }
  if (data?.durl?.length === 1) urls.push(data.durl[0]?.url)
  const tracks = (items) =>
    Array.isArray(items)
      ? items.slice(0, 40).map((r) => ({
          id: Number(r.id),
          short: Math.min(Number(r.width) || 0, Number(r.height) || 0),
          codec: String(r.codecs || '').slice(0, 60),
          bandwidth: Number(r.bandwidth) || 0,
          urls: [r.baseUrl || r.base_url, ...(r.backupUrl || r.backup_url || []).slice(0, 5)].filter(
            (x) => typeof x === 'string' && x.length < 8192,
          ),
        }))
      : []
  const video = tracks(data?.dash?.video),
    audio = tracks(data?.dash?.audio)
  const used = resources
    .filter((r) => r.name.includes('/' + cid + '/') && r.name.includes('.m4s'))
    .slice(-64)
    .reverse()
  // A long-lived tab can lose the manifest while keeping its current track URLs.
  // Only pair a complete video + audio candidate from this exact part.
  if (!data && !video.length) {
    const observed = new Map()
    for (const { name } of used) {
      if (name.length > 8192) continue
      const file = name.split('?')[0].split('/').pop()
      const match = file.match(/^(\d+)-\d+-(30[02]\d{2}|100\d{3})\.m4s$/)
      if (!match || match[1] !== cid) continue
      if (!observed.has(file))
        observed.set(file, {
          id: Number(match[2]),
          codec: 'auto',
          sound: match[2].startsWith('302'),
          urls: [],
        })
      const group = observed.get(file)
      if (group.urls.length < 6 && !group.urls.includes(name)) group.urls.push(name)
    }
    const list = [...observed.values()]
    const picture = list.find((r) => !r.sound),
      sound = list.find((r) => r.sound)
    if (picture && sound) {
      video.push(picture)
      audio.push(sound)
    }
  }
  const playing = used
    .map(({ name }) =>
      video.find((v) =>
        v.urls.some((u) => name.split('?')[0].endsWith('/' + u.split('?')[0].split('/').pop())),
      ),
    )
    .find(Boolean)
  return {
    urls,
    video,
    audio,
    cid,
    quality: playing?.id || Number(data?.quality),
    duration: Number(page?.duration || data?.dash?.duration || data?.timelength / 1000) || 0,
  }
}

function biliTracks(info, quality, local) {
  if (!/^\d{1,24}$/.test(info?.cid) || !Array.isArray(info.video) || !Array.isArray(info.audio)) return
  const pick = (list, kind) =>
    list
      .slice(0, 40)
      .map((r) => ({
        id: Number(r.id),
        short:
          Number(r.short) ||
          { 16: 360, 32: 480, 64: 720, 74: 720, 80: 1080, 112: 1080, 116: 1080, 120: 2160, 127: 4320 }[
            r.id
          ] ||
          0,
        codec: String(r.codec),
        bandwidth: Number(r.bandwidth) || 0,
        urls: [
          ...new Set(
            (Array.isArray(r.urls) ? r.urls : [])
              .slice(0, 6)
              .map((u) => Sources.biliTrack(u, info.cid, kind))
              .filter(Boolean),
          ),
        ],
      }))
      .filter((r) => r.urls.length && r.id > 0)
  const video = pick(info.video, 'video').filter((r) => /^(avc[13]|hvc1|hev1|av01|auto$)/i.test(r.codec))
  const audio = pick(info.audio, 'audio')
    .filter((r) => /^(mp4a|auto$)/i.test(r.codec))
    .sort((a, b) => b.bandwidth - a.bandwidth)
  if (!video.length) return
  if (info.audio.length && !audio.length) throw Error('没有可读取的音轨，请在原页重新播放后再试')
  const ceiling = local ? 2048 : 96
  const duration = Number(info.duration) || 0
  const score = (r) => (r.codec.startsWith('avc') ? 2 : r.codec.startsWith('av01') ? 0 : 1)
  video.sort((a, b) => b.id - a.id || score(b) - score(a) || b.bandwidth - a.bandwidth)
  const candidates =
    quality === 'page' ? video.filter((v) => v.id <= info.quality) : Transfer.prefer(video, quality)
  const describe = (v) => ({
    short: v.short,
    codec: /^avc/i.test(v.codec)
      ? 'H.264'
      : /^av01/i.test(v.codec)
        ? 'AV1'
        : v.codec === 'auto'
          ? 'MP4'
          : 'HEVC',
    size:
      v.bandwidth && duration ? Math.round(((v.bandwidth + (audio[0]?.bandwidth || 0)) * duration) / 8) : 0,
  })
  const ranked = candidates.length ? candidates : video
  const fit = ranked.find(
    (v) => ((v.bandwidth + (audio[0]?.bandwidth || 0)) * duration) / 8 <= ceiling * 1024 * 1024,
  )
  const selected = fit || ranked[0]
  return {
    cid: info.cid,
    detail: describe(selected),
    variants: video.map(describe),
    video: selected.urls,
    audio: audio[0]?.urls || [],
    duration,
    ceiling,
    lower: selected.id !== ranked[0].id,
  }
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
  const download = platform === 'bili' && note.mode === 'download'
  if (platform === 'bili' && (note.mode === 'video' || download)) opts.quality = opts.videoQuality
  if (download) opts.folder = ''
  const ctx = {
    tabId,
    mark,
    progress: async (label) => {
      if (note.mode === 'video' || download)
        await chrome.tabs
          .sendMessage(tabId, { type: 'bili-progress', mark, label }, { frameId: 0 })
          .catch(() => {})
    },
  }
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
  if (note.mode === 'video' || download) {
    const result = await chrome.scripting.executeScript({
      target: { tabId, frameIds: [0] },
      world: 'MAIN',
      func: selectedMP4,
      args: [mark, src.id],
    })
    const info = result[0]?.result
    if (info?.error) throw Error(info.error)
    note.url = info?.urls?.map((s) => Sources.media(s, platform, true)).find(Boolean)
    if ((!note.url || download) && platform === 'bili') {
      const dash = note.url
        ? { direct: note.url, ceiling: 2048 }
        : biliTracks(info, opts.quality, download || LocalFiles.is(opts.folder))
      if (!dash) throw Error('未找到当前分 P 的可用音视频，请刷新原页播放后重试')
      return Tasks.run(
        {
          ...src,
          platform,
          opts,
          title: Xhs.clean(note.title, 90),
          author: Xhs.clean(note.author, 42),
          mode: note.mode,
          kind: '视频',
          detail: dash.detail,
          dash,
          items: [{ i: 0, id: src.id, url: null }],
        },
        ctx,
      )
    }
  }
  return Tasks.run(Sources.plan(note, platform, opts), ctx)
}
async function directClip(url, platform, sink) {
  if (!Sources.media(url, platform, true)) throw Error('视频来源已失效')
  const response = await Transfer.open(
    url,
    {
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(45000),
    },
    sink,
  )
  if (!response.ok || !response.body) throw Error('视频暂不可读，请播放后重试')
  let checked = false
  const size = expectedFileSize(response),
    reader = Transfer.reader(response, sink, 'video'),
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

// Runs in the extension's isolated world. The page's normal CORS rules apply.
// Keep the media there until muxing completes, then return it in bounded chunks.
async function assembleBili(job, key, id, filename, channel) {
  const limit = job.ceiling * 1024 * 1024
  const tooLarge =
    job.ceiling === 96
      ? '超过拾帧的 96 MiB 中转上限，请点「下载 MP4」或改用本地文件夹'
      : '分轨视频超过本地合并上限 2 GiB'
  const open = []
  let output
  function download(file) {
    if (Sources.source(location.href, 'bili')?.id !== id) throw Error('已切换视频，请回到原页面重试')
    const link = document.createElement('a')
    const url = URL.createObjectURL(file)
    link.href = url
    link.download =
      filename
        .replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ')
        .trim()
        .slice(0, 120) + '.mp4'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
    return { size: file.size, download: true }
  }
  async function validMP4Blob(file) {
    let offset = 0,
      moov = false,
      mdat = false
    for (let i = 0; offset < file.size && i < 10000; i++) {
      const header = new DataView(await file.slice(offset, offset + 16).arrayBuffer())
      if (header.byteLength < 8) return false
      let size = header.getUint32(0)
      if (size === 1) {
        if (header.byteLength < 16 || header.getUint32(8) !== 0) return false
        size = header.getUint32(12)
        if (size < 16) return false
      } else if (!size) size = file.size - offset
      if (size < 8 || size > file.size - offset) return false
      if (header.getUint32(4) === 0x6d6f6f76 && size > 8) moov = true
      if (header.getUint32(4) === 0x6d646174 && size > 8) mdat = true
      offset += size
    }
    return offset === file.size && moov && mdat
  }
  async function read(list, kind, remaining) {
    for (const raw of list) {
      if (kind === 'direct' ? !Sources.media(raw, 'bili', true) : !Sources.biliTrack(raw, job.cid, kind))
        continue
      let res
      try {
        res = await Transfer.open(
          raw,
          {
            credentials: 'omit',
            redirect: 'error',
            signal: AbortSignal.timeout(180000),
          },
          channel,
        )
        if (!res.ok || !res.body) {
          await res.body?.cancel()
          continue
        }
        const range = res.headers.get('content-range')
        if (res.status === 206 || range) {
          const match = range?.match(/^bytes 0-(\d+)\/(\d+)$/i)
          if (
            !match ||
            +match[1] + 1 !== +match[2] ||
            +match[2] !== Number(res.headers.get('content-length'))
          ) {
            await res.body.cancel()
            continue
          }
        }
        const length = Number(res.headers.get('content-length'))
        if (length > remaining) {
          await res.body.cancel()
          throw Error(tooLarge)
        }
        {
          const reader = Transfer.reader(res, channel, kind === 'audio' ? 'audio' : 'video')
          let n = 0
          res = new Response(
            new ReadableStream({
              async pull(controller) {
                const { value, done } = await reader.read()
                if (done) return controller.close()
                if ((n += value.length) > remaining) {
                  await reader.cancel()
                  return controller.error(Error(tooLarge))
                }
                controller.enqueue(value)
              },
              cancel() {
                return reader.cancel()
              },
            }),
          )
        }
        const blob = await res.blob()
        if (blob.size > remaining) throw Error(tooLarge)
        if (blob.size < 32 || (length && blob.size !== length) || (await blob.slice(4, 8).text()) !== 'ftyp')
          continue
        return blob
      } catch (e) {
        if (e.message === tooLarge) throw e
      }
    }
    throw Error((kind === 'audio' ? '音频' : '视频') + '读取失败，请在原分 P 播放后刷新重试')
  }
  try {
    if (Sources.source(location.href, 'bili')?.id !== id) throw Error('请回到原分 P 再重试')
    const mb = globalThis.ShizhenMP4
    if (job.direct) {
      const file = await read([job.direct], 'direct', limit)
      if (!filename || !(await validMP4Blob(file))) throw Error('视频不完整，未开始下载')
      return download(file)
    }
    const video = await read(job.video, 'video', limit)
    const audio = job.audio.length ? await read(job.audio, 'audio', limit - video.size) : null
    await Transfer.report(channel, 'merge')
    let result = new Blob([], { type: 'video/mp4' })
    const stream = new WritableStream({
      write({ position, data }) {
        if (position + data.length > limit) throw Error(tooLarge)
        if (position > result.size) throw Error('封装位置无效')
        result = new Blob([result.slice(0, position), data, result.slice(position + data.length)], {
          type: 'video/mp4',
        })
      },
    })
    output = new mb.Output({
      target: new mb.StreamTarget(stream, { chunked: true, chunkSize: 4 * 1024 * 1024 }),
      format: new mb.Mp4OutputFormat({ fastStart: false }),
    })
    const tracks = []
    for (const blob of [video, audio].filter(Boolean)) {
      const input = new mb.Input({ formats: [new mb.Mp4InputFormat()], source: new mb.BlobSource(blob) })
      open.push(input)
      const visual = blob === video
      const track = await (visual ? input.getPrimaryVideoTrack() : input.getPrimaryAudioTrack())
      const codec = await track?.getCodec()
      const decoderConfig = await track?.getDecoderConfig()
      if (!decoderConfig || !(visual ? ['avc', 'hevc', 'av1'] : ['aac']).includes(codec))
        throw Error('暂不支持当前音视频编码')
      const source = visual ? new mb.EncodedVideoPacketSource(codec) : new mb.EncodedAudioPacketSource(codec)
      if (visual) output.addVideoTrack(source, { rotation: await track.getRotation() })
      else output.addAudioTrack(source)
      tracks.push({ source, decoderConfig, sink: new mb.EncodedPacketSink(track) })
    }
    await output.start()
    const ends = await Promise.all(
      tracks.map(async ({ source, decoderConfig, sink }) => {
        let end = 0,
          first = true
        for await (const packet of sink.packets()) {
          await source.add(packet, first ? { decoderConfig } : undefined)
          first = false
          end = Math.max(end, packet.timestamp + packet.duration)
        }
        source.close()
        return end
      }),
    )
    if (
      ends.some(
        (t) =>
          !Number.isFinite(t) ||
          t <= 0 ||
          (job.duration && Math.abs(job.duration - t) > Math.max(1.5, job.duration * 0.001)),
      ) ||
      Math.abs(ends[0] - (ends[1] ?? ends[0])) > 1.5
    )
      throw Error('音视频时长不完整，未写入。请重新播放后再试')
    await output.finalize()
    if (result.size < 32 || (await result.slice(4, 8).text()) !== 'ftyp') throw Error('封装失败，未写入')
    if (filename) return download(result)
    const cache = (globalThis.__shizhenClips ??= new Map())
    cache.set(key, { blob: result, timer: setTimeout(() => cache.delete(key), 300000) })
    return { size: result.size }
  } catch (e) {
    if (output?.state === 'started') await output.cancel().catch(() => {})
    return { error: /[\u4e00-\u9fff]/.test(e.message) ? e.message : '无法合并音视频，请切换到兼容的画质重试' }
  } finally {
    for (const input of open) input.dispose()
  }
}

async function biliChunk(key, offset) {
  const cache = globalThis.__shizhenClips,
    entry = cache?.get(key)
  if (!entry) return null
  if (offset < 0) {
    clearTimeout(entry.timer)
    cache.delete(key)
    return null
  }
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(entry.blob.slice(offset, offset + 4 * 1024 * 1024))
  })
}
async function mergedClip(plan, tabId, progress) {
  const key = crypto.randomUUID()
  const target = { tabId, frameIds: [0] }
  const run = async (func, ...args) =>
    (await chrome.scripting.executeScript({ target, world: 'ISOLATED', func, args }))[0]?.result

  if (!plan.dash.direct && !(await run(() => !!globalThis.ShizhenMP4)))
    await chrome.scripting.executeScript({ target, world: 'ISOLATED', files: ['mux.js'] })
  await progress(plan.dash.direct ? '读取视频…' : '读取并合并音画…')
  const filename =
    plan.mode === 'download' ? metadata({ website: plan.website }, plan.opts, plan, null).name : ''
  const ready = await Transfer.relay(tabId, progress.receive, (channel) =>
    run(assembleBili, plan.dash, key, plan.id, filename, channel),
  )
  if (!ready?.size) throw Error(ready?.error || '视频页已关闭或发生变化，请重新采集')
  if (ready.download) return
  try {
    await progress('准备保存…')
    const parts = []
    for (let pos = 0; pos < ready.size; pos += 4 * 1024 * 1024) {
      const data = await run(biliChunk, key, pos)
      if (!data?.startsWith('data:')) throw Error('视频传输中断，请保持作品页打开')
      parts.push(await (await fetch(data)).blob())
    }
    const blob = new Blob(parts, { type: 'video/mp4' })
    if (blob.size !== ready.size) throw Error('视频传输中断，未写入')
    if (LocalFiles.is(plan.opts.folder)) return blob
    return await new Promise((resolve, reject) => {
      const r = new FileReader()
      r.onload = () => resolve(r.result)
      r.onerror = () => reject(Error('视频读取失败'))
      r.readAsDataURL(blob)
    })
  } finally {
    await run(biliChunk, key, -1).catch(() => {})
  }
}
