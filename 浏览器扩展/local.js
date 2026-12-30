'use strict'
const LocalFiles = (() => {
  const is = (id) => typeof id === 'string' && id.startsWith('local:')
  async function db() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open('shizhen-folders', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('dirs')
      req.onerror = () => reject(req.error)
      req.onsuccess = () => resolve(req.result)
    })
  }
  async function entry(key, handle) {
    const connection = await db()
    return new Promise((resolve, reject) => {
      const tx = connection.transaction('dirs', handle ? 'readwrite' : 'readonly')
      const store = tx.objectStore('dirs')
      const req = handle ? store.put(handle, key) : store.get(key)
      tx.oncomplete = () => {
        connection.close()
        resolve(req.result)
      }
      tx.onabort = () => {
        connection.close()
        reject(tx.error)
      }
    })
  }
  async function directory(id) {
    const h = await entry(id)
    if (!h || (await h.queryPermission({ mode: 'readwrite' })) !== 'granted')
      throw Error('请在保存位置重新授权本地文件夹')
    return h
  }
  async function choose(site) {
    const handle = await showDirectoryPicker({ mode: 'readwrite', id: 'shizhen-' + site })
    const old = (await chrome.storage.local.get(site))[site]?.localId
    const previous = old && (await entry(old))
    const id = previous && (await handle.isSameEntry(previous)) ? old : 'local:' + crypto.randomUUID()
    await entry(id, handle)
    const cfg = (await settings())[site]
    await chrome.storage.local.set({ [site]: { ...cfg, folder: id, localId: id, localName: handle.name } })
    return handle.name
  }
  async function library(id) {
    const h = await directory(id)
    return { key: id, name: '本地文件夹', list: [{ id, name: h.name }] }
  }
  async function save(target, url, meta, kind, sink) {
    if (!is(target.folder) || target.folder !== target.library) throw Error('目标文件夹已变更')
    const h = await directory(target.folder)
    const data = url.startsWith('data:')
    const res = await Transfer.open(
      url,
      {
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.timeout(120000),
      },
      sink,
    )
    if (!res.ok || !res.body) throw Error('无法下载到本地，未保存')
    const declared = res.headers.get('content-type')?.split(';')[0]
    const size = data ? 0 : expectedFileSize(res)
    const reader = Transfer.reader(res, data ? null : sink, 'file'),
      parts = []
    let len = 0
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        len += value.byteLength
        if (len > 256 * 1024 * 1024) throw Error('本地单文件上限 256 MiB')
        parts.push(value)
      }
    } finally {
      await reader.cancel().catch(() => {})
    }
    const blob = new Blob(parts)
    if (len < 32 || (size && len !== size)) throw Error('文件不完整，未写入')
    const bytes = new Uint8Array(await blob.slice(0, 16).arrayBuffer())
    let type = typeof RedCollector !== 'undefined' ? RedCollector.mime(bytes) : declared
    if (!type || type === 'video/mp4') {
      if (!completeMP4(new Uint8Array(await blob.arrayBuffer()))) throw Error('文件格式不支持或传输不完整')
      type = 'video/mp4'
    }
    const ext = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'image/avif': 'avif',
      'video/mp4': 'mp4',
    }[type]
    if (!ext || (kind === '视频' && ext !== 'mp4') || (!['视频', 'GIF'].includes(kind) && ext === 'mp4'))
      throw Error('文件格式与采集类型不符')
    return write(h, blob, meta, ext)
  }
  async function saveMP4(target, blob, meta) {
    if (!is(target.folder) || target.folder !== target.library) throw Error('目标文件夹已变更')
    if (
      blob.type !== 'video/mp4' ||
      blob.size < 32 ||
      blob.size > 2048 * 1024 * 1024 ||
      (await blob.slice(4, 8).text()) !== 'ftyp'
    )
      throw Error('合并视频文件无效')
    return write(await directory(target.folder), blob, meta, 'mp4')
  }
  async function write(h, blob, meta, ext) {
    const stem =
      Array.from(meta.name.replace(/[\\/:*?"<>|\x00-\x1f]/g, ' ').trim())
        .slice(0, 60)
        .join('') || '拾帧'
    await navigator.locks.request('shizhen-save', async () => {
      for (let i = 0; i < 1000; i++) {
        const name = stem + (i ? ' (' + i + ')' : '') + '.' + ext
        try {
          await h.getFileHandle(name)
          continue
        } catch (e) {
          if (e.name !== 'NotFoundError') throw e
        }
        const handle = await h.getFileHandle(name, { create: true })
        const w = await handle.createWritable()
        try {
          await w.write(blob)
          await w.close()
        } catch (e) {
          await w.abort().catch(() => {})
          throw e
        }
        return
      }
      throw Error('重名文件过多，请更换目录')
    })
  }
  return { is, entry, choose, library, save, saveMP4 }
})()
