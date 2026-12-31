'use strict'
const site = location.hash.slice(1)
if (Object.hasOwn(Platforms, site)) {
  document.getElementById('title').textContent = Platforms[site] + ' 保存到本地'
  document.getElementById('choose').onclick = async () => {
    const status = document.getElementById('result')
    try {
      const name = await LocalFiles.choose(site)
      status.textContent = '已选「' + name + '」。可以关闭此页了。'
    } catch (e) {
      status.textContent =
        e.name === 'AbortError' ? '已取消，原位置未改变。' : '授权失败，请选用普通的素材目录。'
    }
  }
}
if (site === 'update') {
  const choose = document.getElementById('choose'),
    result = document.getElementById('result')
  chrome.storage.onChanged.addListener((changes, area) => {
    const stage = changes.updateStage?.newValue
    if (area === 'session' && stage && choose.disabled) result.textContent = stage.text
  })
  document.title = '拾帧 安装更新'
  document.getElementById('title').textContent = '确认安装位置'
  document.getElementById('explain').textContent =
    '选择管理页里拾帧当前加载的「浏览器扩展」目录并允许编辑。签名和目录验证通过后会更新扩展并自动重载。请不要选择素材目录。'
  choose.disabled = true
  chrome.storage.local.get('updateState').then(({ updateState }) => {
    if (!updateState?.available) {
      result.textContent = '暂无待安装的更新'
      return
    }
    choose.textContent = '选择目录并更新到 ' + updateState.latest
    choose.disabled = false
    choose.onclick = async () => {
      choose.disabled = true
      try {
        const dir = await showDirectoryPicker({ mode: 'readwrite', id: 'shizhen-update' })
        result.textContent = '正在验证签名和目录，请勿关闭浏览器…'
        await LocalFiles.entry('install-dir', dir)
        const r = await chrome.runtime.sendMessage({ type: 'update-apply', version: updateState.latest })
        if (!r?.ok) throw Error(r?.error || '未收到确认，请重新打开扩展检查版本')
        if (r.needsFolder) throw Error('请允许编辑安装目录')
        if (!r.updated) {
          result.textContent = '当前版本已是最新'
          return
        }
        result.textContent = '安装完成，正在重新加载拾帧…'
        setTimeout(() => window.close(), 250)
      } catch (e) {
        result.textContent = e.name === 'AbortError' ? '已取消，未安装更新。' : e.message
        choose.disabled = false
      }
    }
  })
}
