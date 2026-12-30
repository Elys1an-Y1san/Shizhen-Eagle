'use strict'
const Eagle = (() => {
  const server = 'http://127.0.0.1:41595/api/'
  async function request(route, data, ms = 4800) {
    let res
    try {
      res = await fetch(server + route, {
        method: data ? 'POST' : 'GET',
        credentials: 'omit',
        cache: 'no-store',
        redirect: 'error',
        ...(data ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) } : {}),
        signal: AbortSignal.timeout(ms),
      })
    } catch (err) {
      if (data) throw Error('未收到 Eagle 确认，请先检查素材库，避免重复保存')
      throw Error('连不上 Eagle，请启动桌面端并打开素材库，再重试')
    }
    if (res.status === 413) throw Error('文件超出 Eagle 接收上限，请尝试在 Eagle 中用媒体网址导入')
    if (res.status === 401 || res.status === 403) throw Error('Eagle 拒绝了本机请求，请检查本地 API 权限')
    if (!res.ok) throw Error('Eagle 请求失败（HTTP ' + res.status + '）')
    const result = await res.json().catch(() => null)
    if (result?.status !== 'success') {
      const reason = String(result?.message || result?.error || '')
      if (/duplicate|repeat|已存在|重复/i.test(reason)) throw Error('这份素材已在 Eagle 中')
      if (data) throw Error('Eagle 没有确认收录，请检查网络、格式和目标文件夹')
      throw Error('Eagle 本地接口没有返回有效结果')
    }
    return result.data
  }
  async function info() {
    const app = await request('application/info')
    if (!app?.version) throw Error('请先启动 Eagle 桌面端')
    return String(app.version)
  }
  async function folders() {
    const list = await request('folder/list'),
      out = []
    function visit(nodes, parent) {
      if (!Array.isArray(nodes)) return
      for (const x of nodes) {
        const label = parent + String(x.name || '未命名')
        if (x.id) out.push({ id: String(x.id), name: label })
        visit(x.children, label + ' / ')
      }
    }
    visit(list, '')
    return out
  }
  function add(url, meta) {
    return request('item/addFromURL', { ...meta, url }, 85000)
  }
  async function library(refresh = false) {
    const data = await request('library/info', undefined, 8000)
    const path = data?.library?.path
    let key
    if (path) {
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(path))
      key = Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
    } else {
      if (!chrome.storage?.session) throw Error('无法核实当前库，请刷新设置后重试')
      let { libraryEpoch } = await chrome.storage.session.get('libraryEpoch')
      if (!libraryEpoch || refresh) {
        libraryEpoch = crypto.randomUUID()
        await chrome.storage.session.set({ libraryEpoch })
      }
      key = 'session:' + libraryEpoch
    }
    const list = []
    function visit(nodes, prefix = '') {
      if (!Array.isArray(nodes)) return
      for (const f of nodes) {
        const name = prefix + (f.name || '未命名')
        if (f.id) list.push({ id: String(f.id), name })
        visit(f.children, name + ' / ')
      }
    }
    if (Array.isArray(data?.folders)) visit(data.folders)
    else list.push(...(await folders()))
    return { key, name: data?.library?.name || '当前素材库', list, identified: !!path }
  }
  function verify(lib, target) {
    if (lib.key !== target.library) throw Error('素材库已切换，已停止。请切回原库再续采')
    if (target.folder && !lib.list.some((f) => f.id === target.folder))
      throw Error('当前库找不到目标文件夹，请重新选择')
  }
  async function create({ name, parent, key }) {
    const clean = String(name || '').trim()
    if (!clean || clean.length > 64 || /[\\/\x00-\x1f]/.test(clean))
      throw Error('请输入 1–64 个字符的文件夹名，不能含斜线')
    const lib = await library()
    verify(lib, { library: key, folder: parent })
    const folder = await request('folder/create', { name: clean, ...(parent ? { parent } : {}) })
    if (!folder?.id) throw Error('没有返回文件夹编号，请刷新确认')
    return { folder: String(folder.id) }
  }
  return { info, library, verify, add, create }
})()
