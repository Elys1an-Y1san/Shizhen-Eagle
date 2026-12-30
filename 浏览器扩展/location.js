'use strict'
const site = location.hash.slice(1)
if (Object.hasOwn(Platforms, site)) {
  document.getElementById('title').textContent = Platforms[site] + ' · 保存到本地'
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
