/**
 * Headless Chrome: first visit online, then offline home, catalog, a viewed model, Live Scan, Knowledge Graph.
 * Usage: node scripts/verify-offline.mjs
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const hall = fileURLToPath(new URL('..', import.meta.url))
const PORT = 8771
const BASE = `http://127.0.0.1:${PORT}`
const MODEL = '/models/catalog/RD246.glb?v=meshopt1'
const LIGHT = '/models/catalog/light/AB208.glb?v=light1'

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function waitFor(url, tries = 40) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const res = await fetch(url)
      if (res.ok || res.status === 404) return res
    } catch {
      /* retry */
    }
    await wait(250)
  }
  throw new Error(`nothing answered ${url}`)
}

function cdpSocket(ws) {
  let seq = 0
  const pending = new Map()
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      if (msg.error) reject(new Error(JSON.stringify(msg.error)))
      else resolve(msg.result)
    }
  })
  return {
    send(method, params = {}, sessionId) {
      const id = ++seq
      const payload = { id, method, params }
      if (sessionId) payload.sessionId = sessionId
      ws.send(JSON.stringify(payload))
      return new Promise((resolve, reject) => pending.set(id, { resolve, reject }))
    },
  }
}

async function evaluate(page, sessionId, expression) {
  const result = await page.send(
    'Runtime.evaluate',
    { expression, awaitPromise: true, returnByValue: true },
    sessionId,
  )
  if (result.exceptionDetails) {
    throw new Error(JSON.stringify(result.exceptionDetails))
  }
  return result.result?.value
}

function chromeBin() {
  if (process.env.CHROME) return process.env.CHROME
  const win = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ]
  for (const candidate of win) {
    if (fs.existsSync(candidate)) return candidate
  }
  return 'google-chrome'
}

const server = spawn('node', ['serve.mjs', String(PORT)], { cwd: hall, stdio: ['ignore', 'pipe', 'pipe'] })
const chrome = spawn(
  chromeBin(),
  [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--remote-debugging-port=9333',
    `--user-data-dir=${path.join(os.tmpdir(), `chrome-pwa-${PORT}`)}`,
    '--use-fake-ui-for-media-stream',
    '--use-fake-device-for-media-stream',
    'about:blank',
  ],
  { stdio: 'ignore' },
)

const blocked = []
let bytes = 0
try {
  await waitFor(`${BASE}/public/data/catalog.json`)
  const denied = await fetch(`${BASE}/local-curator/catalog`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  })
  if (denied.status !== 403) throw new Error(`local curator without header returned ${denied.status}`)

  const version = await (await waitFor('http://127.0.0.1:9333/json/version')).json()
  const browserWs = new WebSocket(version.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    browserWs.addEventListener('open', resolve)
    browserWs.addEventListener('error', reject)
  })
  const browser = cdpSocket(browserWs)
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true })
  const page = browser
  await page.send('Network.enable', {}, sessionId)
  await page.send('Page.enable', {}, sessionId)
  browserWs.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data)
    if (msg.sessionId !== sessionId) return
    if (msg.method === 'Network.loadingFinished') bytes += msg.params.encodedDataLength || 0
    if (msg.method === 'Network.requestWillBeSent') {
      const url = msg.params.request?.url || ''
      if (/onrender|supabase\.co|mymemory/i.test(url)) blocked.push(url)
    }
  })

  await page.send('Page.navigate', { url: `${BASE}/` }, sessionId)
  await evaluate(
    page,
    sessionId,
    `navigator.serviceWorker.ready.then(() => navigator.serviceWorker.controller ? 'controlled' : 'no-controller')`,
  )
  const controlled = await evaluate(
    page,
    sessionId,
    `navigator.serviceWorker.controller ? 'yes' : 'no'`,
  )
  if (controlled !== 'yes') throw new Error('service worker did not control the first visit')

  const modelBytes = await evaluate(
    page,
    sessionId,
    `fetch(${JSON.stringify(MODEL)}).then((res) => { if (!res.ok) throw new Error(String(res.status)); return res.arrayBuffer() }).then((buf) => buf.byteLength)`,
  )
  if (!(modelBytes > 1000)) throw new Error(`model fetch too small: ${modelBytes}`)
  const lightBytes = await evaluate(
    page,
    sessionId,
    `fetch(${JSON.stringify(LIGHT)}).then((res) => { if (!res.ok) throw new Error(String(res.status)); return res.arrayBuffer() }).then((buf) => buf.byteLength)`,
  )
  if (!(lightBytes > 1000 && lightBytes < 8 * 1024 * 1024)) throw new Error(`light model unexpected size: ${lightBytes}`)

  await page.send(
    'Network.emulateNetworkConditions',
    { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 },
    sessionId,
  )

  async function open(path, needle) {
    await page.send('Page.navigate', { url: `${BASE}${path}` }, sessionId)
    let text = ''
    for (let i = 0; i < 40; i += 1) {
      await wait(500)
      text = await evaluate(page, sessionId, `document.body ? document.body.innerText.slice(0, 4000) : ''`)
      if (text && text.toLowerCase().includes(String(needle).toLowerCase())) return text
    }
    throw new Error(`${path} offline did not show ${needle}: ${text.slice(0, 300)}`)
  }

  await open('/', 'Memorabilia')
  await open('/presidents/br-donato', 'Donato')
  const catalogCount = await evaluate(
    page,
    sessionId,
    `fetch('/public/data/catalog.json').then((res) => res.json()).then((doc) => doc.artifacts.length)`,
  )
  if (catalogCount !== 262) throw new Error(`offline catalog count ${catalogCount}`)
  const offlineModel = await evaluate(
    page,
    sessionId,
    `fetch(${JSON.stringify(MODEL)}).then(async (res) => ({ ok: res.ok, n: (await res.arrayBuffer()).byteLength }))`,
  )
  if (!offlineModel.ok || offlineModel.n < 1000) throw new Error(`offline model failed ${JSON.stringify(offlineModel)}`)
  const offlineLight = await evaluate(
    page,
    sessionId,
    `fetch(${JSON.stringify(LIGHT)}).then(async (res) => ({ ok: res.ok, n: (await res.arrayBuffer()).byteLength }))`,
  )
  if (!offlineLight.ok || offlineLight.n !== lightBytes) {
    throw new Error(`offline light model failed ${JSON.stringify(offlineLight)}`)
  }
  await open('/scan', 'Live Scan')
  const onnx = await evaluate(
    page,
    sessionId,
    `fetch('/models/model.onnx?v=v147-yolov8s-20261022').then(async (res) => ({ ok: res.ok, n: (await res.arrayBuffer()).byteLength }))`,
  )
  if (!onnx.ok || onnx.n < 1000000) throw new Error(`offline onnx failed ${JSON.stringify(onnx)}`)
  const onnxInt8 = await evaluate(
    page,
    sessionId,
    `fetch('/models/model-int8.onnx?v=v147-yolov8s-int8-20261029').then(async (res) => ({ ok: res.ok, n: (await res.arrayBuffer()).byteLength }))`,
  )
  if (!onnxInt8.ok || onnxInt8.n < 1000000) throw new Error(`offline onnx int8 failed ${JSON.stringify(onnxInt8)}`)
  await open('/knowledge-graph', 'Knowledge Graph')
  let kgReady = false
  let kgState = null
  for (let i = 0; i < 40; i += 1) {
    kgState = await evaluate(
      page,
      sessionId,
      `({ error: document.body.innerText.toLowerCase().includes('could not load the knowledge graph'), booting: document.body.classList.contains('is-booting') })`,
    )
    if (kgState.error) throw new Error('knowledge graph showed its load error offline')
    if (!kgState.booting) {
      kgReady = true
      break
    }
    await wait(500)
  }
  if (!kgReady) throw new Error(`knowledge graph did not finish offline ${JSON.stringify(kgState)}`)
  if (blocked.length) throw new Error(`external calls: ${blocked.join(', ')}`)

  console.log(JSON.stringify({ ok: true, firstVisitBytes: bytes, modelBytes, lightBytes, onnxBytes: onnx.n }, null, 2))
} finally {
  chrome.kill('SIGKILL')
  server.kill('SIGKILL')
}
