'use strict'
// An already open document may outlive its extension context after a reload.
const Bridge = (() => {
  const build = chrome.runtime.getManifest().version
  const api = () => {
    try {
      const r = globalThis.chrome?.runtime
      return r?.id && r?.onMessage?.addListener && r?.sendMessage ? r : null
    } catch {
      return null
    }
  }
  function listen(listener) {
    const r = api()
    if (!r) throw Error('拾帧已更新，请刷新此页')
    r.onMessage.addListener(listener)
    return () => {
      try {
        r.onMessage.removeListener(listener)
      } catch {}
    }
  }
  const motion = new CSSStyleSheet()
  motion.replaceSync(`
  button{position:relative;isolation:isolate;overflow:hidden}
  button[data-state="busy"]{background:#923f24}
  button[data-state="busy"]::after{content:"";position:absolute;inset:0;background:linear-gradient(110deg,transparent 20%,#fff3 50%,transparent 80%);pointer-events:none}
  button[data-state="done"] svg{color:#fff}
  button[data-state="busy"]::before{content:"";position:absolute;inset:auto 0 0;height:2px;pointer-events:none;background:currentColor;transform-origin:left;transform:scaleX(var(--received,0))}
  @media(prefers-reduced-motion:no-preference){
    button{transition:transform 130ms cubic-bezier(.23,1,.32,1),background-color 150ms ease}
    button:active:not(:disabled){transform:scale(.96)}
    button[data-state="busy"]::before{transition:transform 260ms linear}
    button[data-state="done"]{animation:confirmSave 280ms cubic-bezier(.23,1,.32,1)}
    button svg{transition:transform 170ms cubic-bezier(.23,1,.32,1)}
    button[data-state="busy"]::after{animation:shine 1.5s linear infinite}
    button[data-state="busy"]{font-variant-numeric:tabular-nums}
    button[data-state="fail"]{animation:reveal 160ms cubic-bezier(.23,1,.32,1)}
    button[data-state="done"] svg{animation:ack 200ms cubic-bezier(.23,1,.32,1)}
    .tip:not(:empty),.notice:not(:empty){animation:reveal 160ms cubic-bezier(.23,1,.32,1)}
    @media(hover:hover){button:hover:not(:disabled) svg{transform:translateY(1px)}}
  }
  @keyframes confirmSave{from{transform:scale(.97)}55%{transform:scale(1.03)}to{transform:none}}
  @keyframes reveal{from{opacity:0;transform:translateY(-3px)}}
  @keyframes shine{from{transform:translateX(-100%)}to{transform:translateX(100%)}}
  @keyframes ack{from{opacity:.4;transform:translateY(-3px) scale(.94)}}
  @media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
  `)
  function meter(button, label) {
    const match = label?.match(/(\d{1,3})%$/)
    button.style.setProperty('--received', match ? Math.min(1, Number(match[1]) / 100) : 0)
  }
  function attach(host) {
    own.add(host)
    host.dataset.szBuild = build
    return motion
  }
  function error(e) {
    return !api() || /context invalidated|onMessage|receiving end does not exist/i.test(e?.message)
      ? '拾帧已更新，请刷新此页后采集'
      : e?.message || '连接已中断，请重新打开作品'
  }
  // A previous isolated world can leave closed shadow trees behind. Keep its
  // hosts connected so the old observer will not recreate them on every scroll.
  const own = new WeakSet()
  const stale = '.shizhen-mount,.shizhen-pictures,.shizhen-extra'
  function retire(node) {
    if (own.has(node) || !node.isConnected || node.parentElement?.hasAttribute('data-sz-retired')) return
    const wrapper = document.createElement('span')
    wrapper.setAttribute('data-sz-retired', '')
    wrapper.inert = true
    wrapper.style.setProperty('display', 'none', 'important')
    node.before(wrapper)
    wrapper.append(node)
  }
  document.querySelectorAll(stale).forEach(retire)
  const observer = new MutationObserver((changes) => {
    if (!api()) {
      observer.disconnect()
      return
    }
    for (const change of changes)
      for (const node of change.addedNodes) {
        if (node.nodeType === 1 && node.matches(stale)) retire(node)
      }
  })
  observer.observe(document.documentElement, { childList: true, subtree: true })
  globalThis.__shizhenVersion = build
  const bindings = new WeakMap()
  function bind(host, root, mode, button, run) {
    const actions = bindings.get(host) || []
    actions.push({ root, mode, run })
    bindings.set(host, actions)
    button.addEventListener('click', (e) => {
      e.preventDefault()
      e.stopImmediatePropagation()
      if (e.isTrusted) run()
    })
  }
  function visible() {
    const entries = []
    for (const host of document.querySelectorAll(stale)) {
      if (!bindings.has(host) || host.hasAttribute('data-screen-hidden')) continue
      for (const entry of bindings.get(host)) {
        const { root } = entry
        if (!root.isConnected || !root.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))
          continue
        const r = root.getBoundingClientRect()
        const left = Math.max(r.left, 0),
          right = Math.min(innerWidth, r.right),
          top = Math.max(r.top, 0),
          bottom = Math.min(innerHeight, r.bottom)
        if (right <= left || bottom <= top) continue
        const x = (left + right) / 2,
          y = (top + bottom) / 2
        const hit = document.elementFromPoint(x, y)
        if (!root.contains(hit) && !root.parentElement?.contains(hit)) continue
        const player = root.matches('video') ? root : root.querySelector('video')
        const score =
          (root.matches(':hover') ? 4 : 0) +
          (player?.paused === false ? 2 : 0) +
          ((right - left) * (bottom - top)) / (innerWidth * innerHeight)
        entries.push({ ...entry, score })
      }
    }
    return entries.sort((a, b) => b.score - a.score)
  }
  let last = 0
  listen((msg, sender, reply) => {
    if (sender.id !== api()?.id || sender.tab || !['shortcut', 'inspect-controls'].includes(msg?.type)) return
    const choices = visible()
    if (msg.type === 'inspect-controls') {
      reply({ version: build, count: new Set(choices.map((e) => e.root)).size })
      return
    }
    const field = document.activeElement
    if (
      document.hidden ||
      field?.isContentEditable ||
      field?.matches('input,textarea,select,[role=textbox]') ||
      Date.now() - last < 550
    ) {
      reply({ ok: false })
      return
    }
    const next = choices.find((entry) => entry.mode === msg.mode)
    if (next) {
      last = Date.now()
      next.run(true)
    }
    reply({ ok: !!next })
  })
  return { api, listen, error, attach, bind, meter }
})()
