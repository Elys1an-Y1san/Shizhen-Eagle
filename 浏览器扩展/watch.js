'use strict'
// Keep a small index of candidate nodes. Scrolling never queries the full document.
function watchTargets(selector, attributes, render) {
  const nodes = new Set()
  const pending = new Set()
  let timer = 0,
    closed = false
  const add = (root) => {
    if (root.nodeType !== 1 || !root.isConnected) return
    if (root.matches(selector)) nodes.add(root)
    for (const node of root.querySelectorAll(selector)) nodes.add(node)
  }
  function refresh() {
    timer = 0
    if (!Bridge.api()) {
      observer.disconnect()
      closed = true
      return
    }
    for (const root of pending) add(root)
    pending.clear()
    for (const node of nodes) if (!node.isConnected || !node.matches(selector)) nodes.delete(node)
    render(nodes)
  }
  function schedule() {
    if (!closed && !timer) timer = setTimeout(refresh, 130)
  }
  const observer = new MutationObserver((records) => {
    let dirty = false
    for (const record of records) {
      if (record.type === 'attributes') {
        if (record.target.matches(selector)) nodes.add(record.target)
        if (record.attributeName === 'class') {
          if (!nodes.has(record.target) && !record.target.matches('.note-item,.swiper-slide,.dySwiperSlide'))
            continue
          if (record.target.matches('.note-item')) pending.add(record.target)
        }
        dirty = true
      } else {
        for (const node of record.addedNodes) {
          if (node.nodeType === 1 && !node.matches('.shizhen-mount,.shizhen-pictures,.shizhen-extra')) {
            pending.add(node)
            dirty = true
          }
        }
        if (record.removedNodes.length) dirty = true
      }
    }
    if (dirty) schedule()
  })
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: attributes,
  })
  window.addEventListener('scroll', schedule, { passive: true, capture: true })
  window.addEventListener('resize', schedule)
  window.addEventListener('popstate', schedule)
  window.navigation?.addEventListener('currententrychange', schedule)
  add(document.documentElement)
  refresh()
  return () => {
    closed = true
    clearTimeout(timer)
    observer.disconnect()
    window.removeEventListener('scroll', schedule, true)
    window.removeEventListener('resize', schedule)
    window.removeEventListener('popstate', schedule)
    window.navigation?.removeEventListener('currententrychange', schedule)
    nodes.clear()
    pending.clear()
  }
}
