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
import { build } from 'vite'

const fixturePath = 'tests/fixtures/paged-reader-keyboard.html'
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

function fixtureServer(outDir) {
  return createServer(async (request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost')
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

test('paged reader keyboard navigation ignores hidden overlays and respects visible ones', { timeout: 60_000 }, async () => {
  const executable = chromePath()
  assert.ok(executable, 'Set CHROME_PATH to Chrome, Chromium, or Edge')
  const temp = await mkdtemp(join(tmpdir(), 'smanga-paged-reader-'))
  const outDir = join(temp, 'site')
  const profile = join(temp, 'browser')
  const server = fixtureServer(outDir)
  let browser
  let debuggerSession
  try {
    await build({
      configFile: false,
      logLevel: 'error',
      plugins: [vue()],
      resolve: { alias: { '@': resolve('src') } },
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
    const press = key => evaluate(`(() => {
      const event = new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, bubbles: true, cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    })()`)
    const calls = () => evaluate('window.calls')

    await send('Page.navigate', { url: 'http://127.0.0.1:' + server.address().port + '/' + fixturePath })
    await eventually(() => evaluate('window.ready === true'), 'Paged reader fixture did not mount')

    assert.equal(await press('ArrowRight'), true)
    assert.deepEqual(await calls(), { previous: 0, next: 1, toggled: 0 })

    await evaluate(`(() => {
      const overlay = document.createElement('div')
      overlay.className = 'el-overlay'
      overlay.id = 'visible-overlay'
      overlay.style.cssText = 'position: fixed; inset: 0; display: flex'
      document.body.appendChild(overlay)
    })()`)
    assert.equal(await press('ArrowRight'), false)
    assert.deepEqual(await calls(), { previous: 0, next: 1, toggled: 0 })

    await evaluate("document.querySelector('#visible-overlay').style.display = 'none'")
    assert.equal(await press('ArrowLeft'), true)
    assert.deepEqual(await calls(), { previous: 1, next: 1, toggled: 0 })

    await evaluate(`(() => {
      const drawer = document.createElement('div')
      drawer.className = 'smanga-backable'
      drawer.id = 'visible-drawer'
      drawer.style.cssText = 'position: fixed; inset: 0; display: block'
      document.body.appendChild(drawer)
    })()`)
    assert.equal(await press('PageDown'), false)
    assert.deepEqual(await calls(), { previous: 1, next: 1, toggled: 0 })

    await evaluate("document.querySelector('#visible-drawer').style.display = 'none'")
    assert.equal(await press('PageDown'), true)
    assert.deepEqual(await calls(), { previous: 1, next: 2, toggled: 0 })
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