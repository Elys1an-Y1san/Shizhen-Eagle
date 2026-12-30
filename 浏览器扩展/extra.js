'use strict'
;(() => {
  const platform = Sources.site(location.href),
    pin = platform === 'pin'
  const selector = pin ? 'img[src*="pinimg.com"],video' : 'img[src*="hdslb.com"],video'
  const mounted = new Map()
  const playerSelector = '#bilibili-player,.bpx-player-container,.bpx-player-video-wrap,#bofqi'
  const screenMode = matchMedia('(display-mode: fullscreen)')
  function fullscreen() {
    return !!(
      document.fullscreenElement ||
      screenMode.matches ||
      document.querySelector(
        'body.webscreen-fix,html.webscreen-fix,.bpx-player-container:is([data-screen="web"],[data-screen="full"],[data-screen="fullscreen"],[data-screen="webscreen"]),.bilibili-player-video-web-fullscreen,.bilibili-player-video-fullscreen',
      )
    )
  }
  function syncScreen() {
    const hide = fullscreen()
    for (const ui of mounted.values()) ui.hide(hide)
  }
  let screenRoot
  const screens = new MutationObserver(syncScreen)
  function watchScreen() {
    const root = document.querySelector('.bpx-player-container')
    if (root !== screenRoot) {
      screenRoot = root
      screens.disconnect()
      for (const node of [document.documentElement, document.body, root])
        if (node) screens.observe(node, { attributes: true, attributeFilter: ['class', 'data-screen'] })
    }
    syncScreen()
  }
  if (!pin) {
    document.addEventListener('fullscreenchange', syncScreen)
    screenMode.addEventListener('change', syncScreen)
  }
  const style = new CSSStyleSheet()
  style.replaceSync(`
 :host{position:absolute!important;left:10px!important;top:10px!important;z-index:500!important;display:block!important;max-width:calc(100% - 20px)!important;pointer-events:none!important}
 .bar{display:flex;flex-wrap:wrap;gap:5px}
 button{pointer-events:auto;color:white;cursor:pointer;padding:0 10px;border:1px solid #fff6;min-height:32px;font:600 12px/1.4 system-ui;border-radius:10px;box-shadow:0 2px 8px #1114;background:#1b211fef}
 button:focus-visible{outline:2px solid white;outline-offset:2px}
 button[data-state=done]{background:#076550}button[data-state=fail]{background:#963821}
 .tip:not(:empty){color:white;background:#161b1cee;max-width:205px;border-radius:8px;padding:7px;margin-top:5px;font:12px/1.55 system-ui}
 @media(hover:hover){:host([data-quiet]) .bar:not(:focus-within){opacity:0;pointer-events:none}:host([data-quiet]) button{pointer-events:none}button:hover{background:#ac4422}}
 :host([data-title]){position:static!important;display:inline-flex!important;flex:0 0 auto!important;vertical-align:middle!important;align-self:center!important;margin:0 0 0 10px!important;width:max-content!important;max-width:none!important;z-index:auto!important}
 :host([data-title]) .bar{flex-wrap:nowrap;gap:1px;padding:2px;border-radius:8px;background:#8085901a}
 :host([data-title]) button{background:transparent;box-shadow:none;border:0;border-radius:6px;min-height:23px;padding:0 8px;white-space:nowrap;color:inherit;font:500 12px/1.3 system-ui}
 :host([data-title]) button:hover,:host([data-title]) button:focus-visible{background:#00aeec22;color:#0088bd}
 :host([data-title]) button[data-state=done]{color:#087c56;background:#28c08920}
 :host([data-title]) button[data-state=fail]{color:#b52f21;background:#ff927427}
 :host([data-title]) button[data-state=busy]{color:#a54b1a;background:#ee99552e}
 :host([data-title]) .tip{position:fixed;inset:auto;border:none;margin:0;max-width:min(264px,84vw);pointer-events:none}
 :host([data-screen-hidden]){display:none!important}
 @media(max-width:650px){:host([data-title]){margin-left:5px!important}:host([data-title]) button{padding:0 4px}}
 @media(prefers-reduced-motion:no-preference){.bar{transition:opacity 150ms ease}}
 `)
  function identify(el) {
    const card = el.closest(
      pin
        ? '[data-test-id="pin"],[data-grid-item]'
        : '.bili-video-card,.video-card,.bili-dyn-item,.bili-video-card__wrap,.small-item',
    )
    const link =
      el.closest('a[href]') ||
      card?.querySelector(
        pin ? 'a[href*="/pin/"]' : 'a[href*="/video/"],a[href*="/opus/"],a[href*="t.bilibili.com/"]',
      )
    const post = Sources.source(link?.href, platform) || (!card && Sources.source(location.href, platform))
    if (!post) return null
    const video = el.tagName === 'VIDEO'
    const detail = !pin && !card && /^\/video\//.test(location.pathname)
    if (!pin && !video && (el.closest(playerSelector + ',.ad-report-inner,.ad-report') || (detail && !link)))
      return null
    let title
    if (!pin && video) {
      if (detail && document.querySelector(playerSelector) && !el.closest(playerSelector)) return null
      title =
        card?.querySelector('.bili-video-card__info--tit,h3,.title,.bili-dyn-title__text') ||
        (!card && document.querySelector('#viewbox_report h1,.video-info-title h1,h1.video-title,h1'))
      // There is no overlay fallback while the SPA is replacing its heading.
      if (!title || title.closest(playerSelector)) return null
    }
    const root = title?.parentElement || el.closest('picture')?.parentElement || el.parentElement
    if (!root || (!title && root === document.body) || /^(IMG|VIDEO|AUDIO|INPUT)$/.test(root.tagName))
      return null
    const image = video
      ? el.poster || (!card && document.querySelector('meta[property="og:image"]')?.content)
      : el.currentSrc || el.src
    const img = Sources.media(image, platform)
    if (!video && !img) return null
    if (
      !video &&
      el.closest('header,nav,.avatar,.reply-item,.comment-container,[data-test-id="user-avatar"]')
    )
      return null
    return { root, post, card, img, video, title }
  }
  function mount(el, data) {
    const { root, post, video, card, title: heading } = data
    const host = document.createElement('div')
    host.className = 'shizhen-extra'
    const shadow = host.attachShadow({ mode: 'closed' })
    shadow.adoptedStyleSheets = [style, Bridge.attach(host)]
    const bar = document.createElement('div'),
      tip = document.createElement('div')
    bar.className = 'bar'
    tip.className = 'tip'
    tip.setAttribute('role', 'status')
    shadow.append(bar, tip)
    const old = root.style.position,
      relative = !heading && getComputedStyle(root).position === 'static'
    const restore = []
    if (heading) {
      host.dataset.title = ''
      tip.setAttribute('popover', 'manual')
      const flex = getComputedStyle(root).display.includes('flex')
      for (const [prop, value] of Object.entries(
        flex ? { flexShrink: '1', minWidth: '0' } : { display: 'inline' },
      )) {
        const initial = heading.style[prop]
        heading.style[prop] = value
        const applied = heading.style[prop]
        restore.push(() => {
          if (heading.style[prop] === applied) heading.style[prop] = initial
        })
      }
      heading.after(host)
    } else {
      if (relative) root.style.position = 'relative'
      root.append(host)
    }
    function dismiss() {
      if (heading && tip.matches(':popover-open')) tip.hidePopover()
    }
    function hint(info) {
      tip.textContent = info
      if (!heading) return
      if (!info || !host.isConnected || fullscreen()) return dismiss()
      const r = host.getBoundingClientRect()
      tip.style.top = r.bottom + 4 + 'px'
      tip.style.left = Math.max(8, Math.min(r.left, innerWidth - 290)) + 'px'
      if (!tip.matches(':popover-open')) tip.showPopover()
    }
    if (heading) window.addEventListener('scroll', dismiss, { passive: true, capture: true })
    let busy = false,
      timer = 0,
      hold = false
    const quiet = () =>
      host.toggleAttribute('data-quiet', !video && !busy && !hold && !root.matches(':hover'))
    root.addEventListener('mouseenter', quiet)
    root.addEventListener('mouseleave', quiet)
    quiet()
    for (const type of ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'dblclick'])
      bar.addEventListener(type, (e) => e.stopPropagation())
    function button(mode, label) {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = label
      bar.append(b)
      b.onclick = async (e) => {
        e.preventDefault()
        e.stopImmediatePropagation()
        if (!e.isTrusted || busy || !el.isConnected) return
        busy = true
        hold = true
        clearTimeout(timer)
        quiet()
        for (const x of bar.children) {
          x.disabled = true
          x.dataset.state = ''
          x.textContent = x.title
        }
        b.dataset.state = 'busy'
        b.textContent = '采集中…'
        hint('')
        const mark = crypto.randomUUID()
        try {
          if (!Bridge.api()) throw Error('请刷新页面')
          const now = identify(el)
          if (!now || now.post.id !== post.id) throw Error('作品已切换，请重新选择')
          const title =
            el.alt ||
            card?.querySelector('h3,.title')?.textContent ||
            (!card && document.querySelector('h1')?.textContent) ||
            el.title ||
            ''
          const author =
            card?.querySelector('.bili-video-card__info--author,.bili-dyn-title__text')?.textContent ||
            (!card && document.querySelector('.up-name')?.textContent) ||
            ''
          const src = [el.currentSrc, el.src, ...Array.from(el.querySelectorAll('source'), (s) => s.src)]
            .map((s) => Sources.media(s, platform, true))
            .find(Boolean)
          const url = mode === 'video' ? src : now.img
          if (mode === 'frame') {
            if (!el.videoWidth || el.readyState < 2 || el.mediaKeys) throw Error('请先播放可用视频')
            const canvas = document.createElement('canvas')
            const scale = Math.min(1, 3840 / Math.max(el.videoWidth, el.videoHeight))
            canvas.width = Math.round(el.videoWidth * scale)
            canvas.height = Math.round(el.videoHeight * scale)
            try {
              canvas.getContext('2d').drawImage(el, 0, 0, canvas.width, canvas.height)
            } catch {
              throw Error('当前视频禁止读取画面')
            }
            let frame
            try {
              frame = canvas.toDataURL('image/jpeg', 0.96)
            } catch {
              throw Error('当前播放器不允许读取画面，可以收封面')
            }
            if (frame.length > 12 * 1024 * 1024) throw Error('该帧体积过大')
            const res = await chrome.runtime.sendMessage({
              type: 'extra-save',
              mark,
              note: {
                website: post.website,
                title,
                author,
                mode,
                frame,
                at: Math.round(el.currentTime * 1000),
              },
            })
            if (!res?.ok) throw Error(res?.error || '未收到确认')
            b.textContent = res.label
          } else {
            el.setAttribute('data-sz-media', mark)
            const res = await chrome.runtime.sendMessage({
              type: 'extra-save',
              mark,
              note: { website: post.website, title, author, mode, url },
            })
            if (!res?.ok) throw Error(res?.error || '未收到确认')
            b.textContent = res.label
            hint(res.notice || '')
          }
          b.dataset.state = 'done'
        } catch (err) {
          b.dataset.state = 'fail'
          b.textContent = '点击重试'
          hint(Bridge.error(err))
        } finally {
          el.removeAttribute('data-sz-media')
          busy = false
          for (const x of bar.children) x.disabled = false
          timer = setTimeout(
            () => {
              hold = false
              hint('')
              for (const x of bar.children) {
                x.textContent = x.title
                x.dataset.state = ''
              }
              quiet()
            },
            tip.textContent ? 6800 : 2400,
          )
        }
      }
      b.title = label
    }
    if (video) {
      button('video', '收视频')
      if (data.img) button('cover', '收封面')
      button('frame', '收当前帧')
    } else if (!pin && post.id.match(/^(BV|av)/i)) button('cover', '收封面')
    else button('one', '收图片')
    mounted.set(el, {
      id: post.id,
      host,
      root,
      heading,
      hasCover: !!data.img,
      hide(value) {
        host.toggleAttribute('data-screen-hidden', value)
        if (value) dismiss()
      },
      dispose() {
        dismiss()
        if (heading) window.removeEventListener('scroll', dismiss, true)
        for (const undo of restore) undo()
        clearTimeout(timer)
        host.remove()
        root.removeEventListener('mouseenter', quiet)
        root.removeEventListener('mouseleave', quiet)
        if (relative && root.style.position === 'relative') root.style.position = old
      },
    })
  }
  watchTargets(selector, ['src', 'srcset', 'poster', 'href', 'data-test-id', 'content'], (nodes) => {
    const wanted = new Map(),
      parents = new Set()
    if (Sources.site(location.href) === platform)
      for (const el of nodes) {
        const r = el.getBoundingClientRect()
        if (
          (pin || el.tagName !== 'VIDEO') &&
          (r.width < 112 ||
            r.height < 85 ||
            r.bottom < 0 ||
            r.top > innerHeight ||
            r.right < 0 ||
            r.left > innerWidth)
        )
          continue
        if (!r.width || !r.height) continue
        const data = identify(el)
        if (!data || parents.has(data.root)) continue
        if (!data.video && data.root.querySelector('video')) continue
        parents.add(data.root)
        wanted.set(el, data)
      }
    for (const [el, ui] of mounted)
      if (
        !ui.host.isConnected ||
        wanted.get(el)?.post.id !== ui.id ||
        wanted.get(el)?.root !== ui.root ||
        wanted.get(el)?.title !== ui.heading ||
        (ui.heading && !!wanted.get(el)?.img !== ui.hasCover)
      ) {
        ui.dispose()
        mounted.delete(el)
      }
    for (const [el, data] of wanted) if (!mounted.has(el)) mount(el, data)
    if (!pin) watchScreen()
  })
})()
