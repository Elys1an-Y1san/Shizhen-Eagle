'use strict'
const Updates = (() => {
  const repo = 'Elys1an-Y1san/Shizhen-Eagle',
    host = 'io.shizhen.eagle'
  const alarm = 'shizhen-update'
  const version = chrome.runtime.getManifest().version
  let applying = false,
    reloading = false
  function compare(a, b) {
    for (let i = 0; i < 3; i++) {
      const d = Number(a.split('.')[i]) - Number(b.split('.')[i])
      if (d) return d
    }
    return 0
  }
  async function check() {
    const response = await fetch('https://api.github.com/repos/' + repo + '/releases/latest', {
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(13000),
    }).catch(() => null)
    if (!response?.ok)
      throw Error(response?.status === 403 ? '检查过于频繁，请稍后再试' : '连接 GitHub 失败，稍后可重试')
    const release = await response.json()
    const latest = /^v(\d+\.\d+\.\d+)$/.exec(release.tag_name)?.[1]
    if (!latest || release.draft || release.prerelease) throw Error('没有可用的稳定版本')
    const state = { latest, available: compare(latest, version) > 0, checked: Date.now() }
    await chrome.storage.local.set({ updateState: state })
    return state
  }
  async function native(action) {
    if (!(await chrome.permissions.contains({ permissions: ['nativeMessaging'] })))
      throw Error('请先授权使用本地更新助手')
    const result = await chrome.runtime.sendNativeMessage(host, { action, version }).catch(() => null)
    if (!result?.ok) throw Error(result?.error || '请先在安装包中运行更新助手设置，详见安装指南')
    return result
  }
  async function auto(enabled) {
    if (enabled) {
      await native('status')
      await chrome.alarms.create(alarm, { periodInMinutes: 720, delayInMinutes: 2 })
    } else await chrome.alarms.clear(alarm)
    await chrome.storage.local.set({ autoUpdate: enabled })
    return { enabled }
  }
  async function apply() {
    if (applying || reloading) throw Error('正在更新')
    applying = true
    try {
      const state = await check()
      if (!state.available) return state
      if (Tasks.active) throw Error('采集中，请在任务完成后再更新')
      const result = await native('update')
      if (result.updated) {
        await chrome.storage.local.set({ updateState: { ...state, available: false }, updateNotice: '' })
        reloading = true
        setTimeout(() => chrome.runtime.reload(), 600)
      }
      return { ...state, updated: result.updated }
    } finally {
      applying = false
    }
  }
  chrome.alarms.onAlarm.addListener(async (item) => {
    if (item.name !== alarm || !(await chrome.storage.local.get('autoUpdate')).autoUpdate) return
    try {
      await apply()
      await chrome.storage.local.remove('updateNotice')
    } catch (e) {
      await chrome.storage.local.set({ updateNotice: e.message })
    }
  })
  chrome.runtime.onStartup.addListener(async () => {
    if ((await chrome.storage.local.get('autoUpdate')).autoUpdate && !(await chrome.alarms.get(alarm)))
      await chrome.alarms.create(alarm, { periodInMinutes: 720, delayInMinutes: 2 })
  })
  return {
    check,
    auto,
    apply,
    get applying() {
      return applying || reloading
    },
  }
})()
