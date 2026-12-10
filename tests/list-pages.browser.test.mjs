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

function fixtureServer(outDir, requests, tagFixture, searchFixture) {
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
        })).filter(tag => !tagFixture.deleted.has(tag.tagId))
        count = list.length
      } else if (endpoint === 'tags-manga') {
        const tags = (params.tagIds || '').split(',')
        const matching = tagManga.filter(manga => tags.every(tag =>
          !tagFixture.deleted.has(Number(tag)) && manga.tags.includes(tag),
        ))
        if (params.order === 'idDesc') matching.reverse()
        const available = matching.slice(0, tagFixture.limit)
        count = available.length
        list = available.slice(offset, offset + size).map(({ tags, ...manga }) => manga)
      } else if (endpoint === 'search-mangas' || endpoint === 'search-chapters') {
        const { searchText, order } = params
        const chapter = endpoint === 'search-chapters'
        await delay(searchFixture.delays.get(searchText) || 0)
        count = searchFixture.limits.get(searchText) ?? 180
        list = slice(count, number => {
          const id = order === 'idDesc' ? count + 1 - number : number
          return {
            mangaId: 3000 + id, mangaName: `${searchText} manga ${id}`, mediaId: 1,
            ...(chapter ? { chapterId: 4000 + id, chapterName: `${searchText} chapter ${id}`, browseType: 'flow' } : {}),
          }
        })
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
  const searchFixture = { limits: new Map(), delays: new Map() }
  const server = fixtureServer(outDir, requests, tagFixture, searchFixture)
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
    const nextTagPage = '.media-pager__adjacent:nth-child(3), .media-pager .btn-next'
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
    const searchManga = '.touch-dom .t-manga-card__name'
    const searchChapter = '.touch-dom .t-chapter-item__title'
    const searchBar = ':is(.ta-search-bar, .tb-search-bar, .td-search-bar)'
    const searchCalls = () => requests.filter(({ endpoint }) => endpoint === 'search-mangas' || endpoint === 'search-chapters')
    const showSearch = (theme, text, mobile = false) => evaluate(
      `window.showSearchRoute('${theme}', ${JSON.stringify(text)}, ${mobile})`,
    )
    const searchRequestsSince = index => searchCalls().slice(index).map(({ searchText, searchType, page, pageSize }) =>
      [searchText, searchType, Number(page), Number(pageSize)],
    )
    const waitForSearch = async (selector, text, type, page, size) => {
      await firstTagManga(selector, `${text} ${type} ${(page - 1) * size + 1}`)
      await evaluateUntil(
        `(() => {
          const pager = document.querySelector('.media-pager__input, .el-pager .is-active')
          return Number(pager?.value || pager?.textContent) === ${page}
        })()`,
        'Search pager did not show page ' + page,
      )
    }
    const nextSearchPage = async (selector, text, type, size, page = 2) => {
      await click(nextTagPage)
      await waitForSearch(selector, text, type, page, size)
    }
    const chooseSearchPageSize = async () => {
      await click('.el-pagination__sizes .el-select__wrapper')
      const option = '.el-select-dropdown__item:not(.is-selected)'
      await evaluateUntil(`[...document.querySelectorAll('${option}')].some(el => el.getClientRects().length)`, 'Page size picker did not open')
      await evaluate(`[...document.querySelectorAll('${option}')].find(el => el.getClientRects().length).click()`)
    }
    const openSearchResult = async (selector, page, size) => {
      await click(selector)
      const id = 3001 + (page - 1) * size
      await evaluateUntil(`document.querySelector('.test-manga-detail')?.dataset.mangaId === '${id}'`, 'Search result did not open its detail')
    }
    const pressEnter = (selector, event = 'keydown') => evaluate(
      `document.querySelector(${JSON.stringify(selector)}).dispatchEvent(new KeyboardEvent('${event}', { key: 'Enter', bubbles: true }))`,
    )
    const viewport = (width, height) => send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile: width < 768,
    })
    await viewport(390, 680)
    await send('Page.navigate', { url: 'http://127.0.0.1:' + server.address().port + '/' + fixturePath })
    await evaluateUntil('document.querySelectorAll(".test-library [style*=blob]").length === 2', 'Library covers never loaded')

    await t.test('shows 205 labels, real paging, and resets the page when the filter changes', async () => {
      await showTags('A')
      await evaluateUntil('document.querySelectorAll(".tm-tag-chip").length === 205', 'Tags did not render')
      assert.equal(calls('tag').at(-1).nopage, 'true')
      assert.equal(calls('tags-manga').length, 0)
      await click('.tm-tag-chip')
      await evaluateUntil('document.querySelector(".media-pager__status")', 'Pager did not render')
      await delay(350)
      assert.equal(calls('tags-manga').length, 1)
      const first = calls('tags-manga')[0]
      assert.equal(first.page, '1')
      assert.notEqual(first.pageSize, '24')
      assert.match(await evaluate('document.querySelector(".tm-tag-list-result-head").textContent'), /65/)
      await click('.media-pager__adjacent:nth-child(3)')
      await evaluateUntil('document.querySelector(".tm-tag-list-grid .t-manga-card__name")?.textContent === "Result ' + (Number(first.pageSize) + 1) + '"', 'Second page did not render')
      assert.equal(calls('tags-manga').at(-1).page, '2')
      await click('.tm-tag-chip:nth-child(205)')
      await evaluateUntil('document.querySelector(".tm-tag-list-empty")?.textContent.includes("暂无漫画")',
        'Disjoint tag selections did not render an empty intersection')
      assert.equal(calls('tags-manga').at(-1).page, '1')
      assert.equal(calls('tags-manga').at(-1).tagIds, '1,205')
      await click('.tm-tag-filter-bar__clear')
    })

    await t.test('modern tag routes restore the intersection, sort and second page in themes A, B and D', async () => {
      for (const [theme, width, height] of [['A', 390, 680], ['B', 1135, 920], ['D', 1200, 870]]) {
        await show('library')
        await viewport(width, height)
        await showTags(theme, width < 768)
        await evaluateUntil('document.querySelectorAll(".tm-tag-chip").length === 205', theme + ' tag route did not render')
        assert.equal(await evaluate('document.querySelectorAll(".tm-tag-chip--active").length'), 0)
        await click('.tm-tag-chip:nth-child(1)')
        await evaluateUntil('Boolean(document.querySelector(".media-pager"))', 'Single tag did not load')
        await click('.tm-tag-chip:nth-child(2)')
        await evaluateUntil('document.querySelector(".tm-tag-list-result-head").textContent.includes("(56)")', 'The two-tag intersection did not render')
        assert.match(await evaluate('document.querySelector(".tm-tag-filter-bar__hint").textContent'), /同时匹配/)

        const order = theme === 'B' ? 'id' : 'idDesc'
        await change('.tm-sort-select', order, 'change')
        await firstTagManga(modernManga, 'Result ' + (order === 'id' ? 10 : 65))
        const pageSize = await nextTagPageSize()
        const secondPageFirst = order === 'id' ? 10 + pageSize : 65 - pageSize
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
        assert.equal(await evaluate('document.querySelector(".media-pager__input, .el-pager .is-active").value || document.querySelector(".el-pager .is-active").textContent.trim()'), '2')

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
      await firstTagManga(modernManga, 'Result 65')
      await openTagResult(modernManga, 65)

      tagFixture.failed = true
      const start = tagCalls().length
      try {
        await backToTags()
        await firstTagManga(modernManga, 'Result 65')
        assert.deepEqual(tagCalls().slice(start).map(call => call.tagIds), ['1,2'])
      } finally {
        tagFixture.failed = false
      }

      await openTagResult(modernManga, 65)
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
      await evaluateUntil('Boolean(document.querySelector(".media-pager__adjacent"))', 'Legacy tag pager did not render')
      await click('.el-check-tag:nth-child(2)')
      await firstTagManga(legacyManga, 'Result 10')
      const pageSize = await nextTagPageSize()
      const secondPageFirst = 10 + pageSize
      await firstTagManga(legacyManga, 'Result ' + secondPageFirst)
      await openTagResult(legacyManga, secondPageFirst)
      let start = tagCalls().length
      await backToTags()
      await firstTagManga(legacyManga, 'Result ' + secondPageFirst)
      assert.deepEqual(tagCalls().slice(start).map(call => [call.tagIds, call.page, call.pageSize]), [['1,2', '2', String(pageSize)]])
      assert.equal(await evaluate('document.querySelectorAll(".el-check-tag:nth-child(-n+2).is-checked").length'), 2)
      assert.equal(await evaluate('document.querySelector(".media-pager__input").value'), '2')

      await click('.el-check-tag:nth-child(2)')
      await firstTagManga(legacyManga, 'Result 1')
      assert.deepEqual([tagCalls().at(-1).tagIds, tagCalls().at(-1).page], ['1', '1'])
      await click('.el-check-tag:nth-child(2)')
      await firstTagManga(legacyManga, 'Result 10')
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
        assert.equal(await evaluate('document.querySelector(".media-pager__input").value'), '1')
      } finally {
        tagFixture.deleted.clear()
        tagFixture.limit = tagManga.length
      }
    })


    await t.test('modern search restores manga page two in all themes and preserves a manual page size', async () => {
      for (const [theme, width, height] of [['A', 390, 680], ['B', 1280, 860], ['D', 1280, 860]]) {
        await viewport(width, height)
        const text = 'restored-' + theme
        await showSearch(theme, text, width < 768)
        await firstTagManga(searchManga, text + ' manga 1')
        let size = Number(searchCalls().at(-1).pageSize)
        if (theme === 'B') {
          const start = searchCalls().length
          await chooseSearchPageSize()
          await eventually(() => searchCalls().length > start, 'Manual search page size was not sent')
          const chosen = Number(searchCalls().at(-1).pageSize)
          assert.notEqual(chosen, size)
          size = chosen
          await waitForSearch(searchManga, text, 'manga', 1, size)
        }
        await nextSearchPage(searchManga, text, 'manga', size)
        await openSearchResult(searchManga, 2, size)
        if (theme === 'B') await viewport(1120, 720)
        const start = searchCalls().length
        await backToTags()
        await waitForSearch(searchManga, text, 'manga', 2, size)
        assert.deepEqual(searchRequestsSince(start), [[text, 'manga', 2, size]])

        if (theme === 'B') {
          await openSearchResult(searchManga, 2, size)
          const requestStart = searchCalls().length
          await change('.sb-search input', text)
          await pressEnter('.sb-search input')
          await firstTagManga(searchManga, text + ' manga 1')
          assert.equal(searchRequestsSince(requestStart)[0][2], 1)
        }
      }
    })

    await t.test('modern search anchors resized pages, clamps stale results and restores the chapter tab', async () => {
      await viewport(390, 680)
      const text = 'anchor'
      await showSearch('A', text, true)
      await firstTagManga(searchManga, text + ' manga 1')
      const size = Number(searchCalls().at(-1).pageSize)
      await nextSearchPage(searchManga, text, 'manga', size)
      await nextSearchPage(searchManga, text, 'manga', size, 3)
      await openSearchResult(searchManga, 3, size)
      await viewport(600, 680)
      const start = searchCalls().length
      await backToTags()
      await eventually(() => searchCalls().length > start, 'Resized search did not load')
      const newSize = Number(searchCalls()[start].pageSize)
      assert.notEqual(newSize, size)
      const anchored = Math.floor(2 * size / newSize) + 1
      await waitForSearch(searchManga, text, 'manga', anchored, newSize)
      assert.deepEqual(searchRequestsSince(start), [[text, 'manga', anchored, newSize]])

      const clamp = 'clamp'
      await change(searchBar + ' input', clamp)
      const submit = searchCalls().length
      await click(searchBar + ' button')
      await firstTagManga(searchManga, clamp + ' manga 1')
      assert.deepEqual(searchRequestsSince(submit), [[clamp, 'manga', 1, newSize]])
      await nextSearchPage(searchManga, clamp, 'manga', newSize)
      await nextSearchPage(searchManga, clamp, 'manga', newSize, 3)
      await openSearchResult(searchManga, 3, newSize)
      searchFixture.limits.set(clamp, newSize + 1)
      const clamping = searchCalls().length
      await backToTags()
      await waitForSearch(searchManga, clamp, 'manga', 2, newSize)
      assert.deepEqual(searchRequestsSince(clamping), [[clamp, 'manga', 3, newSize], [clamp, 'manga', 2, newSize]])

      await openSearchResult(searchManga, 2, newSize)
      await evaluate('window.changeMangaSearchOrder("id")')
      await backToTags()
      await waitForSearch(searchManga, clamp, 'manga', 1, newSize)
      assert.equal(searchCalls().at(-1).order, 'id')

      await click('.t-tab:nth-child(2)')
      await firstTagManga(searchChapter, clamp + ' chapter 1')
      const chapterText = 'chapter-results'
      await evaluate(`window.changeSearchKeyword('${chapterText}')`)
      await firstTagManga(searchChapter, chapterText + ' chapter 1')
      const chapterSize = Number(searchCalls().at(-1).pageSize)
      await nextSearchPage(searchChapter, chapterText, 'chapter', chapterSize)
      await click(searchChapter)
      await evaluateUntil('Boolean(document.querySelector(".test-reader"))', 'Reader did not open from chapter search')
      const chapterStart = searchCalls().length
      await backToTags()
      await waitForSearch(searchChapter, chapterText, 'chapter', 2, chapterSize)
      assert.deepEqual(searchRequestsSince(chapterStart), [[chapterText, 'chapter', 2, chapterSize]])

      await backToTags()
      await firstTagManga(searchChapter, clamp + ' chapter 1')
      assert.equal(searchCalls().at(-1).page, '1')
    })

    await t.test('legacy search restores a manual size, clamps old pages, and resets on submit, type change or clear', async () => {
      await viewport(1280, 860)
      const text = 'legacy-search'
      await showSearch('Legacy', text)
      await firstTagManga(legacyManga, text + ' manga 1')
      const start = searchCalls().length
      await chooseSearchPageSize()
      await eventually(() => searchCalls().length > start, 'Legacy manual page size was not sent')
      const size = Number(searchCalls().at(-1).pageSize)
      assert.notEqual(size, Number(searchCalls()[start - 1].pageSize))
      await waitForSearch(legacyManga, text, 'manga', 1, size)
      await nextSearchPage(legacyManga, text, 'manga', size)
      await openSearchResult(legacyManga, 2, size)
      const restored = searchCalls().length
      await backToTags()
      await waitForSearch(legacyManga, text, 'manga', 2, size)
      assert.deepEqual(searchRequestsSince(restored), [[text, 'manga', 2, size]])

      await nextSearchPage(legacyManga, text, 'manga', size, 3)
      await openSearchResult(legacyManga, 3, size)
      searchFixture.limits.set(text, size + 1)
      const clamping = searchCalls().length
      await backToTags()
      await waitForSearch(legacyManga, text, 'manga', 2, size)
      assert.deepEqual(searchRequestsSince(clamping), [[text, 'manga', 3, size], [text, 'manga', 2, size]])
      await openSearchResult(legacyManga, 2, size)
      await change('.test-manga-detail .search-input .el-input__inner', text)
      await click('.test-manga-detail .search-input .el-input-group__append button')
      await firstTagManga(legacyManga, text + ' manga 1')
      assert.equal(searchCalls().at(-1).page, '1')
      const currentSize = Number(searchCalls().at(-1).pageSize)
      await nextSearchPage(legacyManga, text, 'manga', currentSize)
      await click('.search-btn')
      await waitForSearch(legacyManga, text, 'manga', 1, currentSize)
      await nextSearchPage(legacyManga, text, 'manga', currentSize)
      await click('.search-select .el-select__wrapper')
      await evaluateUntil('[...document.querySelectorAll(".el-select-dropdown__item")].some(el => el.textContent.includes("章节") && el.getClientRects().length)', 'Search type menu did not open')
      await evaluate('[...document.querySelectorAll(".el-select-dropdown__item")].find(el => el.textContent.includes("章节") && el.getClientRects().length).click()')
      await evaluateUntil('Boolean(document.querySelector(".search .chapter-list-box > *"))', 'Chapter search did not render')
      assert.deepEqual([searchCalls().at(-1).searchType, searchCalls().at(-1).page], ['chapter', '1'])
      assert.notEqual(Number(searchCalls().at(-1).pageSize), size)

      await change('.search-input input', '   ')
      const beforeEmpty = searchCalls().length
      await pressEnter('.search-input input', 'keyup')
      await evaluateUntil('Boolean(document.querySelector(".search .chapter-list-box")) && !document.querySelector(".search .chapter-list-box > *")', 'Empty search left the page loading')
      assert.equal(searchCalls().length, beforeEmpty)

      searchFixture.delays.set('slow-search', 500)
      await change('.search-input input', 'slow-search')
      await click('.search-btn')
      await eventually(() => searchCalls().at(-1).searchText === 'slow-search', 'Slow search did not start')
      await change('.search-input input', 'fast-search')
      await click('.search-btn')
      await evaluateUntil('document.querySelector(".search .chapter-list-box")?.textContent.includes("fast-search")', 'Latest chapter search did not render')
      await delay(550)
      assert.match(await evaluate('document.querySelector(".search .chapter-list-box").textContent'), /fast-search/)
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
