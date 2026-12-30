'use strict'
const $ = (id) => document.getElementById(id)
const sources = {
  dy: [
    'Douyin',
    'https://www.douyin.com/',
    '收当前图',
    '打开图文作品，鼠标移到图片上，点击左上角的「收当前图」。需要全套时选「收整组」。',
    'Open a gallery, hover over an image and click 收当前图 at the top left. Use 收整组 for the entire gallery.',
  ],
  red: [
    'Xiaohongshu',
    'https://www.xiaohongshu.com/explore',
    '收当前图',
    '打开图文笔记，鼠标移到大图上，点击左上角的「收当前图」。也可以用「收整篇」保存整组。',
    'Open a post, hover over the full-size image and click 收当前图. Use 收整篇 to collect the entire gallery.',
  ],
  x: [
    'X',
    'https://x.com/',
    '收视频',
    '打开视频原帖，播放后点左上角的「收视频」。遇到问题可在拾帧的 X 设置里点「检测视频」。',
    'Play a video in the original post and click 收视频 at the top left. To check for a video link, click 检测视频 in the X settings.',
  ],
  bili: [
    'Bilibili',
    'https://www.bilibili.com/',
    '收当前帧',
    '退出全屏，在标题旁点「收当前帧」。选「收视频」保存到设置的位置，选「下载 MP4」通过浏览器下载。',
    'Exit fullscreen and click 收当前帧 beside the title. 收视频 saves to your configured destination. 下载 MP4 uses the browser’s downloads.',
  ],
  pin: [
    'Pinterest',
    'https://www.pinterest.com/',
    '收图片',
    '打开一个 Pin，鼠标移到图片上，点左上角的「收图片」。',
    'Open a Pin, hover over the image and click 收图片 in the upper left.',
  ],
}
let en = false,
  step = 1,
  site = 'dy',
  library = null,
  loading = false,
  selection = '',
  destination = '',
  job = null,
  pending = false
const t = (zh, english) => (en ? english : zh)
const name = (k) => t(Platforms[k], sources[k][0])
function add(tag, id, text) {
  const el = document.createElement(tag)
  el.id = id
  if (text) el.textContent = text
  $('form').append(el)
  return el
}
function select(id, label) {
  const title = add('label', id + 'Label', label)
  title.htmlFor = id
  return add('select', id)
}
const reduce = matchMedia('(prefers-reduced-motion:reduce)')
const motion = () => !reduce.matches && !document.documentElement.dataset.keyboard
document.addEventListener(
  'keydown',
  (e) => {
    document.documentElement.dataset.keyboard = 'yes'
    if (e.key === 'Escape' && !$('checklist').hidden) {
      checklist(false)
      $('meter').focus()
    }
  },
  true,
)
document.addEventListener(
  'pointerdown',
  (e) => {
    delete document.documentElement.dataset.keyboard
    if (!e.target.closest('#progress')) checklist(false)
  },
  true,
)
function checklist(open) {
  $('meter').setAttribute('aria-expanded', String(open))
  $('checklist').hidden = !open
}
$('meter').onclick = () => checklist($('checklist').hidden)
$('meter').onblur = () => checklist(false)
function shine() {
  const art = $('art')
  art.classList.remove('flash')
  void art.offsetWidth
  art.classList.add('flash')
}
function animateStep() {
  if (!motion()) return
  const easing = 'cubic-bezier(.19,1,.28,1)'
  for (const [i, id] of ['heading', 'intro', 'form', 'actions', 'tip'].entries()) {
    const node = $(id)
    node.getAnimations().forEach((a) => a.cancel())
    node.animate(
      [
        { opacity: 0, transform: 'translateY(9px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 350, delay: i * 34, easing, fill: 'backwards' },
    )
  }
  if (step === 1 && !document.body.dataset.step)
    for (const [i, card] of document.querySelectorAll('.print').entries()) {
      card.animate(
        [
          { opacity: 0, transform: 'translateY(18px) scale(.8)' },
          { opacity: 1, transform: getComputedStyle(card).transform },
        ],
        { duration: 510, delay: i * 45, fill: 'backwards', easing },
      )
    }
  shine()
}
function show(focus = true) {
  document.documentElement.lang = en ? 'en' : 'zh-CN'
  document.title = t('拾帧 · 新手引导', 'Shizhen · Getting started')
  $('language').textContent = t('English', '中文')
  $('skip').textContent = step > 2 ? t('完成引导', 'Finish') : t('跳过引导', 'Skip')
  $('back').textContent = t('上一步', 'Back')
  $('back').hidden = step === 1 || !!job
  $('next').disabled = false
  $('next').textContent = t('选择保存位置', 'Choose destination')
  $('form').replaceChildren()
  $('notice').textContent = ''
  const labels = en ? ['Source', 'Destination', 'Capture'] : ['选择平台', '保存位置', '首次采集']
  const current = job ? 3 : step - 1
  $('meter').querySelector('span').textContent = job ? t('已完成', 'Complete') : labels[current]
  $('meter').querySelector('b').textContent = step + ' / 3'
  $('checklist').replaceChildren()
  document.querySelectorAll('#meter i').forEach((bar, i) => {
    bar.classList.toggle('past', i < step)
    bar.classList.toggle('current', i === current)
    const row = document.createElement('div'),
      check = document.createElement('strong')
    if (i === current) row.setAttribute('aria-current', 'step')
    if (i < current) check.className = 'tick'
    check.textContent = i < current ? '✓' : i + 1
    row.append(check, labels[i])
    $('checklist').append(row)
  })
  const scene = step + (job ? '-done' : '')
  if (document.body.dataset.scene !== scene) {
    document.body.dataset.scene = scene
    animateStep()
  }
  document.body.dataset.step = step
  document.body.dataset.site = site
  document.body.toggleAttribute('data-done', !!job)
  $('emblem').setAttribute('d', job ? 'M6 16l7 7 14-15' : 'M6 12V6h6m8 0h6v6m0 8v6h-6m-8 0H6v-6')
  $('sample').hidden = step !== 3 || !!job
  $('sample').textContent =
    (site === 'bili' ? t('视频标题  ·  ', 'Video title  ·  ') : '↓ ') + sources[site][2]
  if (step === 1) {
    $('heading').textContent = t('从哪里开始采集？', 'Where do you find inspiration?')
    $('intro').textContent = t(
      '先选一个常用平台。每个平台都能单独设置保存位置。',
      'Pick a site to start. Each can have its own destination.',
    )
    const choices = add('div', 'source')
    choices.setAttribute('role', 'radiogroup')
    choices.setAttribute('aria-labelledby', 'heading')
    for (const key of Object.keys(sources)) {
      const label = document.createElement('label'),
        input = document.createElement('input')
      input.type = 'radio'
      input.name = 'platform'
      input.value = key
      input.checked = key === site
      const logo = $('logos')
        .content.querySelector('[data-key="' + key + '"]')
        .cloneNode(true)
      logo.setAttribute('aria-hidden', 'true')
      label.append(input, logo, name(key))
      choices.append(label)
      input.onchange = () => {
        site = key
        document.body.dataset.site = site
        if (motion()) {
          const offset = (Object.keys(sources).indexOf(site) - 2) * 8
          $('sun')
            .getAnimations()
            .forEach((a) => a.cancel())
          $('sun').animate(
            [
              { transform: 'translateY(0)' },
              { transform: 'translate(' + offset + 'px,-16px)' },
              { transform: 'translateY(0)' },
            ],
            { duration: 560, easing: 'cubic-bezier(.19,1,.28,1)' },
          )
          shine()
        }
      }
    }
    $('tip').textContent = t(
      '在浏览器的扩展菜单中固定拾帧，随时可以打开设置。',
      'Pin Shizhen in the extensions menu for quick access.',
    )
  } else if (step === 2) {
    $('heading').textContent = t('素材存到哪里？', 'Where should it go?')
    $('intro').textContent = t(
      '为' + name(site) + '选择保存位置。可以使用 Eagle 素材库，也可以直接存到电脑。',
      'Choose an Eagle library folder or a folder on this computer for ' + name(site) + '.',
    )
    const input = select('target', t('保存位置', 'Destination'))
    const local = t('选择本地文件夹…', 'Choose a local folder…')
    if (loading) input.add(new Option(t('正在检测 Eagle…', 'Checking Eagle…'), '@wait'))
    if (library) {
      input.add(new Option('Eagle · ' + t('未分类', 'Unfiled'), ''))
      for (const f of library.list) input.add(new Option('Eagle · ' + f.name, f.id))
    }
    if (config.localId) input.add(new Option(t('本地 · ', 'Local · ') + config.localName, config.localId))
    input.add(new Option(local, '@local'))
    if (![...input.options].some((o) => o.value === selection)) {
      if (loading) selection = '@wait'
      else if (!selection && !library) selection = '@local'
      else
        input.add(
          new Option(
            t('原位置不可用，请重新选择', 'Previous folder unavailable. Select another. '),
            '@missing',
          ),
        )
      if (!loading && selection !== '@local') selection = '@missing'
    }
    input.value = selection
    add(
      'small',
      'connection',
      loading
        ? t('正在检测 Eagle…', 'Checking Eagle…')
        : library
          ? 'Eagle · ' + library.name
          : t('Eagle 未连接，仍可保存到本地。', 'Eagle is offline. You can still save locally.'),
    )
    $('connection').className = loading ? 'busy' : library ? 'ready' : ''
    if (!library && !loading)
      add('button', 'retry', t('重新检测 Eagle', 'Check Eagle again')).onclick = detect
    input.onchange = () => {
      selection = input.value
      $('notice').textContent = ''
      $('next').disabled = selection === '@missing' || selection === '@wait'
      $('next').textContent =
        selection === '@local'
          ? t('选择并保存位置', 'Choose and save folder')
          : t('保存并继续', 'Save and continue')
      $('tip').textContent =
        selection === '@local' || LocalFiles.is(selection)
          ? t(
              '请选择素材目录。仅保存媒体文件，重名会自动编号。',
              'Choose a media folder. Files with duplicate names get numbered suffixes.',
            )
          : t('标签和备注随素材一起发送给 Eagle。', 'Tags and notes are sent to Eagle with your media.')
    }
    input.onchange()
  } else {
    $('heading').textContent = job ? t('采集完成', 'Capture complete') : t('试试第一次采集', 'Try a capture')
    $('intro').textContent = job
      ? t(
          '打开拾帧的「任务中心」，可以核对来源网页和保存位置。',
          'Open 任务中心 in Shizhen to check the source and destination.',
        )
      : t(sources[site][3], sources[site][4])
    const summary = add('div', 'summary')
    const title = document.createElement('b')
    title.textContent = job
      ? LocalFiles.is(job.folder)
        ? t('已保存到本地', 'Saved locally')
        : t('已发送给 Eagle', 'Sent to Eagle')
      : t('保存位置', 'Destination')
    summary.append(title, job ? job.destination : destination)
    $('next').textContent = job ? t('完成', 'Done') : t('打开 ', 'Open ') + name(site)
    $('tip').textContent = job
      ? t(
          '在插件底部查看快捷键或运行采集诊断。视频画质和图片画质可分别设置。',
          'Find shortcuts and diagnostics at the bottom of the popup. Set video and image quality separately.',
        )
      : t(
          '已经打开作品了？刷新作品页后再试。采集时可保留本页查看结果。',
          'Already on a post? Reload it first. Keep this tab open to see the result.',
        )
  }
  if (focus) $('heading').focus()
}
let config,
  request = 0
async function detect() {
  const id = ++request
  loading = true
  library = null
  show(false)
  try {
    const r = await chrome.runtime.sendMessage({ type: 'check', refresh: false })
    if (id !== request || step !== 2) return
    if (r.ok) library = r
  } catch {
  } finally {
    if (id === request && step === 2) {
      loading = false
      if (!pending) {
        if (selection === '@wait') selection = config.folder
        show(false)
      }
    }
  }
}
function lock(busy) {
  pending = busy
  for (const el of document.querySelectorAll('button,select')) el.disabled = busy
}
async function advance() {
  if (pending) return
  if (step === 3) {
    if (job) window.close()
    else await chrome.tabs.create({ url: sources[site][1] })
    return
  }
  if (step === 1) {
    lock(true)
    try {
      config = (await settings())[site]
    } finally {
      lock(false)
    }
    step = 2
    selection = config.folder
    detect()
    $('heading').focus()
    return
  }
  lock(true)
  try {
    if (selection === '@local') {
      const folder = await LocalFiles.choose(site)
      destination = t('本地 · ', 'Local · ') + folder
    } else {
      const now = (await settings())[site]
      if (LocalFiles.is(selection)) {
        const dir = await LocalFiles.directory(selection)
        destination = t('本地 · ', 'Local · ') + dir.name
      } else {
        const lib = await chrome.runtime.sendMessage({ type: 'check' })
        if (!lib.ok || lib.key !== library?.key || (selection && !lib.list.some((f) => f.id === selection)))
          throw Error(
            t('素材库已变化，请返回上一步重新选择。', 'The library changed. Go back and choose again.'),
          )
        destination =
          lib.name + ' / ' + (lib.list.find((f) => f.id === selection)?.name || t('未分类', 'Unfiled'))
      }
      if (now.folder !== selection) await chrome.storage.local.set({ [site]: { ...now, folder: selection } })
    }
    await chrome.storage.local.set({ lastPlatform: site })
    config = (await settings())[site]
    step = 3
    show()
  } catch (e) {
    if (!loading && library && !$('target').querySelector('option[value=""]')) {
      selection = config.folder
      show(false)
    }
    $('notice').textContent =
      e.name === 'AbortError'
        ? t('已取消，保存位置未变。', 'Canceled. Your folder is unchanged.')
        : e instanceof DOMException
          ? t('请重新选择并授权素材目录。', 'Please choose a folder and allow access.')
          : e.message
  } finally {
    lock(false)
  }
}
$('language').onclick = () => {
  en = !en
  show(false)
}
$('back').onclick = () => {
  request++
  step--
  if (step === 2) {
    selection = config.folder
    detect()
    $('heading').focus()
  } else show()
}
$('skip').onclick = () => window.close()
$('next').onclick = () => advance().catch((e) => ($('notice').textContent = e.message))
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || step !== 3 || job) return
  for (const [key, change] of Object.entries(changes)) {
    const row = change.newValue
    if (!key.startsWith('job:') || row?.platform !== site || row.folder !== config.folder) continue
    if (row.mode === 'download') continue
    if (row.state === 'ok' && row.done.length > row.skipped) {
      job = row
      show(false)
      break
    }
    if (row.state === 'failed')
      $('notice').textContent = t(
        '采集未完成，请在任务中心查看原因。',
        'Capture failed. See 任务中心 for details.',
      )
  }
})
settings().then((o) => {
  const requested = location.hash.slice(1)
  site = Object.hasOwn(sources, requested)
    ? requested
    : Object.hasOwn(sources, o.lastPlatform)
      ? o.lastPlatform
      : 'dy'
  show(false)
})
