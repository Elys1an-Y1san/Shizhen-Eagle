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
    performance,
    setTimeout,
    chrome: { runtime: { onMessage: { addListener() {} } } },
    fetch: async () => {
      throw Error('禁止实际网络请求')
    },
  })
  for (const file of ['transfer', ...files])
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

function updateFixture() {
  const state = {},
    listeners = {},
    requests = []
  const storage = {
    async set(data) {
      Object.assign(state, data)
    },
    async get() {
      return { ...state }
    },
    async remove(keys) {
      for (const key of keys) delete state[key]
    },
  }
  const ctx = vm.createContext({
    chrome: {
      storage: { local: storage },
      action: {
        async setBadgeText({ text }) {
          state.badge = text
        },
        async setBadgeBackgroundColor() {},
      },
      runtime: {
        getManifest: () => ({ version: '1.4.1' }),
        onStartup: {
          addListener(fn) {
            listeners.start = fn
          },
        },
        onInstalled: {
          addListener(fn) {
            listeners.install = fn
          },
        },
      },
    },
    fetch: async (url) => {
      requests.push(url)
      if (state.offline) throw Error('offline')
      return Response.json({
        tag_name: state.tag || 'v1.4.2',
        assets: [{ id: 1, state: 'uploaded', name: 'shizhen-update.json' }],
      })
    },
    Tasks: { active: 0 },
    LocalFiles: { entry: async () => null },
    AbortSignal,
    performance,
    setTimeout,
  })
  const api = vm.runInContext(
    fs.readFileSync(path.join(__dirname, '../浏览器扩展/updates.js'), 'utf8') + '\nUpdates',
    ctx,
  )
  return { listeners, api, requests, state, ctx }
}
test('每次启动一次检查，不触发安装，合并同时进行的检查', async () => {
  const { listeners, api, state, requests } = updateFixture()
  assert.equal(requests.length, 0)
  await Promise.all([listeners.start(), api.check()])
  assert.equal(requests.length, 1)
  assert.equal(state.badge, '↑')
  assert.equal((await api.apply('1.4.2')).needsFolder, true)
  await listeners.start()
  assert.equal(requests.length, 2)
  state.tag = 'v1.4.1'
  await listeners.start()
  assert.equal(state.badge, '')
})
test('离线保留上次检查结果，拒绝异常版本，采集中阻止更新', async () => {
  const { listeners, api, state, ctx } = updateFixture()
  await listeners.start()
  state.offline = true
  await listeners.start()
  assert.equal(state.updateState.latest, '1.4.2')
  assert.equal(state.badge, '↑')
  assert.match(state.updateNotice, /连接/)
  state.offline = false
  state.tag = 'v1.6.0-beta'
  await assert.rejects(api.check(), /稳定/)
  ctx.Tasks.active = 1
  await assert.rejects(api.apply('1.4.2'), /采集中/)
})
test('X 备用来源限定同一媒体，拒绝分片、其他帖子的视频和未知主机', async () => {
  const run = load(['links', 'media'])
  run(`const base='https://video.twimg.com/ext_tw_video/200/'
    const bad=base+'vid/1080x1920/bad.mp4',good=base+'vid/720x1280/good.mp4'
    const attempts=[]
    const get=async url=>{attempts.push(url);if(url!==good)throw Error('expired');return 'ok'}`)
  for (const url of [
    'https://video.twimg.com/ext_tw_video/201/vid/720x1280/good.mp4',
    'https://video.twimg.com/ext_tw_video/200/pl/seg/part.mp4',
    'https://example.org/ext_tw_video/200/vid/other.mp4',
  ]) {
    run('attempts.length=0')
    assert.equal((await run('Pick.read(bad,[' + JSON.stringify(url) + ',good],get)')).file, 'ok')
    assert.ok(run('attempts.length===2 && attempts[0]===bad && attempts[1]===good'))
  }
  assert.throws(
    () =>
      run(
        "Pick.choose({link:'https://x.com/i/status/123',multi:true,media:[{url:good},{url:good.replace('/200/','/201/')}]})",
      ),
    /多段视频/,
  )
})

test('B 站分轨只接受当前分 P 的视频和音频，拒绝其他来源与错配音轨', () => {
  const run = load(['sources', 'extra-worker'])
  run(`const base='https://cdn.bilivideo.com/upgcxcode/01/02/555/555-1-'
    const video=base+'30080.m4s?token=sample',audio=base+'30280.m4s'
    const info={cid:'555',quality:32,duration:60,video:[
      {id:80,codec:'avc1.640033',urls:[video]},
      {id:32,codec:'avc1.640033',urls:[base+'30032.m4s']}
    ],audio:[{id:30280,codec:'mp4a.40.2',urls:[audio]}]}`)
  assert.match(run("biliTracks(info,'page',true).video[0]"), /30032/)
  assert.match(run("biliTracks(info,'max',true).video[0]"), /30080/)
  assert.equal(run("Sources.biliTrack(audio,'555','video')"), '')
  assert.equal(run("Sources.biliTrack(video,'556','video')"), '')
  assert.equal(
    run("Sources.biliTrack(video.replace('bilivideo.com','bilivideo.com.example.org'),'555','video')"),
    '',
  )
  assert.equal(run("Sources.biliTrack(video.replace('https:', 'http:'),'555','video')"), '')
  assert.throws(
    () => run("biliTracks({...info,audio:[{id:30280,codec:'mp4a',urls:[video]}]},'max',true)"),
    /音轨/,
  )
})

test('按短边挑选，优先不超目标，缺档时使用最小可用版本', () => {
  const run = load([])
  run('const renditions=[{short:0},{short:1080},{short:540},{short:2160}]')
  assert.equal(run("Transfer.prefer(renditions,'720')[0].short"), 540)
  assert.equal(run("Transfer.prefer(renditions,'360')[0].short"), 540)
  assert.equal(run("Transfer.prefer([{short:0}],'1080').length"), 1)
  assert.equal(run("Transfer.prefer(renditions,'max')===renditions"), true)
})
test('503 可重试一次，403、Retry-After 和写入请求不重试', async () => {
  const run = load([])
  run("let calls=0,retries=0;fetch=async()=>new Response('',{status:++calls===1?503:200})")
  assert.equal((await run("Transfer.open('https://example.org',{},()=>retries++)")).status, 200)
  assert.equal(run('calls'), 2)
  assert.equal(run('retries'), 1)
  run("fetch=async()=>{calls++;return new Response('',{status:403})}")
  assert.equal((await run("Transfer.open('https://example.org',{})")).status, 403)
  run("fetch=async()=>{calls++;return new Response('',{status:503,headers:{'retry-after':'60'}})}")
  assert.equal((await run("Transfer.open('https://example.org',{})")).status, 503)
  await assert.rejects(run("Transfer.open('https://example.org',{method:'POST'})"))
  assert.equal(run('calls'), 4)
})
test('长度未知时只报告实收字节，长度已知时报告实际速度', async () => {
  const run = load([])
  run('let clock=0;performance={now:()=>clock+=500};const events=[]')
  await run("Transfer.reader(new Response('abc'),m=>events.push(m)).read()")
  await run("Transfer.reader(new Response('abcd',{headers:{'Content-Length':'4'}}),m=>events.push(m)).read()")
  assert.deepEqual(JSON.parse(run('JSON.stringify(events)')), [
    { stage: 'video', loaded: 3, total: 0, rate: 6 },
    { stage: 'video', loaded: 4, total: 4, rate: 8 },
  ])
})
test('旧版独立平台配置只读继承，未改动的设置不会回写', async () => {
  const run = load(['settings'])
  run(
    "const old={links:false,x:{folder:'user',quality:'720',gif:'mp4',relay:true,xPhotos:true},bili:{folder:'local:sample',quality:'max',tags:'a',naming:'id'}};chrome.storage={local:{get:async d=>({...d,...old})}}",
  )
  const opts = await run('settings()')
  assert.equal(opts.x.videoQuality, '720')
  assert.equal(opts.bili.videoQuality, 'max')
  assert.equal(opts.x.relay, true)
  assert.equal(opts.bili.folder, 'local:sample')
  assert.equal(opts.links, false)
  assert.equal(run('old.x.videoQuality'), undefined)
})

test('限流期间遵守重试时间，保留上次成功的版本和徽标，恢复后清除提示', async () => {
  const { api, ctx, state, requests } = updateFixture()
  await api.check()
  const normal = ctx.fetch
  for (const status of [403, 429]) {
    const previous = state.updateState
    const before = requests.length
    ctx.fetch = async (url) => {
      requests.push(url)
      const headers =
        status === 403
          ? { 'x-ratelimit-reset': String(Math.ceil(Date.now() / 1000) + 90) }
          : { 'retry-after': '90' }
      return new Response('', { status, headers })
    }
    await assert.rejects(api.check(), /GitHub.*重试/)
    assert.ok(state.updateRetryAt > Date.now() + 80000)
    assert.deepEqual(state.updateState, previous)
    assert.equal(state.badge, '↑')
    await assert.rejects(api.check(), /重试/)
    assert.equal(requests.length, before + 1)
    state.updateRetryAt = Date.now() - 1
    ctx.fetch = normal
    await api.check()
    assert.equal(state.updateNotice, '')
    assert.equal(state.updateRetryAt, undefined)
  }
})
test('升级复用刚刚检查的版本，不重复请求，拒绝损坏的签名包', async () => {
  const { api, ctx, requests } = updateFixture()
  ctx.LocalFiles.entry = async () => ({ queryPermission: async () => 'granted' })
  await api.check()
  ctx.Blob = Blob
  ctx.DOMException = DOMException
  ctx.fetch = async (url) => {
    requests.push(url)
    return new Response('not JSON')
  }
  await assert.rejects(api.apply('1.4.2'), /不完整/)
  assert.equal(requests.length, 2)
  assert.match(requests[1], /assets\/1$/)
  assert.equal(api.applying, false)
})

test('升级后重开一次新版教程，保留已有目标和设置', async () => {
  const source = fs.readFileSync(path.join(__dirname, '../浏览器扩展/worker.js'), 'utf8')
  const saved = { welcomeSeen: true, red: { folder: 'travel' }, lastPlatform: 'red' }
  const urls = []
  const chrome = {
    runtime: { getURL: (name) => 'extension/' + name },
    tabs: { create: async ({ url }) => urls.push(url) },
    storage: { local: { get: async () => saved, set: async (data) => Object.assign(saved, data) } },
  }
  const welcome = vm.runInNewContext(
    source.slice(
      source.indexOf('async function welcome('),
      source.indexOf('chrome.runtime.onInstalled.addListener'),
    ) + '\nwelcome',
    { chrome },
  )
  await welcome({ reason: 'chrome_update' })
  assert.equal(urls.length, 0)
  await welcome({ reason: 'update' })
  await welcome({ reason: 'update' })
  assert.deepEqual(urls, ['extension/welcome.html'])
  assert.equal(saved.red.folder, 'travel')
  assert.equal(saved.lastPlatform, 'red')
})
