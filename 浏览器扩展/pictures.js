'use strict'
;(() => {
  const isDy = typeof Douyin !== 'undefined'
  const isX = /^(?:www\.)?(?:x|twitter)\.com$/.test(location.hostname)
  const inactive = () =>
    isDy
      ? !Douyin.site(location.href)
      : isX
        ? /^\/(?:messages|i\/chat)(?:\/|$)/.test(location.pathname)
        : !Xhs.site(location.href)
  const mounted = new Map()
  const first = (el, sel) => el?.querySelector(sel)
  const words = (el, sel) => Xhs.clean(first(el, sel)?.textContent, 600)
  const detailSel = '#noteContainer,.note-container,.note-detail'
  const exclude =
    '.comments-container,.comment-list,.comment-item,.author-container,.avatar,.recommend-container,.note-content-emoji'
  const inView = (el) => {
    if (!el) return false
    const r = el.getBoundingClientRect()
    return (
      r.width > 60 &&
      r.height > 60 &&
      r.bottom > 0 &&
      r.right > 0 &&
      r.left < innerWidth &&
      r.top < innerHeight &&
      getComputedStyle(el).visibility !== 'hidden'
    )
  }
  const imageSource = (img) => {
    if (!img) return ''
    for (const s of [img.currentSrc, img.src, img.dataset.src, img.dataset.original, img.dataset.lazySrc]) {
      const url = Xhs.image(s)
      if (url) return url
    }
    return ''
  }
  function picture(root) {
    const nodes = root.matches('img')
      ? [root]
      : root.querySelectorAll('img.note-slider-img,.img-container img,picture img,img')
    for (const node of nodes) {
      if (node.closest(exclude) || node.classList.contains('emoji')) continue
      const url = imageSource(node)
      if (url) return url
    }
    for (const el of [
      root,
      ...root.querySelectorAll('.note-slider-img,.img-container,[style*="background-image"]'),
    ]) {
      const url = Xhs.image(el.style.backgroundImage?.match(/url\(["']?([^"')]+)["']?\)/i)?.[1])
      if (url) return url
    }
    return ''
  }
  function gallery(root) {
    const nodes = [...root.querySelectorAll('.swiper-slide')].filter((el) => !el.closest(exclude))
    if (!nodes.length) {
      const imgs = [...root.querySelectorAll('img.note-slider-img,.img-container img')].filter(
        (el) => !el.closest(exclude),
      )
      if (imgs.length > 1) nodes.push(...imgs)
      else return { rows: [{ i: 0, url: picture(root) }], total: 1, active: 0 }
    }
    const bounds = root.getBoundingClientRect(),
      unique = new Map(),
      pending = []
    let active = -1,
      highest = 0,
      nearest = -1,
      total = 0,
      n = 0
    const activeClass = nodes.find((el) => el.classList.contains('swiper-slide-active'))
    const indexOf = (el) => {
      const data = el.getAttribute('data-swiper-slide-index') ?? el.getAttribute('data-index')
      return data !== null && /^\d{1,2}$/.test(data) ? Number(data) : null
    }
    const originals = nodes.filter((el) => !el.classList.contains('swiper-slide-duplicate'))
    const base =
      originals.length &&
      originals.every((el) => indexOf(el) > 0) &&
      originals.some((el) => indexOf(el) === 1)
        ? 1
        : 0
    for (const el of nodes) {
      const duplicate = el.classList.contains('swiper-slide-duplicate')
      const idx = indexOf(el),
        url = picture(el)
      if (duplicate && idx === null) {
        pending.push({ el, url })
        continue
      }
      const i = idx === null ? n : idx - base
      if (!duplicate) n++
      if (i < 0 || i >= 80) throw Error('暂不支持此图集的编号')
      total = Math.max(total, i + 1)
      if (url && (!duplicate || !unique.has(i))) unique.set(i, url)
      if (el === activeClass) active = i
      const r = el.getBoundingClientRect()
      const area =
        Math.max(0, Math.min(bounds.right, r.right) - Math.max(bounds.left, r.left)) *
        Math.max(0, Math.min(bounds.bottom, r.bottom) - Math.max(bounds.top, r.top))
      if (
        el.getAttribute('aria-hidden') !== 'true' &&
        area > 0 &&
        getComputedStyle(el).visibility !== 'hidden' &&
        Number(getComputedStyle(el).opacity) > 0
      ) {
        if (area > highest) {
          highest = area
          nearest = i
        } else if (area === highest && nearest !== i) nearest = -1
      }
    }
    for (const { el, url } of pending)
      if (el === activeClass && url) {
        active = [...unique].find(([, v]) => Xhs.key(v) === Xhs.key(url))?.[0] ?? -1
      }
    const counter = words(root, '.fraction,.swiper-pagination-fraction,.count,.indicator').match(
      /^\s*(\d{1,2})\s*\/\s*(\d{1,2})\s*$/,
    )
    if (counter && Number(counter[2]) > 0) {
      total = Math.max(total, Number(counter[2]))
      if (active < 0) active = Number(counter[1]) - 1
    }
    if (active < 0 && !activeClass) active = nearest
    if (total === 1) active = 0
    return { rows: Array.from(unique, ([i, url]) => ({ i, url })), total, active }
  }
  function redNote(root, mode) {
    const cover = mode === 'cover'
    const container = cover
      ? root.closest('.note-item,section,article') || root
      : root.closest(detailSel) || root
    const attr = container.getAttribute('data-note-id') || ''
    const current = Xhs.noteId(location.href)
    if (!cover && current && /^[a-f\d]{24}$/.test(attr) && current !== attr)
      throw Error('正在切换笔记，请稍后再点一次')
    const id = cover
      ? Xhs.noteId(root.href) ||
        [...container.querySelectorAll('a[href]')].map((a) => Xhs.noteId(a.href)).find(Boolean)
      : current ||
        (/^[a-f\d]{24}$/.test(attr) ? attr : '') ||
        Xhs.noteId(first(container, 'a[href*="/explore/"]')?.href)
    if (!id) throw Error('没有找到笔记地址，请打开原笔记后重试')
    const meta = {
      id,
      title: words(
        container,
        cover ? '.title,.footer .title' : '#detail-title,.note-content .title,h1.title,.title',
      ),
      author: words(
        container,
        cover
          ? '.author .name,.author-wrapper .name,.username'
          : '.author-container .username,.author-wrapper .username,.author .name,.author-container .name,.author-wrapper .name',
      ),
      desc: cover ? '' : words(container, '#detail-desc,.note-content .desc,.desc'),
    }
    if (cover) return { ...meta, total: 1, active: 0, rows: [{ i: 0, url: picture(root) }] }
    if (mode === 'video') {
      return { ...meta, total: 1, active: 0, rows: [] }
    }
    return { ...meta, ...gallery(root) }
  }
  function xPhoto(root) {
    const img = first(root, 'img[src*="pbs.twimg.com/media/"]')
    const url = Xhs.xPhoto(img?.currentSrc) || Xhs.xPhoto(img?.src)
    const post = root.closest('article,[data-testid="tweet"]')
    const link =
      img?.closest('a[href*="/status/"]') ||
      root.closest('a[href*="/status/"]') ||
      first(root, 'a[href*="/status/"]')
    const original = Xhs.xLink(first(post, 'time')?.closest('a[href]')?.href)
    const source = Xhs.xLink(link?.href) || original || Xhs.xLink(location.href)
    if (!source || !url) throw Error('请打开原帖后重试')
    const position = (link?.href || (!post ? location.pathname : '')).match(/\/photo\/([1-9]\d?)/)?.[1]
    const i = position
      ? Number(position) - 1
      : Math.max(0, [...(post?.querySelectorAll('[data-testid="tweetPhoto"]') || [])].indexOf(root))
    return {
      ...source,
      desc: !original || source.id === original.id ? words(post, '[data-testid="tweetText"]') : '',
      active: i,
      total: i + 1,
      rows: [{ i, url }],
    }
  }
  const style = new CSSStyleSheet()
  style.replaceSync(
    ':host{all:initial!important;display:block!important;position:absolute!important;left:12px!important;top:12px!important;z-index:220!important;pointer-events:none!important;width:max-content!important;max-width:calc(100% - 22px)!important;direction:ltr!important}' +
      '.bar{display:flex;align-items:center;gap:5px;flex-wrap:wrap;max-width:100%}' +
      'svg{color:#ffb291}button:disabled svg{color:inherit}button:hover svg{color:white}@media(prefers-reduced-motion:reduce){*{transition:none!important}}' +
      'button{display:inline-flex;align-items:center;justify-content:center;gap:5px;pointer-events:auto;cursor:pointer;border-radius:11px;background:#151c20ed;border:1px solid #ffffff60;color:white;box-shadow:0 2px 10px #080e242c;backdrop-filter:blur(9px);height:32px;padding:0 11px;font:600 12px/1 system-ui,"Microsoft YaHei",sans-serif;letter-spacing:.2px;transition:background .12s}' +
      'button:focus-visible{outline:2px solid white;outline-offset:2px}button:hover,button:disabled{background:#ad4626}button:disabled{cursor:progress}' +
      'button[hidden],.notice:empty{display:none}button[data-state=done]{background:#076550}button[data-state=fail]{background:#993b30}' +
      '.notice{border-radius:9px;padding:8px 11px;margin-top:7px;white-space:normal;max-width:224px;color:#fff;background:#15162af5;font:500 12px/1.55 system-ui,sans-serif;overflow-wrap:anywhere}' +
      '.notice a{pointer-events:auto;display:block;width:max-content;margin-top:5px;color:#b7cdff;text-decoration:underline;text-underline-offset:2px;font-weight:600}' +
      'svg{height:15px;width:15px}' +
      ':host([data-quiet]) .bar{opacity:0;transition:opacity .15s}:host([data-quiet]) button{pointer-events:none}:host([data-quiet]) .bar:focus-within{opacity:1}' +
      '@media(hover:none){:host([data-quiet]) .bar{opacity:1}:host([data-quiet]) button{pointer-events:auto}}',
  )
  function makeButton(label, title, all) {
    const b = document.createElement('button'),
      s = document.createElement('span')
    b.type = 'button'
    b.title = title
    s.textContent = label
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    svg.setAttribute('viewBox', '0 0 24 24')
    svg.setAttribute('aria-hidden', 'true')
    const path = document.createElementNS(svg.namespaceURI, 'path')
    const d = all
      ? 'M8 5h12v12H8zM4 9v12h12M8 14l4-4 5 5 3-3'
      : 'M12 3v12m-5-5 5 5 5-5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3'
    for (const [k, v] of Object.entries({
      d,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 2,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    }))
      path.setAttribute(k, v)
    svg.append(path)
    b.append(svg, s)
    return b
  }
  const coverSel = '.note-item a.cover,.note-item .cover,section a.cover[href*="/explore/"]'
  function identity(root, mode) {
    if (isDy) return Douyin.domId(root) || Douyin.pageId(location.href)
    if (isX) return first(root, 'img')?.src || location.href
    if (mode === 'cover') return root.href || picture(root)
    const panel = root.closest(detailSel)
    const page = Xhs.noteId(location.href)
    const attr = panel?.getAttribute('data-note-id')
    return [
      page,
      attr || '',
      !attr && !page ? Xhs.noteId(first(panel, 'a[href*="/explore/"]')?.href) : '',
    ].join('|')
  }
  function attach(root, mode) {
    const original = identity(root, mode)
    const stopStream = mode === 'video' ? watchStream(root) : null
    let disposed = false
    const current = () => !disposed && root.isConnected && identity(root, mode) === original
    const host = document.createElement('div')
    host.className = 'shizhen-pictures'
    const shadow = host.attachShadow({ mode: 'closed' })
    shadow.adoptedStyleSheets = [style, Bridge.attach(host)]
    const bar = document.createElement('div'),
      tip = document.createElement('div')
    bar.className = 'bar'
    tip.className = 'notice'
    tip.setAttribute('role', 'status')
    const quiet = mode === 'cover' || mode === 'xphoto'
    const title = { cover: '收封面', xphoto: '收图片', video: '收视频', one: '收当前图' }[mode]
    const primary = makeButton(
      title,
      mode === 'cover' ? '保存列表缩略图，需大图请打开笔记' : '保存到所选位置',
    )
    const batch = makeButton(
      '收整篇',
      isDy ? '按顺序保存这组抖音图片' : '按顺序采集这篇笔记的所有正文图片',
      true,
    )
    batch.hidden = true
    bar.append(primary, batch)
    const frame = makeButton('收当前帧', '从当前和前后画面中选择一张')
    if (mode === 'video') {
      bar.append(frame)
      Bridge.bind(host, root, 'frame', frame, () => click('frame'))
    }
    shadow.append(bar, tip)
    const old = root.style.position,
      relative = getComputedStyle(root).position === 'static'
    if (relative) root.style.position = 'relative'
    root.append(host)
    let timer,
      busy = false,
      hold = false,
      retry = '',
      resume = null
    const hover = () => host.toggleAttribute('data-quiet', quiet && !root.matches(':hover') && !busy && !hold)
    root.addEventListener('mouseenter', hover)
    root.addEventListener('mouseleave', hover)
    function update() {
      if (!current() || busy || hold) return
      let count = 1
      if (mode === 'one')
        try {
          count = isDy ? Douyin.read(root, mode).total : gallery(root).total
        } catch {}
      retry = ''
      resume = null
      primary.lastChild.textContent = title
      primary.dataset.state = ''
      batch.hidden = mode !== 'one' || (!isDy && count <= 1)
      if (!batch.hidden) batch.lastChild.textContent = isDy ? '收整组' : '收整篇 (' + count + ')'
      tip.textContent = ''
      hover()
    }
    function show(type, label, notice) {
      if (!current()) return
      clearTimeout(timer)
      Bridge.meter(primary, label)
      primary.dataset.state = type
      primary.lastChild.textContent = label
      batch.hidden = true
      tip.textContent = notice || ''
      hold = true
      hover()
      if (type !== 'busy')
        timer = setTimeout(
          () => {
            hold = false
            update()
          },
          type === 'fail' ? 7300 : 3000,
        )
    }
    for (const event of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick'])
      bar.addEventListener(event, (e) => e.stopPropagation())
    async function click(kind) {
      if (!current() || inactive() || busy || !inView(root)) return
      if (!Bridge.api()) {
        if (confirm('拾帧已更新，刷新此页后即可采集。现在刷新吗？')) location.reload()
        return
      }
      let unlisten
      const mark = crypto.randomUUID()
      let workId = ''
      const progress = (m) => {
        if (m.type === 'red-progress' && m.mark === mark) show('busy', m.label)
      }
      busy = true
      primary.disabled = true
      batch.disabled = true
      try {
        const readMode = kind === 'frame' ? 'video' : kind
        const note = isDy ? Douyin.read(root, readMode) : isX ? xPhoto(root) : redNote(root, readMode)
        if (kind === 'frame') {
          frame.disabled = true
          const players = [...root.querySelectorAll('video')].filter(inView)
          const player = players.find((v) => !v.paused) || players[0]
          const choice = await chooseFrame(player, current)
          if (!choice || !current()) return
          Object.assign(note, choice)
        }
        if (isDy) {
          workId = note.id
          root.setAttribute('data-shizhen-dy', mark)
        } else if (kind === 'video') root.setAttribute('data-shizhen-video', mark)
        show('busy', '正在识别…')
        unlisten = Bridge.listen(progress)
        const r = await chrome.runtime
          .sendMessage({ type: isDy ? 'dy-save' : 'red-save', mode: kind, mark, note, resume })
          .catch(() => null)
        if (r?.resume) resume = r.resume
        if (!r?.ok) throw Error(r?.error || '连接已中断，请刷新网页并检查保存位置')
        show('done', r.label, r.notice)
      } catch (err) {
        if (!current()) return
        retry = kind
        show('fail', kind === 'all' ? '继续采集' : '点击重试', Bridge.error(err))
        if (isDy && kind === 'video' && Douyin.validId(workId) && /（40[13]）/.test(err.message)) {
          const link = document.createElement('a')
          link.href = 'https://www.douyin.com/video/' + workId
          link.textContent = '打开作品详情 ↗'
          link.target = '_blank'
          link.rel = 'noopener noreferrer'
          for (const event of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click'])
            link.addEventListener(event, (e) => e.stopPropagation())
          tip.append(link)
        }
      } finally {
        if (isDy && root.getAttribute('data-shizhen-dy') === mark) root.removeAttribute('data-shizhen-dy')
        if (root.getAttribute('data-shizhen-video') === mark) root.removeAttribute('data-shizhen-video')
        try {
          unlisten?.()
        } catch {}
        busy = false
        primary.disabled = false
        batch.disabled = false
        frame.disabled = false
      }
    }
    Bridge.bind(host, root, mode === 'video' ? 'video' : 'image', primary, (byKey) =>
      click(byKey ? mode : retry || mode),
    )
    Bridge.bind(host, root, 'gallery', batch, () => click('all'))
    mounted.set(root, {
      mode,
      host,
      current,
      update,
      dispose() {
        disposed = true
        stopStream?.()
        clearTimeout(timer)
        root.removeEventListener('mouseenter', hover)
        root.removeEventListener('mouseleave', hover)
        host.remove()
        if (relative && root.style.position === 'relative') root.style.position = old
      },
    })
    update()
  }
  function scanX(wanted, nodes) {
    for (const img of nodes) {
      if (!Xhs.xPhoto(img.src) || img.closest('[data-testid="videoPlayer"],[data-testid="videoComponent"]'))
        continue
      const root =
        img.closest('[data-testid="tweetPhoto"]') ||
        img.closest('a[href*="/photo/"]') ||
        (img.closest('[role="dialog"]') && location.pathname.includes('/photo/') ? img.parentElement : null)
      if (!root || root.querySelector('video') || !inView(root)) continue
      if (!root.closest('article,[data-testid="tweet"]') && !Xhs.xLink(location.href)) continue
      wanted.set(root, 'xphoto')
    }
  }
  function scanRed(wanted, nodes) {
    for (const container of nodes) {
      if (!container.matches(detailSel)) continue
      if (!inView(container)) continue
      let box =
        first(container, '.media-container') ||
        first(container, '.note-slider') ||
        first(container, '.video-container,.note-video,.swiper')
      if (!box) box = first(container, '.note-slider-img')?.parentElement
      if (!box || !inView(box) || box.closest(exclude)) continue
      if ([...wanted.keys()].some((node) => node.contains(box) || box.contains(node))) continue
      const slides = first(box, '.swiper-slide,.note-slider-img,.img-container')
      if (
        first(box, 'video') &&
        (!first(box, '.swiper-slide,.note-slider-img') ||
          (first(box, '.xgplayer video,.video-player video') && !first(box, '.note-slider-img')))
      )
        wanted.set(box, 'video')
      else if (slides || picture(box)) wanted.set(box, 'one')
    }
    for (const link of nodes) {
      if (!link.matches(coverSel)) continue
      if (link.closest(detailSel) || !inView(link) || !picture(link)) continue
      if (link.parentElement?.closest('.cover')) continue
      wanted.set(link, 'cover')
    }
  }
  function scan(nodes) {
    const wanted = new Map()
    if (!inactive()) (isDy ? Douyin.scan : isX ? scanX : scanRed)(wanted, nodes)
    for (const [node, ui] of mounted) {
      if (!ui.host.isConnected || wanted.get(node) !== ui.mode || !ui.current()) {
        ui.dispose()
        mounted.delete(node)
      } else ui.update()
    }
    for (const [node, mode] of wanted) if (!mounted.has(node)) attach(node, mode)
  }
  let stop
  function enable(value) {
    if (value && !stop) {
      const selector = isDy
        ? Douyin.player
        : isX
          ? 'img[src*="pbs.twimg.com/media/"]'
          : detailSel + ',' + coverSel
      stop = watchTargets(
        selector,
        [
          'class',
          'src',
          'srcset',
          'data-src',
          'data-index',
          'data-swiper-slide-index',
          'data-note-id',
          'href',
          'data-testid',
          'data-e2e',
          'data-e2e-vid',
          'data-aweme-id',
          'data-active',
          'aria-hidden',
        ],
        scan,
      )
    } else if (!value && stop) {
      stop()
      stop = null
      for (const ui of mounted.values()) ui.dispose()
      mounted.clear()
    }
  }
  if (isX) {
    const read = () =>
      chrome.storage.local.get(['x', 'xPhotos']).then((o) => enable((o.x?.xPhotos ?? o.xPhotos) === true))
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && (changes.x || changes.xPhotos)) read()
    })
    read()
  } else enable(true)
  if (isDy)
    Bridge.listen((msg, sender, reply) => {
      if (sender.id !== chrome.runtime.id || !['locate', 'unmark'].includes(msg.type)) return
      for (const [root, ui] of mounted) {
        if (msg.type === 'unmark') {
          if (root.getAttribute('data-shizhen-dy') === msg.mark) root.removeAttribute('data-shizhen-dy')
        } else if (
          ui.mode === 'video' &&
          ui.current() &&
          inView(root) &&
          !root.hasAttribute('data-shizhen-dy')
        ) {
          const note = Douyin.read(root, 'video')
          if (note.id !== msg.id) continue
          root.setAttribute('data-shizhen-dy', msg.mark)
          reply({ ok: true, note })
          return
        }
      }
      reply({ ok: false })
    })
})()
