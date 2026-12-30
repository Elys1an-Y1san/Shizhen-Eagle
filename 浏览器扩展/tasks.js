'use strict'
// Only compact checkpoints go to disk. Signed URLs live in browser session storage.
const Tasks = (() => {
  const running = new Set(),
    active = new Set()
  const storage = chrome.storage.local,
    session = chrome.storage.session
  const key = (id) => 'job:' + id,
    cache = (id) => 'plan:' + id
  async function list() {
    const data = await storage.get(null)
    return Object.entries(data)
      .filter(([k]) => k.startsWith('job:'))
      .map(([, v]) => v)
      .sort((a, b) => b.time - a.time)
  }
  async function remove(rows) {
    const ids = rows.filter((j) => !active.has(j.uid)).map((j) => j.uid)
    if (!ids.length) return
    await storage.remove(ids.map(key))
    await session.remove(ids.map(cache))
  }
  async function history() {
    const rows = await list()
    const stored = await session.get(
      rows.filter((j) => j.state !== 'ok' && !active.has(j.uid)).map((j) => cache(j.uid)),
    )
    return rows.map((j) => ({
      ...j,
      canRetry: !active.has(j.uid) && !!stored[cache(j.uid)],
      state: j.state === 'busy' && !active.has(j.uid) ? 'paused' : j.state,
    }))
  }
  async function fingerprint(s) {
    const data = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
    return Array.from(new Uint8Array(data).slice(0, 16), (b) => b.toString(16).padStart(2, '0')).join('')
  }
  async function run(plan, ctx, previous = null) {
    const { platform, id, kind, mode, items, opts } = plan
    const download = platform === 'bili' && mode === 'download'
    const group = JSON.stringify([
      platform,
      id,
      kind,
      opts.folder,
      opts.quality,
      platform === 'x' && kind === 'GIF' ? opts.gif : '',
    ])
    if (ctx.resume) {
      previous = (await storage.get(key(ctx.resume)))[key(ctx.resume)]
      if (
        !previous ||
        previous.group !== group ||
        previous.tabId !== ctx.tabId ||
        previous.mode !== mode ||
        previous.state === 'ok'
      ) {
        throw Error('作品或保存设置已变化，请重新发起采集')
      }
    }
    if (Updates.applying) throw Error('更新中，请稍后再试')
    if (running.has(group)) throw Error('正在采集这条作品，请稍等')
    running.add(group)
    const uid = previous?.uid || crypto.randomUUID()
    active.add(uid)
    const keep = setInterval(() => chrome.runtime.getPlatformInfo().catch(() => {}), 22000)
    const job = previous || {
      uid,
      platform,
      id,
      group,
      kind,
      mode,
      title: plan.title || plan.desc?.slice(0, 60) || Platforms[platform] + kind,
      website: plan.website,
      folder: opts.folder,
      total: items.length,
      done: [],
      library: '',
      tabId: ctx.tabId,
    }
    const save = async (state, changes = {}) => {
      Object.assign(job, { state, time: Date.now() }, changes)
      await storage.set({ [key(uid)]: job })
    }
    const progress = async (label, transfer = null) => {
      await Promise.all([ctx.progress(label), save('busy', { label, transfer })])
    }
    progress.receive = async ({ stage, loaded, total, rate }) => {
      const stages = {
        video: '视频',
        audio: '音频',
        file: '下载',
        image: '图片',
        merge: '正在合并音画…',
        save: '正在保存…',
        gif: '转换 GIF…',
        retry: '网络异常，重试中…',
      }
      if (
        !Object.hasOwn(stages, stage) ||
        ![loaded, total, rate].every((n) => Number.isSafeInteger(n) && n >= 0)
      )
        return
      if (stage === 'retry') job.retries++
      if (!loaded) return progress(stages[stage])
      if (total < loaded) total = 0
      const label = stages[stage] + (total ? ' ' + Math.floor((100 * loaded) / total) + '%' : '读取中…')
      await progress(label, { loaded, total, rate })
    }
    try {
      await save('busy', {
        label: download ? '准备下载…' : LocalFiles.is(opts.folder) ? '检查本地文件夹…' : '连接 Eagle…',
        error: '',
        failed: [],
        safeRetry: true,
        transfer: null,
        retries: 0,
        attempts: (job.attempts || 0) + 1,
        quality: plan.detail || '',
      })
      await ctx.progress(job.label)
      await session.set({ [cache(uid)]: plan }).catch(() => session.remove(cache(uid)))
      if (download) {
        job.library = 'browser'
        job.libraryName = '浏览器'
        job.destination = '下载'
      } else {
        const library = LocalFiles.is(opts.folder)
          ? await LocalFiles.library(opts.folder)
          : await Eagle.library()
        if (!job.library) job.library = library.key
        Eagle.verify(library, job)
        job.libraryName = library.name
        job.destination = library.list.find((f) => f.id === opts.folder)?.name || '未分类'
      }
      const rows = await list()
      const ttl = platform === 'x' && mode === 'video' ? 9000 : 120000
      const ids = await Promise.all(items.map((it) => fingerprint(String(it.id))))
      job.total = items.length
      job.tokens = ids
      const seen = new Set()
      for (const old of rows) {
        if (old.uid === uid || old.group !== group || old.library !== job.library) continue
        const partial = old.mode === 'all' && old.state !== 'ok' && mode === 'all'
        if (!download && Date.now() - old.time < (partial ? 7 * 86400000 : ttl))
          for (const token of old.done) seen.add(token)
      }
      const skipped = ids.filter((token) => seen.has(token) || job.done.includes(token))
      job.done = [...new Set(skipped)]
      await save('busy')
      let sent = 0,
        notice = '',
        format = ''
      for (const [n, item] of items.entries()) {
        const token = ids[n]
        if (job.done.includes(token)) continue
        await progress(mode === 'all' ? '采集中 ' + (n + 1) + ' / ' + items.length : '正在采集…')
        let result
        try {
          ctx.writing = false
          result = await deliver(plan, item, job, ctx, progress)
        } catch (e) {
          if (ctx.writing) job.safeRetry = false
          job.failed.push(item.i + 1)
          if (!job.error) job.error = e.message
          if (mode !== 'all' || !e.readFailure) break
          continue
        }
        notice = result?.notice || notice
        format = result?.format || format
        sent++
        job.done.push(token)
        await save('busy')
      }
      if (job.failed.length) {
        const msg =
          mode === 'all'
            ? '已确认 ' + job.done.length + '/' + job.total + '，第 ' + job.failed.join('、') + ' 张未确认。'
            : ''
        throw Error(msg + job.error)
      }
      const action = LocalFiles.is(opts.folder) ? '已保存' : '已发送'
      const label = download
        ? '已请求下载'
        : sent
          ? format
            ? action + ' · ' + format
            : action + ' ' + sent + ' 张'
          : '刚刚' + action
      await save('ok', { label, skipped: skipped.length, format, transfer: null, notice })
      await session.remove(cache(uid)).catch(() => {})
      // A fresh page capture can resolve an older interrupted gallery.
      for (const old of rows) {
        if (
          old.uid === uid ||
          active.has(old.uid) ||
          old.group !== group ||
          old.library !== job.library ||
          old.state === 'ok'
        )
          continue
        if (old.mode === mode && old.total === ids.length && old.tokens?.every((x) => ids.includes(x))) {
          await storage.set({
            [key(old.uid)]: { ...old, state: 'ok', done: ids, label: '已续采', error: '', failed: [] },
          })
          await session.remove(cache(old.uid))
        }
      }
      return { label, notice: notice || (skipped.length ? '跳过已发送的 ' + skipped.length + ' 项' : '') }
    } catch (e) {
      if (mode === 'all') e.resume = uid
      await save('failed', { transfer: null, error: e.message.slice(0, 220), label: '未完成' })
      throw e
    } finally {
      active.delete(uid)
      running.delete(group)
      clearInterval(keep)
      await remove((await list()).slice(40)).catch(() => {})
    }
  }
  async function retry(uid) {
    const job = (await storage.get(key(uid)))[key(uid)]
    const plan = (await session.get(cache(uid)))[cache(uid)]
    if (!job || job.state === 'ok' || active.has(uid) || !plan) throw Error('请打开原作品，从网页继续采集')
    const current = await settings()
    plan.opts.links = plan.opts.links && current.links
    if (plan.platform === 'dy' && plan.mode === 'video') {
      const mark = crypto.randomUUID()
      const tabId = job.tabId
      const target = await chrome.tabs
        .sendMessage(tabId, { type: 'locate', mark, id: job.id }, { frameId: 0 })
        .catch(() => null)
      if (!target?.ok) throw Error('请回到原标签页打开这条抖音视频，再重试')
      try {
        const picked = await DyCollector.resolve(tabId, mark, target.note, 'video', plan.opts.quality)
        if (picked.note.id !== job.id) throw Error('原视频已切换')
        plan.videos = picked.videos
        plan.hasPlayer = picked.hasPlayer
        return await run(plan, { tabId, mark, progress: async () => {} }, job)
      } finally {
        await chrome.tabs.sendMessage(tabId, { type: 'unmark', mark }, { frameId: 0 }).catch(() => {})
      }
    }
    return run(plan, { tabId: job.tabId, progress: async () => {} }, job)
  }
  return {
    run,
    history,
    retry,
    async retryMany(ids) {
      const wanted = new Set(Array.isArray(ids) ? ids.slice(0, 40) : [])
      const pending = (await history()).filter(
        (j) => wanted.has(j.uid) && j.canRetry && j.state === 'failed' && j.safeRetry,
      )
      let failed = 0
      for (const job of pending) {
        try {
          await retry(job.uid)
        } catch {
          failed++
        }
      }
      return { failed }
    },
    get active() {
      return active.size
    },
    clear: async () => {
      await remove(await list())
      await session.remove(Object.keys(Platforms).map((site) => 'failure:' + site))
    },
  }
})()
