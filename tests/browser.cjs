const { chromium } = require('playwright')
const assert = require('node:assert/strict'),
  fs = require('fs'),
  path = require('path'),
  os = require('os')
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'frames-'))
const ext = path.join(tmp, 'extension')
fs.cpSync(path.join(__dirname, '../浏览器扩展'), ext, { recursive: true })
// Expose only the test copy's controls for frame selection assertions.
for (const file of ['pictures.js', 'frames.js']) {
  const target = path.join(ext, file)
  fs.writeFileSync(target, fs.readFileSync(target, 'utf8').replace("mode: 'closed'", "mode: 'open'"))
}
// Isolate every worker and offscreen request, including after worker restarts.
const mock = `
const realFetch=self.fetch.bind(self); self.receipts=[];self.lib='素材库 A';self.deny=[];self.called=[];self.urls=[]
self.fetch=async (url,params={})=>{
 if(url.startsWith('data:'))return realFetch(url)
 const u=new URL(url)
 self.called.push(u.pathname);self.urls.push(u.href)
 const data=u.pathname==='/api/application/info'?{version:'4.0'}:{library:{path:'/mock/'+self.lib,name:self.lib},folders:[{name:'旅行',id:'travel'}]}
 if(u.hostname==='api.github.com')return Response.json({tag_name:'v1.7.1',draft:false,prerelease:false,assets:[{id:42,name:'shizhen-update.json',state:'uploaded'}]})
 if(u.pathname==='/api/folder/create'){self.folder=JSON.parse(params.body);return Response.json({status:'success',data:{id:'new'}})}
 if(self.folder&&data.folders)data.folders.push({id:'new',name:self.folder.name})
 if(u.pathname.startsWith('/api/')){
    if(u.pathname==='/api/item/addFromURL'){
      const row=JSON.parse(params.body)
      if(typeof document==='undefined')self.receipts.push({...row,lib:self.lib})
      else await chrome.runtime.sendMessage({type:'mock-receipt',row})
    }
    return Response.json({status:'success',data})
 }
 if(u.pathname.endsWith('/expired.mp4')||self.deny.includes(u.pathname))return new Response('expired',{status:403})
 if(['video.twimg.com','v.pinimg.com','v.bilivideo.com'].includes(u.hostname)){
   const bytes=Uint8Array.from(atob('${fs.readFileSync(path.join(__dirname, 'fixture.mp4')).toString('base64')}'),c=>c.charCodeAt(0))
   return new Response(bytes,{headers:{'content-type':'video/mp4'}})
 }
 return new Response(Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='),c=>c.charCodeAt(0)))
}
if(typeof document==='undefined')chrome.runtime.onMessage.addListener((m,s,reply)=>{if(m.type==='mock-receipt'){receipts.push(m.row);reply(true)}})
`
for (const file of ['worker.js', 'convert.js']) {
  const where = path.join(ext, file)
  fs.writeFileSync(where, "'use strict'\n" + mock + '\n' + fs.readFileSync(where, 'utf8'))
}
async function main() {
  const ctx = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    viewport: { width: 390, height: 850 },
    args: [
      '--disable-extensions-except=' + ext,
      '--load-extension=' + ext,
      '--disable-background-networking',
    ],
  })
  try {
    const sw = ctx.serviceWorkers()[0] || (await ctx.waitForEvent('serviceworker', { timeout: 5000 }))
    const p = await ctx.newPage(),
      ui = await ctx.newPage()
    const errors = []
    ctx.on('weberror', (e) => errors.push(e.error().message))
    let html = ''
    await ctx.route('**/*', (r) =>
      r.request().url().startsWith('chrome-extension:')
        ? r.continue()
        : r.request().isNavigationRequest()
          ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html>' + html })
          : r.abort(),
    )
    await ui.goto(sw.url().replace('worker.js', 'popup.html'))
    ui.setDefaultTimeout(4000)
    p.setDefaultTimeout(4000)
    await ui.waitForSelector('#status[data-kind=online]')
    const guideURL = sw.url().replace('worker.js', 'welcome.html')
    await wait(() => ctx.pages().some((tab) => tab.url() === guideURL))
    const guide = ctx.pages().find((tab) => tab.url() === guideURL)
    guide.setDefaultTimeout(4000)
    await guide.locator('#source').waitFor()
    await sw.evaluate(async () => {
      if ((await chrome.storage.local.get('welcomeRevision')).welcomeRevision !== 2)
        throw Error('未记录教程版本')
      await welcome({ reason: 'update' })
      await welcome({ reason: 'install' })
    })
    assert.equal(ctx.pages().filter((tab) => tab.url() === guideURL).length, 1)
    await guide.locator('#question').waitFor()
    assert.equal(await guide.locator('#source .poster:visible').count(), 5)
    assert.ok(await guide.locator('#scene').isHidden())
    await guide.locator('#language').click()
    assert.equal(await guide.locator('html').getAttribute('lang'), 'en')
    await guide.locator('#language').click()
    const progress = guide.locator('#progress')
    const activeStep = progress.locator('[aria-current=step]')
    assert.equal(await progress.locator('li:visible').count(), 4)
    assert.match(await activeStep.innerText(), /选择平台/)
    assert.equal(await progress.locator('button').count(), 0)
    const steps = await progress
      .locator('li')
      .evaluateAll((items) => items.map((e) => e.getBoundingClientRect().top))
    assert.equal(new Set(steps).size, 1)
    const noChange = await sw.evaluate(() => chrome.storage.local.get(null))
    await guide.bringToFront()
    await guide.emulateMedia({ reducedMotion: 'no-preference' })
    await guide.locator('#source input[value=bili]').check()
    await guide.locator('.outgoing .lens img').waitFor({ state: 'attached' })
    await guide.keyboard.press('Escape')
    assert.equal(await guide.locator('.outgoing').count(), 0)
    assert.equal(await guide.locator('#source input:checked').inputValue(), 'bili')
    assert.match(await activeStep.innerText(), /练习采集/)
    await guide.locator('#source input[value=bili]').hover()
    // Include the normally click-through tooltip in the paint-order hit test.
    const hitTest = await guide.addStyleTag({
      content: '#source label::after {pointer-events:auto!important;animation:none!important}',
    })
    assert.ok(
      await guide.locator('#source input[value=bili]').evaluate((input) => {
        const label = input.parentElement
        const rect = label.getBoundingClientRect()
        const tip = getComputedStyle(label, '::after')
        const onTop = document.elementFromPoint(rect.left + rect.width / 2, rect.bottom + 17)
        return tip.content.includes('哔哩哔哩') && onTop === label
      }),
    )
    await hitTest.evaluate((el) => el.remove())
    await guide.click('#allSites')
    await guide.locator('.departing .stage').waitFor({ state: 'attached' })
    assert.equal(await guide.locator('.outgoing .lens img').count(), 1)
    await guide.emulateMedia({ reducedMotion: 'reduce' })
    await guide.locator('.outgoing').waitFor({ state: 'detached' })
    assert.equal(await guide.locator('main > .stage > #scene:empty').count(), 1)
    await guide.locator('#source input[value=x]').check()
    assert.equal(await guide.locator('.outgoing').count(), 0)
    await progress.getByRole('button', { name: '选择平台' }).click()
    assert.equal(await guide.locator('.outgoing').count(), 0)
    await guide.emulateMedia({ reducedMotion: 'no-preference' })
    console.log('PASS 四步横向常驻，平台名称高于模拟网页，双向转场可中断并遵循减弱动态效果设置')
    for (const key of ['dy', 'x', 'bili', 'pin', 'red']) {
      await guide.locator('#source input[value=' + key + ']').check()
      await guide.click('#reset')
      await guide.locator('#cue').waitFor()
      assert.ok(await guide.locator('#welcome').isHidden())
      if (key === 'pin') {
        await guide.click('#pinSave')
        assert.match(await guide.innerText('#notice'), /画板/)
        await guide.click('[data-take=image]')
      } else if (key === 'red') {
        await guide.click('[data-dir="1"]')
        await guide.click('[data-take=one]')
        assert.match(await guide.innerText('#practiceResult'), /第 2 张/)
        await guide.click('[data-take=all]')
        assert.match(await guide.innerText('#practiceResult'), /3 张/)
      } else {
        if (key === 'x') {
          await guide.click('[data-take=video]')
          assert.match(await guide.innerText('#notice'), /先播放/)
        }
        await guide.click('.play')
        if (key === 'bili') {
          await guide.click('#full')
          assert.ok(await guide.locator('.controls').isHidden())
          await guide.keyboard.press('Escape')
          await guide.click('[data-take=frame]')
        } else await guide.click('[data-take=video]')
      }
      if (key === 'dy' || key === 'red') {
        await guide.click('#reset')
        if (key === 'dy') await guide.click('.play')
        const action = key === 'dy' ? '[data-take=frame]' : '#tryFrames'
        await guide.click(action)
        await guide.locator('dialog footer button:enabled').waitFor()
        assert.equal(await guide.locator('dialog section button').count(), 7)
        await guide.keyboard.press('Escape')
        await guide.locator('dialog').waitFor({ state: 'detached' })
        assert.equal(await guide.locator('#practiceResult').count(), 0)
        await guide.click(action)
        await guide.locator('dialog footer button:enabled').waitFor()
        await guide.keyboard.press('ArrowRight')
        await guide.click('dialog footer button')
        await guide.locator('#practiceResult').waitFor()
        assert.match(await guide.innerText('#practiceResult'), /\.100 s/)
      }
      assert.equal(await guide.innerText('#heading'), '练习完成')
      assert.equal(await guide.locator('.confetti').count(), 0)
    }
    await guide.click('#allSites')
    await guide.locator('#question').waitFor()
    await guide.locator('.outgoing').waitFor({ state: 'detached' })
    assert.equal(await guide.locator('main > .stage > #scene:empty').count(), 1)
    assert.ok(await guide.locator('#cue').isHidden())
    await guide.locator('#source input[value=red]').check()
    assert.deepEqual(await sw.evaluate(() => chrome.storage.local.get(null)), noChange)
    assert.equal((await sw.evaluate(() => self.receipts)).length, 0)
    console.log('PASS 五个模拟页练习、翻页及全屏退出，不改变设置和素材库')
    assert.ok(await guide.locator('#source input[value=red]').isChecked())
    await guide.locator('#next').click()
    await progress.getByRole('button', { name: '练习采集' }).click()
    assert.match(await activeStep.innerText(), /练习采集/)
    assert.ok(await guide.locator('#source input[value=red]').isChecked())
    await guide.locator('#next').click()
    await guide.locator('#target').selectOption('travel')
    await guide.locator('#next').click()
    await guide.locator('#summary').waitFor()
    assert.match(await guide.locator('#summary').innerText(), /旅行/)
    await ui.reload()
    await ui.waitForSelector('#status[data-kind=online]')
    assert.equal(await ui.locator('#folder').inputValue(), 'travel')
    console.log('PASS 初次安装只打开一次，引导中选择的素材库目录生效')
    await ui.locator('#tags').fill('水彩，城市')
    await ui.locator('#naming').selectOption('id')
    await ui.locator('#links').uncheck()
    await ui.locator('[data-site=dy]').click()
    assert.equal(await ui.locator('#folder').inputValue(), '')
    assert.equal(await ui.locator('#tags').inputValue(), '')
    await ui.reload()
    await ui.waitForSelector('#status[data-kind=online]')
    await ui.locator('[data-site=red]').click()
    assert.equal(await ui.locator('#folder').inputValue(), 'travel')
    assert.equal(await ui.locator('#links').isChecked(), false)
    console.log('PASS 分平台设置、保存与隐私开关')
    await ui.emulateMedia({ reducedMotion: 'no-preference' })
    await ui.evaluate(() => {
      window.slides = []
      const animate = Element.prototype.animate
      Element.prototype.animate = function (keys, opts) {
        const animation = animate.call(this, keys, opts)
        if (opts?.pseudoElement === '::before') window.slides.push(animation)
        return animation
      }
    })
    for (const key of ['x', 'dy', 'red']) await ui.locator('[data-site=' + key + ']').click()
    assert.deepEqual(
      await ui.evaluate(() => [slides.length, slides.filter((a) => a.playState === 'running').length <= 1]),
      [3, true],
    )
    await ui.emulateMedia({ reducedMotion: 'reduce' })
    await ui.locator('[data-site=x]').click()
    await ui.locator('[data-site=red]').click()
    assert.equal(await ui.evaluate(() => slides.length), 3)
    await ui.emulateMedia({ reducedMotion: 'no-preference' })
    console.log('PASS 快速切换时只保留最后一次动画，减弱动态效果下停止滑动')
    const receipts = () => sw.evaluate(() => receipts)
    const rows = () => sw.evaluate(() => Tasks.history())
    const base = 'https://www.xiaohongshu.com/explore/'
    const id = (c) => c.repeat(24)
    async function wait(fn) {
      for (let i = 0; i < 100; i++) {
        if (await fn()) return
        await p.waitForTimeout(60)
      }
      throw Error(JSON.stringify({ tasks: (await rows()).slice(0, 1), errors }))
    }
    async function gallery(c, count = 1, feed = false) {
      html =
        '<div id="noteContainer" data-note-id="' +
        id(c) +
        '"><div class="media-container" style="width:370px;height:400px">' +
        Array.from(
          { length: count },
          (_, i) =>
            '<div class="swiper-slide ' +
            (!i ? 'swiper-slide-active' : '') +
            '"><img src="https://sns-webpic.xhscdn.com/' +
            c +
            '/' +
            (i + 1) +
            '?token=temp"></div>',
        ).join('') +
        '</div><h1 class="title">城市光影 · 雨中的街巷</h1></div>'
      await p.goto(feed ? base.slice(0, -1) : base + id(c))
      await p.waitForSelector('.shizhen-pictures')
    }
    async function click(batch = false) {
      const old = (await rows()).length
      await p.mouse.click(batch ? 155 : 48, 36)
      await wait(async () => {
        const r = await rows()
        return r.length > old && r.every((j) => j.state !== 'busy')
      })
    }
    async function change(c) {
      await p.evaluate((c) => {
        const id = c.repeat(24)
        history.pushState(null, '', '/explore/' + id)
        document.querySelector('#noteContainer').dataset.noteId = id
        document
          .querySelectorAll('img')
          .forEach((img, i) => (img.src = 'https://sns-webpic.xhscdn.com/' + c + '/' + (i + 1)))
      }, c)
      await p.waitForTimeout(330)
    }
    // Headless tabs may all report visible. Simulate returning from a real site.
    await guide.evaluate(() => Object.defineProperty(document, 'hidden', { configurable: true, value: true }))
    for (const c of ['a', 'a', 'b', 'a']) {
      await gallery(c)
      await click()
    }
    assert.equal((await receipts()).length, 2)
    await wait(async () => (await guide.locator('#heading').innerText()) === '采集完成')
    assert.equal(await guide.locator('.finishMark').count(), 1)
    assert.equal(await guide.locator('.confetti').count(), 0)
    await guide.bringToFront()
    await guide.evaluate(() => {
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    })
    await guide.locator('.confetti').waitFor()
    assert.equal(
      await guide.locator('.confetti').evaluate((el) => getComputedStyle(el).pointerEvents),
      'none',
    )
    await guide.emulateMedia({ reducedMotion: 'reduce' })
    await guide.locator('.confetti').waitFor({ state: 'detached' })
    await guide.emulateMedia({ reducedMotion: 'no-preference' })
    await guide.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    assert.equal(await guide.locator('.confetti').count(), 0)
    console.log('PASS 后台采集成功后切回教程播放一次彩花，可立即停止且不遮挡按钮')
    await guide.locator('#next').click()
    await wait(() => guide.isClosed())
    const replayPromise = ctx.waitForEvent('page', { timeout: 4000 })
    await ui.locator('#guide').click()
    const replay = await replayPromise
    await replay.locator('#source').waitFor({ timeout: 4000 })
    assert.equal(await replay.locator('#source input:checked').inputValue(), 'red')
    await replay.locator('#skip').click()
    await wait(() => replay.isClosed())
    assert.equal(await ui.locator('#folder').inputValue(), 'travel')
    console.log('PASS 真实采集任务触发引导完成，重看和跳过保留设置')
    const first = (await receipts())[0]
    assert.equal(first.folderId, 'travel')
    assert.deepEqual(first.tags, ['小红书', '图片', '水彩', '城市'])
    assert.equal(first.name, id('a') + ' · 01')
    assert.doesNotMatch(first.annotation, /媒体直链|token=/)
    assert.match(first.annotation, /来源网页/)
    assert.match(first.annotation, /雨中的街巷/)
    await sw.evaluate(() => (self.lib = '素材库 B'))
    await gallery('a')
    await click()
    assert.equal((await receipts()).length, 3)
    console.log('PASS A → A → B → A 去重、换库重新发送、文件名与备注')
    await gallery('a')
    await change('c')
    await click()
    assert.equal((await receipts()).at(-1).website, base + id('c'))
    console.log('PASS 同页切换后识别当前笔记')
    await gallery('d', 20, true)
    await sw.evaluate(() => (self.deny = ['/d/2', '/d/13']))
    await click(true)
    let task = (await rows())[0]
    assert.deepEqual(task.failed, [2, 13])
    assert.equal(task.done.length, 18)
    await sw.evaluate(() => (self.lib = '素材库 C'))
    await p.mouse.click(48, 36)
    await wait(async () => (await rows()).some((t) => t.uid === task.uid && t.error.includes('已切换')))
    assert.equal((await receipts()).filter((r) => r.website === base + id('d')).length, 18)
    await sw.evaluate(() => (self.lib = '素材库 B'))
    await p.mouse.click(48, 36)
    await wait(async () =>
      (await rows()).some((t) => t.uid === task.uid && t.state === 'failed' && t.failed.length === 2),
    )
    console.log('PASS 页面续采也绑定原库')
    await change('e')
    await click()
    assert.equal((await receipts()).filter((r) => r.website === base + id('e')).length, 1)
    console.log('PASS 两张读取失败不阻塞其余 18 张，切篇后重试状态清除')
    await ui.locator('#tasks').click()
    await ui.locator('#filter').selectOption('failed')
    await ui.locator('[data-retry]').waitFor()
    if (process.env.SHOTS) {
      await ui.waitForTimeout(450)
      await ui.locator('body').screenshot({ path: path.join(process.env.SHOTS, 'history.png') })
    }
    await sw.evaluate(() => {
      self.deny = []
      self.lib = '素材库 C'
    })
    await ui.locator('[data-retry]').click()
    await wait(async () => (await rows()).some((t) => t.error.includes('已切换')))
    assert.equal((await receipts()).filter((r) => r.website === base + id('d')).length, 18)
    await sw.evaluate(() => (self.lib = '素材库 B'))
    await ui.waitForTimeout(300)
    await ui.locator('[data-retry]').click()
    await wait(async () => (await rows()).find((j) => j.uid === task.uid)?.state === 'ok')
    assert.equal((await receipts()).filter((r) => r.website === base + id('d')).length, 20)
    assert.equal(
      new Set((await receipts()).filter((r) => r.website === base + id('d')).map((r) => r.name)).size,
      20,
    )
    console.log('PASS 任务中心拒绝跨库重试，切回原库只补两张')
    await gallery('f', 3)
    await sw.evaluate(() => (self.deny = ['/f/2']))
    await click(true)
    await sw.evaluate(async () => {
      self.deny = []
      await chrome.storage.session.clear()
    })
    await gallery('f', 3)
    await click(true)
    assert.equal((await receipts()).filter((r) => r.website === base + id('f')).length, 3)
    assert.doesNotMatch(
      JSON.stringify(await sw.evaluate(() => chrome.storage.local.get(null))),
      /token=temp|xhscdn.com/,
    )
    console.log('PASS 清空会话缓存后基于持久记录续采，未持久化媒体直链')
    html =
      '<div data-e2e="player-container" data-aweme-id="1234567890123456789" style="height:500px;width:340px"><div class="dySwiperSlide"><img src="https://p1.douyinpic.com/aweme-images/demo"></div></div>'
    await p.goto('https://www.douyin.com/note/1234567890123456789')
    await p.waitForSelector('.shizhen-pictures')
    await click()
    assert.equal((await receipts()).at(-1).website, 'https://www.douyin.com/note/1234567890123456789')
    console.log('PASS 抖音图文入口')
    const mp4 = fs.readFileSync(path.join(__dirname, 'fixture.mp4'))
    await p.route('https://v.douyinvod.com/**', (r) =>
      r.fulfill({
        status: 200,
        headers: {
          'accept-ranges': 'bytes',
          'access-control-allow-origin': '*',
          'content-type': 'video/mp4',
        },
        body: mp4,
      }),
    )
    html =
      '<div data-e2e="player-container" data-aweme-id="1234567890123456790" style="height:500px;width:340px"><video src="https://v.douyinvod.com/video/test.mp4"></video></div>'
    await p.goto('https://www.douyin.com/video/1234567890123456790')
    await p.waitForSelector('.shizhen-pictures')
    await click()
    assert.equal((await receipts()).at(-1).website, 'https://www.douyin.com/video/1234567890123456790')
    assert.match((await receipts()).at(-1).url, /^data:video\/mp4/)
    console.log('PASS 抖音视频识别、隔离脚本与文件校验')
    html =
      '<div id="noteContainer" data-note-id="' +
      id('b') +
      '"><div class="media-container" style="width:370px;height:400px"><video src="https://sns-video.xhscdn.com/stream/sample.mp4"></video></div></div>'
    await p.goto(base + id('b'))
    await p.waitForSelector('.shizhen-pictures')
    await click()
    assert.equal((await receipts()).at(-1).url, 'https://sns-video.xhscdn.com/stream/sample.mp4')
    console.log('PASS 小红书视频直链和来源识别')
    for (const dy of [true, false]) {
      const url = dy ? 'https://www.douyin.com/video/1234567890123456791' : base + id('c')
      const video =
        '<video style="width:320px;height:300px" ' +
        (dy ? '' : 'crossorigin') +
        ' src="https://v.douyinvod.com/video/test.mp4"></video>'
      html = dy
        ? '<div data-e2e="player-container" data-aweme-id="1234567890123456791">' + video + '</div>'
        : '<div id="noteContainer"><div class="media-container">' + video + '</div></div>'
      await p.goto(url)
      await p.waitForFunction(() => document.querySelector('video').readyState >= 2)
      await p.locator('video').evaluate((v) => (v.currentTime = 0.15))
      await p.waitForFunction(() => !document.querySelector('video').seeking)
      const before = (await receipts()).length
      const button = p.getByText('收当前帧', { exact: true })
      await button.click()
      await p.waitForSelector('dialog footer button:enabled')
      assert.equal(await p.locator('dialog section button').count(), 3)
      await p.keyboard.press('Escape')
      await p.waitForFunction(() => !document.querySelector('video').seeking)
      assert.equal((await receipts()).length, before)
      await button.click()
      await p.waitForSelector('dialog footer button:enabled')
      await p.keyboard.press('ArrowRight')
      const chosen = await p.locator('dialog > img').getAttribute('src')
      await p.getByText('收藏这一帧').click()
      await wait(async () => (await receipts()).length === before + 1)
      const row = (await receipts()).at(-1)
      assert.equal(row.website, url)
      assert.equal(row.url, chosen)
      assert.match(row.name, /250ms/)
      assert.ok(await p.locator('video').evaluate((v) => v.paused && Math.abs(v.currentTime - 0.15) < 0.01))
      console.log('PASS 取消、选帧、保存、播放位置恢复', url)
    }

    await ui.locator('#config').click()
    await ui.locator('[data-site=x]').click()
    await ui.locator('#relay').check()
    html =
      '<article><a href="/i/status/100"><time>100</time></a><div data-testid="videoPlayer" style="width:350px;height:320px"><video src="https://video.twimg.com/ext_tw_video/100/vid/720x1280/source.mp4"></video></div></article>'
    await p.goto('https://x.com/i/status/100')
    await p.waitForSelector('.shizhen-mount')
    await click()
    assert.match((await receipts()).at(-1).url, /^data:video\/mp4/)
    assert.doesNotMatch((await receipts()).at(-1).name, /@i/)
    console.log('PASS X 离屏中转真实 MP4 样本，无误标作者')
    html = html
      .replace('/ext_tw_video/100/vid/720x1280/source.mp4', '/tweet_video/loop.mp4')
      .replace('/100', '/101')
    await p.goto('https://x.com/i/status/101')
    await p.waitForSelector('.shizhen-mount')
    await click()
    assert.match((await receipts()).at(-1).url, /^data:image\/gif/)
    console.log('PASS X 离屏 GIF 编码与发送')
    html =
      '<article><a href="/i/status/103"><time>103</time></a><div data-testid="tweetPhoto" style="width:350px;height:320px"><img style="position:absolute" src="https://pbs.twimg.com/amplify_video_thumb/1000/img/test.jpg"><div data-testid="videoPlayer"><video src="blob:https://x.com/test"></video></div></div></article>'
    await p.goto('https://x.com/i/status/103')
    await p.waitForSelector('.shizhen-mount')
    assert.equal(await p.locator('.shizhen-mount').count(), 1)
    await p.evaluate(() => {
      document.querySelector('video').__reactProps$test = {
        children: {
          props: {
            playbackInfo: {
              videoVariants: [
                { uri: 'https://video.twimg.com/amplify_video/1000/vid/avc1/1080x1920/expired.mp4' },
                { uri: 'https://video.twimg.com/amplify_video/1000/vid/avc1/720x1280/good.mp4' },
                { uri: 'https://video.twimg.com/amplify_video/2000/vid/avc1/2160x3840/wrong.mp4' },
              ],
            },
          },
        },
      }
    })
    const beforeCheck = (await receipts()).length
    await p.bringToFront()
    await ui.evaluate(() => document.getElementById('xCheck').click())
    await wait(async () => (await ui.locator('#qualityHint').innerText()).includes('未下载'))
    assert.match(await ui.locator('#qualityHint').innerText(), /1080p/)
    assert.equal((await receipts()).length, beforeCheck)
    await click()
    assert.equal((await receipts()).length, beforeCheck + 1)
    assert.match((await receipts()).at(-1).url, /^data:video\/mp4/)
    assert.doesNotMatch((await receipts()).at(-1).annotation, /媒体直链/)
    await ui.locator('#relay').uncheck()
    await ui.locator('#links').check()
    await p.evaluate(() => {
      document.querySelector('a').href = '/i/status/104'
    })
    await click()
    const direct = (await receipts()).at(-1)
    assert.equal(direct.website, 'https://x.com/i/status/104')
    assert.match(direct.url, /good\.mp4$/)
    assert.ok(direct.annotation.endsWith(direct.url))
    await ui.locator('#links').uncheck()
    await p.evaluate(() => {
      delete document.querySelector('video').__reactProps$test
      performance.getEntriesByType = () => [
        { name: 'https://video.twimg.com/amplify_video/10001/vid/avc1/720x1280/wrong.mp4' },
        { name: 'https://video.twimg.com/amplify_video/1000/pl/seg/part.mp4' },
      ]
    })
    await p.bringToFront()
    await ui.evaluate(() => document.getElementById('xCheck').click())
    await wait(async () => (await ui.locator('#qualityHint').innerText()).includes('流式地址'))
    await p.evaluate(() => {
      performance.getEntriesByType = () => [
        { name: 'https://video.twimg.com/amplify_video/1000/vid/avc1/540x960/resource.mp4' },
      ]
    })
    await ui.evaluate(() => document.getElementById('xCheck').click())
    await wait(async () => (await ui.locator('#qualityHint').innerText()).includes('540p'))
    assert.equal((await receipts()).length, beforeCheck + 2)
    console.log('PASS X blob、嵌套播放器、同视频 403 回退、直传、中转、资源匹配和无写入检测')
    html =
      '<article style="position:relative"><div style="position:absolute;width:180px;height:100px"><img src="https://pbs.twimg.com/ext_tw_video_thumb/10/img/a.jpg"></div><div data-testid="videoPlayer" style="position:absolute;width:180px;height:100px"><video></video></div><div data-testid="videoPlayer" style="position:absolute;left:190px;width:180px;height:100px"><video></video></div></article>'
    await p.goto('https://x.com/i/status/105')
    await p.waitForSelector('.shizhen-mount')
    assert.equal(await p.locator('.shizhen-mount').count(), 2)
    assert.equal(await p.locator('[data-testid="videoPlayer"] > .shizhen-mount').count(), 2)
    console.log('PASS X 重叠封面只挂载一次，保留并排视频各自的按钮')
    await ui.locator('#xPhotos').check()
    html =
      '<article><a href="/i/status/102"><time>102</time></a><a href="/i/status/102/photo/1"><div data-testid="tweetPhoto" style="height:340px;width:340px"><img src="https://pbs.twimg.com/media/photo?format=jpg&name=small"></div></a></article>'
    await p.goto('https://x.com/i/status/102')
    await p.waitForSelector('.shizhen-pictures')
    await p.mouse.move(380, 600)
    await p.mouse.move(200, 200)
    await p.waitForTimeout(230)
    const before = (await receipts()).length
    await p.mouse.click(45, 52)
    await wait(async () => (await receipts()).length > before)
    assert.doesNotMatch((await receipts()).at(-1).name, /@i/)
    assert.equal((await receipts()).at(-1).website, 'https://x.com/i/status/102')
    assert.ok(await sw.evaluate(() => urls.some((url) => url.includes('/media/photo?format=jpg&name=orig'))))
    console.log('PASS X 静态图按钮、原图与来源链接')
    await ui.locator('[data-site=pin]').click()
    await ui.locator('[data-quality=max]').click()
    await ui.locator('#status').click()
    await ui.waitForSelector('#status[data-kind=online]:enabled')
    await ui.locator('#folder').selectOption('@create')
    await ui.locator('#folderName').fill('参考图')
    await ui.locator('#folderSave').click()
    await wait(async () => (await ui.locator('#folder').inputValue()) === 'new')
    console.log('PASS 新建 Eagle 目录并设为该平台目标')
    async function extra(url, inner, x = 47) {
      html = '<div style="width:330px;height:300px">' + inner + '</div>'
      await p.goto(url)
      await p.waitForSelector('.shizhen-extra', { state: 'attached' })
      await p.mouse.move(370, 700)
      await p.mouse.move(170, 140)
      await p.waitForTimeout(180)
      const prev = (await receipts()).length
      const title = p.locator('.shizhen-extra[data-title]')
      if (await title.count()) {
        const rect = await title.boundingBox()
        await p.mouse.click(rect.x + 20, rect.y + 13)
      } else await p.mouse.click(x, 33)
      await wait(async () => (await receipts()).length > prev)
      return (await receipts()).at(-1)
    }
    await p.route(/https:\/\/i[0-9]*\.(pinimg|hdslb)\.com\//, (r) =>
      r.fulfill({
        contentType: 'image/png',
        body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
          'base64',
        ),
      }),
    )
    const image = '<img width="320" height="270" alt="风景" src="https://i.pinimg.com/736x/a/image.jpg">'
    const pin = await extra('https://www.pinterest.com/pin/123456789/', image)
    assert.equal(pin.folderId, 'new')
    assert.equal(pin.website, 'https://www.pinterest.com/pin/123456789/')
    assert.ok(await sw.evaluate(() => urls.some((url) => url.includes('/originals/a/image.jpg'))))
    const cover = await extra(
      'https://www.bilibili.com/video/BV123abc/',
      '<a href="/video/BV123abc/" style="display:block"><img width="320" height="270" src="https://i0.hdslb.com/bfs/archive/one.jpg@640w.webp"></a>',
    )
    assert.ok(cover.tags.includes('封面'))
    assert.ok(cover.tags.includes('哔哩哔哩'))
    console.log('PASS Pinterest 原图和 B 站封面')
    // The video page ships a populated menu in SSR HTML before Vue hydrates it.
    // Inserting any sibling early can cause the entire tree to be recreated.
    html = `<div id="app" data-server-rendered="true">
      <div id="biliMainHeader"><h1>首页</h1><input aria-label="搜索">
        <a href="/video/BV789def/"><img width="160" height="100" src="https://i0.hdslb.com/bfs/archive/nav.jpg"></a>
      </div>
      <div class="video-info-title-inner" style="display:flex"><h1 class="video-title">视频标题</h1></div>
      <div class="bpx-player-container"><video style="width:320px;height:180px"></video></div>
    </div>`
    await p.goto('https://www.bilibili.com/video/BV789def/')
    const originalHeader = await p.locator('#biliMainHeader').evaluate((el) => el.outerHTML)
    await p.waitForTimeout(480)
    assert.equal(await p.locator('.shizhen-extra').count(), 0)
    assert.equal(await p.locator('h1.video-title').getAttribute('style'), null)
    await p.locator('#app').evaluate((el) => el.removeAttribute('data-server-rendered'))
    await p.locator('h1.video-title + .shizhen-extra[data-title]').waitFor()
    assert.equal(await p.locator('.shizhen-extra').count(), 1)
    assert.equal(await p.locator('#biliMainHeader').evaluate((el) => el.outerHTML), originalHeader)
    await p.getByRole('textbox', { name: '搜索' }).fill('测试')
    assert.equal(await p.locator('#biliMainHeader input').inputValue(), '测试')
    console.log('PASS B 站慢加载时等待页面初始化，原导航、搜索框和预览图保持独立')
    for (const [site, url, cdn] of [
      ['pin', 'https://www.pinterest.com/pin/456789/', 'v.pinimg.com'],
      ['bili', 'https://www.bilibili.com/video/BV123abc/?p=2', 'v.bilivideo.com'],
    ]) {
      const item = await extra(
        url,
        (site === 'bili'
          ? '<div class="video-info-title-inner" style="display:flex;height:28px;overflow:hidden"><h1 class="video-title" style="font:18px sans-serif;flex:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin:0">一条很长很长很长的视频标题用于测试溢出</h1></div>'
          : '') +
          '<div class="bpx-player-container" data-screen="normal"><video style="width:320px;height:250px" src="https://' +
          cdn +
          '/a.mp4"></video></div>',
      )
      assert.match(item.url, /^data:video\/mp4/)
      assert.equal(item.website, url)
    }
    const bar = p.locator('h1 + .shizhen-extra[data-title]')
    const player = p.locator('.bpx-player-container')
    assert.equal(await player.locator('.shizhen-extra').count(), 0)
    assert.ok(await bar.isVisible())
    await p.emulateMedia({ colorScheme: 'light' })
    await p.evaluate(() => {
      document.body.style.backgroundColor = '#17191d'
    })
    await p.locator('h1 + .shizhen-extra[data-dark]').waitFor()
    await p.emulateMedia({ colorScheme: 'dark' })
    await p.evaluate(() => {
      document.body.style.backgroundColor = '#ffffff'
    })
    await p.locator('h1 + .shizhen-extra:not([data-dark])').waitFor()
    await p.evaluate(() => {
      document.body.style.backgroundColor = ''
    })
    await p.locator('h1 + .shizhen-extra[data-dark]').waitFor()
    await p.emulateMedia({ colorScheme: 'light' })
    await p.locator('h1 + .shizhen-extra:not([data-dark])').waitFor()
    const injectedTheme = await p.addStyleTag({ content: 'body { background-color: #17191d }' })
    await p.locator('h1 + .shizhen-extra[data-dark]').waitFor()
    await injectedTheme.evaluate((el) => el.remove())
    await p.locator('h1 + .shizhen-extra:not([data-dark])').waitFor()
    console.log('PASS B 站标题旁控件响应明暗切换，网页背景优先，透明页面跟随系统')
    const bounds = await bar.boundingBox()
    assert.ok(bounds.x + bounds.width <= 340 && bounds.height <= 28)
    for (const mode of ['web', 'full', 'normal']) {
      await player.evaluate((el, mode) => (el.dataset.screen = mode), mode)
      await bar.waitFor({ state: mode === 'normal' ? 'visible' : 'hidden' })
    }
    await player.evaluate((el) => el.requestFullscreen())
    await bar.waitFor({ state: 'hidden' })
    await p.evaluate(() => document.exitFullscreen())
    await bar.waitFor({ state: 'visible' })
    await p.evaluate(() =>
      document.querySelector('h1').replaceWith(document.querySelector('h1').cloneNode(true)),
    )
    await p.waitForTimeout(400)
    assert.equal(await bar.count(), 1)
    assert.equal(await p.locator('.shizhen-extra').count(), 1)
    console.log('PASS B 站标题栏、长标题、网页全屏、原生全屏和单页切换')
    console.log('PASS 两个新平台完整 MP4 和分 P 来源')
    // Generate two separate fragmented inputs. No platform media or login is needed.
    const { execFileSync } = require('node:child_process')
    const fragment = (name, source, codec) => {
      const file = path.join(tmp, name + '.m4s')
      execFileSync('ffmpeg', [
        '-loglevel',
        'error',
        '-y',
        '-f',
        'lavfi',
        '-i',
        source,
        '-t',
        '3',
        '-c',
        codec,
        '-movflags',
        '+empty_moov+default_base_moof+global_sidx',
        '-frag_duration',
        '1000000',
        '-f',
        'mp4',
        file,
      ])
      return fs.readFileSync(file)
    }
    const videoPart = fragment('video', 'testsrc2=s=96x64:r=24', 'libx264')
    const audioPart = fragment('audio', 'anullsrc=r=44100:cl=stereo', 'aac')
    const playURL = 'https://api.bilibili.com/x/player/wbi/playurl?bvid=BV987xyz&cid=555'
    const trackURL = 'https://test.bilivideo.com/upgcxcode/12/34/555/555-1-'
    const testDash = {
      video: [
        {
          id: 80,
          codecs: 'avc1.640033',
          bandwidth: 2000000,
          width: 1920,
          height: 1080,
          baseUrl: trackURL + '30080.m4s?expired',
          backupUrl: [trackURL + '30080.m4s'],
        },
      ],
      audio: [{ id: 30280, codecs: 'mp4a.40.2', base_url: trackURL + '30280.m4s' }],
    }
    let partial = false
    const requested = []
    await p.route(playURL, (r) =>
      r.fulfill({
        headers: {
          'Access-Control-Allow-Origin': 'https://www.bilibili.com',
          'Access-Control-Allow-Credentials': 'true',
        },
        json: { code: 0, data: { quality: 80, dash: testDash } },
      }),
    )
    await p.route('https://test.bilivideo.com/**', (r) => {
      const u = r.request().url()
      requested.push(u)
      const isAudio = u.includes('30280')
      return r.fulfill({
        status: u.endsWith('?expired') ? 403 : partial && isAudio ? 206 : 200,
        headers: { 'Access-Control-Allow-Origin': '*' },
        contentType: 'video/mp4',
        body: isAudio ? audioPart : videoPart,
      })
    })
    html =
      '<h1 class="video-title">分轨测试</h1><div class="bpx-player-container"><video style="width:320px;height:180px"></video></div>'
    await p.goto('https://www.bilibili.com/video/BV987xyz/?p=2')
    await p.evaluate(async (url) => {
      window.__INITIAL_STATE__ = {
        videoData: {
          bvid: 'BV987xyz',
          cid: 111,
          pages: [
            { cid: 111, page: 1 },
            { cid: 555, page: 2, duration: 3 },
          ],
        },
      }
      await (await fetch(url, { credentials: 'include' })).json()
    }, playURL)
    await bar.waitFor()
    const capture = async (offset) => {
      const box = await bar.boundingBox()
      await p.mouse.click(box.x + offset, box.y + 13)
    }
    await ui.locator('#config').click()
    await ui.locator('[data-site=bili]').click()
    await p.bringToFront()
    await ui.evaluate(() => document.querySelector('#videoQuality').click())
    await wait(async () => (await ui.locator('#variants').textContent()).includes('H.264'))
    assert.match(await ui.locator('#variants').textContent(), /1080p\s+H.264\s+约/)
    assert.equal(requested.length, 0)
    await ui.locator('[data-value="720"]').click()
    await ui.locator('#closeSheet').click()
    const selected = await sw.evaluate(async () => (await settings()).bili)
    assert.equal(selected.videoQuality, '720')
    assert.equal(selected.quality, 'page')
    console.log('PASS B 站分 P 画质预览不读视频正文，视频和图片偏好独立')
    await sw.evaluate(() => {
      self.stages = []
      chrome.storage.onChanged.addListener((changes, area) => {
        for (const [k, { newValue: j }] of Object.entries(changes))
          if (area === 'local' && k.startsWith('job:') && j?.state === 'busy')
            stages.push([j.label, j.transfer])
      })
    })
    const beforeDash = (await receipts()).length
    await capture(20)
    await wait(async () => (await receipts()).length === beforeDash + 1)
    const row = (await receipts()).at(-1)
    assert.equal(row.website, 'https://www.bilibili.com/video/BV987xyz/?p=2')
    assert.doesNotMatch(row.annotation, /m4s|playurl/)
    assert.ok(requested.some((u) => u.endsWith('?expired')) && requested.some((u) => u.endsWith('30080.m4s')))
    const stages = await sw.evaluate(() => self.stages)
    for (const [name, bytes] of [
      ['视频', videoPart.length],
      ['音频', audioPart.length],
    ]) {
      assert.ok(
        stages.some(([label, t]) => label.startsWith(name) && t?.loaded === bytes && t?.total === bytes),
        JSON.stringify(stages),
      )
    }
    assert.ok(stages.some(([label]) => label.includes('正在合并')))
    console.log('PASS 隔离页面音画字节进度和封装阶段')
    const verifyMovie = (file) => {
      const streams = JSON.parse(
        execFileSync('ffprobe', [
          '-v',
          'error',
          '-show_entries',
          'stream=codec_name,duration',
          '-of',
          'json',
          file,
        ]),
      ).streams
      assert.deepEqual(streams.map((s) => s.codec_name).sort(), ['aac', 'h264'])
      assert.ok(streams.every((s) => Math.abs(Number(s.duration) - 3) < 0.1))
      execFileSync('ffmpeg', ['-v', 'error', '-xerror', '-i', file, '-f', 'null', '-'])
    }
    const merged = path.join(tmp, 'merged.mp4')
    fs.writeFileSync(merged, Buffer.from(row.url.split(',')[1], 'base64'))
    verifyMovie(merged)
    console.log('PASS B 站分 P、失效线路回退、双轨 MP4 完整解码及 Eagle 请求')
    await p.waitForTimeout(300)
    const onDownload = p.waitForEvent('download', { timeout: 6000 })
    await capture(94)
    const downloaded = await onDownload
    assert.match(downloaded.suggestedFilename(), /\.mp4$/)
    verifyMovie(await downloaded.path())
    assert.equal((await receipts()).length, beforeDash + 1)
    console.log('PASS B 站从标题栏直接下载 MP4，无重复入库')
    const localId = await sw.evaluate(async () => {
      const dir = await (
        await navigator.storage.getDirectory()
      ).getDirectoryHandle('bili-test', { create: true })
      const id = 'local:' + crypto.randomUUID()
      await LocalFiles.entry(id, dir)
      await chrome.storage.local.set({ bili: { folder: id } })
      return id
    })
    await p.waitForTimeout(200)
    await capture(20)
    await wait(async () => (await rows()).some((j) => j.library === localId && j.state === 'ok'))
    const saved = await sw.evaluate(async (id) => {
      const folder = await LocalFiles.entry(id)
      for await (const handle of folder.values()) return (await handle.getFile()).size
    }, localId)
    assert.equal(saved, fs.statSync(merged).size)
    partial = true
    await p.waitForTimeout(200)
    await capture(94)
    await wait(async () =>
      (await rows()).some((j) => j.mode === 'download' && j.state === 'failed' && j.error.includes('音频')),
    )
    assert.equal((await receipts()).length, beforeDash + 1)
    console.log('PASS B 站合并后保存至本地，音频只返回部分内容时拒绝导出')
    await p.route('https://v.bilivideo.com/direct.mp4', (r) =>
      r.fulfill({ contentType: 'video/mp4', headers: { 'Access-Control-Allow-Origin': '*' }, body: mp4 }),
    )
    html =
      '<h1 class="video-title">直链</h1><div class="bpx-player-container"><video style="width:320px;height:180px" src="https://v.bilivideo.com/direct.mp4"></video></div>'
    await p.goto('https://www.bilibili.com/video/BV987direct/')
    await bar.waitFor()
    const directDownload = p.waitForEvent('download', { timeout: 5000 })
    await capture(94)
    assert.deepEqual(fs.readFileSync(await (await directDownload).path()), mp4)
    console.log('PASS B 站标题栏下载独立 MP4 保留原文件')
    await p.route('https://v.pinimg.com/**', (r) =>
      r.fulfill({ contentType: 'video/mp4', headers: { 'Access-Control-Allow-Origin': '*' }, body: mp4 }),
    )
    html =
      '<div style="width:320px;height:260px"><video crossorigin="anonymous" preload="auto" width="320" height="250" src="https://v.pinimg.com/test.mp4"></video></div>'
    await p.goto('https://www.pinterest.com/pin/234567/')
    await p.waitForSelector('.shizhen-extra')
    await p.waitForFunction(() => document.querySelector('video').readyState >= 2)
    const n = (await receipts()).length
    await p.mouse.click(128, 33)
    await wait(async () => (await receipts()).length > n)
    assert.match((await receipts()).at(-1).url, /^data:image\/jpeg/)
    console.log('PASS 当前帧截图')
    const files = await sw.evaluate(async () => {
      const root = await navigator.storage.getDirectory(),
        id = 'local:' + crypto.randomUUID()
      const h = await root.getDirectoryHandle('test-local', { create: true })
      await LocalFiles.entry(id, h)
      const file = receipts.find((x) => x.url.startsWith('data:image/png')).url
      for (let i = 0; i < 2; i++)
        await LocalFiles.save({ folder: id, library: id }, file, { name: 'test' }, '图片')
      const out = []
      for await (const name of h.keys()) out.push(name)
      return out.sort()
    })
    assert.deepEqual(files, ['test (1).png', 'test.png'])
    console.log('PASS 本地目录句柄与重名保护')
    await ui.locator('#keys').click()
    assert.equal(await ui.locator('#bindings kbd').count(), 3)
    const keys = await ui.locator('#bindings kbd').allTextContents()
    assert.ok(!keys.includes('未绑定'), JSON.stringify(keys))
    await ui.keyboard.press('Escape')
    const send = (mode) =>
      sw.evaluate(
        async (mode) => shortcut(mode, (await chrome.tabs.query({ active: true, currentWindow: true }))[0]),
        mode,
      )
    await p.bringToFront()
    await p.evaluate(() => document.body.appendChild(document.createElement('input')).focus())
    assert.equal(await send('video'), false)
    await p.evaluate(() => document.activeElement.blur())
    const previous = (await receipts()).length
    assert.equal(await send('video'), true)
    await wait(async () => (await receipts()).length === previous + 1)
    await p.waitForTimeout(600)
    const beforeFrame = (await rows())[0].uid
    assert.equal(await send('frame'), true)
    await wait(async () => {
      const [task] = await rows()
      return task.uid !== beforeFrame && task.mode === 'frame' && task.state === 'ok'
    })
    assert.equal((await receipts()).length, previous + 1)
    assert.equal((await rows())[0].skipped, 1)
    console.log('PASS 绑定三个快捷键、输入框保护、视频与当前帧目标', keys)
    await ui.evaluate(() => document.querySelector('#diagnose').click())
    await wait(async () => !(await ui.locator('#copyReport').isDisabled()))
    const diagnostic = await ui.locator('#report').innerText()
    assert.match(diagnostic, /Pinterest/)
    assert.match(diagnostic, /可见 1 处/)
    assert.doesNotMatch(diagnostic, /https:|pinimg|234567|素材库 [ABC]|mock|test-local|token/)
    await ui.locator('#closeSheet').click()
    console.log('PASS 诊断检测当前页，报告不含作品、路径与媒体地址')
    await ui.locator('#upgrade').click()
    await ui.locator('#checkUpdates').click()
    await ui.locator('#applyUpdate').waitFor()
    assert.match(await ui.locator('#updateStatus').innerText(), /1.7.1/)
    console.log('PASS GitHub 更新版本比较')
    await ui.locator('#tasks').click()
    await ui.locator('#clear').click()
    await ui.locator('#erase').click()
    await wait(async () => !(await rows()).length)
    await p.evaluate(() => {
      const stale = document.createElement('div')
      stale.className = 'shizhen-mount'
      stale.attachShadow({ mode: 'closed' }).innerHTML =
        '<style>:host{display:block!important}</style><button>old</button>'
      document.body.append(stale)
    })
    await p.waitForSelector('[data-sz-retired] .shizhen-mount', { state: 'attached' })
    assert.equal(await p.locator('.shizhen-mount').isVisible(), false)
    assert.equal(await p.locator('.shizhen-extra').isVisible(), true)
    console.log('PASS 旧版残留控件不会抢占点击')
    await sw.evaluate(() => {
      self.deny = ['/1/1', '/2/1']
    })
    const startCount = (await receipts()).length
    await gallery('1')
    await p.bringToFront()
    assert.equal(await send('image'), true)
    await wait(async () => (await rows()).some((r) => r.state === 'failed' && r.id === id('1')))
    await gallery('2')
    await click()
    await sw.evaluate(() => {
      self.deny = []
    })
    await ui.locator('#filter').selectOption('failed')
    await ui.locator('#retryMany').click()
    await ui.locator('#retryNow').click()
    await wait(
      async () =>
        (await rows()).length === 2 && (await rows()).every((r) => r.state === 'ok' && r.attempts === 2),
    )
    assert.equal((await receipts()).length, startCount + 2)
    console.log('PASS 图片快捷键、两个失败任务确认后批量补采且无重复')
    assert.deepEqual(errors, [])
    console.log('PASS 清除任务与断点，浏览器运行无页面异常')
  } finally {
    await ctx.close()
  }
}
main()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => fs.rmSync(tmp, { force: true, recursive: true }))
