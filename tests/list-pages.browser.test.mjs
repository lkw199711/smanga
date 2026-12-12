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

function fixtureServer(outDir, requests, tagFixture) {
  return createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost')
    const endpoint = url.pathname.replace(/^\/api\//, '')
    if (url.pathname.startsWith('/api/')) {
      const params = Object.fromEntries(url.searchParams)
      requests.push({ endpoint, ...params })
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
      if (endpoint === 'tag') {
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
      } else if (endpoint === 'collect-manga') {
        count = 28
        list = slice(count, id => ({
          ...fixtureManga, collectId: id, mangaId: id,
          mangaName: id === 1 ? fixtureManga.mangaName : ('Long manga title '.repeat(10) + id),
          collectTime: '2025-03-01',
        }))
      } else if (endpoint === 'collect-chapter') {
        count = 18
        list = slice(count, id => ({
          ...fixtureChapter, collectId: id, chapterId: id, collectType: 'chapter',
          mangaName: fixtureManga.mangaName,
          chapterName: id === 1 ? fixtureChapter.chapterName : ('Long chapter title '.repeat(10) + id),
          collectTime: '2025-03-01',
        }))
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

test('tag and collection pages in Chrome', { timeout: 120_000 }, async t => {
  const executable = chromePath()
  assert.ok(executable, 'Set CHROME_PATH to Chrome, Chromium, or Edge')
  const temp = await mkdtemp(join(tmpdir(), 'smanga-browser-'))
  const outDir = join(temp, 'site')
  const profile = join(temp, 'browser')
  const requests = []
  const tagFixture = { deleted: new Set(), failed: false, delay: 0, limit: tagManga.length }
  const server = fixtureServer(outDir, requests, tagFixture)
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
    const legacyManga = '.manga-list-box .manga-name'
    const nextTagPage = '.media-pager__button[aria-label="下一页"], .media-pager .btn-next'
    const currentTagPage = () => evaluate('(document.querySelector(".media-pager__status")?.textContent.trim().split("/")[0].trim() || document.querySelector(".el-pager .is-active")?.textContent.trim())')
    const showTags = (theme, mobile = true) => evaluate(`window.showTagRoute('${theme}', ${mobile})`)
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
      for (const [name, width, height] of [['a', 390, 680], ['b', 1135, 920], ['d', 1200, 870]]) {
        await viewport(width, height)
        const mangaStart = calls('collect-manga').length
        const chapterStart = calls('collect-chapter').length
        await show(name)
        await evaluateUntil('Boolean(document.querySelector(".touch-dom .t-cover[style*=blob]"))', 'Manga collection covers did not render')
        await delay(400)
        assert.equal(calls('collect-manga').length - mangaStart, 1, name + ' manga requests')
        assert.equal(calls('image/cover/manga/1').length, 1, name + ' manga cover cache')
        await click('.t-tab:nth-child(2)')
        await evaluateUntil('Boolean(document.querySelector(".t-chapter-item .t-cover[style*=blob]"))', 'Chapter collection covers did not render')
        await delay(400)
        assert.equal(calls('collect-chapter').length - chapterStart, 1, name + ' chapter requests')
        assert.equal(calls('image/cover/chapter/1').length, 1, name + ' chapter cover cache')
      }
    })

    await t.test('legacy collections recover their own page and reload on chapter sort', async () => {
      await evaluate('window.configureLegacy()')
      let start = calls('collect-manga').length
      await show('legacy')
      await evaluateUntil('Boolean(document.querySelector(".manga-list .media-pager"))', 'Legacy manga collection did not render')
      assert.deepEqual(calls('collect-manga').slice(start).map(call => call.page), ['1'])
      await show('library')
      await evaluate('window.setLegacyRestore(99)')
      start = calls('collect-manga').length
      await show('legacy')
      await evaluateUntil('Boolean(document.querySelector(".manga-list .media-pager"))', 'Legacy restored page did not render')
      assert.deepEqual(calls('collect-manga').slice(start).map(call => call.page), ['99', '3'])
      await click('.tabs-item:nth-child(2)')
      await evaluateUntil('Boolean(document.querySelector(".chapter-list .media-pager"))', 'Legacy chapter collection did not render')
      const chapterStart = calls('collect-chapter').length
      await evaluate('window.reverseChapterOrder()')
      await eventually(() => calls('collect-chapter').length > chapterStart, 'Legacy chapter sort did not reload')
      assert.equal(calls('collect-chapter').at(-1).order, 'nameDesc')
    })

    await t.test('legacy tags restore selected tags and page, clamp a shortened list, and reset on change', async () => {
      await viewport(390, 680)
      await showTags('Legacy')
      await evaluateUntil('document.querySelectorAll(".el-check-tag").length === 205', 'Legacy tags did not render')
      await click('.el-check-tag')
      await evaluateUntil('Boolean(document.querySelector(".media-pager__button"))', 'Legacy tag pager did not render')
      await click('.el-check-tag:nth-child(2)')
      await firstTagManga(legacyManga, 'Result 1')
      const pageSize = await nextTagPageSize()
      const secondPageFirst = 1 + pageSize
      await firstTagManga(legacyManga, 'Result ' + secondPageFirst)
      await openTagResult(legacyManga, secondPageFirst)
      let start = tagCalls().length
      await backToTags()
      await firstTagManga(legacyManga, 'Result ' + secondPageFirst)
      assert.deepEqual(tagCalls().slice(start).map(call => [call.tagIds, call.page, call.pageSize]), [['1,2', '2', String(pageSize)]])
      assert.equal(await evaluate('document.querySelectorAll(".el-check-tag:nth-child(-n+2).is-checked").length'), 2)
      assert.equal(await currentTagPage(), '2')

      await click('.el-check-tag:nth-child(2)')
      await firstTagManga(legacyManga, 'Result 1')
      assert.deepEqual([tagCalls().at(-1).tagIds, tagCalls().at(-1).page], ['1', '1'])
      await click('.el-check-tag:nth-child(2)')
      await firstTagManga(legacyManga, 'Result 1')
      await click(nextTagPage)
      await firstTagManga(legacyManga, 'Result ' + secondPageFirst)
      await openTagResult(legacyManga, secondPageFirst)
      tagFixture.deleted.add(2)
      tagFixture.limit = 1
      try {
        start = tagCalls().length
        await backToTags()
        await firstTagManga(legacyManga, 'Result 1')
        assert.deepEqual(tagCalls().slice(start).map(call => [call.tagIds, call.page, call.pageSize]), [
          ['1', '2', String(pageSize)], ['1', '1', String(pageSize)],
        ])
        assert.equal(await evaluate('document.querySelectorAll(".el-check-tag.is-checked").length'), 1)
        assert.equal(await currentTagPage(), '1')
      } finally {
        tagFixture.deleted.clear()
        tagFixture.limit = tagManga.length
      }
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
