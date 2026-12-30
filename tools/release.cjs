const fs = require('node:fs'),
  path = require('node:path'),
  crypto = require('node:crypto'),
  os = require('node:os')
const folder = path.join(__dirname, '../浏览器扩展')
const files = {}
for (const file of fs.readdirSync(folder).sort()) {
  if (!/^[a-z0-9_-]+\.(js|html|css|json|svg|png)$/i.test(file)) continue
  files[file] = fs.readFileSync(path.join(folder, file)).toString('base64')
}
const version = JSON.parse(Buffer.from(files['manifest.json'], 'base64')).version
const key = fs.readFileSync(path.join(os.homedir(), '.config/shizhen-release/Shizhen-Eagle.pem'))
const data = Buffer.from(JSON.stringify({ product: 'io.shizhen.eagle', version, files }))
const envelope = {
  payload: data.toString('base64'),
  signature: crypto.sign(null, data, key).toString('base64'),
}
const pub = fs.readFileSync(path.join(__dirname, 'publisher.pem'))
if (
  !crypto.verify(null, data, pub, Buffer.from(envelope.signature, 'base64')) ||
  !fs
    .readFileSync(path.join(folder, 'updates.js'), 'utf8')
    .includes(crypto.createPublicKey(pub).export({ type: 'spki', format: 'der' }).toString('base64'))
)
  throw Error('发布密钥与扩展不匹配')
fs.writeFileSync(process.argv[2], JSON.stringify(envelope))
