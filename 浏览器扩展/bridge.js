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
  @media(prefers-reduced-motion:no-preference){
    button{transition:transform 130ms cubic-bezier(.23,1,.32,1),background-color 150ms ease}
    button:active:not(:disabled){transform:scale(.96)}
    button[data-state="busy"]::after{animation:shine 1.3s linear infinite}
    button[data-state="done"] svg{animation:ack 200ms cubic-bezier(.23,1,.32,1)}
    .tip:not(:empty),.notice:not(:empty){animation:reveal 160ms cubic-bezier(.23,1,.32,1)}
    @media(hover:hover){button:hover:not(:disabled) svg{transform:translateY(1px)}}
  }
  @keyframes reveal{from{opacity:0;transform:translateY(-3px)}}
  @keyframes shine{from{transform:translateX(-100%)}to{transform:translateX(100%)}}
  @keyframes ack{from{opacity:.4;transform:translateY(-3px) scale(.94)}}
  @media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}
  `)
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
  return { api, listen, error, attach }
})()
