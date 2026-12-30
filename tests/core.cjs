const test = require('node:test'),
  assert = require('node:assert/strict'),
  vm = require('node:vm'),
  fs = require('node:fs'),
  path = require('node:path')
function load(files) {
  const ctx = vm.createContext({
    URL,
    Blob,
    Response,
    TextEncoder,
    crypto,
    AbortSignal,
    chrome: { runtime: { onMessage: { addListener() {} } } },
    fetch: async () => {
      throw Error('禁止实际网络请求')
    },
  })
  for (const file of files)
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../浏览器扩展', file + '.js'), 'utf8'), ctx)
  return (expr) => vm.runInContext(expr, ctx)
}
test('不完整的 206 响应在三个平台均被拒绝', async () => {
  const run = load(['links', 'media', 'mp4', 'douyin', 'dy-worker', 'red', 'red-video', 'convert'])
  run(
    "fetch=async()=>new Response(Uint8Array.from([0,0,0,24,102,116,121,112,109,112,52,50]),{status:206,headers:{'Content-Length':'12','Content-Range':'bytes 0-11/1024'}})",
  )
  await assert.rejects(
    run(
      "processFile({url:'https://video.twimg.com/ext_tw_video/100/vid/720x1280/source.mp4',wantGif:false})",
    ),
    /部分/,
  )
  await assert.rejects(
    run("processFile({url:'https://video.twimg.com/tweet_video/test.mp4',wantGif:true})"),
    /部分/,
  )
  assert.equal(
    (await run("readDyClip('https://abc.douyinvod.com/video/sample.mp4','','1234567890123456',1000,false)"))
      .error,
    'partial',
  )
  await assert.rejects(
    run("RedVideo.prepare([{url:'https://sns-video.xhscdn.com/stream/test.mp4',mp4:true,priority:5}])"),
    /部分/,
  )
})
test('拒绝截断的文件并允许完整的字节范围', () => {
  const run = load(['mp4'])
  assert.equal(run('completeMP4(new Uint8Array(12))'), false)
  assert.equal(
    run("expectedFileSize(new Response('abc',{status:206,headers:{'Content-Range':'bytes 0-2/3'}}))"),
    3,
  )
  assert.throws(() =>
    run("expectedFileSize(new Response('ab',{status:206,headers:{'Content-Range':'bytes 1-2/3'}}))"),
  )
})
test('不同目录同名图保留，轮播副本排除', () => {
  const run = load(['links', 'red'])
  assert.equal(
    run(
      "Xhs.selection({total:3,map:new Map(['a','b','a'].map((dir,i)=>[i,'https://sns-webpic.xhscdn.com/'+dir+'/1234567890123456.png?token='+i]))},'all').length",
    ),
    2,
  )
})
test('X 图片与视频使用相同的作者解析规则', () => {
  const run = load(['links', 'red', 'media'])
  for (const author of ['i', 'i/web', 'alice']) {
    const href = 'https://x.com/' + author + '/status/100/photo/1'
    for (const f of ['Pick.status', 'Xhs.xLink'])
      assert.equal(run(f + "('" + href + "').author"), author === 'alice' ? 'alice' : '')
  }
})
test('同一帖子按画质选择，禁止把不同作品混入', () => {
  const run = load(['links', 'red', 'media', 'mp4', 'red-video'])
  run(
    "var data={id:'1',found:[{url:'https://sns-video.xhscdn.com/stream/low.mp4',width:320,height:180,priority:6},{url:'https://sns-video.xhscdn.com/stream/high.mp4',width:1920,height:1080,priority:5}]}",
  )
  assert.match(run("RedVideo.candidates(data,'1','max')[0].url"), /high/)
  assert.match(run("RedVideo.candidates(data,'1','page')[0].url"), /low/)
  assert.throws(() => run("RedVideo.candidates(data,'2','max')"))
  run(
    "var p={link:'https://x.com/a/status/22',media:['720x1280','1080x1920'].map(size=>({url:'https://video.twimg.com/ext_tw_video/22/vid/'+size+'/a.mp4'}))}",
  )
  assert.equal(run("Pick.choose(p,'720').short"), 720)
  assert.equal(run("Pick.choose(p,'max').short"), 1080)
})
test('首个候选地址失效会继续检查同一作品的下个来源', async () => {
  const run = load(['links', 'red', 'mp4', 'red-video'])
  run("fetch=async()=>new Response('expired',{status:403})")
  assert.match(
    (
      await run(
        "RedVideo.prepare([{url:'https://sns-video.xhscdn.com/stream/first.mp4',priority:5,mp4:true},{url:'https://sns-video.xhscdn.com/stream/second.mp4',priority:6,mp4:true}])",
      )
    ).url,
    /second/,
  )
})
test('旧设置继承，独立设置不串平台', async () => {
  const run = load(['settings'])
  run(
    "chrome.storage={local:{get:async d=>({...d,folder:'abc',tags:'X,插画',dy:{folder:'def',tags:'动作'}})}}",
  )
  const o = await run('settings()')
  assert.equal(o.dy.folder, 'def')
  assert.equal(o.red.folder, 'abc')
  assert.equal(o.red.tags, '插画')
  assert.equal(o.x.tags, 'X,插画')
})
