import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, relative, resolve } from 'node:path'
import { test } from 'node:test'
import { setTimeout as delay } from 'node:timers/promises'
import vue from '@vitejs/plugin-vue'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'
import { build } from 'vite'

const fixturePath = 'tests/fixtures/list-pages.html'
const fixtureManga = { mangaId: 1, mangaName: 'Shared manga', mangaCover: 'manga.webp', updateTime: '2025-01-01' }
const fixtureChapter = { chapterId: 1, mangaId: 1, chapterName: 'Shared chapter', chapterCover: 'chapter.webp', updateTime: '2025-02-01' }
const tagManga = Array.from({ length: 130 }, (_, index) => {
  const number = index + 1
  const tags = []
  if (number <= 65) tags.push('1')
  if (number >= 10 && number <= 95) tags.push('2')
  if (number >= 96) tags.push('205')
  return { mangaId: 1000 + number, mediaId: 1, mangaName: 'Result ' + number, tags }
})
const tagReadCounts = { 1: 123, 2: 210, 205: 750 }
const feedLibraryId = 42
const feedMangaCount = 23
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWioAAAAASUVORK5CYII=', 'base64')
const mime = { html: 'text/html', js: 'text/javascript', css: 'text/css' }

function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH
  if (process.platform === 'win32') {
    return [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    ].find(existsSync)
  }
  if (process.platform === 'darwin') return '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  return 'chromium'
}

async function eventually(check, message) {
  for (let attempt = 0; attempt < 160; attempt++) {
    if (await check()) return
    await delay(50)
  }
  assert.fail(message)
}

function fixtureServer(outDir, requests, tagFixture, feedFixture, detailFixture) {
  const directoryChapters = [1, 2, 3].map(number => ({
    ...fixtureChapter, chapterId: 27800 + number, mangaId: 2780, mediaId: 1,
    chapterNumber: number, chapterName: `Directory chapter ${number}`,
  }))
  const directoryLatests = new Map([[27802, { finish: 0, page: 3, count: 15 }]])
  const readManga = new Set()
  let failDirectoryRead = true
  let historyRows = Array.from({ length: 26 }, (_, index) => ({
    ...fixtureChapter,
    mangaId: 500 + index,
    chapterId: 500 + index,
    mangaName: index < 24 ? `Recent book ${index + 1}` : `Rare title ${index + 1}`,
    createTime: new Date(Date.now() - (index === 25 ? 40 : index) * 86_400_000).toISOString(),
  }))
  let bookmarkRows = Array.from({ length: 26 }, (_, index) => ({
    ...fixtureChapter,
    bookmarkId: 700 + index,
    chapterId: 800 + index,
    mangaId: 900 + index,
    mangaName: index < 24 ? `Saved book ${index + 1}` : `Rare bookmark ${index + 1}`,
    page: index + 1,
  }))
  let mangaCollections = Array.from({ length: 28 }, (_, i) => ({
    ...fixtureManga,
    collectId: 101 + i,
    mangaId: i + 1,
    mangaName: i === 0 ? fixtureManga.mangaName : ('Long manga title '.repeat(10) + (i + 1)),
    collectTime: '2025-03-01',
  }))
  let chapterCollections = Array.from({ length: 18 }, (_, i) => ({
    ...fixtureChapter,
    collectId: 201 + i,
    chapterId: i + 1,
    collectType: 'chapter',
    mangaName: fixtureManga.mangaName,
    chapterName: i === 0 ? fixtureChapter.chapterName : ('Long chapter title '.repeat(10) + (i + 1)),
    collectTime: '2025-03-01',
  }))
  return createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost')
    const endpoint = url.pathname.replace(/^\/api\//, '')
    if (url.pathname.startsWith('/api/')) {
      const params = Object.fromEntries(url.searchParams)
      const recorded = { endpoint, ...params }
      requests.push(recorded)
      const json = (data, status = 200) => response.writeHead(status, {
        'content-type': 'application/json',
      }).end(JSON.stringify({ code: status, data }))
      if (endpoint.startsWith('image/cover/')) {
        response.writeHead(200, { 'content-type': 'image/png' }).end(pixel)
        return
      }
      const page = Number(params.page || 1)
      const size = Number(params.pageSize || 10)
      const offset = (page - 1) * size
      const slice = (count, item) => Array.from(
        { length: Math.max(0, Math.min(size, count - offset)) }, (_, index) => item(offset + index + 1),
      )
      let list = []
      let count = 0
      if (endpoint === 'client-user-config') {
        return json({ tagFilterMatchMode: tagFixture.defaultMode })
      } else if (endpoint === 'user-config' && request.method === 'PUT') {
        let body = ''
        for await (const chunk of request) body += chunk
        const { userConfig } = JSON.parse(body)
        recorded.mobileMangaTitleLines = userConfig.userConfig.mobileMangaTitleLines
        recorded.tagFilterMatchMode = userConfig.userConfig.tagFilterMatchMode
        if (tagFixture.settingsFailed) return json(null, 503)
        await tagFixture.pendingSettingsSave
        tagFixture.defaultMode = recorded.tagFilterMatchMode
        return json({ userConfig })
      } else if (endpoint === 'manga/2780') {
        const tags = ['奇幻', '冒险', '校园日常', '悬疑冒险', '单行本', '异世界'].map((tagName, index) => ({
          tagId: 201 + index, tagName, tagColor: index % 2 === 0 ? '#6366f1' : '#10b981',
        }))
        return json({
          ...fixtureManga, mangaId: 2780, mediaId: 1, chapterCount: directoryChapters.length,
          describe: detailFixture.description, availability: detailFixture.availability, metas: [], tags,
        })
      } else if (endpoint === 'chapter-first' && params.mangaId === '2780') {
        return json(directoryChapters[0])
      } else if (endpoint === 'chapter' && params.mangaId === '2780') {
        list = params.order.endsWith('Desc') ? directoryChapters.toReversed() : directoryChapters
        list = list.map(chapter => ({ ...chapter, latest: directoryLatests.get(chapter.chapterId) ?? null }))
        count = list.length
      } else if (endpoint === 'history/batch-read' && request.method === 'POST') {
        let body = ''
        for await (const chunk of request) body += chunk
        const { target, ids } = JSON.parse(body)
        Object.assign(recorded, { target, ids })
        let matchedIds = ids
        if (target === 'chapter') {
          if (failDirectoryRead && ids.includes(27802)) {
            failDirectoryRead = false
            matchedIds = ids.filter(id => id !== 27802)
          }
          for (const id of matchedIds) directoryLatests.set(id, { ...directoryLatests.get(id), finish: 1 })
        } else {
          for (const id of ids) readManga.add(id)
        }
        return json({ matchedIds, chapterCount: matchedIds.length })
      } else if (endpoint === 'tag') {
        if (tagFixture.delay) await delay(tagFixture.delay)
        if (tagFixture.failed) return json(null, 503)
        list = Array.from({ length: 205 }, (_, index) => ({
          tagId: index + 1,
          tagName: 'Tag ' + (index + 1),
          mangaCount: tagManga.filter(manga => manga.tags.includes(String(index + 1))).length,
          ...(params.includeReadCount === 'true' && { readCount: tagReadCounts[index + 1] ?? 0 }),
        })).filter(tag => !tagFixture.deleted.has(tag.tagId))
        count = list.length
      } else if (endpoint === 'tags-manga') {
        const tags = (params.tagIds || '').split(',')
        const matching = tagManga.filter(manga => {
          const matches = tag => !tagFixture.deleted.has(Number(tag)) && manga.tags.includes(tag)
          return params.match === 'intersection' ? tags.every(matches) : tags.some(matches)
        })
        if (params.order === 'idDesc') matching.reverse()
        const available = matching.slice(0, tagFixture.limit)
        count = available.length
        list = available.slice(offset, offset + size).map(({ tags, ...manga }) => manga)
      } else if (endpoint === 'history') {
        const matching = historyRows.filter(row =>
          row.mangaName.toLowerCase().includes((params.keyword ?? '').toLowerCase()) &&
          Date.parse(row.createTime) >= Number(params.readSince ?? 0),
        )
        count = matching.length
        list = matching.slice(offset, offset + size)
      } else if (endpoint === 'history/batch-delete') {
        let body = ''
        for await (const chunk of request) body += chunk
        const { chapterIds } = JSON.parse(body)
        recorded.chapterIds = chapterIds
        const ids = new Set(chapterIds)
        const previousLength = historyRows.length
        historyRows = historyRows.filter(row => !ids.has(row.chapterId))
        return json({ count: previousLength - historyRows.length })
      } else if (endpoint === 'bookmark') {
        const matching = bookmarkRows.filter(row => row.mangaName.toLowerCase().includes((params.keyword ?? '').toLowerCase()))
        count = matching.length
        list = matching.slice(offset, offset + size)
      } else if (endpoint.startsWith('bookmark/') && endpoint.endsWith('/batch')) {
        const ids = new Set(endpoint.split('/')[1].split(',').map(Number))
        recorded.bookmarkIds = [...ids]
        const previousLength = bookmarkRows.length
        bookmarkRows = bookmarkRows.filter(row => !ids.has(row.bookmarkId))
        return json({ count: previousLength - bookmarkRows.length })
      } else if (endpoint === 'manga') {
        const isFeedLibrary = Number(params.mediaId) === feedLibraryId
        if (isFeedLibrary && page === feedFixture.failedPage) {
          await delay(200)
          return json(null, 503)
        }
        count = params.keyWord ? 1 : isFeedLibrary ? feedMangaCount : 60
        list = slice(count, id => ({
          ...fixtureManga, mangaId: isFeedLibrary ? 300 + id : id,
          mangaName: params.mediaId === '78' && id === 1 ? '一部用来验证手机显示和分页容量的长标题漫画'.repeat(4) : `Volume ${id}`,
          chapterCount: 10,
          ...(params.mediaId === '77' && { unWatched: readManga.has(id) ? 0 : 10 }),
        }))
        response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
          code: 200, list, count, mediaName: 'A library with a long name',
        }))
        return
      } else if (endpoint === 'collect-manga') {
        count = mangaCollections.length
        list = mangaCollections.slice(offset, offset + size)
      } else if (endpoint === 'collect-chapter') {
        const ordered = params.order === 'numberDesc' ? chapterCollections.toReversed() : chapterCollections
        count = ordered.length
        list = ordered.slice(offset, offset + size).map(chapter => ({ ...chapter, latest: directoryLatests.get(chapter.chapterId) ?? null }))
      } else if (endpoint === 'collect/batch-delete') {
        let body = ''
        for await (const chunk of request) body += chunk
        const { collectIds } = JSON.parse(body)
        recorded.collectIds = collectIds
        const ids = new Set(collectIds)
        const previousCount = mangaCollections.length + chapterCollections.length
        mangaCollections = mangaCollections.filter(row => !ids.has(row.collectId))
        chapterCollections = chapterCollections.filter(row => !ids.has(row.collectId))
        return json({ count: previousCount - mangaCollections.length - chapterCollections.length })
      }
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ code: 200, list, count }))
      return
    }
    try {
      const file = resolve(outDir, '.' + decodeURIComponent(url.pathname))
      if (relative(outDir, file).startsWith('..')) return response.writeHead(404).end()
      const content = await readFile(file)
      response.writeHead(200, { 'content-type': mime[url.pathname.split('.').at(-1)] || 'application/octet-stream' }).end(content)
    } catch {
      response.writeHead(404).end()
    }
  })
}

async function connectDebugger(browser, profile) {
  let port
  await eventually(async () => {
    if (browser.exitCode !== null) assert.fail('Chrome exited before opening its debugger')
    try {
      port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]
      return Boolean(port)
    } catch { return false }
  }, 'Chrome DevTools port did not open')
  const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()
  const socket = new WebSocket(tabs.find(tab => tab.type === 'page').webSocketDebuggerUrl)
  await once(socket, 'open')
  let id = 0
  const pending = new Map()
  socket.addEventListener('message', ({ data }) => {
    const reply = JSON.parse(data)
    const waiter = pending.get(reply.id)
    if (!waiter) return
    pending.delete(reply.id)
    if (reply.error) waiter.reject(new Error(reply.error.message))
    else waiter.resolve(reply.result)
  })
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    pending.set(++id, { resolve, reject })
    socket.send(JSON.stringify({ id, method, params }))
  })
  const evaluate = async expression => {
    const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (reply.exceptionDetails) throw new Error(reply.exceptionDetails.exception?.description || reply.exceptionDetails.text)
    return reply.result.value
  }
  return { send, evaluate, close: () => socket.close() }
}

test('manga, tag, and collection pages in Chrome', { timeout: 120_000 }, async t => {
  const executable = chromePath()
  assert.ok(executable, 'Set CHROME_PATH to Chrome, Chromium, or Edge')
  const temp = await mkdtemp(join(tmpdir(), 'smanga-browser-'))
  const outDir = join(temp, 'site')
  const profile = join(temp, 'browser')
  const requests = []
  const tagFixture = {
    deleted: new Set(), failed: false, delay: 0, limit: tagManga.length,
    defaultMode: undefined, settingsFailed: false, pendingSettingsSave: null,
  }
  const feedFixture = { failedPage: 0 }
  const detailFixture = { description: '', availability: undefined }
  const server = fixtureServer(outDir, requests, tagFixture, feedFixture, detailFixture)
  let browser
  let debuggerSession
  try {
    await build({
      configFile: false,
      logLevel: 'error',
      plugins: [
        {
          name: 'test-router',
          resolveId: id => id === '@/router' ? '\0fixture-router' : undefined,
          load: id => id === '\0fixture-router' ? 'export default { currentRoute: { value: {} }, push() {} }' : undefined,
        },
        vue(),
        Components({ dts: false, resolvers: [ElementPlusResolver()] }),
      ],
      resolve: { alias: { '@': resolve('src') } },
      css: { preprocessorOptions: { less: { additionalData: '@import "@/style/public.less";' } } },
      define: { 'import.meta.env.VITE_APP_PATH': JSON.stringify('/api') },
      build: { target: 'esnext', outDir, rollupOptions: { input: fixturePath }, minify: false },
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    browser = spawn(executable, [
      '--headless', '--disable-gpu', '--no-first-run', '--disable-extensions',
      '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
    ], { windowsHide: true, stdio: 'ignore' })
    const chromeError = new Promise((_, reject) => browser.once('error', reject))
    debuggerSession = await Promise.race([connectDebugger(browser, profile), chromeError])
    const { send, evaluate } = debuggerSession
    const evaluateUntil = (expression, message) => eventually(() => evaluate(expression), message)
    const show = name => evaluate('window.showPage(' + JSON.stringify(name) + ')')
    const click = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()')
    const change = (selector, value, event = 'input') => evaluate(`(() => {
      const node = document.querySelector(${JSON.stringify(selector)})
      node.value = ${JSON.stringify(value)}
      node.dispatchEvent(new Event(${JSON.stringify(event)}, { bubbles: true }))
    })()`)
    const calls = endpoint => requests.filter(request => request.endpoint === endpoint)
    const tagCalls = () => calls('tags-manga')
    const modernManga = '.tm-tag-list-grid .t-manga-card__name'
    const nextTagPage = '.media-pager__button[aria-label="下一页"], .media-pager .btn-next'
    const currentTagPage = () => evaluate('(document.querySelector(".media-pager__status")?.textContent.trim().split("/")[0].trim() || document.querySelector(".el-pager .is-active")?.textContent.trim())')
    const showTags = (theme, mobile = true) => evaluate(`window.showTagRoute('${theme}', ${mobile})`)
    const tagModeSwitch = '.tm-tag-list-match .el-switch__core'
    const tagModeLabel = () => evaluate(`document.querySelector('${tagModeSwitch} .el-switch__inner')?.textContent.trim()`)
    const storedTagMode = () => evaluate('sessionStorage.getItem("smanga.tag.match-mode")')
    const firstTagManga = (selector, title) => evaluateUntil(
      `document.querySelector(${JSON.stringify(selector)})?.textContent.trim() === ${JSON.stringify(title)}`,
      title + ' did not render as first tag result',
    )
    const nextTagPageSize = async () => {
      const start = tagCalls().length
      await click(nextTagPage)
      await eventually(() => tagCalls().slice(start).some(call => call.page === '2'), 'Tag page two did not load')
      return Number(tagCalls().slice(start).find(call => call.page === '2').pageSize)
    }
    const openTagResult = async (selector, number) => {
      await click(selector)
      await evaluateUntil(
        `document.querySelector('.test-manga-detail')?.dataset.mangaId === '${1000 + number}'`,
        'The selected tag result did not open its detail route',
      )
    }
    const backToTags = () => evaluate('window.backFromDetail()')
    const viewport = (width, height) => send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile: width < 768,
    })
    await viewport(390, 680)
    await send('Page.navigate', { url: 'http://127.0.0.1:' + server.address().port + '/' + fixturePath })
    await evaluateUntil('document.querySelectorAll(".test-library [style*=blob]").length === 2', 'Library covers never loaded')

    await t.test('manga detail docks chapter selection in the mobile navigation area and keeps it inline on desktop', async () => {
      const toolbar = '.chapter-section .chapter-toolbar'
      const trigger = `${toolbar} .chapter-controls .batch-toolbar-trigger button`
      const actions = `${toolbar} .chapter-batch-actions`
      const chapter = '.chapter-section .chapter-list .chapter'
      const selected = () => evaluate(`document.querySelectorAll('${chapter}[data-batch-selected="true"]').length`)

      for (const [theme, width] of [['A', 1280], ['A', 320], ['B', 320], ['D', 320]]) {
        const mobile = width < 768
        const nav = `.s${theme.toLowerCase()}-mobile-nav-bar`
        detailFixture.description = theme === 'D' ? '这里是漫画简介。' : ''
        detailFixture.availability = theme === 'B'
          ? { status: 'unavailable', code: 'not_available', message: '存储不可用' }
          : undefined
        await viewport(width, 780)
        await send('Emulation.setTouchEmulationEnabled', { enabled: mobile })
        await evaluate(`window.showMangaDetailRoute('${theme}', ${mobile}, true)`)
        await evaluateUntil(`document.querySelectorAll('${chapter}').length === 3`, `${theme} chapter directory did not load`)
        const tag = await evaluate(`(() => {
          const group = document.querySelector('.manga-info .meta-tags')
          const chips = [...group.querySelectorAll('.tm-tag-chip')]
          const rect = group.getBoundingClientRect()
          const heading = group.parentElement
          const nextBlock = heading.nextElementSibling
          return {
            fontSize: getComputedStyle(chips[0]).fontSize,
            height: chips[0].getBoundingClientRect().height,
            rowGap: getComputedStyle(group).rowGap,
            columnGap: getComputedStyle(group).columnGap,
            rows: new Set(chips.map(chip => chip.getBoundingClientRect().top)).size,
            above: Math.round(rect.top - heading.firstElementChild.getBoundingClientRect().bottom),
            below: Math.round(nextBlock.getBoundingClientRect().top - rect.bottom),
            nextBlock: nextBlock.className,
          }
        })()`)
        assert.equal(tag.fontSize, mobile ? '12px' : '13px')
        assert.equal(tag.rowGap, mobile ? '2px' : '6px')
        assert.equal(tag.columnGap, mobile ? '3px' : '6px')
        assert.ok(mobile ? tag.height <= 24 : tag.height >= 28)
        if (mobile) {
          assert.ok(tag.rows > 1, 'The narrow detail page should wrap tags in the fixture')
          const nextBlock = detailFixture.availability ? 'storage-notice' : detailFixture.description ? 'meta-description' : 'meta-summary'
          assert.equal(tag.nextBlock, nextBlock)
          assert.equal(tag.above, 12)
          assert.equal(tag.below, 3)
        }
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('${trigger}')).display`), 'inline-flex')
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('${actions}')).display`), 'none')
        await click(trigger)
        const layout = await evaluate(`(() => {
          const directory = document.querySelector('${toolbar}').getBoundingClientRect()
          const primary = document.querySelector('${trigger}').getBoundingClientRect()
          const row = document.querySelector('${actions}')
          const { top, bottom, left, right, width } = row.getBoundingClientRect()
          const rowStyle = getComputedStyle(row)
          const buttons = [...row.querySelectorAll('button')].map(button => button.getBoundingClientRect())
          const nav = document.querySelector('${nav}')
          const placement = nav
            ? rowStyle.position === 'fixed' && left === 0 && right === innerWidth && bottom === innerHeight
              && getComputedStyle(nav).opacity === '0' && getComputedStyle(nav).pointerEvents === 'none'
            : top >= primary.bottom && bottom <= directory.bottom
          const fits = buttons.length === (nav ? 6 : 5) && placement && rowStyle.transform === 'none'
            && buttons.every(button => button.top === buttons[0].top && button.right <= right)
            && !document.querySelector('.batch-toolbar-fixed')
          return { fits, position: rowStyle.position, top, bottom, width, buttons: buttons.map(({ top, width }) => ({ top, width })) }
        })()`)
        assert.ok(layout.fits, `${theme} selection actions should fit their ${mobile ? 'bottom' : 'inline'} row: ${JSON.stringify(layout)}`)
        await click(`${chapter}:first-child`)
        assert.equal(await selected(), 1)
        await click(`${actions} button[aria-label="全选当前页"]`)
        assert.equal(await selected(), 3)
        await click(`${toolbar} .view-switch button:last-child`)
        await evaluateUntil('Boolean(document.querySelector(".chapter-section .chapter-list .chapter-image-box"))', 'Graphic chapters did not render')
        assert.equal(await selected(), 3)
        await click(`${actions} .list-page-action--danger`)
        await evaluateUntil('Boolean([...document.querySelectorAll(".el-dialog__title")].find(title => title.textContent === "批量删除"))', 'Chapter batch delete dialog did not open')
        await evaluate('[...document.querySelectorAll(".el-dialog__footer button")].find(button => button.textContent.trim() === "取消").click()')
        if (mobile) {
          const exit = `${actions} > button`
          await evaluate(`(() => {
            const main = document.querySelector('.s${theme.toLowerCase()}-mobile-main')
            main.scrollTop = main.scrollHeight
          })()`)
          await evaluateUntil(`(() => {
            const button = document.querySelector('${exit}')
            const { left, top, width, height } = button.getBoundingClientRect()
            return document.elementFromPoint(left + width / 2, top + height / 2)?.closest('button') === button
          })()`, `${theme} exit should stay reachable while the chapter directory scrolls`)
          await click(exit)
          assert.equal(await evaluate(`getComputedStyle(document.querySelector('${nav}')).opacity`), '1')
          assert.notEqual(await evaluate(`getComputedStyle(document.querySelector('${nav}')).pointerEvents`), 'none')
        } else {
          await click(trigger)
        }
        assert.equal(await selected(), 0)
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('${actions}')).display`), 'none')
      }

      detailFixture.description = ''
      detailFixture.availability = undefined
      await evaluate("window.showMangaDetailRoute('D', true, false)")
      await evaluateUntil(`!document.querySelector('${trigger}')`, 'Chapter multi-select remained visible for a non-admin')
      await send('Emulation.setTouchEmulationEnabled', { enabled: false })
      await show('library')
      await viewport(390, 680)
    })

    await t.test('manga detail marks selected chapters as read and retries only failed chapters', async () => {
      await viewport(320, 780)
      await evaluate("window.showMangaDetailRoute('A', true, true)")
      const trigger = '.chapter-toolbar .batch-toolbar-trigger button'
      const mark = '.chapter-batch-actions button[aria-label="标记为已阅读"]'
      const chapter = id => `.chapter-list .chapter[data-batch-id="${id}"]`
      await evaluateUntil(`Boolean(document.querySelector('${trigger}'))`, 'Chapter multi-select did not load')
      await click(trigger)
      assert.equal(await evaluate(`document.querySelector('${mark}').disabled`), true)
      await click(chapter(27801))
      await click(chapter(27802))

      const before = calls('history/batch-read').length
      await click(mark)
      await evaluateUntil(`Boolean(document.querySelector('${chapter(27801)} .chapter-read-status')) && !document.querySelector('${mark}').disabled`, 'The successful chapter was not marked after a partial failure')
      assert.equal(await evaluate(`Boolean(document.querySelector('${chapter(27802)} .chapter-read-status'))`), false)

      await click(mark)
      await evaluateUntil(`Boolean(document.querySelector('${chapter(27802)} .chapter-read-status'))`, 'Retry did not mark the failed chapter')
      assert.equal(await evaluate(`document.querySelector('${mark}').disabled`), true)
      assert.equal(await evaluate(`Boolean(document.querySelector('${chapter(27803)} .chapter-read-status'))`), false)
      assert.deepEqual(calls('history/batch-read').slice(before).map(({ target, ids }) => [target, ids]), [
        ['chapter', [27801, 27802]], ['chapter', [27802]],
      ])

      await click('.chapter-toolbar .view-switch button:last-child')
      await evaluateUntil(`Boolean(document.querySelector('${chapter(27802)} .icon-is-read.is-show'))`, 'Graphic chapters did not show the updated read state')
      await click('.chapter-batch-actions > button')
      await show('library')
      await viewport(390, 680)
    })

    await t.test('shows 205 labels, real paging, and resets the page when the filter changes', async () => {
      await showTags('A')
      await evaluateUntil('document.querySelectorAll(".tm-tag-chip").length === 205', 'Tags did not render')
      assert.equal(await evaluate('document.querySelector(".sa-mobile-header .tm-tag-list-count")?.textContent.trim()'), '205个标签')
      assert.equal(await evaluate('document.querySelector(".sa-mobile-header h1")?.textContent.trim()'), '标签')
      assert.equal(await evaluate('Boolean(document.querySelector(".tm-tag-list-page .tm-tag-list-head"))'), false)
      const matchSwitch = '.sa-mobile-header .tm-tag-list-match .el-switch__core'
      const matchLabel = () => evaluate(`document.querySelector('${matchSwitch} .el-switch__inner')?.textContent.trim()`)
      assert.equal(await matchLabel(), '并集')
      assert.equal(calls('tag').at(-1).nopage, 'true')
      assert.equal(calls('tag').at(-1).includeReadCount, 'true')
      assert.equal(calls('tags-manga').length, 0)
      await click('.tm-tag-chip')
      await evaluateUntil('document.querySelector(".media-pager__status")', 'Pager did not render')
      await delay(350)
      assert.equal(calls('tags-manga').length, 1)
      const first = calls('tags-manga')[0]
      assert.equal(first.page, '1')
      assert.equal(first.match, 'union')
      assert.notEqual(first.pageSize, '24')
      assert.match(await evaluate('document.querySelector(".tm-tag-list-result-head").textContent'), /65/)
      await click('.media-pager__button[aria-label="下一页"]')
      await evaluateUntil('document.querySelector(".tm-tag-list-grid .t-manga-card__name")?.textContent === "Result ' + (Number(first.pageSize) + 1) + '"', 'Second page did not render')
      assert.equal(calls('tags-manga').at(-1).page, '2')
      await click('.tm-tag-chip:nth-child(205)')
      await evaluateUntil('document.querySelector(".tm-tag-list-grid .t-manga-card__name")?.textContent === "Result 1"', 'Filter did not reset the page')
      assert.equal(calls('tags-manga').at(-1).page, '1')
      assert.equal(calls('tags-manga').at(-1).tagIds, '1,205')

      await click(matchSwitch)
      await evaluateUntil('document.querySelector(".tm-tag-list-results .tm-tag-list-empty")', 'Disjoint tags did not return an empty intersection')
      assert.equal(await matchLabel(), '交集')
      assert.equal(tagCalls().at(-1).match, 'intersection')
      assert.equal(tagCalls().at(-1).tagIds, '1,205')
      await click('.tm-tag-chip:nth-child(205)')
      await click('.tm-tag-chip:nth-child(2)')
      await firstTagManga(modernManga, 'Result 10')
      assert.match(await evaluate('document.querySelector(".tm-tag-list-result-head").textContent'), /\(56\)/)

      const pageSize = await nextTagPageSize()
      const secondPageFirst = 10 + pageSize
      await firstTagManga(modernManga, 'Result ' + secondPageFirst)
      await openTagResult(modernManga, secondPageFirst)
      await backToTags()
      await firstTagManga(modernManga, 'Result ' + secondPageFirst)
      assert.equal(tagCalls().at(-1).match, 'intersection')

      await click(matchSwitch)
      await firstTagManga(modernManga, 'Result 1')
      assert.match(await evaluate('document.querySelector(".tm-tag-list-result-head").textContent'), /\(95\)/)
      assert.equal(tagCalls().at(-1).match, 'union')
      assert.equal(tagCalls().at(-1).page, '1')
      assert.equal(tagCalls().at(-1).tagIds, '1,2')

      const tagSortSwitch = '.tm-tag-list-sort .el-switch__core'
      const firstTagText = () => evaluate('document.querySelector(".tm-tag-chip").textContent.trim()')
      assert.match(await firstTagText(), /Tag 1\s+65$/)
      await click(tagSortSwitch)
      assert.match(await firstTagText(), /Tag 205\s+750$/)
      assert.equal(await evaluate('document.querySelectorAll(".tm-tag-chip--active").length'), 2)
      await firstTagManga(modernManga, 'Result 1')
      await click(tagSortSwitch)
      assert.match(await firstTagText(), /Tag 1\s+65$/)
      await click('.tm-tag-filter-bar__clear')
    })

    await t.test('modern tag routes restore selected tags, sort and second page in themes A, B and D', async () => {
      for (const [theme, width, height] of [['A', 390, 680], ['B', 1135, 920], ['D', 1200, 870]]) {
        await show('library')
        await viewport(width, height)
        await showTags(theme, width < 768)
        await evaluateUntil('document.querySelectorAll(".tm-tag-chip").length === 205', theme + ' tag route did not render')
        assert.equal(await evaluate('document.querySelectorAll(".tm-tag-chip--active").length'), 0)
        await click('.tm-tag-chip:nth-child(1)')
        await evaluateUntil('Boolean(document.querySelector(".media-pager"))', 'Single tag did not load')
        await click('.tm-tag-chip:nth-child(2)')
        await evaluateUntil('document.querySelector(".tm-tag-list-result-head").textContent.includes("(95)")', 'The two-tag union did not render')
        assert.doesNotMatch(await evaluate('document.querySelector(".tm-tag-filter-bar__hint").textContent'), /同时匹配/)

        const order = theme === 'B' ? 'id' : 'idDesc'
        await change('.tm-sort-select', order, 'change')
        await firstTagManga(modernManga, 'Result ' + (order === 'id' ? 1 : 95))
        const pageSize = await nextTagPageSize()
        const secondPageFirst = order === 'id' ? 1 + pageSize : 95 - pageSize
        await firstTagManga(modernManga, 'Result ' + secondPageFirst)
        await openTagResult(modernManga, secondPageFirst)

        const start = tagCalls().length
        tagFixture.delay = 180
        try {
          await backToTags()
          await firstTagManga(modernManga, 'Result ' + secondPageFirst)
        } finally {
          tagFixture.delay = 0
        }
        const restored = tagCalls().slice(start)
        assert.deepEqual(restored.map(({ tagIds, order, page, pageSize }) => ({ tagIds, order, page, pageSize })), [{
          tagIds: '1,2', order, page: '2', pageSize: String(pageSize),
        }])
        assert.equal(await evaluate('document.querySelectorAll(".tm-tag-chip:nth-child(-n+2).tm-tag-chip--active").length'), 2)
        assert.equal(await evaluate('document.querySelector(".tm-sort-select").value'), order)
        assert.equal(await currentTagPage(), '2')

        await click('.tm-tag-chip:nth-child(2)')
        await firstTagManga(modernManga, 'Result ' + (order === 'id' ? 1 : 65))
        assert.equal(tagCalls().at(-1).page, '1')
        assert.equal(tagCalls().at(-1).tagIds, '1')
        await click('.tm-tag-filter-bar__clear')
        assert.equal(await evaluate('document.querySelectorAll(".tm-tag-chip--active, .tm-tag-list-grid .t-manga-card").length'), 0)
        await show('library')
        await showTags(theme, width < 768)
        await evaluateUntil('document.querySelectorAll(".tm-tag-chip").length === 205', 'Cleared tag route did not remount')
        assert.equal(await evaluate('document.querySelectorAll(".tm-tag-chip--active").length'), 0)
      }
    })

    await t.test('modern tag restore prunes unavailable IDs after success and retains them on failure', async () => {
      await click('.tm-tag-chip:nth-child(1)')
      await evaluateUntil('Boolean(document.querySelector(".media-pager"))', 'First tag did not load')
      await click('.tm-tag-chip:nth-child(2)')
      await firstTagManga(modernManga, 'Result 95')
      await openTagResult(modernManga, 95)

      tagFixture.failed = true
      const start = tagCalls().length
      try {
        await backToTags()
        await firstTagManga(modernManga, 'Result 95')
        assert.deepEqual(tagCalls().slice(start).map(call => call.tagIds), ['1,2'])
      } finally {
        tagFixture.failed = false
      }

      await openTagResult(modernManga, 95)
      tagFixture.deleted.add(2)
      try {
        const start = tagCalls().length
        await backToTags()
        await firstTagManga(modernManga, 'Result 65')
        assert.deepEqual(tagCalls().slice(start).map(call => call.tagIds), ['1'])
        assert.equal(await evaluate('document.querySelectorAll(".tm-tag-chip--active").length'), 1)

        await openTagResult(modernManga, 65)
        tagFixture.deleted.add(1)
        const emptyStart = tagCalls().length
        await backToTags()
        await evaluateUntil('document.querySelectorAll(".tm-tag-chip").length === 203', 'Remaining tags did not render')
        assert.equal(await evaluate('document.querySelectorAll(".tm-tag-chip--active, .tm-tag-list-grid .t-manga-card, .media-pager").length'), 0)
        assert.equal(tagCalls().length, emptyStart)
      } finally {
        tagFixture.deleted.clear()
      }
    })

    await t.test('loads each collection tab once and reuses the library cover cache', async () => {
      for (const [name, width, height] of [['A', 390, 680], ['B', 1135, 920], ['D', 1200, 870]]) {
        await viewport(width, height)
        const mangaStart = calls('collect-manga').length
        const chapterStart = calls('collect-chapter').length
        await evaluate(`window.showCollectRoute('${name}', ${width < 768})`)
        await evaluateUntil(`Boolean(document.querySelector('.collect-page--${name.toLowerCase()} .collect-cover[style*=blob]'))`, 'Manga collection covers did not render')
        await delay(400)
        assert.equal(calls('collect-manga').length - mangaStart, 1, name + ' manga requests')
        assert.equal(calls('image/cover/manga/1').length, 1, name + ' manga cover cache')
        await click('.collect-tabs button:last-child')
        await evaluateUntil('Boolean(document.querySelector(".collect-chapters .t-chapter-item .t-cover[style*=blob]"))', 'Chapter collection covers did not render')
        await delay(400)
        assert.equal(calls('collect-chapter').length - chapterStart, 1, name + ' chapter requests')
        assert.equal(calls('image/cover/chapter/1').length, 1, name + ' chapter cover cache')
      }
    })

    await t.test('collection tabs stay available while sorting and selecting in A, B, and D', async () => {
      for (const [theme, width] of [['A', 320], ['B', 390], ['D', 390], ['A', 1200], ['B', 1200], ['D', 1200]]) {
        const mobile = width < 768
        const hasDesktopSort = !mobile && theme !== 'B'
        await viewport(width, 780)
        await evaluate(`window.showCollectRoute('${theme}', ${mobile})`)
        const header = `${mobile ? `.s${theme.toLowerCase()}-mobile-header` : '.collect-page'} .list-page-header`
        const sort = `${header} button[aria-label="排序"]`
        const batch = `${header} .batch-toolbar-trigger button`
        const select = '.collect-page select[aria-label="收藏排序方式"]'
        const tabs = `${mobile ? header : '.collect-page .list-page-secondary'} .collect-tabs`
        const mangaTab = `${tabs} button:first-child`
        const chapterTab = `${tabs} button:last-child`
        const prefix = `.s${theme.toLowerCase()}`
        const topbarSort = `${prefix}-topbar ${prefix}-sort-btn`
        const topbarOptions = `${prefix}-sort-dropdown ${prefix}-sort-item`
        const tabsVisible = () => evaluate(`(() => {
          return ['${mangaTab}', '${chapterTab}'].every(selector => {
            const tab = document.querySelector(selector)
            if (!tab || tab.closest('[inert]')) return false
            const { left, right, top, bottom, width } = tab.getBoundingClientRect()
            return width > 0 && left >= 0 && right <= innerWidth && top >= 0 && bottom <= innerHeight
          })
        })()`)
        const selectTopbarSort = async (label, expectedOption, otherTabOption) => {
          assert.equal(await evaluate(`document.querySelector(${JSON.stringify(sort)}) === null`), true)
          await click(topbarSort)
          assert.ok(await tabsVisible(), 'Collection tabs disappeared during sorting')
          const options = await evaluate(`[...document.querySelectorAll('${topbarOptions}')].map(option => option.textContent.trim())`)
          assert.ok(options.includes(expectedOption))
          assert.ok(!options.includes(otherTabOption))
          await evaluate(`[...document.querySelectorAll('${topbarOptions}')]
            .find(option => option.textContent.trim() === ${JSON.stringify(label)}).click()`)
        }

        await evaluateUntil(`Boolean(document.querySelector('.collect-page--${theme.toLowerCase()} .collect-card'))`, `${theme} collection did not load`)
        assert.ok(await tabsVisible())
        if (!mobile) {
          assert.ok(await evaluate(`(() => {
            const toolbar = document.querySelector('${header}')
            const selector = document.querySelector('${tabs} .t-segmented-tabs')
            return !toolbar.contains(selector)
              && getComputedStyle(toolbar).backgroundColor === 'rgba(0, 0, 0, 0)'
              && selector.getBoundingClientRect().top - toolbar.getBoundingClientRect().bottom >= 8
          })()`), 'Desktop collection tabs should sit below a transparent toolbar with spacing')
          assert.equal(await evaluate(`document.querySelector('${mangaTab}').getAttribute('aria-pressed')`), 'true')
        }
        if (hasDesktopSort) {
          await selectTopbarSort('名称 Z-A', '章节更新时间', '章节号')
        } else {
          await click(sort)
          assert.ok(await tabsVisible(), 'Collection tabs disappeared during sorting')
          await change(select, 'nameDesc', 'change')
        }
        await eventually(() => calls('collect-manga').at(-1)?.order === 'nameDesc', 'Manga collection sort was not submitted')
        assert.equal(calls('collect-manga').at(-1).page, '1')
        await evaluateUntil(`Boolean(document.querySelector('${batch}:enabled'))`, 'Manga collection did not finish sorting')

        await click(batch)
        assert.ok(await tabsVisible(), 'Collection tabs disappeared during selection')
        await click('.collect-grid .collect-card:first-child')
        assert.equal(await evaluate('document.querySelectorAll(".collect-grid [data-batch-selected=true]").length'), 1)
        await click(chapterTab)
        await evaluateUntil('Boolean(document.querySelector(".collect-chapters .t-chapter-item"))', 'Chapters could not be opened from selection mode')
        if (!mobile) assert.equal(await evaluate(`document.querySelector('${chapterTab}').getAttribute('aria-pressed')`), 'true')
        assert.equal(await evaluate(`document.querySelector('${batch}').getAttribute('aria-pressed')`), 'false')
        assert.equal(await evaluate('document.querySelectorAll(".collect-page [data-batch-selected=true]").length'), 0)

        if (hasDesktopSort) {
          assert.match(await evaluate(`document.querySelector('${topbarSort}').textContent`), /章节号/)
          await selectTopbarSort('章节号 倒序', '章节号', '章节更新时间')
          assert.match(await evaluate(`document.querySelector('${topbarSort}').textContent`), /章节号 倒序/)
        } else {
          await click(sort)
          await change(select, 'numberDesc', 'change')
        }
        await eventually(() => calls('collect-chapter').at(-1)?.order === 'numberDesc', 'Chapter collection sort was not submitted')
        assert.equal(calls('collect-chapter').at(-1).page, '1')
        await evaluateUntil('Boolean(document.querySelector(".collect-chapters .t-chapter-item"))', 'Sorted chapters did not load')
        await click(mangaTab)
        await evaluateUntil('Boolean(document.querySelector(".collect-grid .collect-card"))', 'Manga tab was not restored')
        assert.equal(calls('collect-manga').at(-1).order, 'nameDesc')
        if (hasDesktopSort) {
          assert.match(await evaluate(`document.querySelector('${topbarSort}').textContent`), /名称 Z-A/)
        }

        if (theme === 'D' && !mobile) {
          await click(chapterTab)
          await evaluateUntil('Boolean(document.querySelector(".collect-chapters .t-chapter-item"))', 'Chapter tab was not restored')
          assert.equal(calls('collect-chapter').at(-1).order, 'numberDesc')
          await click(batch)
          await click('.collect-chapters .t-chapter-item:first-child')
          const action = '.collect-page .batch-toolbar-panel .list-page-action--danger'
          assert.equal(await evaluate(`document.querySelector('${action}').textContent`), '取消收藏')
          await click(action)
          await evaluateUntil(`Boolean([...document.querySelectorAll('.el-dialog__title')].find(title => title.textContent === '取消收藏'))`, 'Unfavorite dialog did not open')
          await click('.el-dialog__footer .el-button--danger')
          await evaluateUntil(`document.querySelector('${header} .list-page-count')?.textContent === '17'`, 'Unfavorite did not update the chapter count')
          assert.deepEqual(calls('collect/batch-delete').at(-1)?.collectIds, [218])
        }
      }
    })

    await t.test('history shares filtering and batch selection in A, B, and D', async () => {
      for (const [theme, mobile] of [['A', true], ['B', false], ['D', true]]) {
        await viewport(mobile ? 390 : 1200, 740)
        await evaluate(`window.showHistoryRoute('${theme}', ${mobile})`)
        const header = `${mobile ? `.s${theme.toLowerCase()}-mobile-header` : '.history-page'} .list-page-header`
        const filter = `${header} button[aria-controls]`
        const search = `${header} .list-page-search`
        const batch = `${header} .batch-toolbar-trigger button`
        const panel = '.history-page .history-periods'
        const items = `.history-page .t-history-item--${theme}`
        await evaluateUntil(`Boolean(document.querySelector('${items}'))`, `${theme} history did not load`)
        assert.equal(await evaluate(`document.querySelector('${header} h1').textContent`), '历史记录')
        assert.equal(await evaluate(`document.querySelector('${header} .list-page-count').textContent`), '26')
        assert.equal(await evaluate(`document.querySelector('.history-page').textContent.includes('Rare title')`), false)

        if (theme === 'A') {
          await delay(180)
          await click('.history-page .media-pager__button[aria-label="下一页"]')
          await eventually(() => calls('history').at(-1)?.page === '2', 'A history did not paginate before searching')
        }
        await click(filter)
        await change(`${search} input`, 'Rare title')
        await click(`${search} button[type=submit]`)
        await evaluateUntil(`document.querySelector('${items} .t-history-item__title')?.textContent === 'Rare title 25'`, 'Search did not find a record outside the original page')
        assert.deepEqual([calls('history').at(-1).page, calls('history').at(-1).keyword], ['1', 'Rare title'])
        assert.equal(await evaluate(`document.querySelector('${header} .list-page-count').textContent`), '2')

        await click(filter)
        await click(`${panel} button:last-child`)
        await evaluateUntil(`document.querySelector('${header} .list-page-count')?.textContent === '1' && document.querySelectorAll('${items}').length === 1`, 'Keyword and reading time did not combine')
        assert.ok(Number(calls('history').at(-1).readSince) > 0)
        await click(`${header} .list-page-header-search > button`)
        await click(batch)
        assert.ok(await evaluate(`document.querySelector('${filter}').disabled`))
        await click(`${header} button[aria-label="全选当前页"]`)
        assert.equal(await evaluate(`document.querySelectorAll('${items}[data-batch-selected=true]').length`), 1)
        await click('.history-page .batch-toolbar-panel .list-page-action--danger')
        await evaluateUntil(`Boolean([...document.querySelectorAll('.el-dialog__title')].find(title => title.textContent === '清除历史'))`, 'History did not offer its own batch action')
        if (theme === 'D') {
          await click('.el-dialog__footer .el-button--danger')
          await evaluateUntil(`document.querySelector('.history-page-empty')?.textContent.includes('暂无符合筛选条件的记录')`, 'Batch clear did not refresh the filtered list')
          assert.deepEqual(calls('history/batch-delete').at(-1).chapterIds, [524])
          assert.equal(calls('history').at(-1).keyword, 'Rare title')
        } else {
          await click('.el-dialog__footer .el-button:not(.el-button--danger)')
          await evaluateUntil(`!document.querySelector('${batch}').disabled`, 'Batch mode stayed locked after cancellation')
          await click(batch)
        }
      }
    })

    await t.test('bookmarks share server-side search and batch deletion in A, B, and D', async () => {
      for (const [theme, mobile] of [['A', true], ['B', false], ['D', true]]) {
        await viewport(mobile ? 390 : 1200, 740)
        await evaluate(`window.showBookmarkRoute('${theme}', ${mobile})`)
        const header = `${mobile ? `.s${theme.toLowerCase()}-mobile-header` : '.bookmark-page'} .list-page-header`
        const filter = `${header} button[aria-controls]`
        const search = `${header} .list-page-search`
        const batch = `${header} .batch-toolbar-trigger button`
        const items = `.bookmark-page .t-bookmark-item--${theme}`
        await evaluateUntil(`Boolean(document.querySelector('${items}'))`, `${theme} bookmarks did not load`)
        assert.equal(await evaluate(`document.querySelector('${header} .list-page-count').textContent`), '26')
        assert.equal(await evaluate(`document.querySelector('.bookmark-page').textContent.includes('Rare bookmark')`), false)

        if (theme === 'A') {
          await delay(180)
          await click('.bookmark-page .media-pager__button[aria-label="下一页"]')
          await eventually(() => calls('bookmark').at(-1)?.page === '2', 'Bookmarks did not paginate before searching')
        }
        await click(filter)
        assert.ok(await evaluate(`document.getElementById(document.querySelector('${filter}').getAttribute('aria-controls')).contains(document.querySelector('${search}'))`))
        assert.equal(await evaluate('document.querySelector(".bookmark-page .list-page-panel--open")'), null)
        await change(`${search} input`, '  Rare bookmark  ')
        await click(`${search} button[type=submit]`)
        await evaluateUntil(`document.querySelector('${items} .t-bookmark-item__title')?.textContent === 'Rare bookmark 25'`, 'Search did not find bookmarks outside the original page')
        assert.deepEqual([calls('bookmark').at(-1).page, calls('bookmark').at(-1).keyword], ['1', 'Rare bookmark'])
        assert.equal(await evaluate(`document.querySelector('${header} .list-page-count').textContent`), '2')
        assert.equal(await evaluate(`document.querySelector('${items} .t-bookmark-item__page').textContent`), 'P25')

        await click(batch)
        assert.ok(await evaluate(`document.querySelector('${filter}').disabled`))
        await click(`${header} button[aria-label="全选当前页"]`)
        assert.equal(await evaluate(`document.querySelectorAll('${items}[data-batch-selected=true]').length`), 2)
        if (theme === 'D') {
          await click(`${items}:first-child`)
          await click('.bookmark-page .batch-toolbar-panel .list-page-action--danger')
          await evaluateUntil(`Boolean([...document.querySelectorAll('.el-dialog__title')].find(title => title.textContent === '删除书签'))`, 'Bookmark deletion dialog did not open')
          await click('.el-dialog__footer .el-button--danger')
          await evaluateUntil(`document.querySelector('${header} .list-page-count')?.textContent === '1'`, 'Batch deletion did not refresh the matching bookmarks')
          assert.deepEqual(calls('bookmark/725/batch').at(-1).bookmarkIds, [725])
          assert.equal(calls('bookmark').at(-1).keyword, 'Rare bookmark')
        } else {
          await click(batch)
          await click(filter)
          await click(`${search} button[aria-label="清空搜索"]`)
          await evaluateUntil(`document.querySelector('${header} .list-page-count')?.textContent === '26'`, 'Clearing the search did not restore all bookmarks')
          assert.equal(calls('bookmark').at(-1).keyword, undefined)
        }
      }
    })

    await t.test('mobile list titles fit vertically under the production line-height reset', async () => {
      await viewport(320, 650)
      const previousLineHeight = await evaluate('document.body.style.lineHeight')
      await evaluate('document.body.style.lineHeight = "1"')
      try {
        const measurements = []
        for (const theme of ['A', 'B', 'D']) {
          await evaluate(`window.showHistoryRoute('${theme}', true)`)
          const header = `.s${theme.toLowerCase()}-mobile-header .list-page-header`
          await evaluateUntil(`document.querySelector('${header} h1')?.textContent === '历史记录'`, `${theme} mobile title did not render`)
          const measured = await evaluate(`(() => {
            const header = document.querySelector('${header}')
            const title = header.querySelector('h1')
            const range = document.createRange()
            range.selectNodeContents(title)
            const text = range.getBoundingClientRect()
            const box = title.getBoundingClientRect()
            return {
              menuHeight: header.querySelector('[aria-label="菜单"]').offsetHeight,
              titleHeight: box.height,
              topClipped: box.top - text.top,
              bottomClipped: text.bottom - box.bottom,
              overflow: getComputedStyle(title).overflow,
            }
          })()`)
          measurements.push({ theme, ...measured })
        }
        assert.ok(measurements.every(({ topClipped, bottomClipped, titleHeight, menuHeight }) =>
          topClipped <= 1 && bottomClipped <= 1 && titleHeight <= menuHeight,
        ), JSON.stringify(measurements))
      } finally {
        await evaluate(`document.body.style.lineHeight = ${JSON.stringify(previousLineHeight)}`)
      }
    })

    await t.test('mobile manga lists keep two rows and lock out the menu and filters during batch selection', async () => {
      const panelLayout = selector => evaluate(`(() => {
        const panel = document.querySelector('.list-page-panel').getBoundingClientRect()
        const content = document.querySelector('${selector}').getBoundingClientRect()
        const nav = document.querySelector('[class$="-mobile-nav-bar"]')
        return { bottom: panel.bottom, spacing: panel.height - content.height, navOpacity: getComputedStyle(nav).opacity }
      })()`)
      for (const theme of ['A', 'B', 'D']) {
        await viewport(360, 640)
        await evaluate(`window.showMangaRoute('${theme}', true)`)
        const header = `.s${theme.toLowerCase()}-mobile-header`
        const filter = `${header} button[aria-controls]`
        const searchHeader = `${header} .list-page-header-search`
        const filterExit = `${searchHeader} > button`
        const menu = `${header} button[aria-label="菜单"]`
        const drawer = `.s${theme.toLowerCase()}-mobile-sidebar-backdrop`
        const batch = `${header} .batch-toolbar-trigger button`
        const filterAppearance = selector => evaluate(`(() => {
          const button = document.querySelector('${selector}')
          const style = getComputedStyle(button)
          return [style.backgroundColor, style.borderColor, style.borderRadius, style.color, style.padding, button.firstElementChild.outerHTML]
        })()`)
        const selection = `${header} .list-page-header-selection`
        const cards = `.manga-list-controls .t-manga-card--${theme}`
        await evaluateUntil(`document.querySelector('${header} h1')?.textContent.trim() === 'A library with a long name'`, `${theme} list did not load`)
        const layout = await evaluate(`(() => {
          const cards = [...document.querySelectorAll('${cards}')]
          const first = cards[0].getBoundingClientRect()
          const last = cards.at(-1).getBoundingClientRect()
          const nav = document.querySelector('[class$="-mobile-nav-bar"]')
          return { count: cards.length, gridTop: first.top, cardWidth: first.width, cardHeight: first.height, lastBottom: last.bottom, navTop: nav.getBoundingClientRect().top }
        })()`)
        assert.equal(layout.count, 6, `${theme} did not render two manga rows: ${JSON.stringify(layout)}`)
        assert.ok(layout.lastBottom <= layout.navTop, 'Both rows should fit above the bottom navigation')
        await viewport(390, 680)
        assert.equal(await evaluate(`document.querySelector('${header} h1').textContent.trim()`), 'A library with a long name')
        assert.equal(await evaluate(`document.querySelectorAll('${header} [class$="-header-user"]').length`), 0)
        assert.equal(await evaluate('document.querySelectorAll(".manga-list-controls .list-page-header").length'), 0)
        const before = calls('manga').length
        await click(filter)
        await evaluateUntil(`new DOMMatrix(getComputedStyle(document.querySelector('${searchHeader}')).transform).m41 === 0`, 'The search field did not slide into the header')
        assert.equal(await evaluate(`document.querySelector('${filterExit}').lastElementChild.innerText`), '退出')
        assert.deepEqual(await filterAppearance(filterExit), await filterAppearance(filter), 'Opening and exiting filters should use the same button style')
        const filterPanel = await panelLayout('.list-page-filter')
        assert.equal(filterPanel.bottom, 680)
        assert.ok(filterPanel.spacing <= 10, `Sorting panel has too much vertical spacing: ${filterPanel.spacing}px`)
        assert.equal(filterPanel.navOpacity, '0')
        const themeClass = `t${theme.toLowerCase()}`
        const search = `${searchHeader} .${themeClass}-search`
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('${search}')).borderRadius`), '999px')
        assert.equal(await evaluate('document.querySelector(".list-page-filter input")'), null)
        assert.equal(await evaluate(`Boolean(document.querySelector('.list-page-filter .${themeClass}-sort-chip'))`), true)
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('${batch}')).borderRadius`), '999px')
        await click(batch)
        await click(menu)
        assert.equal(await evaluate(`document.querySelector('${batch}').getAttribute('aria-pressed')`), 'false')
        assert.equal(await evaluate(`Boolean(document.querySelector('${drawer}'))`), false)
        await click(filterExit)
        assert.equal(await evaluate(`document.querySelector('${filter}').getAttribute('aria-expanded')`), 'false')
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('[class$="-mobile-nav-bar"]')).opacity`), '1')
        await click(batch)
        assert.equal(await evaluate(`document.querySelector('${filter}').getAttribute('aria-expanded')`), 'false')
        await evaluateUntil(`getComputedStyle(document.querySelector('${selection}')).opacity === '1'`, 'Selection controls did not slide into the header')
        await evaluateUntil(`(() => {
          const track = document.querySelector('${header} .list-page-header-track').getBoundingClientRect()
          return ['${filter}', '${menu}'].every(selector => document.querySelector(selector).getBoundingClientRect().right <= track.left + 1)
        })()`, 'The menu and filter buttons did not slide out of the header')
        assert.ok(await evaluate(`document.querySelector('${filter}').disabled && document.querySelector('${menu}').disabled`))
        assert.equal(await evaluate('document.querySelector(".list-page-panel .batch-toolbar-selection")'), null)
        assert.equal(await evaluate('document.querySelectorAll(".batch-toolbar-panel button").length'), 5)
        const markRead = '.batch-toolbar-panel button[aria-label="标记为已阅读"]'
        assert.equal(await evaluate(`document.querySelector('${markRead}').disabled`), true)
        const batchPanel = await panelLayout('.batch-toolbar-panel')
        assert.equal(batchPanel.bottom, 680)
        assert.ok(batchPanel.spacing <= 10, `Batch panel has too much vertical spacing: ${batchPanel.spacing}px`)
        assert.equal(batchPanel.navOpacity, '0')
        await click(`${selection} .batch-toolbar-selection button`)
        assert.equal(await evaluate('document.querySelectorAll("[data-batch-selected=true]").length'), 6)
        assert.equal(await evaluate(`document.querySelector('${markRead}').disabled`), false)
        await click(filter)
        await click(menu)
        assert.equal(await evaluate('document.querySelector(".list-page-filter").offsetHeight'), 0)
        assert.equal(await evaluate(`Boolean(document.querySelector('${drawer}'))`), false)
        assert.ok(await evaluate('document.querySelector(".batch-toolbar-panel").offsetHeight > 0'))
        assert.match(await evaluate(`document.querySelector('${selection} .batch-toolbar-count').textContent`), /6/)
        await delay(180)
        assert.equal(calls('manga').length, before, 'Opening the panels should keep the loaded page')
        const next = '.manga-list-controls .media-pager__button[aria-label="下一页"]'
        assert.equal(await evaluate(`(() => {
          const button = document.querySelector('${next}')
          const main = button.closest('main')
          main.scrollTop = main.scrollHeight
          const { x, y, width, height } = button.getBoundingClientRect()
          return button === document.elementFromPoint(x + width / 2, y + height / 2)
        })()`), true, 'The pager should be reachable with batch mode open')
        await click(next)
        await evaluateUntil(`document.querySelector('${cards} .t-manga-card__name')?.textContent === 'Volume 7'`, 'Second page did not render')
        assert.match(await evaluate(`document.querySelector('${selection} .batch-toolbar-count').textContent`), /6/)

        await click(batch)
        await evaluateUntil(`!document.querySelector('${filter}').disabled && !document.querySelector('${menu}').disabled`, 'Header actions did not return after leaving batch mode')
        assert.equal(await evaluate(`getComputedStyle(document.querySelector('[class$="-mobile-nav-bar"]')).opacity`), '1')
        await click(menu)
        await evaluateUntil(`Boolean(document.querySelector('${drawer}'))`, 'The menu could not open after leaving batch mode')
        await click(drawer)
        await click(filter)
        await change(`${search} input`, 'Volume 1')
        await evaluate(`document.querySelector('${search} input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))`)
        await evaluateUntil(`document.querySelectorAll('${cards}').length === 1`, 'Search did not render its result')
        assert.deepEqual([calls('manga').at(-1).page, calls('manga').at(-1).keyWord], ['1', 'Volume 1'])
        assert.equal(await evaluate(`document.querySelector('${filter}').getAttribute('aria-expanded')`), 'false')
        assert.equal(await evaluate(`document.querySelector('${batch}').getAttribute('aria-pressed')`), 'false')
      }
    })

    await t.test('the selection actions and exit button fit in the 320px mobile header', async () => {
      await viewport(320, 650)
      await evaluate("window.showMangaRoute('A', true)")
      const toggle = '.sa-mobile-header .batch-toolbar-trigger button'
      const selection = '.sa-mobile-header .list-page-header-selection'
      await evaluateUntil(`Boolean(document.querySelector('${toggle}'))`, 'Batch toggle did not load')
      assert.ok(await evaluate(`(() => {
        const button = document.querySelector('.sa-mobile-header .manga-list-layout-toggle')
        const { left, right, width } = button.getBoundingClientRect()
        return left >= 0 && right <= innerWidth && width >= 32
      })()`), 'The layout button should fit in the 320px mobile header')
      await click('.sa-mobile-header button[aria-controls]')
      await change('.sa-mobile-header .ta-search-input', 'Volume')
      const exitFilter = '.sa-mobile-header .list-page-header-search > button'
      await evaluateUntil(`document.querySelector('${exitFilter}').getBoundingClientRect().right <= innerWidth`, 'The filter exit should slide into the 320px header')
      const searchWidth = await evaluate('document.querySelector(".sa-mobile-header .ta-search-input").getBoundingClientRect().width')
      assert.ok(searchWidth >= 100, `The search field should fit on a 320px screen. Measured ${searchWidth}px`)
      await click(exitFilter)
      await click(toggle)
      await evaluateUntil(`getComputedStyle(document.querySelector('${selection}')).opacity === '1'`, 'Selection controls did not slide into view')
      assert.equal(await evaluate('document.querySelector(".sa-mobile-header .manga-list-layout-toggle").disabled'), true)
      const layout = await evaluate(`(() => {
        const actions = document.querySelector('${selection}')
        const exit = document.querySelector('${toggle}')
        const actionTops = [...document.querySelectorAll('.batch-toolbar-panel button')].map(button => button.getBoundingClientRect().top)
        return { available: actions.clientWidth, required: actions.scrollWidth, exitRight: exit.getBoundingClientRect().right, viewportWidth: innerWidth, actionRows: new Set(actionTops).size }
      })()`)
      assert.ok(layout.required <= layout.available && layout.exitRight <= layout.viewportWidth, `All selection actions and the exit button should be visible: ${JSON.stringify(layout)}`)
      assert.equal(layout.actionRows, 1, 'Batch commands should fit on one bottom row')
      await click(`${selection} .batch-toolbar-marquee`)
      assert.equal(await evaluate('document.body.classList.contains("batch-marquee-active")'), true)
      assert.equal(await evaluate(`document.querySelector('${toggle}').getAttribute('aria-label')`), '退出')
      await click(toggle)
      await evaluateUntil(`getComputedStyle(document.querySelector('${selection}')).opacity === '0'`, 'Selection controls did not slide out')
      assert.equal(await evaluate('document.body.classList.contains("batch-marquee-active")'), false)
      assert.equal(await evaluate(`document.querySelector('${toggle}').getAttribute('aria-label')`), '多选')
    })

    await t.test('desktop manga controls and non-admin mobile filtering remain available', async () => {
      await viewport(1100, 750)
      await evaluate("window.showMangaRoute('A', false)")
      await evaluateUntil('Boolean(document.querySelector(".manga-list-controls .list-page-header .batch-toolbar-trigger"))', 'Desktop toolbar is missing')
      await click('.list-page-header [aria-expanded]')
      await click('.list-page-filter .ta-sort-chip:nth-child(2)')
      await eventually(() => calls('manga').at(-1).order === 'createTimeDesc', 'Sorting did not reload the list')

      await viewport(320, 650)
      await evaluate("window.showMangaRoute('D', true, false)")
      await evaluateUntil('Boolean(document.querySelector(".sd-mobile-header .list-page-header h1"))', 'Mobile toolbar is missing')
      assert.equal(await evaluate('document.querySelectorAll(".sd-mobile-header .batch-toolbar-trigger").length'), 0)
      await click('.sd-mobile-header button[aria-controls]')
      assert.equal(await evaluate('document.querySelector(".list-page-panel").getBoundingClientRect().width'), 320)
    })
    await t.test('manga pagination uses measured rows and explains the three-row threshold', async () => {
      await evaluate(`(() => {
        const originalInfo = console.info
        window.mangaCapacityLogs = []
        console.info = (label, details) => {
          originalInfo.call(console, label, details)
          if (String(label).startsWith('[漫画列表容量]')) window.mangaCapacityLogs.push(details)
        }
        window.restoreMangaConsole = () => { console.info = originalInfo }
      })()`)
      try {
        await viewport(390, 680)
        await evaluate("window.showMangaRoute('A', true, true, 2)")
        const logs = 'window.mangaCapacityLogs.filter(item => item["媒体库 ID"] === 2)'
        await evaluateUntil(`${logs}.some(item => item['可容纳行数'] === 2 && item['实测最大行高(px)'] > 0)`, 'Two measured rows were not logged')
        const twoRows = await evaluate(`${logs}.at(-1)`)
        assert.ok(twoRows['距离三行还差(px)'] > 0)

        await viewport(390, 815)
        await evaluateUntil(`document.querySelectorAll('.ta-manga-list .t-manga-card').length === 9 && ${logs}.at(-1)?.['请求每页条数'] === 9`, 'The taller viewport did not load three measured rows')
        const threeRows = await evaluate(`${logs}.at(-1)`)
        assert.equal(threeRows['一行列数'], 3)
        assert.equal(threeRows['可容纳行数'], 3)
        assert.equal(threeRows['行高来源'], '已渲染卡片')
        assert.equal(threeRows['距离三行还差(px)'], 0)
        assert.ok(Math.abs(threeRows['预估行高(px)'] - threeRows['实测最大行高(px)']) < 1)
        assert.equal(calls('manga').findLast(call => call.mediaId === '2').pageSize, '9')
        t.diagnostic(`390×815: ${threeRows['可用于卡片的高度(px)']}px available, ${threeRows['三行需要(px)']}px needed for three measured rows`)
      } finally {
        await evaluate('window.restoreMangaConsole()')
      }
    })
    async function reloadFixture() {
      await evaluate('window.showTagRoute = undefined')
      await send('Page.reload')
      await eventually(() => evaluate('typeof window.showTagRoute === "function" && Boolean(document.querySelector(".test-library .t-manga-card"))').catch(() => false), 'Fixture did not reload')
    }

    await t.test('cold refresh restores three measured rows in the paginated layout', async () => {
      await viewport(390, 815)
      await evaluate('localStorage.setItem("smanga.manga-list-layout", "masonry")')
      await reloadFixture()
      await evaluate("window.showMangaRoute('A', true, true, 2)")
      await evaluateUntil('document.querySelectorAll(".ta-grid .t-manga-card").length === 9', 'Cold refresh did not load nine cards')
      assert.equal(calls('manga').findLast(call => call.mediaId === '2').pageSize, '9')
      assert.ok(await evaluate('Boolean(document.querySelector(".ta-manga-list .media-pager"))'))
      assert.equal(await evaluate(`new Set([...document.querySelectorAll('.ta-grid .t-manga-card')].map(card => Math.round(card.getBoundingClientRect().top))).size`), 3)
    })

    await t.test('mobile manga titles default to the line limit that keeps page capacity and can show the full title', async () => {
      const cards = '.manga-list-controls .t-manga-card'
      const firstTitle = `${cards}__name`
      const picker = '#mobile-manga-title-lines'
      const showManga = (theme = 'A', mobile = true) => evaluate(`window.showMangaRoute('${theme}', ${mobile}, true, 78)`)
      const clamp = () => evaluate(`getComputedStyle(document.querySelector('${firstTitle}')).webkitLineClamp`)
      const setLines = async lines => {
        await evaluate('window.showUserSettings()')
        await evaluateUntil(`Boolean(document.querySelector('${picker}'))`, 'The title line setting did not render')
        const before = calls('user-config').length
        await change(picker, String(lines), 'change')
        await eventually(() => calls('user-config').length > before && calls('user-config').at(-1).mobileMangaTitleLines === lines, 'The title line setting was not saved for the user')
      }

      await evaluate('window.showUserSettings()')
      await evaluateUntil(`Boolean(document.querySelector('${picker}'))`, 'The title line setting did not render')
      assert.equal(await evaluate(`document.querySelector('${picker}').value`), 'auto')
      assert.deepEqual(await evaluate(`Array.from(document.querySelector('${picker}').options, option => option.text.trim())`),
        ['自动', '1 行', '2 行', '3 行', '4 行', '全部'])

      await viewport(390, 815)
      for (const theme of ['A', 'B', 'D']) {
        await showManga(theme)
        await evaluateUntil(`document.querySelectorAll('${cards}').length === 9 && Boolean(document.querySelector('.manga-list-controls .media-pager'))`, `${theme} should choose one line and fit three rows`)
        assert.deepEqual(await evaluate(`(() => {
          const title = document.querySelector('${firstTitle}')
          const style = getComputedStyle(title)
          return [style.webkitLineClamp, style.textOverflow, title.scrollHeight > title.clientHeight]
        })()`), ['1', 'ellipsis', true])
      }

      await viewport(390, 890)
      await eventually(async () => (await clamp()) === '2', 'The taller viewport should allow two lines')
      await evaluateUntil(`document.querySelectorAll('${cards}').length === 9 && Boolean(document.querySelector('.manga-list-controls .media-pager'))`, 'Two lines should still fit three rows')
      await viewport(390, 815)
      await eventually(async () => (await clamp()) === '1', 'Returning to the shorter viewport should restore one line')

      const layoutToggle = '.sd-mobile-header .manga-list-layout-toggle'
      await click(layoutToggle)
      await evaluateUntil('Boolean(document.querySelector(".manga-infinite-list .t-manga-card__name"))', 'The infinite manga list did not load')
      await viewport(390, 890)
      await eventually(async () => (await clamp()) === '2', 'The infinite list should also fit two lines in the taller viewport')
      await click(layoutToggle)

      await viewport(390, 815)
      await setLines(1)
      await showManga()
      await evaluateUntil(`document.querySelectorAll('${cards}').length === 9`, 'One explicit line should leave room for nine cards')
      assert.equal(await clamp(), '1')

      await setLines(3)
      await showManga()
      await evaluateUntil(`document.querySelectorAll('${cards}').length === 6 && Boolean(document.querySelector('.manga-list-controls .media-pager'))`, 'The longer mobile title should be reflected in pagination')
      assert.equal(await clamp(), '3')

      await setLines('all')
      await showManga()
      await evaluateUntil(`(() => {
        const title = document.querySelector('${firstTitle}')
        return title && title.clientHeight > 4 * parseFloat(getComputedStyle(title).lineHeight)
          && Boolean(document.querySelector('.manga-list-controls .media-pager'))
      })()`, 'The full title should be taller than the fixed line limits')
      assert.deepEqual(await evaluate(`(() => {
        const title = document.querySelector('${firstTitle}')
        const style = getComputedStyle(title)
        return [style.webkitLineClamp, style.maxHeight, style.textOverflow, title.scrollHeight === title.clientHeight]
      })()`), ['none', 'none', 'clip', true])

      await viewport(1280, 800)
      await showManga('A', false)
      await evaluateUntil(`Boolean(document.querySelector('.sa-main ${firstTitle}'))`, 'Desktop manga names did not render')
      assert.equal(await clamp(), '2')

      await setLines('auto')
    })

    await t.test('automatically sized manga pages fit with their pager', async () => {
      const measurements = []
      for (const [index, [theme, width, height, mediaId]] of [
        ['A', 390, 815], ['B', 390, 815], ['D', 390, 815],
        ['A', 1440, 830], ['B', 1280, 760], ['D', 1440, 830, 55],
        ['A', 390, 815, 55],
      ].entries()) {
        await viewport(width, height)
        await evaluate(`window.showMangaRoute('${theme}', ${width < 768}, true, ${mediaId ?? 50 + index})`)
        await evaluateUntil('Boolean(document.querySelector(".manga-list-controls .media-pager")) && document.querySelectorAll(".manga-list-controls .t-manga-card").length > 0', 'The manga page did not load')
        await delay(250)
        const geometry = await evaluate(`(() => {
          const pager = document.querySelector('.manga-list-controls .media-pager')
          const grid = pager.closest('.manga-list-controls').querySelector('.t-manga-card').parentElement
          let port = pager.parentElement
          while (!['auto', 'scroll'].includes(getComputedStyle(port).overflowY)) port = port.parentElement
          const nav = document.querySelector('[class$="-mobile-nav-bar"]')
          return {
            overflowY: port.scrollHeight - port.clientHeight,
            overflowX: port.scrollWidth - port.clientWidth,
            bottomPadding: getComputedStyle(port).paddingBottom,
            pagerHeight: pager.offsetHeight,
            pagerMargin: getComputedStyle(pager).marginTop,
            navHeight: nav?.offsetHeight || 0,
            gridHeight: grid.offsetHeight,
            cards: grid.children.length,
          }
        })()`)
        measurements.push({ theme, width, height, ...geometry })
      }
      assert.ok(measurements.every(({ overflowY, overflowX }) => overflowY <= 0 && overflowX <= 0), JSON.stringify(measurements))
      assert.ok(measurements.filter(({ width }) => width === 390).every(({ cards }) => cards === 9), JSON.stringify(measurements))
    })

    await t.test('a manually selected manga page size is retained across layouts', async () => {
      const showManga = (theme, mobile) => evaluate(`window.showMangaRoute('${theme}', ${mobile}, true, 57)`)
      const sizePicker = '.manga-list-controls .el-pagination__sizes .el-select'
      const cards = '.manga-list-controls .t-manga-card'
      await viewport(1440, 830)
      await showManga('A', false)
      await evaluateUntil(`Boolean(document.querySelector('${sizePicker}'))`, 'Desktop page-size picker did not load')
      const size = Number(calls('manga').findLast(call => call.mediaId === '57').pageSize) * 2
      await click(`${sizePicker} .el-select__wrapper`)
      const dropdown = await evaluate(`document.querySelector('${sizePicker} input').getAttribute('aria-controls')`)
      await evaluateUntil(`Boolean(document.querySelector('#${dropdown} .el-select-dropdown__item:nth-child(2)'))`, 'Page-size choices did not load')
      await click(`#${dropdown} .el-select-dropdown__item:nth-child(2)`)
      await evaluateUntil(`document.querySelectorAll('${cards}').length === ${size}`, 'Manual page size was not applied')

      await viewport(390, 815)
      await showManga('D', true)
      await evaluateUntil(`document.querySelectorAll('.sd-mobile-main ${cards}').length === ${size}`, 'Manual page size was lost when switching layouts')
      assert.equal(Number(calls('manga').findLast(call => call.mediaId === '57').pageSize), size)
    })

    await t.test('the responsive header switches between pagination and one batch per scroll to the bottom', async () => {
      const desktopToggle = '.sa-topbar .manga-list-layout-toggle'
      const mobileToggle = '.list-page-header .manga-list-layout-toggle'
      const cards = '.manga-infinite-list .t-manga-card'
      const showManga = (theme, mobile) => evaluate(`window.showMangaRoute('${theme}', ${mobile}, true, ${feedLibraryId})`)
      const mangaCalls = () => calls('manga').filter(call => Number(call.mediaId) === feedLibraryId)
      const feedCount = () => evaluate(`document.querySelectorAll('${cards}').length`)
      const scrollToBottom = () => evaluate(`(() => {
        const main = document.querySelector('.manga-infinite-list').closest('main')
        main.scrollTop = main.scrollHeight
      })()`)
      await viewport(900, 780)
      for (const theme of ['B', 'D']) {
        await showManga(theme, false)
        const button = `.s${theme.toLowerCase()}-topbar .manga-list-layout-toggle`
        await evaluateUntil(`document.querySelector('${button}')?.innerText.trim() === '瀑布流'`, `Theme ${theme} did not show the layout button in the desktop top bar`)
        assert.ok(await evaluate(`Boolean(document.querySelector('${button} svg'))`))
        assert.ok(await evaluate(`document.querySelector('${button}').getBoundingClientRect().right <= innerWidth`))
      }
      await viewport(1440, 900)
      await showManga('A', false)
      await evaluateUntil('document.querySelectorAll(".ta-grid .t-manga-card").length >= 4', 'Grid cards did not load')
      assert.equal(await evaluate(`document.querySelector('${desktopToggle}').innerText.trim()`), '瀑布流')
      assert.ok(await evaluate(`Boolean(document.querySelector('${desktopToggle} svg'))`))
      assert.equal(await evaluate('document.querySelector(".list-page-filter .manga-list-layout-toggle, .manga-list-layout-options")'), null)
      await click(desktopToggle)
      await evaluateUntil(`document.querySelectorAll('${cards}').length >= 3`, 'Desktop feed did not load')
      assert.equal(await evaluate(`document.querySelector('${desktopToggle}').innerText.trim()`), '分页')
      assert.equal(await evaluate('document.querySelector(".manga-list-controls .media-pager")'), null)

      await viewport(390, 815)
      await reloadFixture()
      const firstRequest = mangaCalls().length
      await showManga('A', true)
      await eventually(async () => (await feedCount()) > 0, 'The first screen did not load after refresh')
      const pageSize = await feedCount()
      assert.equal(pageSize, 9)
      await delay(180)
      assert.deepEqual(mangaCalls().slice(firstRequest).map(call => call.page), ['1'])

      feedFixture.failedPage = 2
      try {
        await scrollToBottom()
        await evaluateUntil('Boolean(document.querySelector(".manga-infinite-list__status button"))', 'A failed batch did not offer retry')
        assert.equal(await feedCount(), pageSize)
        assert.deepEqual(mangaCalls().slice(firstRequest).map(call => call.page), ['1', '2'])
      } finally {
        feedFixture.failedPage = 0
      }
      await click('.manga-infinite-list__status button')
      await eventually(async () => (await feedCount()) === pageSize * 2, 'Retry did not append the second screen')
      assert.equal(await evaluate(`document.querySelector('${cards} .t-manga-card__name').textContent`), 'Volume 1')
      assert.deepEqual(mangaCalls().slice(firstRequest).map(call => call.page), ['1', '2', '2'])
      await scrollToBottom()
      await eventually(async () => (await feedCount()) === feedMangaCount, 'Scrolling did not append the last batch')
      await scrollToBottom()
      await delay(180)
      assert.deepEqual(mangaCalls().slice(firstRequest).map(call => call.page), ['1', '2', '2', '3'])
      assert.ok(mangaCalls().slice(firstRequest).every(call => Number(call.pageSize) === pageSize))
      assert.equal(await evaluate('document.querySelector(".manga-list-controls .media-pager")'), null)

      for (const theme of ['B', 'D']) {
        await showManga(theme, true)
        await evaluateUntil(`Boolean(document.querySelector('${cards}.t-manga-card--${theme}'))`, `Feed was not restored in theme ${theme}`)
        const button = `.s${theme.toLowerCase()}-mobile-header ${mobileToggle}`
        assert.equal(await evaluate(`document.querySelector('${button}').innerText.trim()`), '')
        assert.equal(await evaluate(`document.querySelector('${button}').getAttribute('aria-label')`), '切换到分页')
        assert.ok(await evaluate(`Boolean(document.querySelector('${button} svg'))`))
      }
      await click(mobileToggle)
      await evaluateUntil('Boolean(document.querySelector(".manga-list-controls .media-pager"))', 'Mobile header button did not restore the pager')
      await click(mobileToggle)
      await evaluateUntil(`Boolean(document.querySelector('${cards}'))`, 'Mobile header button did not switch back to the feed')

    })

    await t.test('manga and collection batch controls send selected resource IDs and refresh the list', async () => {
      const requestsBefore = calls('history/batch-read').length
      const mark = page => `${page} .batch-toolbar-panel button[aria-label="标记为已阅读"]`
      await viewport(1280, 780)
      await evaluate("window.showMangaRoute('A', false, true, 77)")
      const manga = id => `.ta-grid .t-manga-card[data-batch-id="${id}"]`
      await evaluateUntil('Boolean(document.querySelector(".ta-grid .t-manga-card__unread"))', 'Unread manga did not load')
      await click('.manga-list-controls .batch-toolbar-trigger button')
      await click(manga(1))
      await click(manga(2))
      await click(mark('.manga-list-controls'))
      await evaluateUntil(`Boolean(document.querySelector('${manga(1)}')) && !document.querySelector('${manga(1)} .t-manga-card__unread')`, 'Manga read counts did not refresh')
      assert.ok(await evaluate(`Boolean(document.querySelector('${manga(3)} .t-manga-card__unread'))`))

      await viewport(390, 780)
      await evaluate("window.showCollectRoute('B', true)")
      const header = '.sb-mobile-header .list-page-header'
      const toggle = `${header} .batch-toolbar-trigger button`
      await evaluateUntil('Boolean(document.querySelector(".collect-grid .collect-card"))', 'Saved manga did not load')
      await click(toggle)
      await click('.collect-card[data-batch-id="101"]')
      await click('.collect-card[data-batch-id="102"]')
      await click(mark('.collect-page'))
      await evaluateUntil(`document.querySelector('${mark('.collect-page')}')?.disabled && !document.querySelector('.collect-card[data-batch-selected="true"]')`, 'Saved manga selection did not update')
      await click(`${header} .collect-tabs button:last-child`)
      await evaluateUntil('Boolean(document.querySelector(".collect-chapters .t-chapter-item"))', 'Saved chapters did not load')
      await click(toggle)
      await click('.collect-chapters [data-batch-id="201"]')
      await click('.collect-chapters [data-batch-id="202"]')
      await click(mark('.collect-page'))
      await evaluateUntil('document.querySelectorAll(".collect-chapters .t-chapter-item__read").length === 2', 'Saved chapters did not show the read state')
      assert.deepEqual(calls('history/batch-read').slice(requestsBefore).map(({ target, ids }) => [target, ids]), [
        ['manga', [1, 2]], ['manga', [1, 2]], ['chapter', [1, 2]],
      ])
    })

    await t.test('tag match mode survives refresh and resets pagination across mobile and desktop themes', async () => {
      await evaluate('window.signOut()')
      for (const theme of ['A', 'B', 'D']) {
        for (const [width, height] of [[390, 680], [1135, 900]]) {
          const mobile = width < 768
          await viewport(width, height)
          await reloadFixture()
          await showTags(theme, mobile)
          await evaluateUntil('document.querySelectorAll(".tm-tag-chip").length === 205', theme + ' tags did not render')
          assert.equal(await tagModeLabel(), '并集')
          assert.equal(await evaluate('Boolean(document.querySelector(".tm-tag-list-page .tm-tag-list-match"))'), !mobile)

          const before = tagCalls().length
          await click(tagModeSwitch)
          assert.equal(await tagModeLabel(), '交集')
          assert.equal(await storedTagMode(), 'intersection')
          await reloadFixture()
          await showTags(theme, mobile)
          await evaluateUntil('document.querySelectorAll(".tm-tag-chip").length === 205', theme + ' tags did not reload')
          assert.equal(await tagModeLabel(), '交集')
          assert.equal(tagCalls().length, before)

          await click('.tm-tag-chip:nth-child(1)')
          await click('.tm-tag-chip:nth-child(2)')
          await firstTagManga(modernManga, 'Result 10')
          assert.deepEqual([tagCalls().at(-1).match, tagCalls().at(-1).tagIds], ['intersection', '1,2'])
          const pageSize = await nextTagPageSize()
          await firstTagManga(modernManga, 'Result ' + (10 + pageSize))
          await click(tagModeSwitch)
          await firstTagManga(modernManga, 'Result 1')
          assert.deepEqual([tagCalls().at(-1).match, tagCalls().at(-1).page], ['union', '1'])
          assert.equal(await storedTagMode(), 'union')

          await evaluate('window.signOut()')
          assert.equal(await storedTagMode(), null)
        }
      }
    })

    await t.test('saving the default tag mode rolls back on failure and serializes subsequent settings saves', async () => {
      await viewport(390, 680)
      await reloadFixture()
      await showTags('A')
      await evaluateUntil('document.querySelectorAll(".tm-tag-chip").length === 205', 'Tags did not render')
      await click(tagModeSwitch)
      await click(tagModeSwitch)
      assert.equal(await storedTagMode(), 'union')
      await click('.tm-tag-chip:nth-child(1)')
      await click('.tm-tag-chip:nth-child(2)')
      await firstTagManga(modernManga, 'Result 1')
      const pageSize = await nextTagPageSize()
      await firstTagManga(modernManga, 'Result ' + (1 + pageSize))

      await evaluate('window.showUserSettings()')
      const picker = '#tag-filter-match-mode'
      await evaluateUntil(`document.querySelector('${picker}')?.value === "union"`, 'Default selector was not initialized')
      assert.equal(await evaluate(`document.querySelector('${picker}').labels[0].textContent`), '标签筛选默认模式')
      tagFixture.settingsFailed = true
      try {
        await change(picker, 'intersection', 'change')
        await evaluateUntil(
          `Boolean(document.querySelector('.setting-save-hint--error')) && document.querySelector('${picker}').value === 'union'`,
          'A failed save did not restore the previous default',
        )
        assert.equal(await storedTagMode(), 'union')
      } finally {
        tagFixture.settingsFailed = false
      }

      const savesBefore = calls('user-config').length
      const { promise, resolve: releaseSave } = Promise.withResolvers()
      tagFixture.pendingSettingsSave = promise
      try {
        await change(picker, 'intersection', 'change')
        await eventually(() => calls('user-config').length === savesBefore + 1, 'The new default was not sent')
        assert.equal(await storedTagMode(), 'union')
        await change('#mobile-manga-title-lines', '2', 'change')
        await click('.setting-btn-save')
        assert.equal(calls('user-config').length, savesBefore + 1)
      } finally {
        releaseSave()
        tagFixture.pendingSettingsSave = null
      }

      await evaluateUntil('document.querySelector(".setting-save-hint--success")?.textContent.trim() === "全部设置已保存"', 'Queued settings saves did not complete')
      assert.deepEqual(calls('user-config').slice(savesBefore).map(call => call.tagFilterMatchMode), [
        'intersection', 'intersection', 'intersection',
      ])
      assert.equal(await storedTagMode(), null)
      await backToTags()
      await firstTagManga(modernManga, 'Result 10')
      assert.equal(await tagModeLabel(), '交集')
      assert.deepEqual([tagCalls().at(-1).match, tagCalls().at(-1).page], ['intersection', '1'])

      await evaluate('sessionStorage.setItem("smanga.tag.match-mode", "invalid")')
      await reloadFixture()
      await showTags('A')
      await evaluateUntil('document.querySelectorAll(".tm-tag-chip").length === 205', 'Tags did not reload after saving the default')
      assert.equal(await tagModeLabel(), '交集')
      tagFixture.defaultMode = undefined
      await evaluate('window.signOut()')
    })
  } catch (error) {
    t.diagnostic(String(error.stack || error))
    throw error
  } finally {
    debuggerSession?.close()
    if (browser?.pid && browser.exitCode === null) {
      const done = once(browser, 'close')
      browser.kill()
      await done
    }
    if (server.listening) await new Promise(resolve => server.close(resolve))
    await rm(temp, { recursive: true, force: true, maxRetries: 5 })
  }
})
