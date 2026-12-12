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

function fixtureServer(outDir, requests) {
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
      if (endpoint === 'tag') {
        list = Array.from({ length: 205 }, (_, index) => ({ tagId: index + 1, tagName: 'Tag ' + (index + 1), mangaCount: 65 }))
        count = list.length
      } else if (endpoint === 'tags-manga') {
        count = 65
        list = slice(count, id => ({ mangaId: 1000 + id, mangaName: 'Result ' + id }))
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
  const server = fixtureServer(outDir, requests)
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
    const calls = endpoint => requests.filter(request => request.endpoint === endpoint)
    const viewport = (width, height) => send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile: width < 768,
    })
    await viewport(390, 680)
    await send('Page.navigate', { url: 'http://127.0.0.1:' + server.address().port + '/' + fixturePath })
    await evaluateUntil('document.querySelectorAll(".test-library [style*=blob]").length === 2', 'Library covers never loaded')

    await t.test('shows 205 labels, real paging, and resets the page when the filter changes', async () => {
      await show('tags')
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
      await click('.media-pager__button[aria-label="下一页"]')
      await evaluateUntil('document.querySelector(".tm-tag-list-grid .t-manga-card__name")?.textContent === "Result ' + (Number(first.pageSize) + 1) + '"', 'Second page did not render')
      assert.equal(calls('tags-manga').at(-1).page, '2')
      await click('.tm-tag-chip:nth-child(205)')
      await evaluateUntil('document.querySelector(".tm-tag-list-grid .t-manga-card__name")?.textContent === "Result 1"', 'Filter did not reset the page')
      assert.equal(calls('tags-manga').at(-1).page, '1')
      assert.equal(calls('tags-manga').at(-1).tagIds, '1,205')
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

    await t.test('legacy tags return to page one after changing the selection', async () => {
      await viewport(390, 680)
      await show('legacyTags')
      await evaluateUntil('document.querySelectorAll(".el-check-tag").length === 205', 'Legacy tags did not render')
      await click('.el-check-tag')
      await evaluateUntil('Boolean(document.querySelector(".media-pager__button"))', 'Legacy tag pager did not render')
      await click('.media-pager__button[aria-label="下一页"]')
      await eventually(() => calls('tags-manga').at(-1)?.page === '2', 'Legacy tag did not page forward')
      await click('.el-check-tag:nth-child(2)')
      await eventually(() => calls('tags-manga').at(-1)?.tagIds === '1,2', 'Legacy tag selection did not load')
      assert.equal(calls('tags-manga').at(-1).page, '1')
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
