'use strict'
const $ = (id) => document.getElementById(id)
const sites = Platforms
let opts,
  site,
  library,
  rows = [],
  generation = 0,
  lastSave = 0
async function message(type, data = {}) {
  const result = await chrome.runtime.sendMessage({ type, ...data })
  if (!result?.ok) throw Error(result?.error || '后台未响应，请重新加载扩展')
  return result
}
function error(msg = '') {
  $('problem').hidden = !msg
  $('problem').textContent = msg
}
async function store(change) {
  const revision = ++lastSave
  $('saved').textContent = '正在保存…'
  try {
    await chrome.storage.local.set(change)
    if (revision === lastSave) $('saved').textContent = '已自动保存'
  } catch {
    $('saved').textContent = '保存失败'
    error('保存失败，请重新打开设置再试')
  }
}
function field(k, v) {
  opts[site][k] = v
  store({ [site]: opts[site] })
}
function folders() {
  const input = $('folder'),
    o = opts[site],
    value = o.folder
  const local = value.startsWith('local:')
  const choices = []
  if (library)
    choices.push(new Option('Eagle · 未分类', ''), ...library.list.map((f) => new Option(f.name, f.id)))
  else choices.push(new Option('Eagle 未连接', ''))
  if (o.localId) choices.push(new Option('本地 · ' + o.localName, o.localId))
  const missing = !local && value && !library?.list.some((f) => f.id === value)
  if (missing) choices.push(new Option('原文件夹不可用，请重新选择', value))
  if (library) choices.push(new Option('＋ 在 Eagle 新建文件夹…', '@create'))
  choices.push(new Option('选择或授权本地文件夹…', '@local'))
  input.replaceChildren(...choices)
  input.disabled = false
  input.value = value
  $('library').textContent = local ? '本地文件夹' : library?.name || ''
  $('tags').disabled = local
  $('tagHeading').lastElementChild.textContent = local ? '仅入库时使用' : '用逗号分隔'
  $('tags').placeholder = local ? '本地文件不写入标签' : '构图，配色，灵感'
  $('folderEditor').hidden = true
  error(
    local
      ? ''
      : missing
        ? '目标文件夹不在当前库，请重新选择。'
        : !library
          ? 'Eagle 未连接，可选择本地文件夹。'
          : library.identified
            ? ''
            : '切换素材库后请重新检测。',
  )
}
function folderActions() {
  $('folder').onchange = async (e) => {
    const value = e.target.value
    if (value === '@local') {
      e.target.value = opts[site].folder
      await chrome.tabs.create({ url: chrome.runtime.getURL('location.html#' + site) })
    } else if (value === '@create') {
      e.target.value = opts[site].folder
      const parent = library.list.find((f) => f.id === e.target.value)
      $('parentName').textContent = '新建至 ' + (parent?.name || library.name)
      $('folderEditor').hidden = false
      $('folderName').value = ''
      $('folderName').focus()
    } else {
      field('folder', value)
      folders()
    }
  }
  $('folderCancel').onclick = () => {
    $('folderEditor').hidden = true
    $('folder').focus()
  }
  $('folderSave').onclick = async () => {
    const k = site,
      name = $('folderName').value.trim()
    if (!name) return error('请输入文件夹名称')
    $('folderSave').disabled = true
    try {
      const parent = library.list.find((f) => f.id === opts[k].folder)?.id
      const result = await message('create-folder', { key: library.key, parent, name })
      opts[k].folder = result.folder
      await store({ [k]: opts[k] })
      await check()
    } catch (e) {
      error(e.message)
    } finally {
      $('folderSave').disabled = false
    }
  }
  $('folderName').onkeydown = (e) => {
    if (e.isComposing) return
    if (e.key === 'Enter') $('folderSave').click()
    if (e.key === 'Escape') $('folderCancel').click()
  }
}
async function check(refresh = false) {
  $('status').disabled = true
  $('connection').textContent = '检测中'
  $('folder').disabled = true
  error()
  try {
    library = await message('check', { refresh })
    $('connection').textContent = 'Eagle 已连接'
    $('status').dataset.kind = 'online'
    $('status').title = 'Eagle ' + library.version + ' · 重新检测素材库'
    $('library').textContent = library.name
    folders()
  } catch (e) {
    library = null
    folders()
    $('library').textContent = opts[site].folder.startsWith('local:') ? '本地文件夹' : ''
    $('status').dataset.kind = 'offline'
    $('connection').textContent = '未连接'
    if (!opts[site].folder.startsWith('local:')) error(e.message + '，也可选择本地文件夹。')
  } finally {
    $('status').disabled = false
  }
}
function quality() {
  const x = site === 'x',
    maximum = opts[site].quality === 'max'
  const first = document.querySelector('[data-quality]:first-child')
  first.dataset.quality = x ? '720' : 'page'
  first.textContent = x ? '优先 720p' : '页面版本'
  for (const b of document.querySelectorAll('[data-quality]'))
    b.setAttribute('aria-pressed', String(b.dataset.quality === opts[site].quality))
  if (site === 'bili') {
    $('qualityHint').textContent = maximum
      ? '优先原图与最高可用画质，分轨视频自动合并。'
      : '跟随页面画质，分轨视频自动合并。长视频可点「下载 MP4」。'
    return
  }
  if (site === 'pin') {
    $('qualityHint').textContent = maximum
      ? '优先读取原图，视频仅接收完整 MP4。'
      : '保留页面图片，可保存封面、当前帧或完整 MP4。'
    return
  }
  $('qualityHint').textContent = maximum
    ? x
      ? '优先最高分辨率视频和原图，无法读取时回退。'
      : site === 'dy'
        ? '优先原图和高码率视频，取决于作品提供的版本。'
        : '优先原图和高分辨率视频，列表封面仍为缩略图。'
    : x
      ? '优先短边不超过 720 像素的视频，图片按页面保存。'
      : '按网页提供的版本保存，不额外压缩图片。'
}
function platform(id) {
  site = id
  for (const b of document.querySelectorAll('[data-site]'))
    b.setAttribute('aria-pressed', String(b.dataset.site === site))
  const o = opts[site]
  $('tags').value = o.tags
  $('naming').value = o.naming
  $('xCheck').hidden = site !== 'x'
  $('xOptions').hidden = site !== 'x'
  $('gif').value = opts.x.gif
  for (const k of ['relay', 'xPhotos']) $(k).checked = opts.x[k]
  $('links').checked = opts.links
  $('scope').textContent = sites[site] + ' · 独立设置'
  quality()
  if (!$('status').disabled) folders()
}
const el = (tag, text, cls) => {
  const element = document.createElement(tag)
  if (text) element.textContent = text
  if (cls) element.className = cls
  return element
}
function openGuide() {
  return chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html#' + site) })
}
function render() {
  const filter = $('filter').value
  const visible = rows.filter(
    (r) => filter === 'all' || r.state === filter || (filter === 'failed' && r.state === 'paused'),
  )
  const jobs = $('jobs')
  const before = jobs.scrollTop
  const focus = document.activeElement?.dataset.retry
  const ids = new Set([...jobs.children].map((c) => c.dataset.uid))
  const fragments = document.createDocumentFragment()
  if (!visible.length) {
    const empty = el('div', '', 'empty')
    empty.append(
      $('tasks').querySelector('svg').cloneNode(true),
      el('b', rows.length ? '没有匹配的任务' : '还没有采集记录'),
      el('p', rows.length ? '换个筛选条件试试。' : '在作品左上角点击采集，进度会显示在这里。'),
    )
    const action = el('button', rows.length ? '显示全部任务' : '跟着引导采集')
    action.type = 'button'
    action.onclick = rows.length
      ? () => {
          $('filter').value = 'all'
          render()
          $('filter').focus()
        }
      : openGuide
    empty.append(action)
    fragments.append(empty)
  }
  for (const row of visible) {
    const article = el('article')
    article.dataset.uid = row.uid
    article.dataset.state = row.state
    if (!ids.has(row.uid)) article.className = 'new'
    const title = el('a', row.title)
    title.href = row.website
    title.target = '_blank'
    title.rel = 'noopener noreferrer'
    title.title = '打开来源网页'
    const line = el('div', '', 'line')
    line.append(
      title,
      el(
        'strong',
        {
          ok: row.folder?.startsWith('local:') ? '已保存' : '已发送',
          failed: '待处理',
          busy: '进行中',
          paused: '已中断',
        }[row.state],
      ),
    )
    const meta = el('div', '', 'meta')
    const time = new Date(row.time).toLocaleString('zh-CN', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
    meta.append(
      el(
        'span',
        sites[row.platform] + ' · ' + (row.format || row.kind) + ' · ' + row.done.length + '/' + row.total,
      ),
      el('time', time),
    )
    article.append(line, meta)
    if (row.libraryName) article.append(el('p', row.libraryName + ' / ' + row.destination, 'details'))
    if (row.state === 'busy') {
      const progress = el('progress')
      progress.max = row.total
      progress.value = row.done.length
      progress.setAttribute('aria-label', row.label)
      article.append(progress, el('p', row.label))
    } else if (row.state !== 'ok') {
      article.append(el('p', row.error || '上次采集未完成，请先核对素材库。', 'error'))
      if (row.canRetry) {
        const actions = el('div', '', 'actions')
        const retry = el(
          'button',
          row.total > 1 ? '续采剩余 ' + (row.total - row.done.length) + ' 张' : '重试',
        )
        retry.type = 'button'
        retry.dataset.retry = row.uid
        retry.addEventListener('click', async () => {
          retry.disabled = true
          error()
          try {
            await message('retry', { uid: row.uid })
          } catch (e) {
            error(e.message)
          } finally {
            await loadHistory()
          }
        })
        actions.append(retry)
        article.append(actions)
      } else article.append(el('p', '点击标题打开原作品，再点采集以继续。'))
    } else if (row.skipped) article.append(el('p', '已跳过 ' + row.skipped + ' 项重复素材'))
    fragments.append(article)
  }
  jobs.replaceChildren(fragments)
  jobs.scrollTop = before
  if (focus)
    (jobs.querySelector('[data-retry="' + focus + '"]') || $('filter')).focus({ preventScroll: true })
  $('clear').disabled = !rows.some((r) => r.state !== 'busy')
}
async function loadHistory() {
  const rev = ++generation
  const data = await message('history')
  if (rev !== generation) return
  rows = data.rows
  const count = rows.filter((r) => r.state !== 'ok').length
  $('badge').hidden = !count
  $('badge').textContent = count
  if (!$('history').hidden) render()
}
function view(tasks, upgrade = false) {
  $('updates').hidden = !upgrade
  $('upgrade').setAttribute('aria-pressed', String(upgrade))
  $('config').setAttribute('aria-pressed', String(!tasks && !upgrade))
  $('tasks').setAttribute('aria-pressed', String(tasks))
  $('history').hidden = !tasks
  $('settings').hidden = tasks || upgrade
  $('confirm').hidden = true
  error()
  if (upgrade) {
    $('scope').textContent = 'GitHub · 稳定版'
    $('saved').textContent = '本地验证签名'
    return
  }
  if (tasks) {
    $('scope').textContent = '本机保留最近 40 条'
    $('saved').textContent = '结果请到保存位置查看'
    render()
    loadHistory()
  } else {
    platform(site)
    $('saved').textContent = '自动保存'
    if (!library) check()
  }
}
async function init() {
  // A toolbar popup starts with a provisional viewport. Only standalone tabs should shrink to it.
  if (await chrome.tabs.getCurrent()) document.documentElement.classList.add('in-tab')
  opts = await settings()
  let active = Object.hasOwn(sites, opts.lastPlatform) ? opts.lastPlatform : 'dy'
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  if (tab?.url) {
    const host = new URL(tab.url).hostname.replace(/^www\./, '')
    active =
      { 'x.com': 'x', 'twitter.com': 'x', 'xiaohongshu.com': 'red', 'douyin.com': 'dy' }[host] || active
  }
  if (tab?.url) {
    const host = new URL(tab.url).hostname
    if (/(^|\.)bilibili\.com$/.test(host)) active = 'bili'
    if (/(^|\.)pinterest\.com$/.test(host)) active = 'pin'
  }
  platform(active)
  $('settings').disabled = false
  $('guide').onclick = openGuide
  $('status').onclick = () => check(true)
  $('tasks').onclick = () => view(true)
  $('config').onclick = () => view(false)
  for (const b of document.querySelectorAll('[data-site]'))
    b.onclick = () => {
      platform(b.dataset.site)
      feedback($('folder').parentElement)
      chrome.storage.local.set({ lastPlatform: site })
    }
  for (const b of document.querySelectorAll('[data-quality]'))
    b.onclick = () => {
      field('quality', b.dataset.quality)
      quality()
      feedback($('qualityHint'))
    }
  $('xCheck').onclick = async (e) => {
    const button = e.currentTarget
    button.disabled = true
    $('qualityHint').textContent = '正在识别当前页面的视频…'
    try {
      const { hint } = await message('x-check')
      if (site === 'x') $('qualityHint').textContent = hint
    } catch (err) {
      if (site === 'x') $('qualityHint').textContent = err.message
    } finally {
      button.disabled = false
    }
  }
  $('tags').oninput = (e) => field('tags', e.target.value)
  folderActions()
  initUpdates()
  initFeedback()
  for (const k of ['gif', 'naming'])
    $(k).onchange = (e) => {
      field(k, e.target.value)
    }
  for (const k of ['relay', 'xPhotos']) $(k).onchange = (e) => field(k, e.target.checked)
  $('links').onchange = (e) => {
    opts.links = e.target.checked
    store({ links: opts.links })
  }
  $('filter').onchange = render
  $('clear').onclick = () => {
    $('confirm').hidden = false
    $('cancel').focus()
  }
  $('cancel').onclick = () => {
    $('confirm').hidden = true
    $('clear').focus()
  }
  $('erase').onclick = async () => {
    await message('clear')
    $('confirm').hidden = true
    await loadHistory()
    $('filter').focus()
  }
  let timer
  chrome.storage.onChanged.addListener((changes, area) => {
    if (
      area === 'local' &&
      changes[site]?.newValue?.localId &&
      changes[site].newValue.folder !== opts[site].folder
    ) {
      opts[site] = changes[site].newValue
      folders()
    }
    if (area === 'local' && Object.keys(changes).some((k) => k.startsWith('job:'))) {
      if (!timer)
        timer = setTimeout(() => {
          timer = null
          loadHistory()
        }, 90)
    }
  })
  await Promise.all([
    check(),
    loadHistory().catch(() => {
      error('后台未就绪，请在扩展管理页重新加载拾帧。')
    }),
  ])
}
init().catch((e) => error(e.message))
function feedback(element) {
  if (
    !element ||
    document.documentElement.dataset.keyboard ||
    matchMedia('(prefers-reduced-motion:reduce)').matches
  )
    return
  element.getAnimations().forEach((a) => {
    if (a.id === 'shizhen-feedback') a.cancel()
  })
  element.animate(
    [
      { opacity: 0.5, transform: 'translateY(2px)' },
      { opacity: 1, transform: 'translateY(0)' },
    ],
    { id: 'shizhen-feedback', duration: 160, easing: 'cubic-bezier(.23,1,.32,1)' },
  )
}
function initFeedback() {
  document.addEventListener('keydown', () => (document.documentElement.dataset.keyboard = 'yes'), true)
  document.addEventListener('pointerdown', () => delete document.documentElement.dataset.keyboard, true)
  document.addEventListener('change', (e) => {
    if (e.target.matches('input,select')) feedback($('saved'))
  })
}
async function initUpdates() {
  const status = $('updateStatus'),
    time = $('checkTime'),
    check = $('checkUpdates'),
    apply = $('applyUpdate')
  let state,
    busy = false
  function render(next, notice) {
    state = next
    const available = !!state?.available && state.latest !== chrome.runtime.getManifest().version
    for (const id of ['newVersion', 'applyUpdate', 'updateTip', 'chooseUpdate']) $(id).hidden = !available
    time.hidden = !state?.checked
    if (state?.checked)
      time.textContent =
        '上次检查 · ' +
        new Date(state.checked).toLocaleString('zh-CN', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
    status.textContent =
      notice ||
      (available ? '新版本 ' + state.latest + ' 可用' : state ? '已是最新稳定版' : '启动浏览器时自动检查')
    feedback(status)
  }
  async function read() {
    const data = await chrome.storage.local.get(['updateState', 'updateNotice'])
    if (!busy) render(data.updateState, data.updateNotice)
  }
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && (changes.updateState || changes.updateNotice)) read()
  })
  $('upgrade').onclick = () => view(false, true)
  const choose = () => chrome.tabs.create({ url: chrome.runtime.getURL('location.html#update') })
  $('chooseUpdate').onclick = choose
  async function run(install) {
    if (busy) return
    busy = true
    check.disabled = apply.disabled = $('chooseUpdate').disabled = true
    status.textContent = install ? '正在验证并安装…' : '正在检查…'
    try {
      const result = await message(install ? 'update-apply' : 'update-check', { version: state?.latest })
      if (result.needsFolder) {
        await choose()
        status.textContent = '请在新标签页确认安装目录'
      } else if (result.updated) status.textContent = '更新完成，正在重新加载…'
      else render(result)
    } catch (e) {
      status.textContent = e.message
    } finally {
      busy = false
      check.disabled = apply.disabled = $('chooseUpdate').disabled = false
    }
  }
  check.onclick = () => run(false)
  apply.onclick = () => run(true)
  await read()
}
