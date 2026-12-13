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

const fixturePath = 'tests/fixtures/search-pagination.html'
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

function fixtureServer(outDir, requests, searchFixture) {
  return createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost')
    const endpoint = url.pathname.replace(/^\/api\//, '')
    if (url.pathname.startsWith('/api/')) {
      const params = Object.fromEntries(url.searchParams)
      requests.push({ endpoint, ...params })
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
      if (endpoint === 'search-mangas' || endpoint === 'search-chapters') {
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
  let debuggerUrl
  await eventually(async () => {
    if (browser.exitCode !== null) assert.fail('Chrome exited before opening its debugger')
    try {
      const port = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0].trim()
      if (!/^\d+$/.test(port)) return false
      const response = await fetch('http://127.0.0.1:' + port + '/json/list', { signal: AbortSignal.timeout(500) })
      if (!response.ok) return false
      const tabs = await response.json()
      debuggerUrl = tabs.find(tab => tab.type === 'page')?.webSocketDebuggerUrl
      return Boolean(debuggerUrl)
    } catch { return false }
  }, 'Chrome DevTools did not respond')
  const socket = new WebSocket(debuggerUrl)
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

test('search pagination and state restoration', { timeout: 120_000 }, async t => {
  const executable = chromePath()
  assert.ok(executable, 'Set CHROME_PATH to Chrome, Chromium, or Edge')
  const temp = await mkdtemp(join(tmpdir(), 'smanga-browser-'))
  const outDir = join(temp, 'site')
  const profile = join(temp, 'browser')
  const requests = []
  const searchFixture = { limits: new Map(), delays: new Map() }
  const server = fixtureServer(outDir, requests, searchFixture)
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
    const click = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()')
    const change = (selector, value, event = 'input') => evaluate(`(() => {
      const node = document.querySelector(${JSON.stringify(selector)})
      node.value = ${JSON.stringify(value)}
      node.dispatchEvent(new Event(${JSON.stringify(event)}, { bubbles: true }))
    })()`)
    const legacyManga = '.manga-list-box .manga-name'
    const nextPage = '.media-pager__compact button:last-child, .media-pager .btn-next'
    const firstResult = (selector, title) => evaluateUntil(
      'document.querySelector(' + JSON.stringify(selector) + ')?.textContent.trim() === ' + JSON.stringify(title),
      title + ' did not render as the first result',
    )
    const backToSearch = () => evaluate('window.backFromDetail()')
    const searchManga = '.touch-dom .t-manga-card__name'
    const searchChapter = '.touch-dom .t-chapter-item__title'
    const searchBar = '.list-page-header .list-page-search'
    const searchCalls = () => requests.filter(({ endpoint }) => endpoint === 'search-mangas' || endpoint === 'search-chapters')
    const showSearch = (theme, text, mobile = false) => evaluate(
      `window.showSearchRoute('${theme}', ${JSON.stringify(text)}, ${mobile})`,
    )
    const searchRequestsSince = index => searchCalls().slice(index).map(({ searchText, searchType, page, pageSize }) =>
      [searchText, searchType, Number(page), Number(pageSize)],
    )
    const waitForSearch = async (selector, text, type, page, size) => {
      await firstResult(selector, `${text} ${type} ${(page - 1) * size + 1}`)
      await evaluateUntil(
        `(() => {
          const pager = document.querySelector('.media-pager__status, .el-pager .is-active')
          return parseInt(pager?.textContent, 10) === ${page}
        })()`,
        'Search pager did not show page ' + page,
      )
    }
    const nextSearchPage = async (selector, text, type, size, page = 2) => {
      await click(nextPage)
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
    await evaluateUntil('Boolean(document.querySelector("#search-test-ready"))', 'Search fixture did not mount')

    await t.test('modern search restores manga page two in all themes and preserves a manual page size', async () => {
      for (const [theme, width, height] of [['A', 390, 680], ['B', 1280, 860], ['D', 1280, 860]]) {
        await viewport(width, height)
        const text = 'restored-' + theme
        await showSearch(theme, text, width < 768)
        await firstResult(searchManga, text + ' manga 1')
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
        await backToSearch()
        await waitForSearch(searchManga, text, 'manga', 2, size)
        assert.deepEqual(searchRequestsSince(start), [[text, 'manga', 2, size]])

        if (theme === 'B') {
          await openSearchResult(searchManga, 2, size)
          const requestStart = searchCalls().length
          await change('.sb-search input', text)
          await pressEnter('.sb-search input')
          await firstResult(searchManga, text + ' manga 1')
          assert.equal(searchRequestsSince(requestStart)[0][2], 1)
        }
      }
    })

    await t.test('modern search anchors resized pages, clamps stale results and restores the chapter tab', async () => {
      await viewport(390, 680)
      const text = 'anchor'
      await showSearch('A', text, true)
      await firstResult(searchManga, text + ' manga 1')
      const size = Number(searchCalls().at(-1).pageSize)
      await nextSearchPage(searchManga, text, 'manga', size)
      await nextSearchPage(searchManga, text, 'manga', size, 3)
      await openSearchResult(searchManga, 3, size)
      await viewport(600, 680)
      const start = searchCalls().length
      await backToSearch()
      await eventually(() => searchCalls().length > start, 'Resized search did not load')
      const newSize = Number(searchCalls()[start].pageSize)
      assert.notEqual(newSize, size)
      const anchored = Math.floor(2 * size / newSize) + 1
      await waitForSearch(searchManga, text, 'manga', anchored, newSize)
      assert.deepEqual(searchRequestsSince(start), [[text, 'manga', anchored, newSize]])

      const clamp = 'clamp'
      await change(searchBar + ' input', clamp)
      const submit = searchCalls().length
      await click(searchBar + ' button[type=submit]')
      await firstResult(searchManga, clamp + ' manga 1')
      assert.deepEqual(searchRequestsSince(submit), [[clamp, 'manga', 1, newSize]])
      await nextSearchPage(searchManga, clamp, 'manga', newSize)
      await nextSearchPage(searchManga, clamp, 'manga', newSize, 3)
      await openSearchResult(searchManga, 3, newSize)
      searchFixture.limits.set(clamp, newSize + 1)
      const clamping = searchCalls().length
      await backToSearch()
      await waitForSearch(searchManga, clamp, 'manga', 2, newSize)
      assert.deepEqual(searchRequestsSince(clamping), [[clamp, 'manga', 3, newSize], [clamp, 'manga', 2, newSize]])

      await openSearchResult(searchManga, 2, newSize)
      await evaluate('window.changeMangaSearchOrder("id")')
      await backToSearch()
      await waitForSearch(searchManga, clamp, 'manga', 1, newSize)
      assert.equal(searchCalls().at(-1).order, 'id')

      await click('.search-tabs button:last-child')
      await firstResult(searchChapter, clamp + ' chapter 1')
      const chapterText = 'chapter-results'
      await evaluate(`window.changeSearchKeyword('${chapterText}')`)
      await firstResult(searchChapter, chapterText + ' chapter 1')
      const chapterSize = Number(searchCalls().at(-1).pageSize)
      await nextSearchPage(searchChapter, chapterText, 'chapter', chapterSize)
      await click(searchChapter)
      await evaluateUntil('Boolean(document.querySelector(".test-reader"))', 'Reader did not open from chapter search')
      const chapterStart = searchCalls().length
      await backToSearch()
      await waitForSearch(searchChapter, chapterText, 'chapter', 2, chapterSize)
      assert.deepEqual(searchRequestsSince(chapterStart), [[chapterText, 'chapter', 2, chapterSize]])

      await backToSearch()
      await firstResult(searchChapter, clamp + ' chapter 1')
      assert.equal(searchCalls().at(-1).page, '1')
    })

    await t.test('modern search shows an inline search form and shared selection controls in A, B, and D', async () => {
      for (const [theme, width] of [['A', 320], ['B', 1280], ['D', 320], ['A', 1280], ['B', 320], ['D', 1280]]) {
        const mobile = width < 768
        await viewport(width, 780)
        await evaluate('window.setSearchAdmin(false)')
        await showSearch(theme, '', mobile)
        const header = `${mobile ? `.s${theme.toLowerCase()}-mobile-header` : '.search-page'} .list-page-header`
        const search = `${header} .list-page-search`
        const batch = `${header} .batch-toolbar-trigger button`
        const tabs = `${mobile ? header : '.search-page .list-page-secondary'} .search-tabs`
        const mangaTab = `${tabs} button:first-child`
        const chapterTab = `${tabs} button:last-child`

        const searchFitsToolbar = `(() => {
          const toolbar = document.querySelector('${header} .list-page-header-main')
          const form = document.querySelector('${search}')
          if (!toolbar?.contains(form) || form.closest('[inert]')) return false
          const outer = toolbar.getBoundingClientRect()
          const input = form.querySelector('input').getBoundingClientRect()
          const button = form.querySelector('button[type=submit]')
          const submit = button.getBoundingClientRect()
          return button.classList.contains('t${theme.toLowerCase()}-filter-toggle')
            && button.querySelector('[aria-hidden="true"]').getBoundingClientRect().width > 0
            && button.lastElementChild.textContent === '搜索' && button.lastElementChild.getBoundingClientRect().width > 0
            && input.width >= 64 && submit.width > 0 && input.right <= submit.left
            && input.left >= outer.left && submit.right <= outer.right
            && submit.top >= outer.top && submit.bottom <= outer.bottom
        })()`
        await evaluateUntil(searchFitsToolbar, `${theme} inline search did not fit on the main header row`)
        assert.equal(await evaluate(`document.querySelector('${header} .list-page-filter-button, ${header} .list-page-header-search') === null`), true)
        if (!mobile) {
          const searchWidth = () => evaluate(`document.querySelector('${search}').getBoundingClientRect().width`)
          const desktopWidth = await searchWidth()
          assert.ok(desktopWidth >= 460 && desktopWidth <= 560, `${theme} search form should be wider on desktop`)
          await viewport(900, 780)
          await evaluateUntil(searchFitsToolbar, `${theme} search form should fit a narrower desktop window`)
          assert.ok(await searchWidth() < desktopWidth - 80, `${theme} search form should scale with the available space`)
          await viewport(width, 780)
          assert.ok(await evaluate(`(() => {
            const toolbar = document.querySelector('${header}')
            const selector = document.querySelector('${tabs} .t-segmented-tabs')
            return !toolbar.contains(selector)
              && getComputedStyle(toolbar).backgroundColor === 'rgba(0, 0, 0, 0)'
              && selector.getBoundingClientRect().top - toolbar.getBoundingClientRect().bottom >= 8
          })()`), 'Desktop search tabs should sit below a transparent toolbar with spacing')
        }
        await click(mangaTab)
        const text = `shared-${theme}-${width}`
        await change(`${search} input`, ` ${text} `)
        if (theme === 'A' && mobile) {
          await evaluate(`document.querySelector('${search} input').focus()`)
          const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 }
          await send('Input.dispatchKeyEvent', { ...enter, type: 'keyDown', text: '\r', unmodifiedText: '\r' })
          await send('Input.dispatchKeyEvent', { ...enter, type: 'keyUp' })
          await eventually(() => searchCalls().at(-1)?.searchText === text, 'Enter did not submit the inline search')
        } else {
          await click(`${search} button[type=submit]`)
        }
        await firstResult(searchManga, `${text} manga 1`)
        assert.equal(searchCalls().at(-1).searchText, text)
        assert.equal(searchCalls().at(-1).page, '1')
        assert.equal(await evaluate(`document.querySelector('${header} h1').textContent`), '搜索结果')
        assert.equal(await evaluate(`document.querySelector('${header} .list-page-count').textContent`), '180')
        assert.equal(await evaluate(`Boolean(document.querySelector('${batch}'))`), false)

        await change(`${search} input`, 'unsubmitted-keyword')
        await evaluate('window.setSearchAdmin(true)')
        await evaluateUntil(searchFitsToolbar, `${theme} inline search did not fit next to multi-select`)
        await click(batch)
        assert.equal(await evaluate(`document.querySelector('${search} input').disabled`), true)
        await click(`${header} button[aria-label="全选当前页"]`)
        assert.equal(await evaluate('document.querySelectorAll(".search-grid [data-batch-selected=true]").length'), Number(searchCalls().at(-1).pageSize))
        assert.equal(await evaluate('document.querySelector(".search-page .batch-toolbar-panel .list-page-action--danger").textContent'), '删除')
        await click(chapterTab)
        await firstResult(searchChapter, `${text} chapter 1`)
        if (!mobile) assert.equal(await evaluate(`document.querySelector('${chapterTab}').getAttribute('aria-pressed')`), 'true')
        assert.equal(await evaluate(`document.querySelector('${batch}').getAttribute('aria-pressed')`), 'false')
        assert.equal(await evaluate('document.querySelectorAll(".search-page [data-batch-selected=true]").length'), 0)

        assert.equal(await evaluate(`document.querySelector('${search} input').disabled`), false)
        assert.equal(await evaluate(`document.querySelector('${search} input').getAttribute('aria-label')`), '搜索章节')
        assert.equal(await evaluate(`document.querySelector('${chapterTab}').closest('[inert]') === null`), true)
        const beforeClear = searchCalls().length
        await click(`${search} button[aria-label="清空搜索"]`)
        await evaluateUntil(`document.querySelector('${header} h1').textContent === '搜索' && !document.querySelector('${searchChapter}')`, 'Clearing the filter did not reset the results')
        assert.equal(searchCalls().length, beforeClear)
      }
    })

    await t.test('legacy search restores a manual size, clamps old pages, and resets on submit, type change or clear', async () => {
      await viewport(1280, 860)
      const text = 'legacy-search'
      await showSearch('Legacy', text)
      await firstResult(legacyManga, text + ' manga 1')
      const start = searchCalls().length
      await chooseSearchPageSize()
      await eventually(() => searchCalls().length > start, 'Legacy manual page size was not sent')
      const size = Number(searchCalls().at(-1).pageSize)
      assert.notEqual(size, Number(searchCalls()[start - 1].pageSize))
      await waitForSearch(legacyManga, text, 'manga', 1, size)
      await nextSearchPage(legacyManga, text, 'manga', size)
      await openSearchResult(legacyManga, 2, size)
      const restored = searchCalls().length
      await backToSearch()
      await waitForSearch(legacyManga, text, 'manga', 2, size)
      assert.deepEqual(searchRequestsSince(restored), [[text, 'manga', 2, size]])

      await nextSearchPage(legacyManga, text, 'manga', size, 3)
      await openSearchResult(legacyManga, 3, size)
      searchFixture.limits.set(text, size + 1)
      const clamping = searchCalls().length
      await backToSearch()
      await waitForSearch(legacyManga, text, 'manga', 2, size)
      assert.deepEqual(searchRequestsSince(clamping), [[text, 'manga', 3, size], [text, 'manga', 2, size]])
      await openSearchResult(legacyManga, 2, size)
      await change('.test-manga-detail .search-input .el-input__inner', text)
      await click('.test-manga-detail .search-input .el-input-group__append button')
      await firstResult(legacyManga, text + ' manga 1')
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
      await Promise.race([done, delay(1000)])
    }
    if (server.listening) {
      const closed = new Promise(resolve => server.close(resolve))
      server.closeAllConnections()
      await Promise.race([closed, delay(1000)])
    }
    await rm(temp, { recursive: true, force: true, maxRetries: 5 })
  }
})
