'use strict'
// A single retry before receiving a response. This helper never handles uploads,
// library mutations or filesystem writes. Respect the original request deadline.
const Transfer = (() => {
  const sinks = new Map()
  function report(sink, stage, loaded = 0, total = 0, rate = 0) {
    if (!sink) return
    const info = { stage, loaded, total, rate }
    if (typeof sink === 'function') return sink(info)
    return chrome.runtime.sendMessage({ type: 'transfer', key: sink, info }).catch(() => {})
  }
  async function open(url, init, sink) {
    if (init.method && init.method !== 'GET') throw Error('仅支持读取')
    if (url.startsWith('data:')) return fetch(url, init)
    try {
      const res = await fetch(url, init)
      if (![408, 500, 502, 503, 504].includes(res.status) || res.headers.has('retry-after')) return res
      await res.body?.cancel().catch(() => {})
    } catch (e) {
      if (e.name !== 'TypeError' || init.signal?.aborted) throw e
    }
    await report(sink, 'retry')
    await new Promise((resolve) => setTimeout(resolve, 800))
    init.signal?.throwIfAborted()
    return fetch(url, init)
  }
  function reader(response, sink, stage = 'video') {
    const source = response.body.getReader()
    if (!sink) return source
    const total = response.headers.has('content-encoding')
      ? 0
      : Number(response.headers.get('content-length')) || 0
    const start = performance.now()
    let loaded = 0,
      last = -Infinity
    return {
      cancel: () => source.cancel(),
      async read() {
        const chunk = await source.read()
        if (!chunk.done) {
          loaded += chunk.value.byteLength
          const now = performance.now(),
            elapsed = (now - start) / 1000
          if (now - last >= 400 || loaded === total) {
            last = now
            await report(
              sink,
              stage,
              loaded,
              total >= loaded ? total : 0,
              elapsed >= 0.35 ? Math.round(loaded / elapsed) : 0,
            )
          }
        }
        return chunk
      },
    }
  }
  // One random channel per operation, bound to the originating frame or offscreen page.
  async function relay(tabId, sink, run) {
    const key = crypto.randomUUID()
    sinks.set(key, { tabId, sink })
    try {
      return await run(key)
    } finally {
      sinks.delete(key)
    }
  }
  function receive(msg, sender, reply) {
    const entry = sinks.get(msg.key)
    if (
      !entry ||
      sender.id !== chrome.runtime.id ||
      (entry.tabId == null
        ? sender.url !== chrome.runtime.getURL('convert.html')
        : sender.tab?.id !== entry.tabId || sender.frameId !== 0)
    )
      return
    Promise.resolve(entry.sink(msg.info)).then(
      () => reply(true),
      () => reply(false),
    )
    return true
  }
  // Prefer the highest advertised short edge within budget. When none
  // fits, use the smallest known rendition. Unknown sizes are never invented.
  function prefer(rows, quality) {
    if (!Number(quality)) return rows
    const known = rows.filter((r) => r.short > 0 && Number.isFinite(r.short))
    if (!known.length) return rows
    const within = known.filter((r) => r.short <= Number(quality))
    const list = within.length
      ? within
      : known.filter((r) => r.short === Math.min(...known.map((v) => v.short)))
    return list.sort((a, b) => b.short - a.short)
  }
  return { open, reader, report, relay, receive, prefer }
})()
