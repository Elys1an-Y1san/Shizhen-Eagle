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
require('./update.cjs').authenticate(envelope)
fs.writeFileSync(process.argv[2], JSON.stringify(envelope))
