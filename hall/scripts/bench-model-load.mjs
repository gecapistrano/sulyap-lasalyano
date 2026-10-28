/**
 * Time-to-first-visible catalog model in headless Chrome.
 *
 *   node hall/scripts/bench-model-load.mjs
 *   node hall/scripts/bench-model-load.mjs --shots /tmp/bench-shots
 *
 * CPU throttle 4x, cache disabled, prefers-reduced-motion so the pop-in
 * animation is not part of the number. Each model gets a fresh page.
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
async function loadPuppeteer() {
  try {
    const mod = await import('puppeteer-core')
    return mod.default || mod
  } catch (err) {
    throw new Error('Install puppeteer-core to run this bench', { cause: err })
  }
}

const HALL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const MODELS = [
  ['AB208', '/models/catalog/AB208.glb?v=meshopt1'],
  ['RDI011', '/models/catalog/RDI011.glb?v=meshopt1'],
  ['AG013', '/models/catalog/AG013.glb?v=meshopt1'],
]

const PAGE = `<!doctype html>
<meta charset="utf-8">
<title>model bench</title>
<style>
  html, body { margin: 0; background: #1c241c; }
  #host { width: 880px; height: 640px; position: relative; }
</style>
<div id="host"></div>
<script type="importmap">
{"imports":{"three":"/vendor/three/three.module.js"}}
</script>
<script type="module">
import { createModelStage } from '/scripts/scan/model-stage.js'
const host = document.getElementById('host')
const stage = createModelStage(host, { sparkles: false })
window.__run = async (url) => {
  const t0 = performance.now()
  await stage.show({ modelUrl: url })
  await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  return Math.round(performance.now() - t0)
}
</script>`

function serve(port) {
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.glb': 'model/gltf-binary',
    '.wasm': 'application/wasm',
  }
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0])
    if (urlPath === '/__bench.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(PAGE)
      return
    }
    const rel = urlPath.replace(/^\/+/, '')
    let full = path.resolve(HALL, rel)
    const light = urlPath.match(/^\/models\/catalog\/light\/([A-Za-z0-9]+)\.glb$/i)
    if (light) {
      const preview = full
      const fallback = path.resolve(HALL, `models/catalog/${light[1].toUpperCase()}.glb`)
      if (!fs.existsSync(preview) && fs.existsSync(fallback)) full = fallback
    }
    if (full !== HALL && !full.startsWith(HALL + path.sep)) {
      res.writeHead(403)
      res.end('no')
      return
    }
    fs.stat(full, (err, st) => {
      if (err || !st.isFile()) {
        res.writeHead(404)
        res.end('missing')
        return
      }
      res.writeHead(200, {
        'Content-Type': types[path.extname(full).toLowerCase()] || 'application/octet-stream',
        'Content-Length': st.size,
        'Cache-Control': 'no-store',
      })
      fs.createReadStream(full).pipe(res)
    })
  })
  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve(server))
  })
}

function chromePath() {
  const found = spawn('bash', ['-lc', 'command -v google-chrome || command -v chromium || command -v chromium-browser'])
  return new Promise((resolve, reject) => {
    let out = ''
    found.stdout.on('data', (chunk) => { out += chunk })
    found.on('exit', (code) => {
      if (code === 0 && out.trim()) resolve(out.trim().split('\n')[0])
      else reject(new Error('chrome not found'))
    })
  })
}

async function timeModel(browser, port, url) {
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (err) => errors.push(String(err)))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  await page.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1 })
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
  const client = await page.createCDPSession()
  await client.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  await client.send('Network.setCacheDisabled', { cacheDisabled: true })
  await page.goto(`http://127.0.0.1:${port}/__bench.html`, { waitUntil: 'networkidle0', timeout: 60000 })
  try {
    await page.waitForFunction(() => typeof window.__run === 'function', { timeout: 20000 })
  } catch (err) {
    throw new Error(`${err.message}\n${errors.join('\n')}`)
  }
  const ms = await page.evaluate((modelUrl) => window.__run(modelUrl), url)
  return { ms, errors, page }
}

function parseArgs(argv) {
  const out = { shots: '', runs: 2 }
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--shots') out.shots = argv[++i] || ''
    else if (argv[i] === '--runs') out.runs = Math.max(1, Number(argv[++i]) || 1)
  }
  return out
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.shots) fs.mkdirSync(args.shots, { recursive: true })
  const port = 8877
  const server = await serve(port)
  const executablePath = await chromePath()
  const puppeteer = await loadPuppeteer()
  const browser = await puppeteer.launch({
    executablePath,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-webgl',
      '--ignore-gpu-blocklist',
    ],
  })
  const results = []
  try {
    for (const [code, url] of MODELS) {
      const samples = []
      let shotPage = null
      for (let run = 0; run < args.runs; run += 1) {
        const timed = await timeModel(browser, port, url)
        if (timed.errors.length) console.error(code, 'errors', timed.errors.slice(0, 4))
        samples.push(timed.ms)
        console.log(`${code} run ${run + 1}: ${timed.ms} ms`)
        if (shotPage) await shotPage.close()
        shotPage = timed.page
      }
      if (args.shots && shotPage) {
        await shotPage.screenshot({ path: path.join(args.shots, `${code}.png`) })
      }
      if (shotPage) await shotPage.close()
      results.push({ code, url, samples })
    }
  } finally {
    await browser.close()
    server.close()
  }
  console.log(JSON.stringify({ throttle: 4, reducedMotion: true, cache: 'disabled', results }, null, 2))
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
