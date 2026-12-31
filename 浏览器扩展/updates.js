'use strict'
const Updates = (() => {
  const api = 'https://api.github.com/repos/Elys1an-Y1san/Shizhen-Eagle/releases/'
  const publicKey = 'MCowBQYDK2VwAyEAJhbVK/ibB9BsSTM7BAs7DiWp3ElF+BXnZvD/420r4pE='
  const current = chrome.runtime.getManifest()
  const storage = chrome.storage.local
  let checking,
    applying = false
  const decode = (data) => Uint8Array.from(atob(data), (c) => c.charCodeAt(0))
  function newer(v) {
    if (!/^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(v) || v.split('.').some((n) => Number(n) > 65535)) return false
    const a = v.split('.'),
      b = current.version.split('.')
    for (let i = 0; i < 3; i++) if (+a[i] !== +b[i]) return +a[i] > +b[i]
    return false
  }
  async function badge(available) {
    if (available) await chrome.action.setBadgeBackgroundColor({ color: '#BB451F' })
    await chrome.action.setBadgeText({ text: available ? '↑' : '' })
  }
  function limited(until) {
    const time = new Date(until).toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })
    return Error('GitHub 暂时限制请求，请在 ' + time + ' 后重试。也可直接查看发行说明。')
  }
  async function checkLimit(res) {
    if (![403, 429].includes(res?.status)) return
    const now = Date.now()
    const retry = res.headers.get('retry-after')
    const wait = Number(retry) > 0 ? now + Number(retry) * 1000 : Date.parse(retry)
    const reset = Number(res.headers.get('x-ratelimit-reset')) * 1000
    const until = Math.min(now + 86400000, wait > now ? wait : reset > now ? reset + 1000 : now + 60000)
    await storage.set({ updateRetryAt: until, updateNotice: limited(until).message })
    throw limited(until)
  }
  async function stage(text) {
    // Session data is visible across the popup and directory confirmation tab.
    if (!chrome.storage.session) return
    if (text) await chrome.storage.session.set({ updateStage: { text, at: Date.now() } }).catch(() => {})
    else await chrome.storage.session.remove('updateStage').catch(() => {})
  }
  async function latest() {
    const { updateRetryAt } = await storage.get('updateRetryAt')
    if (updateRetryAt > Date.now()) throw limited(updateRetryAt)
    if (updateRetryAt) await storage.remove(['updateRetryAt'])
    const res = await fetch(api + 'latest', {
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(13000),
    }).catch(() => null)
    await checkLimit(res)
    if (!res?.ok) throw Error('暂时无法连接 GitHub，请稍后重试')
    const release = await res.json().catch(() => null)
    if (!release) throw Error('无法读取发行信息，请稍后重试')
    const v = /^v(\d{1,5}\.\d{1,5}\.\d{1,5})$/.exec(release.tag_name)?.[1]
    if (!v || release.draft || release.prerelease || v.split('.').some((n) => Number(n) > 65535))
      throw Error('没有可用的稳定版本')
    const asset =
      Array.isArray(release.assets) &&
      release.assets.find((a) => a.name === 'shizhen-update.json' && a.state === 'uploaded')
    const state = {
      latest: v,
      available: newer(v),
      checked: Date.now(),
      asset: Number.isSafeInteger(asset?.id) && asset.id > 0 ? asset.id : null,
    }
    await storage.set({ updateState: state, updateNotice: '' })
    await badge(state.available)
    return state
  }
  function check() {
    if (!checking)
      checking = latest()
        .catch(async (e) => {
          const { updateState } = await storage.get('updateState')
          await badge(newer(updateState?.latest))
          await storage.set({ updateNotice: e.message })
          throw e
        })
        .finally(() => {
          checking = null
        })
    return checking
  }
  // Fired once per normal browser profile start, not on a worker wakeup or a new window.
  chrome.runtime.onStartup.addListener(() => check().catch(() => {}))
  chrome.runtime.onInstalled.addListener(async () => {
    const { updateState } = await storage.get('updateState')
    await storage.remove(['autoUpdate', 'updateNotice'])
    const available = newer(updateState?.latest)
    if (updateState) await storage.set({ updateState: { ...updateState, available } })
    await badge(available)
  })
  async function download(state) {
    if (!Number.isSafeInteger(state.asset) || state.asset <= 0) throw Error('此版本未提供签名包，请下载 ZIP')
    await stage('正在下载 ' + state.latest + ' 的更新包…')
    const res = await fetch(api + 'assets/' + state.asset, {
      headers: { Accept: 'application/octet-stream' },
      credentials: 'omit',
      cache: 'no-store',
      signal: AbortSignal.timeout(25000),
    }).catch(() => null)
    await checkLimit(res)
    if (!res?.ok || !res.body) throw Error('更新包下载失败，请稍后重试')
    const parts = []
    let total = 0
    for await (const chunk of res.body) {
      total += chunk.byteLength
      if (total > 8 * 1024 * 1024) throw Error('更新包超出大小限制')
      parts.push(chunk)
    }
    await stage('正在验证签名和版本…')
    const envelope = JSON.parse(await new Blob(parts).text())
    const payload = decode(envelope.payload)
    const key = await crypto.subtle
      .importKey('spki', decode(publicKey), 'Ed25519', false, ['verify'])
      .catch(() => null)
    if (!key) throw Error('当前浏览器无法验证签名，请下载 ZIP 手动升级')
    if (!(await crypto.subtle.verify('Ed25519', key, decode(envelope.signature), payload)))
      throw Error('签名无效，已停止更新')
    const pack = JSON.parse(new TextDecoder().decode(payload))
    if (pack.product !== 'io.shizhen.eagle' || pack.version !== state.latest || !newer(pack.version))
      throw Error('更新包版本不符')
    const files = new Map()
    for (const [name, base64] of Object.entries(pack.files)) {
      if (!/^[a-z0-9_-]+\.(js|html|css|json|svg|png)$/.test(name)) throw Error('更新包文件名无效')
      files.set(name, decode(base64))
    }
    const next = JSON.parse(new TextDecoder().decode(files.get('manifest.json')))
    if (
      next.short_name !== current.short_name ||
      next.version !== pack.version ||
      next.key !== current.key ||
      next.manifest_version !== 3 ||
      next.background?.service_worker !== 'worker.js' ||
      !files.has('worker.js') ||
      !files.has('popup.html')
    )
      throw Error('扩展身份或文件不符')
    for (const field of [
      'permissions',
      'host_permissions',
      'optional_permissions',
      'optional_host_permissions',
    ]) {
      if ((next[field] || []).some((p) => !(current[field] || []).includes(p)))
        throw Error('新版需要新增权限，请下载 ZIP 手动升级')
    }
    return files
  }
  async function confirmFolder(dir) {
    const wrong = Error('请选择扩展管理页中拾帧实际加载的「浏览器扩展」文件夹')
    const file = await dir.getFileHandle('manifest.json').catch(() => null)
    if (!file) throw wrong
    const m = JSON.parse(await (await file.getFile()).text())
    if (
      m.short_name !== current.short_name ||
      m.version !== current.version ||
      m.background?.service_worker !== 'worker.js'
    )
      throw wrong
    // A matching manifest is insufficient when two copies of the same build exist.
    const token = crypto.randomUUID(),
      name = 'sz-' + token + '.txt'
    const probe = await dir.getFileHandle(name, { create: true })
    try {
      await write(probe, token)
      const response = await fetch(chrome.runtime.getURL(name), { cache: 'no-store' }).catch(() => null)
      if (!response?.ok || (await response.text()) !== token) throw wrong
    } finally {
      await dir.removeEntry(name)
    }
  }
  async function write(file, data) {
    const stream = await file.createWritable()
    try {
      await stream.write(data)
      await stream.close()
    } catch (e) {
      await stream.abort().catch(() => {})
      throw e
    }
  }
  async function commit(dir, files) {
    // Keep the old bytes in memory until every write succeeds. Commit the manifest last.
    const changes = []
    const names = [...files.keys()].filter((n) => n !== 'manifest.json').concat('manifest.json')
    for (const name of names) {
      const file = await dir.getFileHandle(name).catch((e) => {
        if (e.name !== 'NotFoundError') throw e
        return null
      })
      const next = files.get(name)
      const old = file ? new Uint8Array(await (await file.getFile()).arrayBuffer()) : null
      if (old && old.length === next.length && old.every((b, i) => b === next[i])) continue
      changes.push({ name, file, old, next })
    }
    const done = []
    try {
      for (const change of changes) {
        const file = change.file || (await dir.getFileHandle(change.name, { create: true }))
        if (!change.file) done.push(change)
        await write(file, change.next)
        if (change.file) done.push(change)
      }
    } catch {
      let restored = true
      for (const { name, file, old } of done.reverse()) {
        try {
          if (file) await write(file, old)
          else await dir.removeEntry(name)
        } catch {
          restored = false
        }
      }
      throw Error(
        restored ? '写入失败，已保留旧版，请检查目录权限' : '恢复未完成，请用完整 ZIP 覆盖原目录后重新加载',
      )
    }
  }
  async function apply(version) {
    if (applying) throw Error('已有更新正在进行')
    if (Tasks.active) throw Error('采集中，请在任务完成后再更新')
    const dir = await LocalFiles.entry('install-dir')
    if (!dir || (await dir.queryPermission({ mode: 'readwrite' })) !== 'granted') return { needsFolder: true }
    const { updateState: cached, updateRetryAt } = await storage.get(['updateState', 'updateRetryAt'])
    if (updateRetryAt > Date.now()) throw limited(updateRetryAt)
    // A check followed by an install should not spend a second API request.
    const age = Date.now() - cached?.checked
    const state =
      cached?.latest === version &&
      newer(version) &&
      cached.available &&
      cached.asset &&
      age >= 0 &&
      age < 60000
        ? cached
        : await check()
    if (!state.available) return state
    if (state.latest !== version) throw Error('发布版本已变化，请重新确认')
    if (applying) throw Error('已有更新正在进行')
    applying = true
    try {
      if (Tasks.active) throw Error('采集中，请在任务完成后再更新')
      const files = await download(state)
      await stage('正在核对安装目录…')
      await confirmFolder(dir)
      if (Tasks.active) throw Error('采集中，请在任务完成后再更新')
      await stage('正在写入新版，请勿关闭浏览器…')
      await commit(dir, files)
      setTimeout(() => chrome.runtime.reload(), 500)
      return { updated: true }
    } catch (e) {
      applying = false
      if (e instanceof SyntaxError || e.name === 'InvalidCharacterError')
        throw Error('更新包不完整，已停止更新')
      if (e instanceof DOMException) throw Error('无法完成更新，请检查安装目录授权')
      throw e
    } finally {
      await stage('')
    }
  }
  return {
    check,
    apply,
    get applying() {
      return applying
    },
  }
})()
