'use strict'
// Optional Native Messaging host. No URLs, code or paths are accepted from messages.
const fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os'),
  crypto = require('node:crypto')
const repo = 'https://github.com/Elys1an-Y1san/Shizhen-Eagle'
const host = 'io.shizhen.eagle',
  base = path.join(os.homedir(), '.shizhen-eagle')
const publicKey = fs.readFileSync(path.join(__dirname, 'publisher.pem'))
const manifest = (dir) => JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'))
const version = (v) => /^\d{1,5}\.\d{1,5}\.\d{1,5}$/.test(v) && v.split('.').every((x) => +x < 65536)
function newer(a, b) {
  if (!version(a) || !version(b)) throw Error('版本格式错误')
  const A = a.split('.'),
    B = b.split('.')
  for (let i = 0; i < 3; i++) if (+A[i] !== +B[i]) return +A[i] > +B[i]
  return false
}
function authenticate(envelope) {
  const bytes = Buffer.from(envelope.payload, 'base64')
  if (!crypto.verify(null, bytes, publicKey, Buffer.from(envelope.signature, 'base64')))
    throw Error('更新签名无效，已拒绝安装')
  const pack = JSON.parse(bytes)
  if (pack.product !== host || !version(pack.version)) throw Error('更新包身份不符')
  return pack
}
function install(dir, envelope) {
  const pack = authenticate(envelope)
  const current = manifest(dir)
  if (!newer(pack.version, current.version)) return { ok: true, updated: false }
  if (current.short_name !== '拾帧' || current.background?.service_worker !== 'worker.js')
    throw Error('当前目标不是拾帧')
  const stage = fs.mkdtempSync(path.join(path.dirname(dir), '.shizhen-'))
  const backup = dir + '.previous'
  try {
    for (const [name, value] of Object.entries(pack.files)) {
      if (!/^[a-z0-9_-]+\.(js|html|css|json|svg|png)$/i.test(name)) throw Error('安装包包含不支持的文件')
      fs.writeFileSync(path.join(stage, name), Buffer.from(value, 'base64'), { flag: 'wx' })
    }
    const next = manifest(stage)
    if (next.version !== pack.version || next.short_name !== current.short_name || next.key !== current.key)
      throw Error('更新版本与扩展身份不符')
    for (const field of [
      'permissions',
      'host_permissions',
      'optional_permissions',
      'optional_host_permissions',
    ]) {
      if ((next[field] || []).some((p) => !(current[field] || []).includes(p)))
        throw Error('新版需要新增权限，请手动升级')
    }
    if (
      fs
        .readdirSync(dir)
        .some((f) => !Object.hasOwn(pack.files, f) && !['.DS_Store', '_metadata'].includes(f))
    )
      throw Error('目录含额外文件，请手动升级')
    if (fs.existsSync(backup)) {
      if (
        fs.lstatSync(backup).isSymbolicLink() ||
        manifest(backup).short_name !== '拾帧' ||
        !fs.existsSync(path.join(backup, '.shizhen-backup'))
      )
        throw Error('备份目录冲突')
      for (const entry of fs.readdirSync(backup, { withFileTypes: true })) {
        if (
          !entry.isFile() ||
          (!Object.hasOwn(pack.files, entry.name) && !['.DS_Store', '.shizhen-backup'].includes(entry.name))
        )
          throw Error('备份目录有额外文件，请手动处理')
      }
      fs.rmSync(backup, { recursive: true })
    }
    if (fs.lstatSync(dir).isSymbolicLink()) throw Error('安装目录不能是链接')
    fs.renameSync(dir, backup)
    try {
      fs.renameSync(stage, dir)
    } catch (e) {
      fs.renameSync(backup, dir)
      throw e
    }
    fs.writeFileSync(path.join(backup, '.shizhen-backup'), 'backup')
    return { ok: true, updated: true }
  } finally {
    fs.rmSync(stage, { recursive: true, force: true })
  }
}
function setup(id, target) {
  if (!/^[a-p]{32}$/.test(id)) throw Error('请复制扩展「更新」页显示的 32 位 ID')
  const dir = fs.realpathSync(target)
  if (manifest(dir).short_name !== '拾帧') throw Error('目录不匹配')
  fs.mkdirSync(base, { recursive: true, mode: 0o700 })
  const win = process.platform === 'win32',
    mac = process.platform === 'darwin'
  const runner = path.join(base, win ? 'host.cmd' : 'host')
  for (const name of ['update.cjs', 'publisher.pem'])
    fs.copyFileSync(path.join(__dirname, name), path.join(base, name))
  const shellQuote = (s) => "'" + s.replaceAll("'", "'\\''") + "'"
  const script = path.join(base, 'update.cjs')
  fs.writeFileSync(
    runner,
    win
      ? '@echo off\r\n"' + process.execPath + '" "' + script + '" %*\r\n'
      : '#!/bin/sh\nexec ' + shellQuote(process.execPath) + ' ' + shellQuote(script) + ' "$@"\n',
    { mode: 0o700 },
  )
  const cfg = path.join(base, 'targets.json')
  const targets = fs.existsSync(cfg) ? JSON.parse(fs.readFileSync(cfg)) : {}
  targets[id] = dir
  fs.writeFileSync(cfg, JSON.stringify(targets))
  const data = JSON.stringify({
    name: host,
    description: 'Shizhen signed updates',
    type: 'stdio',
    path: runner,
    allowed_origins: Object.keys(targets).map((k) => 'chrome-extension://' + k + '/'),
  })
  if (win) {
    const dest = path.join(base, host + '.json')
    fs.writeFileSync(dest, data)
    for (const key of ['Google\\Chrome', 'Microsoft\\Edge', 'Chromium'])
      require('node:child_process').execFileSync('reg.exe', [
        'add',
        'HKCU\\Software\\' + key + '\\NativeMessagingHosts\\' + host,
        '/ve',
        '/t',
        'REG_SZ',
        '/d',
        dest,
        '/f',
      ])
  } else {
    const browsers = mac
      ? ['Google/Chrome', 'Microsoft Edge', 'Chromium', 'BraveSoftware/Brave-Browser']
      : ['google-chrome', 'microsoft-edge', 'chromium', 'BraveSoftware/Brave-Browser']
    let registered = 0
    for (const browser of browsers) {
      const root = path.join(os.homedir(), mac ? 'Library/Application Support' : '.config', browser)
      if (!fs.existsSync(root)) continue
      try {
        const dest = path.join(root, 'NativeMessagingHosts')
        fs.mkdirSync(dest, { recursive: true })
        fs.writeFileSync(path.join(dest, host + '.json'), data)
        registered++
        console.log('Registered:', browser)
      } catch {
        console.error('Cannot register:', browser)
      }
    }
    if (!registered) throw Error('未能注册到当前用户的浏览器目录')
  }
}
async function execute(origin, msg) {
  const id = /^chrome-extension:\/\/([a-p]{32})\/$/.exec(origin)?.[1]
  if (!id) throw Error('扩展身份无效')
  const dir = JSON.parse(fs.readFileSync(path.join(base, 'targets.json')))[id]
  if (
    !dir ||
    fs.realpathSync(dir) !== dir ||
    manifest(dir).version !== msg.version ||
    manifest(dir).short_name !== '拾帧'
  )
    throw Error('请重新绑定安装目录')
  if (msg.action === 'status') return { ok: true }
  if (msg.action !== 'update') throw Error('未知命令')
  const res = await fetch(repo + '/releases/latest/download/shizhen-update.json', {
    signal: AbortSignal.timeout(45000),
  })
  if (!res.ok) throw Error('下载更新失败')
  const chunks = []
  let size = 0
  for await (const chunk of res.body) {
    size += chunk.length
    if (size > 8 * 1024 * 1024) throw Error('更新文件大小异常')
    chunks.push(chunk)
  }
  return install(dir, JSON.parse(Buffer.concat(chunks)))
}
function listen() {
  let data = Buffer.alloc(0)
  const respond = (result) => {
    const body = Buffer.from(JSON.stringify(result)),
      n = Buffer.alloc(4)
    n.writeUInt32LE(body.length)
    process.stdout.write(Buffer.concat([n, body]), () => process.exit(0))
  }
  process.stdin.on('data', (chunk) => {
    data = Buffer.concat([data, chunk])
    if (data.length < 4) return
    const n = data.readUInt32LE()
    if (n > 2048) process.exit(1)
    if (data.length < 4 + n) return
    process.stdin.pause()
    Promise.resolve()
      .then(() => execute(process.argv[2], JSON.parse(data.subarray(4, 4 + n))))
      .then(respond, (e) =>
        respond({
          ok: false,
          error: /[\u4e00-\u9fa5]/.test(e.message) ? e.message : '更新失败，请检查网络和安装目录',
        }),
      )
  })
}
if (require.main === module) {
  if (process.argv[2] === 'setup')
    setup(process.argv[3], process.argv[4] || path.join(__dirname, '../浏览器扩展'))
  else listen()
}
module.exports = { install, authenticate, newer }
