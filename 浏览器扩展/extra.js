'use strict'
;(() => {
  const platform = Sources.site(location.href),
    pin = platform === 'pin'
  const selector = pin ? 'img[src*="pinimg.com"],video' : 'img[src*="hdslb.com"],video'
  const mounted = new Map()
  const style = new CSSStyleSheet()
  style.replaceSync(`
 :host{position:absolute!important;left:10px!important;top:10px!important;z-index:500!important;display:block!important;max-width:calc(100% - 20px)!important;pointer-events:none!important}
 .bar{display:flex;flex-wrap:wrap;gap:5px}
 button{pointer-events:auto;color:white;cursor:pointer;padding:0 10px;border:1px solid #fff6;min-height:32px;font:600 12px/1.4 system-ui;border-radius:10px;box-shadow:0 2px 8px #1114;background:#1b211fef}
 button:focus-visible{outline:2px solid white;outline-offset:2px}
 button[data-state=done]{background:#076550}button[data-state=fail]{background:#963821}
 .tip:not(:empty){color:white;background:#161b1cee;max-width:205px;border-radius:8px;padding:7px;margin-top:5px;font:12px/1.55 system-ui}
 @media(hover:hover){:host([data-quiet]) .bar:not(:focus-within){opacity:0;pointer-events:none}:host([data-quiet]) button{pointer-events:none}button:hover{background:#ac4422}}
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
    const player =
      !pin && video && el.closest('#bilibili-player,.bpx-player-container,.bpx-player-video-wrap')
    const root = player || el.closest('picture')?.parentElement || el.parentElement
    if (!root || root === document.body || /^(IMG|VIDEO|AUDIO|INPUT)$/.test(root.tagName)) return null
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
    return { root, post, card, img, video }
  }
  function mount(el, data) {
    const { root, post, video, card } = data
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
      relative = getComputedStyle(root).position === 'static'
    if (relative) root.style.position = 'relative'
    root.append(host)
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
        tip.textContent = ''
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
            tip.textContent = res.notice || ''
          }
          b.dataset.state = 'done'
        } catch (err) {
          b.dataset.state = 'fail'
          b.textContent = '点击重试'
          tip.textContent = Bridge.error(err)
        } finally {
          el.removeAttribute('data-sz-media')
          busy = false
          for (const x of bar.children) x.disabled = false
          timer = setTimeout(
            () => {
              hold = false
              tip.textContent = ''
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
      dispose() {
        clearTimeout(timer)
        host.remove()
        root.removeEventListener('mouseenter', quiet)
        root.removeEventListener('mouseleave', quiet)
        if (relative && root.style.position === 'relative') root.style.position = old
      },
    })
  }
  watchTargets(selector, ['src', 'srcset', 'poster', 'href', 'data-test-id'], (nodes) => {
    const wanted = new Map(),
      parents = new Set()
    if (Sources.site(location.href) === platform)
      for (const el of nodes) {
        const r = el.getBoundingClientRect()
        if (
          r.width < 112 ||
          r.height < 85 ||
          r.bottom < 0 ||
          r.top > innerHeight ||
          r.right < 0 ||
          r.left > innerWidth
        )
          continue
        const data = identify(el)
        if (!data || parents.has(data.root)) continue
        if (!data.video && data.root.querySelector('video')) continue
        parents.add(data.root)
        wanted.set(el, data)
      }
    for (const [el, ui] of mounted)
      if (!ui.host.isConnected || wanted.get(el)?.post.id !== ui.id || wanted.get(el)?.root !== ui.root) {
        ui.dispose()
        mounted.delete(el)
      }
    for (const [el, data] of wanted) if (!mounted.has(el)) mount(el, data)
  })
})()
