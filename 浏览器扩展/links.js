'use strict'
function parsePost(raw) {
  try {
    const u = new URL(raw)
    if (!/^https:\/\/(?:www\.)?(?:x|twitter)\.com$/.test(u.origin) || u.username || u.password) return
    const m = u.pathname.match(/^\/([a-z0-9_]{1,30}|i\/web)\/status\/(\d{1,24})(?:\/|$)/i)
    if (m)
      return {
        author: m[1].startsWith('i/') || m[1] === 'i' ? '' : m[1],
        id: m[2],
        url: 'https://x.com/' + m[1] + '/status/' + m[2],
      }
  } catch {}
}
