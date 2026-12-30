'use strict'
// Shared by the Douyin isolated script and the extension service worker.
function completeMP4(bytes) {
  if (bytes.length < 32) return false
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 0,
    header = false,
    movie = false,
    media = false
  while (offset + 8 <= bytes.length) {
    let length = view.getUint32(offset)
    const kind = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8))
    if (length === 1) {
      if (offset + 16 > bytes.length || view.getUint32(offset + 8) !== 0) return false
      length = view.getUint32(offset + 12)
      if (length < 16) return false
    } else if (!length) length = bytes.length - offset
    if (length < 8 || offset + length > bytes.length) return false
    if (kind === 'ftyp' && length >= 16) header = true
    if (kind === 'moov' && length > 8) movie = true
    if (kind === 'mdat' && length > 8) media = true
    offset += length
  }
  return header && movie && media && offset === bytes.length
}

// A 206 response is usable only if its range covers the entire object.
function expectedFileSize(response) {
  const size = Number(response.headers.get('content-length'))
  const range = response.headers.get('content-range')
  if (response.status === 206 || range) {
    const m = /^bytes 0-(\d+)\/(\d+)$/i.exec(range || '')
    if (!m || Number(m[1]) + 1 !== Number(m[2]) || (size && size !== Number(m[2])))
      throw Error('只收到部分文件，未发送')
    return Number(m[2])
  }
  return response.headers.has('content-encoding') ? 0 : size
}
