'use strict'
const $ = (id) => document.getElementById(id)
const sources = {
  dy: [
    'Douyin',
    'https://www.douyin.com/',
    '收视频',
    '播放视频，点「收当前帧」比较前后画面，选好后点「收藏这一帧」。也可点「收视频」保存整条。',
    'Play a Douyin video and click 收视频 at the top left. On a gallery, collect one image or the whole set.',
  ],
  red: [
    'Xiaohongshu',
    'https://www.xiaohongshu.com/explore',
    '收当前图',
    '打开图文笔记，鼠标移到大图上，点击左上角的「收当前图」。视频笔记可点「收当前帧」挑选画面。',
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
  () => {
    document.documentElement.dataset.keyboard = 'yes'
  },
  true,
)
document.addEventListener(
  'pointerdown',
  () => {
    delete document.documentElement.dataset.keyboard
  },
  true,
)

function updateProgress() {
  const steps = t(
    ['选择平台', '练习采集', '保存位置', '实际采集'],
    ['Choose a site', 'Practice', 'Destination', 'First capture'],
  )
  const progress = $('progress')
  progress.setAttribute('aria-label', t('教程进度', 'Tutorial progress'))
  const state = `${step}:${en}:${!!job}`
  if (progress.dataset.state === state) return
  progress.dataset.state = state
  progress.innerHTML = steps
    .map((label, index) => {
      const current = index === step
      const past = index < step
      const complete = past || (current && job)
      const title = `<b aria-hidden="true">${complete ? glyph('tick') : index + 1}</b>${label}`
      const item = past
        ? `<button class="stepLabel" data-go="${index}">${title}</button>`
        : `<span class="stepLabel">${title}</span>`
      return `<li${current ? ' aria-current="step"' : ''}${complete ? ' class="done"' : ''}>${item}</li>`
    })
    .join('')
  document.querySelector('.track i').style.transform = 'scaleX(' + (step + 1) / 4 + ')'
}
$('progress').onclick = (event) => {
  const btn = event.target.closest('button[data-go]')
  if (btn) goBack(Number(btn.dataset.go))
}
// The exercise has no access to the library or the download queue.
const glyph = (id) => `<svg aria-hidden="true"><use href="#i-${id}"/></svg>`
const logo = (key) => `<i class="logo ${key}" aria-hidden="true"></i>`
const photos = ['wood', 'chair', 'home']
const captions = {
  video: '收视频',
  cover: '收封面',
  frame: '收当前帧',
  download: '下载 MP4',
  image: '收图片',
  one: '收当前图',
  all: '收整篇',
}
let playing = false,
  timer,
  seen = false,
  slide = 0,
  elapsed = 0,
  full = false,
  result = null
const query = (selector) => $('scene').querySelector(selector)
const timecode = () => '00:' + String(elapsed).padStart(2, '0')
const avatar = (photo = 'wood') => `<i class="avatar photo ${photo}"></i>`
const links = (items) =>
  `<span class="links">${items.map((label) => `<span>${label}</span>`).join('')}</span>`
const search = (label) => `<span class="search">${label}${glyph('search')}</span>`
const head = (brand, label, items) =>
  `<div class="sitehead" aria-hidden="true"><span class="wordmark">${brand}</span>${search(label)}${links(items)}${avatar()}</div>`
const stats = (items, cls = 'stats') =>
  `<div class="${cls}" aria-hidden="true">${Object.entries(items)
    .map(([icon, value]) => `<span>${glyph(icon)}${value}</span>`)
    .join('')}</div>`
const controls = (...modes) =>
  `<div class="controls">${modes.map((mode, i) => `<button class="collect" data-take="${mode}">${i === 0 ? glyph('save') : ''}${captions[mode]}${mode === 'all' ? ' (3)' : ''}</button>`).join('')}</div>`
function player(photo) {
  const dy = site === 'dy',
    bili = site === 'bili'
  return `<div class="player ${photo}"><div class="film"></div>
 ${dy ? '<div class="filmTitle" aria-hidden="true">MIST<small>A SHORT FILM</small></div>' : ''}
 <button class="play" data-play></button>
 ${bili ? '' : dy ? controls('video', 'frame') : controls('video')}
 ${
   dy
     ? `<div class="rail" aria-hidden="true">${avatar('ridge')}<span>${glyph('like')}1.8万</span><span>${glyph('talk')}392</span><span>${glyph('star')}2956</span><span>${glyph('share')}418</span></div>
 <div class="byline"><b>@林屿的旅行手记</b>雾散之前，山里只听得见风声。 #山野 #风光摄影</div>`
     : ''
 }
 <div class="videoTools"><input type="range" min="0" max="30" value="${elapsed}" aria-label="${t('播放进度', 'Playback position')}"><button data-play></button>
 <time></time><span class="sound" aria-hidden="true">${glyph('volume')}</span>
 ${bili ? `<button id="full">${glyph('focus')}</button>` : ''}</div></div>`
}
function sceneMarkup() {
  switch (site) {
    case 'dy':
      return (
        head(logo('dy') + '抖音', '搜索你感兴趣的内容', ['客户端', '消息', '投稿']) +
        `<div class="stream"><div class="side" aria-hidden="true">${Object.entries({
          play: '推荐',
          focus: '精选',
          like: '关注',
          star: '朋友',
          talk: '直播',
          bookmark: '收藏',
        })
          .map(([k, v]) => `<span>${glyph(k)}${v}</span>`)
          .join('')}</div>${player('mist')}</div>`
      )
    case 'red':
      return (
        head('小红书', '搜索小红书', ['创作中心', '业务合作']) +
        `<div class="gallery"><div class="slide ${photos[slide]}"><div class="photo"></div>${controls('one', 'all')}
 <span class="counter"></span><button data-dir="-1" aria-label="${t('上一张', 'Previous image')}">${glyph('prev')}</button>
 <button data-dir="1" aria-label="${t('下一张', 'Next image')}">${glyph('next')}</button><div class="dots"><i></i><i></i><i></i></div></div>
 <div class="detail"><div class="postTop">${avatar('home')} 岛上居室 <span class="follow">关注</span></div>
 <h2>把客厅留给下午四点的光</h2><p>搬进来半年，终于把沙发挪到了窗边。现在最喜欢坐在这里，看阳光慢慢爬过木地板。</p>
 <p class="hash">#家居灵感 &nbsp; #原木家具 &nbsp; #客厅布置</p>
 <div class="stamp">编辑于 10-12 &nbsp; 上海</div><div class="comment">共 86 条评论<strong>栗子</strong>想问一下单人椅的尺寸！</div>
 ${stats({ like: '2,435', star: '1,862', talk: '86', share: '' })}</div></div>`
      )
    case 'x':
      return `<div class="side" aria-hidden="true">${logo('x')}${['search', 'talk', 'bookmark', 'star', 'like'].map(glyph).join('')}${avatar()}</div>
 <div class="post"><strong class="postTitle">${glyph('prev')} Post</strong>
 <div class="postTop">${avatar('drive')}<div><strong>Motion Archive</strong><small>@motionarchive</small></div></div>
 <p>A little orange on a quiet street.</p>${player('drive')}<time>4:38 PM &nbsp; Oct 18 &nbsp; <b>148.2K</b> Views</time>
 ${stats({ talk: '72', reset: '310', like: '2.1K', bookmark: '181', share: '' })}</div>
 <div class="trends" aria-hidden="true">${search('Search')}<h2>What’s happening</h2><div>Trending<strong>Photography</strong>14.5K posts</div><div>Design<strong>Industrial Design</strong>9,461 posts</div><div>Trending<strong>Film</strong>8,120 posts</div></div>`
    case 'bili':
      return (
        head(logo('bili') + 'bilibili', '搜索你感兴趣的视频', [
          '首页',
          '番剧',
          '直播',
          '消息',
          '动态',
          '投稿',
        ]) +
        `<div class="bContent"><div class="bTitle"><h2>翻过山脊，看第一缕晨光</h2>${controls('video', 'download', 'cover', 'frame')}</div>
 <div class="stamp">12.6 万播放 &nbsp; 426 弹幕 &nbsp; 10-18 17:20</div>
 ${player('ridge')}${stats({ like: '1.2 万', star: '收藏 6539', share: '分享', talk: '评论 362' }, 'metaLine')}
 <div class="postTop">${avatar('mist')}<strong>林屿的旅行手记</strong><span class="follow">+ 关注</span></div></div>`
      )
    case 'pin':
      return (
        head(logo('pin') + 'Pinterest', 'Search', ['Home', 'Create']) +
        `<div class="gallery"><div class="slide chair"><div class="photo"></div>
 <button id="pinImage" aria-label="${t('显示采集按钮', 'Show capture button')}"></button>${controls('image')}</div>
 <div class="detail"><div class="stats">${glyph('like')} 287 ${glyph('share')}<button class="follow" id="pinSave">保存</button></div>
 <h2>A quiet corner in natural light</h2><p>Warm wood, soft light and a single chair.</p><div class="postTop">${avatar('wood')}Studio Notes</div>
 <div class="comment">12 comments<strong>Mila</strong>Love the light here.</div></div></div>`
      )
  }
}
function updateTime() {
  const tools = query('.videoTools')
  if (!tools) return
  tools.querySelector('time').textContent = timecode() + ' / 00:30'
  tools.querySelector('input').value = elapsed
  tools.querySelector('input').style.setProperty('--played', (elapsed / 30) * 100 + '%')
  query('.film').style.transform = motion() ? `scale(${1 + elapsed / 220})` : ''
}
function syncPlayer() {
  const player = query('.player')
  if (!player) return
  player.classList.toggle('playing', playing)
  for (const btn of player.querySelectorAll('[data-play]')) {
    btn.innerHTML = glyph(playing ? 'pause' : 'play')
    btn.setAttribute('aria-label', playing ? t('暂停', 'Pause') : t('播放', 'Play'))
  }
  if ($('full')) {
    query('.mock').classList.toggle('full', full)
    $('full').setAttribute('aria-label', full ? t('退出全屏', 'Exit fullscreen') : t('全屏', 'Fullscreen'))
    $('full').setAttribute('aria-pressed', String(full))
  }
  updateTime()
}
function play(active) {
  clearInterval(timer)
  playing = active
  if (playing) {
    seen = true
    if (elapsed === 30) elapsed = 0
    timer = setInterval(() => {
      elapsed++
      updateTime()
      if (elapsed >= 30) play(false)
    }, 1000)
  }
  syncPlayer()
}
function updateSlide() {
  query('.slide').className = 'slide ' + photos[slide]
  if (slide && !coversLoaded.has(photos[slide])) rememberPhoto(photos[slide], query('.slide .photo'))
  query('.counter').textContent = slide + 1 + ' / 3'
  query('.dots')
    .querySelectorAll('i')
    .forEach((el, i) => el.classList.toggle('current', i === slide))
}
function reset() {
  clearInterval(timer)
  seen = full = playing = false
  slide = elapsed = 0
  result = null
}
function renderScene() {
  $('pageName').textContent = new URL(sources[site][1]).host
  $('scene').innerHTML = `<div class="mock ${site}Page">${sceneMarkup()}</div>`
  if (site === 'red') updateSlide()
  if (site === 'pin') {
    if (seen) query('.slide').classList.add('shown')
    $('pinImage').onpointerenter = reveal
    $('pinImage').onfocus = reveal
    $('pinImage').onclick = reveal
  }
  syncPlayer()
}
function reveal() {
  if (seen || step !== 1) return
  seen = true
  query('.slide').classList.add('shown')
  refresh()
}
// Demonstrate a camera pan with the bundled poster. No browser or library writes.
async function practiceFrame() {
  const wasPlaying = playing
  play(false)
  const photo = coversLoaded.get(site)
  const start = Math.max(1, Math.min(29, elapsed))
  const canvas = document.createElement('canvas')
  canvas.width = 640
  canvas.height = 400
  const ctx = canvas.getContext('2d')
  let picker
  try {
    await photo.decode()
    const size = Math.min(photo.naturalWidth / 640, photo.naturalHeight / 400) * 0.76
    picker = framePicker(start, true, en)
    for (const i of [0, -3, -2, -1, 1, 2, 3]) {
      ctx.drawImage(
        photo,
        ((photo.naturalWidth - 640 * size) * (i + 3)) / 6,
        (photo.naturalHeight - 400 * size) / 2,
        640 * size,
        400 * size,
        0,
        0,
        640,
        400,
      )
      picker.add(i * 100, canvas.toDataURL('image/jpeg', 0.92))
    }
    const choice = await picker.ready()
    if (!choice) return play(wasPlaying)
    take('frame', choice)
  } catch {
    picker?.host.remove()
    play(wasPlaying)
    $('notice').textContent = t('练习图片加载失败，请重新打开教程。', 'Reopen the guide to load the sample.')
  }
}
function take(mode, choice) {
  if (mode === 'frame' && !choice && ['dy', 'red'].includes(site)) return practiceFrame()
  if (!Object.hasOwn(captions, mode)) return
  if (site === 'x' && !seen) {
    $('notice').textContent = t(
      '先播放原帖视频，让浏览器加载视频地址。',
      'Play the original video first to load its URL.',
    )
    return
  }
  const from = query('[data-take="' + mode + '"]')?.getBoundingClientRect()
  play(false)
  result = {
    mode,
    photo: { dy: 'mist', x: 'drive', bili: 'ridge', red: photos[slide], pin: 'chair' }[site],
    slide,
    time: choice ? (choice.at / 1000).toFixed(3) + ' s' : timecode(),
    preview: choice?.frame,
  }
  refresh()
  animateResult(from)
}
function toggleFull() {
  full = !full
  query('.mock').scrollTop = 0
  syncPlayer()
  refresh()
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && full && step === 1) toggleFull()
  if (site === 'red' && e.target.closest('.slide') && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault()
    query(e.key === 'ArrowLeft' ? '[data-dir="-1"]' : '[data-dir="1"]').click()
  }
})
$('scene').onclick = (e) => {
  const btn = e.target.closest('button')
  if (!btn || pending || step !== 1) return
  if (btn.hasAttribute('data-play')) {
    const started = seen
    play(!playing)
    if (!started) refresh()
  } else if (btn.dataset.take) take(btn.dataset.take)
  else if (btn.dataset.dir) {
    slide = (slide + Number(btn.dataset.dir) + photos.length) % photos.length
    seen = true
    result = null
    updateSlide()
    if (motion()) query('.slide .photo').animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 260 })
    refresh()
  } else if (btn.id === 'full') toggleFull()
  else if (btn.id === 'pinSave') {
    reveal()
    $('notice').textContent = t(
      '「保存」会存入 Pinterest 画板。要用拾帧，请点图片上的「收图片」。',
      'Save adds to a Pinterest board. Click 收图片 on the image to use Shizhen.',
    )
  }
}
$('scene').oninput = (e) => {
  if (e.target.type !== 'range') return
  elapsed = Number(e.target.value)
  if (playing && elapsed === 30) play(false)
  updateTime()
  if (site === 'bili' && !seen) {
    seen = true
    refresh()
  }
}
const covers = { dy: 'mist', red: 'wood', x: 'drive', bili: 'ridge', pin: 'chair' }
function topics() {
  return {
    dy: t('从视频里选一帧', 'Choose a video frame'),
    red: t('单张图片与整篇笔记', 'Browse a gallery'),
    x: t('采集原帖视频', 'Save a post’s video'),
    bili: t('截取视频画面', 'Capture a frame'),
    pin: t('保存原图', 'Save a full-size image'),
  }
}
// A poster and its player show different crops of the same photograph.
// Move the full image and its aperture together so landscape shots never stretch.
const coversLoaded = new Map()
let journey
function rememberPhoto(key, poster) {
  const img = new Image()
  img.alt = ''
  img.src = getComputedStyle(poster).backgroundImage.slice(5, -2)
  coversLoaded.set(key, img)
}
function crop(element, image) {
  const { left, top, width, height } = element.getBoundingClientRect()
  const style = getComputedStyle(element)
  const fit = style.backgroundSize === 'contain' ? Math.min : Math.max
  const scale = fit(width / image.naturalWidth, height / image.naturalHeight)
  const x = left + ((width - image.naturalWidth * scale) * parseFloat(style.backgroundPositionX)) / 100
  const y = top + ((height - image.naturalHeight * scale) * parseFloat(style.backgroundPositionY)) / 100
  return { x, y, scale }
}
function aperture(rect, radius) {
  return `inset(${rect.top}px ${innerWidth - rect.right}px ${innerHeight - rect.bottom}px ${rect.left}px round ${radius}px)`
}
function stopJourney() {
  if (!journey) return
  const { layer, effects, restore } = journey
  journey = null
  restore?.()
  layer.remove()
  for (const effect of effects) effect.cancel()
}
function selectPlatform(key, card) {
  stopJourney()
  const entering = step === 0 && canTravel(key)
  site = key
  if (!entering) return crossfade(startPractice)
  travel(card, false)
}
function canTravel(key) {
  return motion() && coversLoaded.get(key)?.naturalWidth && !document.hidden
}
function returnToPlatforms() {
  stopJourney()
  const card = $('source').querySelector(':checked')?.parentElement
  if (!card || !canTravel(site)) return chooser()
  travel(card, true)
}

function cardView(card, image) {
  return {
    photo: crop(card.querySelector('.poster'), image),
    mask: aperture(card.getBoundingClientRect(), parseFloat(getComputedStyle(card).borderRadius)),
  }
}
function mediaView(target, image) {
  const photo = crop(target, image)
  const bounds = target.getBoundingClientRect()
  const viewport = target.parentElement.getBoundingClientRect()
  // Crop a zoomed video to the player, and never include a gallery's letterbox.
  const rect = {
    top: Math.max(bounds.top, viewport.top, photo.y),
    left: Math.max(bounds.left, viewport.left, photo.x),
    right: Math.min(bounds.right, viewport.right, photo.x + image.naturalWidth * photo.scale),
    bottom: Math.min(bounds.bottom, viewport.bottom, photo.y + image.naturalHeight * photo.scale),
  }
  return { photo, mask: aperture(rect, parseFloat(getComputedStyle(target.parentElement).borderRadius) || 0) }
}
function travel(card, back) {
  const layer = document.createElement('div')
  layer.className = 'outgoing'
  layer.setAttribute('aria-hidden', 'true')
  layer.inert = true
  const effects = []
  journey = { layer, effects }
  const root = getComputedStyle(document.documentElement)
  const ease = root.getPropertyValue('--ease-out')
  const glide = root.getPropertyValue('--ease-drawer')
  const move = root.getPropertyValue('--ease-in-out')
  const animate = (el, frames, duration, delay = 0, easing = ease) => {
    const a = el.animate(frames, { id: 'shizhen-passage', duration, delay, easing, fill: 'both' })
    effects.push(a)
    return a
  }
  const header = [...document.querySelectorAll('.brand,#progress,.tools,.track')].map((el) => [
    el,
    el.getBoundingClientRect(),
  ])
  const media = () => (step === 1 ? query('.film,.slide .photo') : $('print').querySelector('.photo'))
  const mark = () => (step > 1 ? $('identity').querySelector('.logo') : card.querySelector('.logo'))
  const oldLogo = mark().getBoundingClientRect()
  const img = coversLoaded.get(site)
  const from = back ? mediaView(media(), img) : cardView(card, img)
  const selectedIndex = [...$('source').children].indexOf(card)
  // If the reader flipped through a gallery, carry the visible slide back and
  // dissolve it into the original cover inside the very same moving mask.
  const slidePhoto = back && site === 'red' && coversLoaded.get(step === 1 ? photos[slide] : result?.photo)
  const alternate = slidePhoto?.naturalWidth && slidePhoto !== img ? slidePhoto : null
  const previous = alternate && mediaView(media(), alternate)
  if (back) {
    presentCards(card, selectedIndex, layer, animate, glide)
  } else {
    dismissCards(card, selectedIndex, layer, animate)
    document.body.append(layer)
    startPractice()
  }
  const to = back ? cardView(card, img) : mediaView(media(), img)
  const logoRect = mark().getBoundingClientRect()
  const lens = document.createElement('div')
  lens.className = 'lens'
  lens.append(img)
  layer.append(lens)
  const emblem = card.querySelector('.logo').cloneNode()
  emblem.classList.add('emblem')
  layer.append(emblem)
  for (const [el, before] of header) {
    const after = el.getBoundingClientRect()
    animate(
      el,
      [{ translate: `${before.left - after.left}px ${before.top - after.top}px` }, { translate: '0 0' }],
      430,
      0,
      glide,
    )
  }
  const asTransform = ({ x, y, scale }) => `translate3d(${x}px,${y}px,0) scale(${scale})`
  // The aperture and its contents share one easing curve in both directions.
  const duration = back ? 640 : 740
  const fly = (el, frames) => animate(el, frames, duration, 60, glide)
  const camera = fly(lens, [{ clipPath: (previous || from).mask }, { clipPath: to.mask }])
  fly(img, [{ transform: asTransform(from.photo) }, { transform: asTransform(to.photo) }])
  if (alternate) {
    lens.append(alternate)
    fly(alternate, [
      { transform: asTransform(previous.photo) },
      { transform: asTransform(crop(card.querySelector('.poster'), alternate)) },
    ])
    animate(alternate, [{ opacity: 1 }, { opacity: 0 }], 240, 150)
  }
  if (back) animate(lens, [{ opacity: 0 }, { opacity: 1 }], 95)
  animate(img, [{ opacity: 1 }, { opacity: 0 }], 160, back ? 510 : 555)
  const markTransform = (r) => asTransform({ x: r.left, y: r.top, scale: r.width / oldLogo.width })
  Object.assign(emblem.style, { width: oldLogo.width + 'px', height: oldLogo.height + 'px' })
  animate(
    emblem,
    [{ transform: markTransform(oldLogo) }, { transform: markTransform(logoRect) }],
    back ? 540 : 640,
    0,
    move,
  )
  animate(emblem, [{ opacity: 1 }, { opacity: 0 }], 110, back ? 540 : 635)
  animate(card.querySelector('.logo'), [{ opacity: 0 }, { opacity: 1 }], 90, back ? 520 : 610)
  const finish = () => {
    if (journey?.layer === layer) stopJourney()
  }
  if (back) {
    camera.onfinish = finish
    return
  }
  const fadeIn = (el, delay, offset = 0) =>
    animate(
      el,
      [
        { opacity: 0, transform: `translateY(${offset}px)` },
        { opacity: 1, transform: 'none' },
      ],
      280,
      delay,
    )
  // Let the last pixels of the shared image land before drawing controls on top.
  animate(document.querySelector('.stage'), [{ opacity: 0 }, { opacity: 1 }], 315, 255)
  for (const el of $('scene').querySelectorAll(
    '.byline,.videoTools,.rail,.play,.controls,.filmTitle,.counter,.dots,[data-dir]',
  )) {
    animate(el, [{ opacity: 0 }, {}], 205, el.matches('.controls,.play') ? 675 : 610)
  }
  fadeIn($('switcher'), 360, -6)
  fadeIn($('panel'), 445, 8)
  fadeIn($('origin'), 485)
  const last = fadeIn($('cue'), 710, 5)
  last.onfinish = finish
}
function presentCards(card, selectedIndex, layer, animate, glide) {
  const frame = step === 1 ? document.querySelector('.stage') : $('print')
  const box = frame.getBoundingClientRect()
  const anchor = frame.previousElementSibling
  const shell = document.createElement('div')
  shell.className = 'departing'
  Object.assign(shell.style, {
    left: box.left + 'px',
    top: box.top + 'px',
    width: box.width + 'px',
    height: box.height + 'px',
  })
  if (step === 1) {
    for (const logo of $('source').querySelectorAll('.logo')) {
      if (card.contains(logo)) continue
      const rect = logo.getBoundingClientRect()
      const copy = logo.cloneNode()
      copy.classList.add('emblem')
      Object.assign(copy.style, {
        left: rect.left + 'px',
        top: rect.top + 'px',
        width: rect.width + 'px',
        height: rect.height + 'px',
      })
      layer.append(copy)
      animate(
        copy,
        [
          { opacity: 1, scale: 1 },
          { opacity: 0, scale: 0.78 },
        ],
        165,
      )
    }
  }
  layer.append(shell)
  document.body.append(layer)
  shell.append(frame)
  journey.restore = () => {
    anchor.after(frame)
    $('scene').replaceChildren()
  }
  // Keep the real scene alive for the first frames, even if playback was zoomed.
  animate(shell, [{ opacity: 1 }, { opacity: 0 }], 245, 50)
  chooser()
  for (const [index, el] of [...$('source').children].entries()) {
    const delta = index - selectedIndex
    if (delta === 0) continue
    animate(
      el,
      [
        { opacity: 0, transform: `translateX(${Math.sign(delta) * 11}%) scale(.93)` },
        { opacity: 1, transform: 'none' },
      ],
      355,
      185 + Math.abs(delta) * 43,
      glide,
    )
  }
  for (const el of [$('welcome'), $('privacy')]) {
    animate(
      el,
      [
        { opacity: 0, transform: 'translateY(-9px)' },
        { opacity: 1, transform: 'none' },
      ],
      310,
      205,
    )
  }
  animate(card, [{ opacity: 0 }, { opacity: 1 }], 160, 490)
}
function dismissCards(card, selectedIndex, layer, animate) {
  const cards = [...$('source').children]
  // Pin the old layout to its measured position, including any unfinished hover.
  for (const [index, el] of cards.entries()) {
    const rect = el.getBoundingClientRect()
    const copy = el.cloneNode(true)
    copy.querySelector('input').remove()
    Object.assign(copy.style, {
      left: rect.left + 'px',
      top: rect.top + 'px',
      width: rect.width + 'px',
      height: rect.height + 'px',
      position: 'absolute',
    })
    copy.querySelector('.poster').style.scale = getComputedStyle(el.querySelector('.poster')).scale
    layer.append(copy)
    copy.querySelector('.cardText').style.translate = getComputedStyle(
      el.querySelector('.cardText'),
    ).translate
    const active = card === el
    const delta = index - selectedIndex
    if (active) {
      copy.className = 'chosen'
      copy.querySelector('.logo').style.visibility = 'hidden'
      copy.querySelector('.poster').style.background = 'none'
    }
    animate(
      copy,
      [
        { opacity: getComputedStyle(el).opacity, transform: 'none' },
        {
          opacity: 0,
          transform: active ? 'translateY(6px)' : `translateX(${Math.sign(delta) * 12}%) scale(.93)`,
        },
      ],
      active ? 180 : 260,
      Math.abs(delta) * 35,
    )
  }
  for (const el of [$('question'), $('lead'), $('privacy')]) {
    const rect = el.getBoundingClientRect()
    const copy = el.cloneNode(true)
    copy.className = el.id
    copy.removeAttribute('id')
    Object.assign(copy.style, {
      position: 'absolute',
      top: rect.top + 'px',
      left: rect.left + 'px',
      width: rect.width + 'px',
      margin: 0,
    })
    layer.append(copy)
    animate(
      copy,
      [
        { opacity: 1, transform: 'none' },
        { opacity: 0, transform: 'translateY(-10px)' },
      ],
      200,
    )
  }
}
for (const type of ['pointerdown', 'keydown', 'resize', 'pagehide'])
  window.addEventListener(type, stopJourney, true)
reduce.addEventListener('change', stopJourney)

// The first real capture normally finishes in a different tab. Save the entrance
// for the user's return, and never replay it on re-render or another tab switch.
let waitingToCelebrate = false,
  endShower
function stopCelebration() {
  waitingToCelebrate = false
  endShower?.()
}
function celebrate() {
  if (!job || step !== 3 || reduce.matches || endShower) return
  waitingToCelebrate = document.hidden
  if (waitingToCelebrate) return

  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  canvas.className = 'confetti'
  canvas.setAttribute('aria-hidden', 'true')
  const w = innerWidth,
    h = innerHeight
  const dpi = Math.min(2, devicePixelRatio, Math.sqrt(3600000 / (w * h)))
  canvas.width = Math.round(w * dpi)
  canvas.height = Math.round(h * dpi)
  document.body.append(canvas)
  const mark = document.querySelector('.finishMark')
  const stamp = mark.animate(
    [
      { transform: 'scale(.55) rotate(-18deg)', opacity: 0 },
      { transform: 'scale(1.18) rotate(5deg)', opacity: 1, offset: 0.6 },
      { transform: 'none' },
    ],
    { duration: 480, easing: 'ease-out' },
  )
  const random = (a, b) => a + Math.random() * (b - a)
  const colors = [
    ['#ff6b37', '#ffc08c'],
    ['#ffc443', '#ffeb94'],
    ['#ec9d23', '#ffe8a4'],
    ['#1db7a8', '#83eadc'],
    ['#617aff', '#aec3ff'],
    ['#ea5486', '#ffa5be'],
  ]
  const star = new Path2D('M0 -1 Q.12 -.12 .78 0 Q.12 .12 0 1 Q-.12 .12 -.78 0 Q-.12 -.12 0 -1')
  const ribbon = new Path2D('M-.25 -1 Q.64 -.6 .16 0 T.24 1 L-.16 1 Q-.88 .58 -.18 0 T-.55 -1 Z')
  // Two upward fans, followed by a wider, slower shower from above. Distances
  // are viewport fractions and time is absolute so motion survives dropped frames.
  const count = Math.round(Math.max(85, Math.min(270, w / 5.4)))
  const pieces = Array.from({ length: count }, (_, i) => {
    const fan = i < count * 0.56
    const dir = i % 2 ? 1 : -1
    const depth = random(0.55, 1.18)
    return {
      x: fan ? (dir > 0 ? -0.02 : 1.02) : Math.random(),
      y: fan ? random(0.74, 0.96) : -0.035,
      vx: fan ? dir * random(0.3, 1.62) : random(-0.15, 0.15),
      vy: fan ? random(-3.55, -1.84) : random(0.02, 0.35),
      fall: depth * random(0.42, 0.59),
      delay: fan ? random(0, 0.22) : random(0.18, 1.14),
      scale: depth * (w < 600 ? 5 : 7),
      phase: random(0, Math.PI * 2),
      twist: random(4, 10),
      color: colors[i % colors.length],
      spin: random(-5, 5),
      shape: i % 9,
    }
  })
  const text = $('panel').getBoundingClientRect()
  let start, frame
  endShower = () => {
    cancelAnimationFrame(frame)
    canvas.remove()
    stamp.cancel()
    endShower = null
  }
  function draw(now) {
    start ??= now
    const time = (now - start) / 1000
    ctx.resetTransform()
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    let alive = false
    for (const piece of pieces) {
      const { x, y, vx, vy, delay, fall, phase, spin, twist, scale, color, shape } = piece
      const t = time - delay
      if (t < 0) {
        alive = true
        continue
      }
      const drift = (1 - Math.exp(-2.4 * t)) / 2.4
      const py = (y + vy * drift + fall * (t - drift)) * h
      if (py > h + 24) continue
      alive = true
      if (py < -24) continue
      const px = (x + vx * drift) * w + Math.sin(t * 3 + phase) * scale * 4
      const face = Math.cos(t * twist + phase)
      const inText = px > text.left && px < text.right && py > text.top && py < text.bottom
      ctx.globalAlpha = Math.min(1, (4.6 - time) * 1.8) * (inText ? 0.24 : 1)
      ctx.setTransform(dpi, 0, 0, dpi, px * dpi, py * dpi)
      if (shape === 0) {
        const size = scale * (0.65 + 0.7 * Math.abs(face))
        ctx.scale(size, size)
        ctx.fillStyle = '#ffbe38'
        ctx.fill(star)
      } else {
        ctx.rotate(phase + t * spin)
        ctx.fillStyle = color[face > 0 ? 0 : 1]
        ctx.scale(scale * (0.17 + 0.83 * Math.abs(face)), scale)
        if (shape === 1) {
          ctx.scale(1.35, 2.25)
          ctx.fill(ribbon)
        } else ctx.fillRect(-0.44, -0.78, 0.88, 1.56)
      }
    }
    if (alive && time < 4.6) frame = requestAnimationFrame(draw)
    else endShower()
  }
  frame = requestAnimationFrame(draw)
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopJourney()
    endShower?.()
  } else if (waitingToCelebrate) celebrate()
})
window.addEventListener('pagehide', stopCelebration)
reduce.addEventListener('change', stopCelebration)

function chooser() {
  request++
  reset()
  step = 0
  job = null
  if (!journey) $('scene').replaceChildren()
  $('heading').textContent = ''
  $('intro').textContent = ''
  $('tip').textContent = ''
  show(false)
  if (!journey && motion()) {
    for (const [index, card] of [...$('source').children].entries()) {
      card.animate(
        [
          { opacity: 0, translate: '0 14px' },
          { opacity: 1, translate: '0 0' },
        ],
        { delay: index * 44, duration: 410, fill: 'backwards', easing: 'cubic-bezier(.19,.8,.28,1)' },
      )
    }
  }
}
function positionCue() {
  const cue = $('cue')
  if (step !== 1 || (result && !full) || !query('.mock')) {
    cue.hidden = true
    return
  }
  const focus = full
    ? '#full'
    : seen
      ? '[data-hint]'
      : site === 'red'
        ? '[data-dir="1"]'
        : site === 'pin'
          ? '#pinImage'
          : '.play svg'
  const target = query(focus)
  const bounds = $('scene').getBoundingClientRect()
  if (!target || !bounds.width) {
    cue.hidden = true
    return
  }
  const rect = target.getBoundingClientRect()
  if (rect.bottom < bounds.top || rect.top > bounds.bottom) {
    cue.hidden = true
    return
  }
  cue.hidden = false
  const x = rect.left - bounds.left + rect.width / 2
  const start = Math.max(10, Math.min(x - cue.offsetWidth / 2, bounds.width - cue.offsetWidth - 10))
  const center = site === 'pin' && !seen
  const above = full || (!center && rect.bottom - bounds.top + cue.offsetHeight + 16 > bounds.height)
  const y = center
    ? bounds.height * 0.51
    : above
      ? rect.top - bounds.top - cue.offsetHeight - 14
      : rect.bottom - bounds.top + 15
  cue.classList.toggle('above', above)
  cue.classList.toggle('free', center)
  cue.style.left = start + 'px'
  cue.style.top = Math.max(9, Math.min(y, bounds.height - cue.offsetHeight - 9)) + 'px'
  cue.style.setProperty('--notch', Math.max(12, Math.min(cue.offsetWidth - 24, x - start - 6)) + 'px')
}
new ResizeObserver(positionCue).observe($('scene'))
$('scene').addEventListener('scroll', positionCue, true)
function guideCue() {
  const cue = $('cue')
  cue.hidden = true
  if (step !== 1 || (result && !full)) return
  const prompt = full
    ? t('退出全屏后，按钮会回到标题旁。', 'Exit fullscreen to show the buttons.')
    : !seen
      ? {
          dy: t('点这里播放视频', 'Play the video'),
          red: t('点箭头，翻到下一张', 'Browse the next photo'),
          x: t('先播放原帖视频', 'Play the original video'),
          bili: t('播放视频，选一个画面', 'Play and find a frame'),
          pin: t('移到大图上，找找采集按钮', 'Hover to reveal the button'),
        }[site]
      : {
          dy: t('点「收当前帧」试试', 'Click 收当前帧'),
          red: t('点「收当前图」试试', 'Click 收当前图'),
          x: t('现在点「收视频」', 'Click 收视频 now'),
          bili: t('点标题旁的「收当前帧」', 'Click 收当前帧 beside the title'),
          pin: t('点「收图片」保存原图', 'Click 收图片 for the full image'),
        }[site]
  cue.querySelector('b').textContent = full ? '↘' : seen ? '2' : '1'
  cue.querySelector('span').textContent = prompt
  positionCue()
}
function animateResult(from) {
  const thumb = query('[data-done]') && document.querySelector('#practiceResult .photo')
  if (!thumb || !from || !motion()) return
  const dest = thumb.getBoundingClientRect()
  const dx = from.left + from.width / 2 - dest.left - dest.width / 2
  const dy = from.top + from.height / 2 - dest.top - dest.height / 2
  thumb.animate(
    [
      { translate: dx + 'px ' + dy + 'px', scale: 1.45, opacity: 0.1 },
      { opacity: 1, offset: 0.33 },
      { translate: '0 0', scale: 1, opacity: 1 },
    ],
    { duration: 445, easing: 'cubic-bezier(.2,.72,.17,1)' },
  )
}
function practice() {
  const info = {
    dy: t(
      '点「收当前帧」，用左右键比较前后画面，确认后只收一张。想要完整视频就点「收视频」。',
      'Click 收当前帧 and use the arrow keys to compare frames. Choose 收视频 for the entire video.',
    ),
    red: t('要保存这篇笔记的全部照片，点「收整篇」。', 'Select 收整篇 for every photo in this post.'),
    x: t(
      '先让浏览器加载视频。如果采集失败，在插件里点「检测视频」。',
      'Wait for the video to load. Use 检测视频 in the popup if it fails.',
    ),
    bili: t(
      '「收视频」存到指定位置。「下载 MP4」使用浏览器下载。',
      '收视频 uses your destination. 下载 MP4 uses browser downloads.',
    ),
    pin: t(
      '红色「保存」存入画板。图片左上角的按钮才是拾帧。',
      'The red Save button adds to a board. Shizhen appears on the image.',
    ),
  }[site]
  $('heading').textContent = full ? t('先退出全屏', 'Exit fullscreen') : topics()[site]
  $('intro').textContent = full
    ? t('按 Esc 或点右下角的全屏按钮。', 'Press Esc or use the fullscreen button.')
    : info
  if (site === 'red' && !result) {
    const demo = add('button', 'tryFrames', t('试试视频笔记选帧', 'Try video frames'))
    demo.onclick = practiceFrame
  }
  guideCue()
  if (result && !full) {
    $('heading').textContent = t('练习完成', 'Practice complete')
    $('intro').textContent = t(
      '还可以在上方切换平台，或继续设置保存位置。',
      'Switch sites above or choose where to save your files.',
    )
    const label = {
      one: t('第 ' + (result.slide + 1) + ' 张照片', 'Photo ' + (result.slide + 1)),
      all: t('整篇笔记，3 张照片', 'All 3 photos'),
      frame: t('视频截图 ', 'Frame at ') + result.time,
      download: t('通过浏览器下载 MP4', 'MP4 via browser'),
      cover: t('视频封面', 'Cover image'),
      image: t('原图', 'Original image'),
      video: t('完整视频', 'Full video'),
    }[result.mode]
    const item = add('div', 'practiceResult')
    item.className = 'result'
    item.innerHTML = `<i class="photo ${result.photo}"></i><div>${label}<small>${t('模拟采集，未保存文件', 'Simulation only. No files saved.')}</small></div>${glyph('tick')}`
    if (result.preview) item.querySelector('.photo').style.backgroundImage = 'url(' + result.preview + ')'
  }
  $('next').innerHTML = t('设置保存位置', 'Choose destination') + glyph('next')
}
function highlight() {
  const preferred = { dy: 'frame', red: 'one', bili: 'frame', x: 'video', pin: 'image' }[site]
  for (const btn of $('scene').querySelectorAll('[data-take]')) {
    const done = result?.mode === btn.dataset.take
    btn.toggleAttribute('data-done', done)
    btn.toggleAttribute('data-hint', step === 1 && seen && !result && preferred === btn.dataset.take)
    const use = btn.querySelector('use')
    if (use) use.setAttribute('href', done ? '#i-tick' : '#i-save')
  }
}
function crossfade(fn) {
  return fadeText(fn, step === 0 ? ['question', 'lead'] : ['heading', 'intro', 'tip'])
}
function refresh() {
  highlight()
  if (step !== 1) return
  crossfade(() => {
    $('form').replaceChildren()
    $('notice').textContent = ''
    practice()
  })
}
function startPractice() {
  request++
  step = 1
  job = null
  reset()
  renderScene()
  show(false)
  if (!journey && motion() && !$('scene').getAnimations().length)
    $('scene').animate(
      [
        { opacity: 0.32, transform: 'translateY(4px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 280, easing: 'ease-out' },
    )
}
$('reset').onclick = () => crossfade(startPractice)
$('allSites').onclick = () => goBack(0)
for (const key of Object.keys(sources)) {
  const label = document.createElement('label')
  label.innerHTML = `<input type="radio" name="site" value="${key}"><i class="poster ${covers[key]}"></i>${logo(key)}<span class="go">${glyph('link')}</span><span class="cardText"><strong></strong><small></small></span>`
  const radio = label.querySelector('input')
  radio.onchange = () => selectPlatform(key, label)
  $('source').append(label)
  rememberPhoto(key, label.querySelector('.poster'))
}
function show(focus = true) {
  document.documentElement.lang = en ? 'en' : 'zh-CN'
  document.title = t('拾帧采集练习', 'Shizhen capture guide')
  $('language').textContent = t('English', '中文')
  $('skip').textContent = t('跳过', 'Skip')
  $('guideTitle').textContent = t('使用教程', 'Getting started')
  const view = step === 0 ? 'choose' : step === 1 ? 'practice' : 'setup'
  const changed = document.body.dataset.view !== view
  document.body.dataset.view = view
  $('question').textContent = t('你常在哪儿找素材？', 'Where do you find inspiration?')
  $('lead').textContent = t(
    '选一个平台开始练习。抖音和小红书新增选帧，能从前后画面中挑一张。',
    'Choose a practice site. Try the new frame picker on Douyin or Xiaohongshu.',
  )
  $('privacy').querySelector('span').textContent = t(
    '练习不会下载文件，也不会写入你的素材库。',
    'Practice won’t download files or change your library.',
  )
  $('allSites').querySelector('span').textContent = t('全部平台', 'All sites')
  $('allSites').setAttribute('aria-label', t('全部平台', 'All sites'))
  $('reset').setAttribute('aria-label', t('重新练习', 'Restart practice'))
  $('source').setAttribute('aria-label', t('平台', 'Platform'))
  const labels = topics()
  for (const radio of $('source').querySelectorAll('input')) {
    radio.checked = step !== 0 && radio.value === site
    const label = radio.parentElement
    label.dataset.tip = name(radio.value)
    label.querySelector('strong').textContent = name(radio.value)
    label.querySelector('small').textContent = labels[radio.value]
    radio.setAttribute('aria-label', name(radio.value))
    radio.setAttribute('aria-description', step === 0 ? labels[radio.value] : '')
  }
  $('simulation').textContent = t('模拟网页', 'Simulation')
  $('reset').querySelector('span').textContent = t('重新练习', 'Restart')
  updateProgress()
  if (view === 'setup') {
    $('print').querySelector('.photo').className = 'photo ' + (result?.photo || covers[site])
    $('caption').textContent = topics()[site]
    const sub = document.createElement('small')
    sub.textContent = t('练习用图，未保存到设备', 'Sample image only. No file was saved.')
    $('caption').append(sub)
  }
  if (!journey && changed && motion()) {
    const entering = view === 'setup' ? $('panel') : view === 'choose' ? $('welcome') : $('scene')
    entering.animate(
      [
        { opacity: 0.1, transform: 'translateY(6px)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 335, easing: 'cubic-bezier(.2,.72,.17,1)' },
    )
  }
  if (step !== 1) $('cue').hidden = true
  document.body.toggleAttribute('data-complete', !!job)
  $('identity').innerHTML =
    logo(site) + name(site) + (job ? `<span class="finishMark">${glyph('tick')}</span>` : '')
  $('back').hidden = step === 1
  $('back').textContent = t('上一步', 'Back')
  $('next').disabled = false
  $('notice').textContent = ''
  $('form').replaceChildren()
  highlight()
  if (step === 0) return
  if (step === 1) practice()
  else if (step === 2) {
    $('heading').textContent = t('素材存到哪里？', 'Where should it go?')
    $('intro').textContent = t(
      '选择 Eagle 素材库或本地文件夹，只对' + name(site) + '生效。',
      'Choose an Eagle library folder or a folder on this computer for ' + name(site) + '.',
    )
    const input = select('target', t('保存位置', 'Destination'))
    const local = t('选择本地文件夹…', 'Choose a local folder…')
    if (loading) input.add(new Option(t('正在检测 Eagle…', 'Checking Eagle…'), '@wait'))
    if (library) {
      input.add(new Option('Eagle / ' + t('未分类', 'Unfiled'), ''))
      for (const f of library.list) input.add(new Option('Eagle / ' + f.name, f.id))
    }
    if (config.localId) input.add(new Option(t('本地 / ', 'Local / ') + config.localName, config.localId))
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
          ? 'Eagle / ' + library.name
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
  if (focus) $('heading').focus({ preventScroll: true })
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
  for (const el of document.querySelectorAll('button,select,input')) el.disabled = busy
  if (!busy && step === 2) $('next').disabled = ['@missing', '@wait'].includes(selection)
}
async function advance() {
  if (pending || !step || (step === 2 && ['@wait', '@missing'].includes(selection))) return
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
    play(false)
    if (full) {
      full = false
      syncPlayer()
    }
    step = 2
    selection = config.folder
    crossfade(detect)
    $('heading').focus()
    return
  }
  lock(true)
  try {
    if (selection === '@local') {
      const folder = await LocalFiles.choose(site)
      destination = t('本地 / ', 'Local / ') + folder
    } else {
      const now = (await settings())[site]
      if (LocalFiles.is(selection)) {
        const dir = await LocalFiles.directory(selection)
        destination = t('本地 / ', 'Local / ') + dir.name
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
    crossfade(show)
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
  crossfade(() => {
    if (step !== 0) renderScene()
    show(false)
  })
}
$('back').onclick = () => goBack(step - 1)
function goBack(destinationStep) {
  if (pending || destinationStep < 0 || destinationStep >= step) return
  if (destinationStep === 0) {
    stopCelebration()
    returnToPlatforms()
    $('question').focus({ preventScroll: true })
    return
  }
  request++
  stopCelebration()
  job = null
  step = destinationStep
  if (step === 2) {
    selection = config.folder
    crossfade(detect)
    $('heading').focus()
  } else crossfade(show)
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
      crossfade(() => show(false))
      celebrate()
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
  if (Object.hasOwn(sources, requested)) startPractice()
  else chooser()
})
