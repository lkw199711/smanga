import { appendFileSync } from 'node:fs'

const repository = 'lkw199711/smanga-apk'
const response = await fetch(`https://api.github.com/repos/${repository}/releases/latest`, {
  headers: { Accept: 'application/vnd.github+json' },
  signal: AbortSignal.timeout(30_000),
})
if (!response.ok) throw new Error(`Could not read the latest Android release: HTTP ${response.status}`)

const release = await response.json()
const asset = release.assets.find(({ name, state }) => name === 'smanga.apk' && state === 'uploaded')
if (!asset || !/^sha256:[a-f0-9]{64}$/.test(asset.digest)) {
  throw new Error('The latest Android release must contain smanga.apk with a SHA-256 digest')
}

const url = new URL(asset.browser_download_url)
if (url.origin !== 'https://github.com' || !url.pathname.startsWith(`/${repository}/releases/download/`)
  || !url.pathname.endsWith('/smanga.apk') || url.username || url.password || url.search || url.hash) {
  throw new Error('The APK download URL must belong to the Smanga Android release repository')
}

appendFileSync(process.env.GITHUB_OUTPUT, `url=${url.href}\ndigest=${asset.digest}\n`)
console.log(`Android APK: ${url.href}`)
