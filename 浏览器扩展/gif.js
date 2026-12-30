'use strict'
// GIF89a, per-frame weighted median-cut palette and GIF LZW. No remote codec.
class LoopGif {
  constructor(w, h) {
    this.w = w
    this.h = h
    this.parts = []
    this.bytes = 0
    this.push([
      71,
      73,
      70,
      56,
      57,
      97,
      w,
      w >> 8,
      h,
      h >> 8,
      0x70,
      0,
      0,
      0x21,
      0xff,
      11,
      ...new TextEncoder().encode('NETSCAPE2.0'),
      3,
      1,
      0,
      0,
      0,
    ])
  }
  push(a) {
    this.bytes += a.length
    if (this.bytes > 12 * 1024 * 1024) throw Error('GIF 体积过大')
    this.parts.push(a instanceof Uint8Array ? a : Uint8Array.from(a))
  }
  static colors(data) {
    const histogram = new Uint32Array(32768),
      rr = new Uint32Array(32768),
      gg = new Uint32Array(32768),
      bb = new Uint32Array(32768)
    const bins = [],
      ids = new Uint16Array(data.length / 4)
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i],
        g = data[i + 1],
        b = data[i + 2],
        k = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3)
      ids[i >>> 2] = k
      if (!histogram[k]++) bins.push(k)
      rr[k] += r
      gg[k] += g
      bb[k] += b
    }
    function box(colors) {
      let count = 0,
        r0 = 32,
        r1 = -1,
        g0 = 32,
        g1 = -1,
        b0 = 32,
        b1 = -1
      for (const k of colors) {
        const r = k >> 10,
          g = (k >> 5) & 31,
          b = k & 31
        count += histogram[k]
        r0 = Math.min(r, r0)
        r1 = Math.max(r, r1)
        g0 = Math.min(g, g0)
        g1 = Math.max(g, g1)
        b0 = Math.min(b, b0)
        b1 = Math.max(b, b1)
      }
      const range = [(b1 - b0) * 0.76, (g1 - g0) * 1.14, r1 - r0],
        max = Math.max(...range)
      return { colors, count, axis: 5 * range.indexOf(max), score: max * Math.sqrt(count) }
    }
    const groups = [box(bins)]
    while (groups.length < 256) {
      let ix = 0
      for (let i = 1; i < groups.length; i++) if (groups[i].score > groups[ix].score) ix = i
      const { score, axis, count, colors } = groups[ix]
      if (!score) break
      colors.sort((a, b) => ((a >> axis) & 31) - ((b >> axis) & 31))
      let mid = 0,
        weight = 0
      while (mid < colors.length - 1 && weight < count / 2) weight += histogram[colors[mid++]]
      groups[ix] = box(colors.slice(0, mid))
      groups.push(box(colors.slice(mid)))
    }
    const pal = new Uint8Array(768),
      map = new Uint8Array(32768)
    groups.forEach(({ colors, count }, i) => {
      let r = 0,
        g = 0,
        b = 0
      for (const k of colors) {
        r += rr[k]
        g += gg[k]
        b += bb[k]
        map[k] = i
      }
      pal.set([Math.round(r / count), Math.round(g / count), Math.round(b / count)], i * 3)
    })
    const pix = new Uint8Array(ids.length)
    for (let i = 0; i < ids.length; i++) pix[i] = map[ids[i]]
    return { pal, pix }
  }
  static lzw(pixels) {
    const out = new Uint8Array(2 * pixels.length + 32),
      dict = new Int32Array(16384)
    let next = 258,
      width = 9,
      buf = 0,
      bits = 0,
      n = 0
    const emit = (code) => {
      buf |= code << bits
      bits += width
      while (bits >= 8) {
        out[n++] = buf & 255
        buf >>>= 8
        bits -= 8
      }
      if (next === 1 << width && width < 12) width++
    }
    emit(256)
    let prefix = pixels[0]
    for (let i = 1; i < pixels.length; i++) {
      const ch = pixels[i],
        key = (prefix << 8) | ch
      let slot = ((prefix * 4051) ^ (ch * 251)) & 16383,
        found = false
      while (dict[slot]) {
        const entry = dict[slot]
        if (entry >>> 12 === key) {
          prefix = entry & 4095
          found = true
          break
        }
        slot = (slot + 1) & 16383
      }
      if (found) continue
      emit(prefix)
      if (next < 4096) dict[slot] = (key << 12) | next++
      else {
        emit(256)
        dict.fill(0)
        width = 9
        next = 258
      }
      prefix = ch
    }
    emit(prefix)
    emit(257)
    if (bits > 0) out[n++] = buf
    return out.subarray(0, n)
  }
  frame(rgba, delay) {
    const { w, h } = this
    if (rgba.length !== w * h * 4) throw Error('帧大小不匹配')
    const { pal, pix } = LoopGif.colors(rgba),
      data = LoopGif.lzw(pix)
    this.push([33, 249, 4, 4, delay, delay >> 8, 0, 0, 44, 0, 0, 0, 0, w, w >> 8, h, h >> 8, 135])
    this.push(pal)
    this.push([8])
    const blocks = new Uint8Array(data.length + Math.ceil(data.length / 255) + 1)
    let off = 0
    for (let i = 0; i < data.length; i += 255) {
      const block = data.subarray(i, i + 255)
      blocks[off++] = block.length
      blocks.set(block, off)
      off += block.length
    }
    this.push(blocks)
  }
  blob() {
    return new Blob([...this.parts, Uint8Array.of(59)], { type: 'image/gif' })
  }
}
if (typeof module !== 'undefined') module.exports = LoopGif
