'use strict'
;(() => {
  const mounted = new Map()
  const players = '[data-testid="videoPlayer"],[data-testid="videoComponent"]'
  const selector =
    'video,img[src*="_video_thumb/"],img[src*="pbs.twimg.com/media/"][src*=".gif"],img[src*="pbs.twimg.com/media/"][src*="format=gif"]'
  const privateArea = () => /^\/(?:messages|i\/chat)(?:\/|$)/.test(location.pathname)
  const el = (t, c, v) => {
    const n = document.createElement(t)
    n.className = c
    if (v) n.textContent = v
    return n
  }
  const theme = new CSSStyleSheet()
  theme.replaceSync(
    ':host{all:initial!important;position:absolute!important;top:10px!important;left:10px!important;display:block!important;z-index:195!important;width:max-content!important;max-width:90%!important;pointer-events:none!important;direction:ltr!important}' +
      'svg{color:#ffb291}button:disabled svg{color:inherit}button:hover svg{color:white}@media(prefers-reduced-motion:reduce){*{transition:none!important}}' +
      'button{pointer-events:auto;cursor:pointer;display:flex;align-items:center;gap:6px;padding:0 11px;height:32px;font:600 12px/1 system-ui,"Microsoft YaHei",sans-serif;letter-spacing:.1px;border:1px solid #ffffff57;border-radius:11px;background:#17172acd;color:white;box-shadow:0 2px 8px #04091c30;backdrop-filter:blur(8px);transition:opacity .15s,background .15s;opacity:.96}' +
      'button:hover,button:focus-visible{opacity:1;background:#ad4626}button:focus-visible{outline:2px solid white;outline-offset:2px}' +
      'button[data-state=busy]{background:#ad4626}button[data-state=done]{background:#076550}button[data-state=fail]{background:#9a382a}' +
      'button:disabled{opacity:1;cursor:progress}svg{width:15px;height:15px}' +
      '.tip{color:#fff;font:500 12px/1.55 system-ui,"Microsoft YaHei",sans-serif;margin-top:6px;background:#121223f5;border-radius:9px;box-shadow:0 3px 14px #06041847;padding:8px 11px;max-width:224px;white-space:normal;overflow-wrap:anywhere}.tip:empty{display:none}',
  )
  function message(body) {
    return new Promise((resolve, reject) => {
      try {
        chrome.runtime.sendMessage(body, (result) => {
          if (!Bridge.api() || chrome.runtime.lastError || !result)
            reject(new Error('扩展已更新或连接中断，请刷新 X 页面'))
          else if (!result.ok) reject(new Error(result.error))
          else resolve(result)
        })
      } catch {
        reject(new Error('请刷新 X 页面后重试'))
      }
    })
  }
  function attach(root) {
    const host = el('div', 'shizhen-mount')
    const shadow = host.attachShadow({ mode: 'closed' })
    shadow.adoptedStyleSheets = [theme, Bridge.attach(host)]
    const button = el('button', ''),
      text = el('span', '', '收视频'),
      tip = el('div', 'tip')
    button.type = 'button'
    button.title = '保存当前视频或 GIF'
    tip.setAttribute('role', 'status')
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    icon.setAttribute('viewBox', '0 0 24 24')
    icon.setAttribute('aria-hidden', 'true')
    const path = document.createElementNS(icon.namespaceURI, 'path')
    for (const [k, v] of Object.entries({
      d: 'M12 3v12m-5-5 5 5 5-5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2.1',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    }))
      path.setAttribute(k, v)
    icon.append(path)
    button.append(icon, text)
    shadow.append(button, tip)
    const old = root.style.position
    const relative = getComputedStyle(root).position === 'static'
    if (relative) root.style.position = 'relative'
    root.append(host)
    let timeout
    function display(state, label, info = '') {
      button.dataset.state = state
      text.textContent = label
      tip.textContent = info
      clearTimeout(timeout)
      if (state !== 'busy' && state)
        timeout = setTimeout(() => display('', '收视频'), state === 'fail' ? 6600 : 3600)
    }
    for (const event of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick'])
      button.addEventListener(event, (e) => e.stopPropagation())
    button.addEventListener('click', async (e) => {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (!e.isTrusted || button.disabled || privateArea()) return
      if (!Bridge.api()) {
        if (confirm('拾帧已更新，刷新此页后即可采集。现在刷新吗？')) location.reload()
        return
      }
      button.disabled = true
      let unlisten
      const mark = crypto.randomUUID()
      root.setAttribute('data-shizhen-pick', mark)
      const progress = (msg) => {
        if (msg.type === 'progress' && msg.mark === mark) display('busy', msg.label)
      }
      try {
        display('busy', '正在识别…')
        unlisten = Bridge.listen(progress)
        const result = await message({ type: 'collect', mark })
        display('done', result.label, result.notice)
      } catch (err) {
        display('fail', '点击重试', Bridge.error(err))
      } finally {
        try {
          unlisten?.()
        } catch {}
        if (root.getAttribute('data-shizhen-pick') === mark) root.removeAttribute('data-shizhen-pick')
        button.disabled = false
      }
    })
    mounted.set(root, {
      host,
      dispose() {
        clearTimeout(timeout)
        host.remove()
        if (relative && root.style.position === 'relative') root.style.position = old
      },
    })
  }
  function scan(nodes) {
    const now = new Set()
    if (!privateArea())
      for (const node of nodes) {
        if (!node.matches(selector)) continue
        if (!node.closest('article,[data-testid="tweet"]') && !/\/status\/\d+/.test(location.pathname))
          continue
        const box = node.closest(players) || node.closest('[data-testid="tweetPhoto"]') || node.parentElement
        if (!box || box === document.body) continue
        let root = box
        const outer = box.parentElement?.closest(players)
        if (outer && outer.querySelectorAll('video').length <= 1) root = outer
        if (root.querySelectorAll('video').length > 1) root = node.parentElement
        if (!root) continue
        const group = node.closest('[data-testid="tweetPhoto"],a[href*="/video/"]')
        if (group && group.querySelectorAll('video').length === 1 && group.contains(root)) root = group
        if (node.tagName === 'IMG' && !root.querySelector('video')) {
          const post = node.closest('article,[data-testid="tweet"]')
          const poster = node.src.split('?')[0]
          if (
            Array.from(post?.querySelectorAll('video[poster]') || []).some(
              (v) => v.poster.split('?')[0] === poster,
            )
          )
            continue
        }
        now.add(root)
      }
    for (const root of nodes) {
      if (!root.matches(players)) continue
      if (
        privateArea() ||
        root.querySelector('video') ||
        root.querySelector(players) ||
        !root.closest('article') ||
        root.querySelector(selector)
      )
        continue
      if (![...now].some((a) => a.contains(root) || root.contains(a))) now.add(root)
    }
    // Some cards overlay a separate poster and player at the same coordinates.
    // Keep distinct tiles in a gallery, preferring the actual video when layered.
    const posts = new Map()
    for (const box of now) {
      const post = box.closest('article,[data-testid="tweet"]')
      if (!post) continue
      if (!posts.has(post)) posts.set(post, [])
      posts.get(post).push(box)
    }
    for (const boxes of posts.values()) {
      if (boxes.length < 2) continue
      const layers = []
      for (const box of boxes) {
        const r = box.getBoundingClientRect()
        if (!r.width || !r.height) continue
        const prev = layers.find(({ x, y }) => Math.abs(r.left - x) < 4 && Math.abs(r.top - y) < 4)
        if (!prev) layers.push({ box, x: r.left, y: r.top })
        else if (box.querySelector('video') && !prev.box.querySelector('video')) {
          now.delete(prev.box)
          prev.box = box
        } else now.delete(box)
      }
    }
    for (const [box, entry] of mounted) {
      if (!now.has(box) || !box.isConnected || !entry.host.isConnected) {
        entry.dispose()
        mounted.delete(box)
      }
    }
    for (const box of now) if (!mounted.has(box)) attach(box)
  }
  watchTargets(selector + ',' + players, ['src', 'poster', 'data-testid'], scan)
})()
