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
    if (revision === lastSave) {
      $('saved').textContent = '已自动保存'
      feedback($('saved'))
    }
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
    choices.push(new Option('Eagle 未分类', ''), ...library.list.map((f) => new Option(f.name, f.id)))
  else choices.push(new Option('Eagle 未连接', ''))
  if (o.localId) choices.push(new Option('本地文件夹 / ' + o.localName, o.localId))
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
    $('status').title = 'Eagle ' + library.version + '，点击重新检测素材库'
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
function qualityName(q) {
  return q === 'max' ? '最高可用' : q === 'page' ? '跟随页面' : q + 'p'
}
function quality() {
  const o = opts[site],
    pin = site === 'pin'
  $('quality-title').textContent = pin ? '图片画质' : '视频画质'
  $('videoQuality').hidden = pin
  $('videoQuality').querySelector('span').textContent = qualityName(o.videoQuality || 'page')
  const parent = pin ? $('videoQuality').parentElement : $('photoRow')
  if ($('pictures').parentElement !== parent) parent.append($('pictures'))
  for (const b of document.querySelectorAll('[data-quality]'))
    b.setAttribute('aria-pressed', String(b.dataset.quality === (o.quality === 'max' ? 'max' : 'page')))
  for (const b of $('choices').children)
    b.setAttribute('aria-pressed', String(b.dataset.value === o.videoQuality))
  const picture = o.quality === 'max' ? '图片优先保存原图。' : '图片按页面版本保存。'
  $('qualityHint').textContent = {
    x: '点击「检测视频」可检查当前帖子，不会下载。',
    bili: '音画自动合并。长视频建议用「下载 MP4」。',
    dy: picture + '可在画质菜单中更改。',
    red: picture + '列表封面为缩略图。',
    pin: '仅支持有完整 MP4 文件的视频。',
  }[site]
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
  $('scope').textContent = sites[site] + '设置'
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
const expandedJobs = new Set()
function render() {
  const filter = $('filter').value
  const visible = rows.filter(
    (r) => filter === 'all' || r.state === filter || (filter === 'failed' && r.state === 'paused'),
  )
  const jobs = $('jobs')
  const before = jobs.scrollTop
  const focus = document.activeElement?.dataset.retry
  const toggleFocus = document.activeElement?.matches('.disclose')
    ? document.activeElement.getAttribute('aria-controls')
    : null
  // During byte updates keep the live progress element, focus and scroll position.
  const signature = (row) =>
    JSON.stringify([
      row.uid,
      row.state,
      row.done.length,
      row.total,
      row.libraryName,
      row.destination,
      row.retries,
      row.attempts,
      row.canRetry,
      row.error,
    ])
  if (
    visible.length &&
    visible.length === jobs.children.length &&
    visible.every((row, i) => jobs.children[i].dataset.render === signature(row))
  ) {
    visible.forEach((row, i) => {
      if (row.state === 'busy') updateProgress(jobs.children[i], row)
    })
    return
  }
  const prior = new Map([...jobs.children].map((c) => [c.dataset.uid, c.dataset.state]))
  const fragments = document.createDocumentFragment()
  if (!visible.length) {
    const empty = el('div', '', 'empty')
    empty.append(
      $('tasks').querySelector('svg').cloneNode(true),
      el('b', rows.length ? '没有匹配的任务' : '还没有采集记录'),
      el('p', rows.length ? '换个筛选条件试试。' : '在作品页点击采集，这里会显示进度。'),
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
    article.dataset.render = signature(row)
    article.dataset.state = row.state
    if (!prior.has(row.uid)) article.className = 'new'
    else if (prior.get(row.uid) !== row.state) article.className = 'changed'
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
          ok: row.mode === 'download' ? '已请求下载' : row.folder?.startsWith('local:') ? '已保存' : '已发送',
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
        sites[row.platform] + '  ' + (row.format || row.kind) + '  ' + row.done.length + '/' + row.total,
      ),
      el('time', time),
    )
    const details = el('div', '', 'jobDetails'),
      inside = el('div')
    details.append(inside)
    article.append(line, meta, details)
    if (row.libraryName) inside.append(el('p', row.libraryName + ' / ' + row.destination, 'details'))
    if (row.quality) inside.append(el('p', describe(row.quality), 'details'))
    if (row.retries || row.attempts > 1)
      inside.append(
        el(
          'p',
          [
            row.retries ? '网络重试 ' + row.retries + ' 次' : '',
            row.attempts > 1 ? '第 ' + row.attempts + ' 次采集' : '',
          ]
            .filter(Boolean)
            .join('  '),
          'details',
        ),
      )
    if (row.state === 'ok' && inside.childElementCount) {
      const toggle = el('button', '', 'disclose')
      toggle.type = 'button'
      toggle.setAttribute('aria-label', '查看任务详情 ' + row.title)
      details.id = 'job-' + row.uid
      toggle.setAttribute('aria-controls', details.id)
      toggle.append($('videoQuality').querySelector('svg').cloneNode(true))
      const update = () => {
        const show = expandedJobs.has(row.uid)
        toggle.setAttribute('aria-expanded', String(show))
        details.inert = !show
      }
      toggle.onclick = () => {
        if (expandedJobs.has(row.uid)) expandedJobs.delete(row.uid)
        else expandedJobs.add(row.uid)
        update()
      }
      update()
      line.append(toggle)
    }
    if (row.state === 'ok' && row.notice) article.append(el('p', row.notice, 'details'))
    if (row.state === 'busy') {
      article.append(el('progress'), el('p', '', 'transfer'))
      updateProgress(article, row)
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
            retry.disabled = false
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
  if (toggleFocus)
    (jobs.querySelector('[aria-controls="' + CSS.escape(toggleFocus) + '"]') || $('filter')).focus({
      preventScroll: true,
    })
  if (focus)
    (jobs.querySelector('[data-retry="' + focus + '"]') || $('filter')).focus({ preventScroll: true })
  $('retryMany').hidden = retryable().length < 2 || !['all', 'failed'].includes(filter)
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
    $('scope').textContent = 'GitHub 稳定版'
    $('saved').textContent = 'GitHub'
    return
  }
  if (tasks) {
    $('scope').textContent = '本机保留最近 40 条'
    $('saved').textContent = '最近 40 条'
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
  initTools()
  platform(active)
  $('settings').disabled = false
  $('guide').onclick = openGuide
  $('status').onclick = () => check(true)
  $('tasks').onclick = () => view(true)
  $('config').onclick = () => view(false)
  for (const b of document.querySelectorAll('[data-site]'))
    b.onclick = () => {
      fadeText(() => platform(b.dataset.site), ['qualityHint', 'quality-title', 'library'])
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
  // Carry the selected background from its current visual position, including
  // when another click interrupts an in-flight animation.
  const running = new WeakMap()
  document.addEventListener(
    'click',
    (e) => {
      const button = e.target.closest('.platforms button,.seg button,nav button')
      if (!button || !e.detail || matchMedia('(prefers-reduced-motion:reduce)').matches) return
      const group = button.parentElement
      const old = group.querySelector('[aria-pressed=true]')
      if (!old || button === old) return
      const a = old.getBoundingClientRect(),
        b = button.getBoundingClientRect()
      const pseudoElement = group.matches('nav') ? '::after' : '::before'
      const matrix = new DOMMatrixReadOnly(getComputedStyle(old, pseudoElement).transform)
      const delta = a.left + a.width / 2 + matrix.e - b.left - b.width / 2
      const scale = (a.width * matrix.a) / b.width
      running.get(group)?.cancel()
      group.addEventListener(
        'click',
        () => {
          if (button.getAttribute('aria-pressed') !== 'true') return
          const anim = button.animate(
            [
              { transform: 'translateX(' + delta + 'px) scaleX(' + scale + ')', opacity: 1 },
              { transform: 'none', opacity: 1 },
            ],
            { pseudoElement, duration: 275, easing: 'cubic-bezier(.2,.84,.22,1)' },
          )
          running.set(group, anim)
        },
        { once: true },
      )
    },
    true,
  )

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
    stageTimeout,
    busy = false
  function render(next, notice) {
    state = next
    const available = !!state?.available && state.latest !== chrome.runtime.getManifest().version
    const signed = available && Number.isSafeInteger(state.asset) && state.asset > 0
    $('newVersion').hidden = !available
    $('releaseLink').textContent = available && !signed ? '下载 ZIP 并查看说明 ↗' : '查看发行说明 ↗'
    for (const id of ['applyUpdate', 'updateTip', 'chooseUpdate']) $(id).hidden = !signed
    time.hidden = !state?.checked
    if (state?.checked)
      time.textContent =
        '上次检查 ' +
        new Date(state.checked).toLocaleString('zh-CN', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        })
    const message = available
      ? signed
        ? '可以升级到 ' + state.latest
        : state.latest + ' 暂未提供签名包，请下载 ZIP。'
      : state
        ? '已是最新稳定版'
        : '下次启动浏览器时检查更新'
    status.textContent = notice ? (available ? '上次检测到 ' + state.latest + '。' : '') + notice : message
    status.dataset.kind = notice ? 'error' : available ? 'available' : ''
    feedback(status)
  }
  async function read() {
    const data = await chrome.storage.local.get(['updateState', 'updateNotice', 'updateRetryAt'])
    const { updateStage } = await chrome.storage.session.get('updateStage').catch(() => ({}))
    if (busy) return
    render(
      data.updateState,
      data.updateRetryAt && data.updateRetryAt < Date.now() && data.updateNotice
        ? '可以重新检查更新。'
        : data.updateNotice,
    )
    if (updateStage && Date.now() - updateStage.at < 60000) progress(updateStage.text)
  }
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && (changes.updateState || changes.updateNotice)) read()
    if (area === 'session' && changes.updateStage) {
      const text = changes.updateStage.newValue?.text
      if (text) progress(text)
      else if (!busy) {
        progress('')
        read()
      }
    }
  })
  $('upgrade').onclick = () => view(false, true)
  const choose = () => chrome.tabs.create({ url: chrome.runtime.getURL('location.html#update') })
  $('chooseUpdate').onclick = choose
  function progress(text) {
    clearTimeout(stageTimeout)
    if (text && !busy)
      stageTimeout = setTimeout(() => {
        progress('')
        read()
      }, 61000)
    check.disabled = apply.disabled = $('chooseUpdate').disabled = !!text
    $('installProgress').hidden = !text
    if (text) {
      status.textContent = text
      status.dataset.kind = ''
      feedback(status)
    }
  }
  async function run(install) {
    if (busy) return
    busy = true
    progress(install ? '正在准备更新…' : '正在检查 GitHub 稳定版…')
    try {
      const result = await message(install ? 'update-apply' : 'update-check', { version: state?.latest })
      if (result.needsFolder) {
        await choose()
        status.textContent = '请在新标签页确认安装目录'
      } else if (result.updated) status.textContent = '更新完成，正在重新加载…'
      else render(result)
    } catch (e) {
      const { updateState } = await chrome.storage.local.get('updateState')
      render(updateState, e.message)
    } finally {
      busy = false
      progress('')
    }
  }
  check.onclick = () => run(false)
  apply.onclick = () => run(true)
  await read()
}

function bytes(n) {
  const unit = n >= 1073741824 ? 3 : n >= 1048576 ? 2 : n >= 1024 ? 1 : 0
  return (n / 1024 ** unit).toFixed(unit ? 1 : 0) + ' ' + ['B', 'KiB', 'MiB', 'GiB'][unit]
}
function describe({ short, codec, size }) {
  return [short ? short + 'p' : '', codec, size > 0 && Number.isFinite(size) ? '约 ' + bytes(size) : '']
    .filter(Boolean)
    .join('  ')
}
function updateProgress(article, row) {
  const progress = article.querySelector('progress'),
    t = row.transfer
  progress.setAttribute('aria-label', row.label)
  if (t?.total || (!t && row.total > 1)) {
    progress.max = t?.total || row.total
    progress.value = t?.loaded || row.done.length
  } else progress.removeAttribute('value')
  const parts = [row.label]
  if (t) {
    parts.push(bytes(t.loaded) + (t.total ? ' / ' + bytes(t.total) : ''))
    if (t.rate) {
      parts.push(bytes(t.rate) + '/s')
      if (t.total > t.loaded) {
        const seconds = Math.ceil((t.total - t.loaded) / t.rate)
        parts.push('约剩 ' + (seconds < 60 ? seconds + ' 秒' : Math.ceil(seconds / 60) + ' 分钟'))
      }
    }
  }
  article.querySelector('.transfer').textContent = parts.join('  ')
}
const retryable = () => rows.filter((row) => row.state === 'failed' && row.canRetry && row.safeRetry)
function initTools() {
  let revision = 0,
    report = ''
  function open(pane, title) {
    revision++
    for (const child of $('sheet').querySelectorAll('section')) child.hidden = child.id !== pane
    $('sheetTitle').textContent = title
    $('sheet').showModal()
    $('sheet').scrollTop = 0
    return revision
  }
  $('closeSheet').onclick = () => $('sheet').close()
  $('sheet').onclose = () => revision++
  $('videoQuality').onclick = async () => {
    const rev = open('qualityPane', sites[site] + '视频画质')
    $('choices').replaceChildren()
    for (const value of [
      ...(site === 'x' ? [] : ['page']),
      'max',
      '360',
      '480',
      '720',
      '1080',
      '1440',
      '2160',
    ]) {
      const button = el('button', qualityName(value))
      button.dataset.value = value
      button.onclick = () => {
        field('videoQuality', value)
        quality()
        feedback(button)
      }
      $('choices').append(button)
    }
    quality()
    const variants = $('variants')
    variants.hidden = !['bili', 'x'].includes(site)
    if (variants.hidden) return
    variants.textContent = '正在检测当前页…'
    const result = await message('qualities', { site }).catch(() => null)
    if (rev !== revision) return
    const list = [...new Set((result?.variants || []).map(describe))].slice(0, 12)
    variants.textContent = list.length
      ? '页面可用版本，自动选择编码'
      : '打开对应视频并播放，可查看页面提供的版本。'
    for (const item of list) variants.append(el('div', item))
  }
  $('keys').onclick = async () => {
    open('keysPane', '采集快捷键')
    const commands = await chrome.commands.getAll()
    $('bindings').replaceChildren()
    for (const [name, title] of Object.entries({
      video: '收视频',
      image: '收图片或封面',
      frame: '收当前帧',
    })) {
      const row = el('div', '', 'row')
      row.append(el('span', title), el('kbd', commands.find((c) => c.name === name)?.shortcut || '未绑定'))
      $('bindings').append(row)
    }
  }
  $('remap').onclick = () => {
    const protocol = navigator.userAgent.includes('Edg/') ? 'edge' : 'chrome'
    chrome.tabs.create({ url: protocol + '://extensions/shortcuts' }).catch(() => {
      $('remap').textContent = '请打开扩展管理 → 键盘快捷键'
    })
  }
  async function diagnose() {
    const rev = ++revision
    $('report').setAttribute('aria-busy', 'true')
    $('report').textContent = '检测当前页面与保存位置…'
    $('refreshReport').disabled = $('copyReport').disabled = true
    $('copyReport').textContent = '复制报告'
    try {
      const { lines } = await message('diagnose', { site })
      if (rev !== revision) return
      report = lines.map((line) => line.join('  ')).join('\n')
      $('report').replaceChildren()
      for (const [name, value] of lines) {
        const row = el('div', '', 'row')
        row.append(el('span', name), el('strong', value))
        $('report').append(row)
      }
      $('copyReport').disabled = false
    } catch {
      if (revision === rev) $('report').textContent = '后台未响应，请重新加载扩展。'
    } finally {
      if (rev === revision) $('report').setAttribute('aria-busy', 'false')
      $('refreshReport').disabled = false
    }
  }
  $('diagnose').onclick = () => {
    open('diagnosisPane', '采集诊断')
    diagnose()
  }
  $('refreshReport').onclick = diagnose
  $('copyReport').onclick = async () => {
    try {
      await navigator.clipboard.writeText(report)
      $('copyReport').textContent = '已复制 ✓'
      feedback($('copyReport'))
    } catch {
      const field = el('textarea')
      field.readOnly = true
      field.setAttribute('aria-label', '手动复制诊断报告')
      field.value = report
      $('report').replaceChildren(field)
      field.select()
      $('copyReport').textContent = '请手动复制'
    }
  }
  $('retryMany').onclick = () => {
    const ids = retryable().map((r) => r.uid)
    open('retryPane', '重试失败项')
    $('retryInfo').textContent =
      '将按原设置重试 ' + ids.length + ' 项。跳过已完成的素材、写入结果不明及会话已失效的任务。'
    $('retryNow').onclick = async () => {
      $('sheet').close()
      $('retryMany').disabled = true
      try {
        const { failed } = await message('retry-many', { ids })
        if (failed) error(failed + ' 项仍未完成，请检查任务提示。')
      } catch (e) {
        error(e.message)
      } finally {
        $('retryMany').disabled = false
        await loadHistory()
      }
    }
  }
}
