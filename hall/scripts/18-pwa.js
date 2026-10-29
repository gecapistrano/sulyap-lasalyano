import { clearModelCache, countModelCache, countPackCached, MODEL_CACHE, SCAN_CACHE, SCAN_URLS } from './pwa-cache.mjs?v=5'

function t(key, fallback) {
  if (typeof window.pmLookup === 'function') {
    const value = window.pmLookup(key)
    if (value) return value
  }
  const lang = typeof window.pmLang === 'function' ? window.pmLang() : 'en'
  const table = window.T && (window.T[lang] || window.T.en)
  if (table && table[key]) return table[key]
  if (window.T && window.T.en && window.T.en[key]) return window.T.en[key]
  return fallback
}

function fill(key, fallback, vars) {
  let text = t(key, fallback)
  for (const [name, value] of Object.entries(vars || {})) {
    text = text.replaceAll(`{${name}}`, String(value))
  }
  return text
}

function formatBytes(bytes) {
  const n = Number(bytes)
  if (!Number.isFinite(n) || n < 0) return t('pwa.bytesUnknown', 'an unknown amount')
  if (n === 0) return '0 MB'
  const mb = n / (1024 * 1024)
  if (mb >= 10) return `${Math.round(mb)} MB`
  if (mb >= 1) return `${mb.toFixed(1)} MB`
  return `${Math.max(1, Math.round(n / 1024))} KB`
}

let packCache = null

async function loadPack() {
  if (packCache) return packCache
  const res = await fetch('/public/data/model-pack.json', { credentials: 'omit' })
  if (!res.ok) throw new Error('pack')
  const pack = await res.json()
  const all = Array.isArray(pack.urls) ? pack.urls : []
  const urls = all.filter((url) => (
    !/\/models\/catalog\/light\//i.test(url) && !/\/RDI005\.glb/i.test(url)
  ))
  const light = (Array.isArray(pack.light) ? pack.light : all.filter((url) => (
    /\/models\/catalog\/light\//i.test(url)
  ))).filter((url) => !/\/RDI005\.glb/i.test(url))
  packCache = { urls, light, bytes: pack.bytes }
  return packCache
}

async function persistStorage() {
  if (navigator.storage && navigator.storage.persist) {
    try {
      await navigator.storage.persist()
    } catch {
    }
  }
}

const FUN_FACTS = [
  {"en":"The Presidents' Memorabilia lives at AEA-IRC, DLSU-D: trophies, plaques & travel souvenirs of Lasallian leadership.","tl":"Nasa AEA-IRC ng DLSU-D ang Presidents' Memorabilia: mga tropeo, plake at souvenir mula sa mga paglalakbay ng mga pinunong Lasalyano.","es":"La colección Presidents' Memorabilia está en el AEA-IRC de la DLSU-D: trofeos, placas y recuerdos de viaje del liderazgo lasallista.","zh-CN":"校长纪念品收藏位于 DLSU-D 的 AEA-IRC：奖杯、牌匾以及拉萨尔领导者的旅行纪念品。"},
  {"en":"Nine former presidents scroll by on Home. Tap a face to get to know about them!","tl":"Siyam na dating pangulo ang dumadaan sa Home. I-tap ang isang mukha para makilala sila!","es":"Nueve expresidentes desfilan en la página de inicio. ¡Toca un rostro para conocerlos!","zh-CN":"首页上滚动展示着九位前任校长。点一下头像，认识他们吧！"},
  {"en":"AEA-IRC's facade is a larger replica of the Aguinaldo Shrine in Kawit, home of Gen. Emilio Aguinaldo.","tl":"Ang harapan ng AEA-IRC ay mas malaking replika ng Aguinaldo Shrine sa Kawit, ang tahanan ni Hen. Emilio Aguinaldo.","es":"La fachada del AEA-IRC es una réplica más grande del Santuario Aguinaldo en Kawit, hogar del Gral. Emilio Aguinaldo.","zh-CN":"AEA-IRC 的外立面是甲米地 Kawit 阿奎纳多圣殿的放大复制品，那里是埃米利奥·阿奎纳多将军的故居。"},
  {"en":"The library building was Br. Andrew Gonzales's brainchild, inaugurated on April 30, 1992.","tl":"Ang gusali ng aklatan ay ideya ni Br. Andrew Gonzales, at pinasinayaan noong Abril 30, 1992.","es":"El edificio de la biblioteca fue idea del H. Andrew Gonzales y se inauguró el 30 de abril de 1992.","zh-CN":"图书馆大楼由 Andrew Gonzales 修士构想，于 1992 年 4 月 30 日落成启用。"},
  {"en":"In 1977 it began as a classroom-sized library with just two staff. Today it's a cultural landmark.","tl":"Noong 1977, nagsimula ito bilang aklatang kasinlaki ng isang silid-aralan na may dalawang kawani lang. Ngayon, isa na itong pangkulturang palatandaan.","es":"En 1977 comenzó como una biblioteca del tamaño de un aula con solo dos empleados. Hoy es un referente cultural.","zh-CN":"1977 年，它只是一间教室大小、仅有两名员工的图书馆。如今，它已成为一处文化地标。"},
  {"en":"Sulyap Lasalyano is web-based AR: open it in your mobile browser. Nothing to install!","tl":"Web-based AR ang Sulyap Lasalyano: buksan lang sa browser ng iyong phone. Walang kailangang i-install!","es":"Sulyap Lasalyano es realidad aumentada en la web: ábrelo en el navegador de tu móvil. ¡No hay que instalar nada!","zh-CN":"Sulyap Lasalyano 是基于网页的 AR：用手机浏览器打开即可，无需安装！"},
  {"en":"Made for students, faculty, staff & visitors who want heritage that feels alive, not just labels on glass. ✨","tl":"Ginawa para sa mga estudyante, guro, kawani at bisita na gustong maranasan ang pamanang buhay, hindi lang mga label sa salamin. ✨","es":"Hecho para estudiantes, docentes, personal y visitantes que quieren un patrimonio que se sienta vivo, no solo etiquetas tras un cristal. ✨","zh-CN":"为学生、教职员工和访客打造，让文化遗产鲜活起来，而不只是玻璃柜上的标签。✨"},
  {"en":"It supports UN SDG 11.4: using technology to protect and promote cultural heritage.","tl":"Sinusuportahan nito ang UN SDG 11.4: paggamit ng teknolohiya para protektahan at itaguyod ang pamanang pangkultura.","es":"Apoya el ODS 11.4 de la ONU: usar la tecnología para proteger y promover el patrimonio cultural.","zh-CN":"它支持联合国可持续发展目标 11.4：利用科技保护和弘扬文化遗产。"},
  {"en":"Live Scan is the heart of the system: a custom-trained YOLOv8 model that recognizes memorabilia in real time.","tl":"Ang Live Scan ang puso ng sistema: isang YOLOv8 model na espesyal na sinanay para makilala ang mga memorabilia nang real time.","es":"Live Scan es el corazón del sistema: un modelo YOLOv8 entrenado a medida que reconoce los objetos en tiempo real.","zh-CN":"实时扫描是系统的核心：一个专门训练的 YOLOv8 模型，可实时识别纪念品。"},
  {"en":"Tip: if an item isn't recognized, try a different angle or better lighting.","tl":"Tip: kung hindi makilala ang isang item, subukan ang ibang anggulo o mas maliwanag na ilaw.","es":"Consejo: si un objeto no se reconoce, prueba con otro ángulo o con mejor iluminación.","zh-CN":"提示：如果物品没有被识别，换个角度或改善光线再试试。"},
  {"en":"The Knowledge Graph links AEA-IRC, DLSU-D, presidents, years & artifacts. Circles and lines tell the story.","tl":"Pinag-uugnay ng Knowledge Graph ang AEA-IRC, DLSU-D, mga pangulo, taon at artifact. Ang mga bilog at linya ang nagkukuwento.","es":"El Grafo de Conocimiento conecta el AEA-IRC, la DLSU-D, los presidentes, los años y los objetos. Círculos y líneas cuentan la historia.","zh-CN":"知识图谱将 AEA-IRC、DLSU-D、校长、年份和文物连接在一起。圆点和连线讲述着它们的故事。"},
  {"en":"Meet Pat Riotik, your floating site guide. Ask why these items matter or who can visit the museum.","tl":"Kilalanin si Pat Riotik, ang lumulutang mong gabay sa site. Itanong kung bakit mahalaga ang mga item o kung sino ang puwedeng bumisita sa museo.","es":"Conoce a Pat Riotik, tu guía flotante del sitio. Pregúntale por qué estos objetos son importantes o quién puede visitar el museo.","zh-CN":"认识一下 Pat Riotik，你的悬浮网站向导。可以问问这些物品为何重要，或者谁可以参观博物馆。"},
  {"en":"A thesis by Lagajino, Ricafrente & Capistrano, BS Computer Science, Specializing in Intelligent Systems.","tl":"Isang tesis nina Lagajino, Ricafrente at Capistrano, BS Computer Science, Specializing in Intelligent Systems.","es":"Una tesis de Lagajino, Ricafrente y Capistrano, Licenciatura en Ciencias de la Computación, especialidad en Sistemas Inteligentes.","zh-CN":"本作品是 Lagajino、Ricafrente 与 Capistrano 的毕业论文，计算机科学学士，智能系统方向。"},
  {"en":"Are you onsite at the museum? Hit \"Scan artifacts now!\" or explore from anywhere on Home. 🔍","tl":"Nasa museo ka ba ngayon? Pindutin ang \"Scan artifacts now!\" o mag-explore mula saanman sa Home. 🔍","es":"¿Estás en el museo? Pulsa \"Scan artifacts now!\" o explora desde cualquier lugar en la página de inicio. 🔍","zh-CN":"你在博物馆现场吗？点击“Scan artifacts now!”，或在首页随时随地探索。🔍"}
]

function factKey() {
  const lang = typeof window.pmLang === 'function' ? window.pmLang() : 'en'
  if (lang === 'fil' || lang === 'tl') return 'tl'
  if (lang === 'zh' || lang === 'zh-CN') return 'zh-CN'
  if (lang === 'es') return 'es'
  return 'en'
}

function factLine(row) {
  const key = factKey()
  return (row && (row[key] || row.en)) || ''
}

function rotateFacts(card) {
  if (!card) return () => {}
  const body = card.querySelector('.pwa-fact-body')
  const kicker = card.querySelector('.pwa-fact-kicker')
  if (!body || !FUN_FACTS.length) {
    card.hidden = true
    return () => {}
  }
  let i = 0
  let fadeTimer = 0
  const paintFact = () => {
    if (kicker) kicker.textContent = t('pwa.fact.kicker', 'Did you know?')
    body.textContent = factLine(FUN_FACTS[i])
  }
  paintFact()
  body.style.opacity = '1'
  card.hidden = false
  document.addEventListener('langchange', paintFact)
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  if (reduced || FUN_FACTS.length < 2) {
    return () => {
      document.removeEventListener('langchange', paintFact)
      card.hidden = true
    }
  }
  const timer = setInterval(() => {
    i = (i + 1) % FUN_FACTS.length
    card.classList.add('is-fade')
    fadeTimer = setTimeout(() => {
      body.textContent = factLine(FUN_FACTS[i])
      card.classList.remove('is-fade')
    }, 280)
  }, 3000)
  return () => {
    clearInterval(timer)
    clearTimeout(fadeTimer)
    document.removeEventListener('langchange', paintFact)
    card.classList.remove('is-fade')
    card.hidden = true
  }
}

function codeFromUrl(url) {
  const path = String(url || '').split('?')[0]
  const match = path.match(/\/([A-Za-z0-9]+)\.glb$/i)
  return match ? match[1].toUpperCase() : String(url || '')
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function fetchModel(cache, url) {
  let lastErr
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const res = await fetch(url, { credentials: 'omit' })
      if (!res.ok) throw new Error('http ' + res.status)
      const buf = await res.arrayBuffer()
      await cache.put(url, new Response(buf, { status: res.status, statusText: res.statusText, headers: res.headers }))
      return buf.byteLength
    } catch (err) {
      lastErr = err
      if (attempt < 3) await wait([2000, 5000, 10000][attempt])
    }
  }
  throw lastErr
}

async function responseBytes(res) {
  const n = Number(res && res.headers && res.headers.get('content-length'))
  return Number.isFinite(n) && n > 0 ? n : 0
}

const OFFLINE_DISMISS_KEY = 'sl_offline_banner'

function offlineDismissed() {
  try {
    return sessionStorage.getItem(OFFLINE_DISMISS_KEY) === '1'
  } catch {
    return false
  }
}

function mount() {
  const offline = document.createElement('div')
  offline.className = 'pwa-offline'
  offline.hidden = navigator.onLine || offlineDismissed()
  offline.setAttribute('role', 'status')
  const title = document.createElement('b')
  const detail = document.createElement('span')
  const close = document.createElement('button')
  close.type = 'button'
  close.className = 'pwa-offline-close'
  close.setAttribute('aria-label', 'Close')
  close.textContent = '×'
  offline.append(title, detail, close)

  const tools = document.createElement('div')
  tools.className = 'pwa-tools'
  const actions = document.createElement('div')
  actions.className = 'pwa-actions'
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'pwa-download'
  button.id = 'pwaDownload'
  const remove = document.createElement('button')
  remove.type = 'button'
  remove.className = 'pwa-remove'
  remove.id = 'pwaRemove'
  remove.disabled = true
  const where = document.createElement('p')
  where.className = 'pwa-where'
  where.id = 'pwaWhere'
  button.setAttribute('aria-describedby', 'pwaWhere')
  remove.setAttribute('aria-describedby', 'pwaWhere')
  const progress = document.createElement('p')
  progress.className = 'pwa-progress'
  progress.id = 'pwaProgress'
  const fact = document.createElement('div')
  fact.className = 'pwa-fact'
  fact.id = 'pwaFact'
  fact.hidden = true
  const factKicker = document.createElement('p')
  factKicker.className = 'pwa-fact-kicker'
  const factBody = document.createElement('p')
  factBody.className = 'pwa-fact-body'
  fact.append(factKicker, factBody)
  const langNote = document.createElement('p')
  langNote.className = 'pwa-lang'
  langNote.id = 'pwaLangNote'
  langNote.hidden = true
  actions.append(button, remove)
  tools.append(actions, where, fact, progress, langNote)

  let busy = false
  let packTotal = 0
  let packCached = 0
  let failedCodes = []

  const paintDownload = () => {
    if (busy) return
    if (failedCodes.length) {
      button.disabled = false
      button.classList.remove('is-saved')
      button.textContent = fill(
        'pwa.download.retry',
        "{count} couldn't download — Retry",
        { count: failedCodes.length },
      )
      return
    }
    const saved = packTotal > 0 && packCached >= packTotal
    button.classList.toggle('is-saved', saved)
    if (saved) {
      button.disabled = true
      button.textContent = fill(
        'pwa.saved',
        '3D models saved for offline ({n}/{total})',
        { n: packTotal, total: packTotal },
      )
    } else if (packCached > 0 && packTotal > 0) {
      button.disabled = false
      button.textContent = fill(
        'pwa.continue',
        'Continue download ({n}/{total})',
        { n: packCached, total: packTotal },
      )
    } else {
      button.disabled = false
      button.textContent = t('pwa.download', 'Download all assets')
    }
  }

  const paint = () => {
    title.textContent = t('pwa.offline', 'You are offline')
    detail.textContent = t(
      'pwa.offline.detail',
      'Saved pages, catalog text, and images still open. 3D models you already viewed open too.',
    )
    paintDownload()
    const kicker = fact.querySelector('.pwa-fact-kicker')
    if (kicker) kicker.textContent = t('pwa.fact.kicker', 'Did you know?')
    remove.textContent = t('pwa.remove', 'Remove saved models')
    where.textContent = t(
      'pwa.savedNote',
      'Saved in this browser — reloading is safe. Clearing browser data removes them.',
    )
    if (!langNote.hidden) langNote.textContent = t('pwa.catalogLang', 'These catalog records are archived in English.')
  }
  paint()

  document.body.prepend(offline)
  const setOffline = (on) => {
    offline.hidden = offlineDismissed() || !on
  }
  close.addEventListener('click', () => {
    try {
      sessionStorage.setItem(OFFLINE_DISMISS_KEY, '1')
    } catch {
    }
    offline.hidden = true
  })
  addEventListener('offline', () => setOffline(true))
  addEventListener('online', () => setOffline(false))
  document.addEventListener('langchange', paint)

  const attachTools = () => {
    const slot = document.getElementById('settingsPwa')
    if (!slot) return false
    slot.append(tools)
    return true
  }
  if (!attachTools()) {
    document.addEventListener('sl-settings-ready', attachTools, { once: true })
  }
  document.addEventListener('catalogarchived', () => {
    langNote.hidden = false
    paint()
  })

  const syncState = () => loadPack().then(async (pack) => {
    packTotal = pack.urls.length
    packCached = await countPackCached(pack.urls)
    remove.disabled = packCached === 0
    paint()
    return packCached
  }).catch(async () => {
    packCached = await countModelCache()
    packTotal = 0
    remove.disabled = packCached === 0
    paint()
    return packCached
  })
  syncState()

  button.addEventListener('click', () => {
    if (busy || button.disabled) return
    busy = true
    button.disabled = true
    button.classList.remove('is-saved')
    failedCodes = []
    remove.disabled = true
    downloadModels(progress, button, fact).then((failed) => {
      failedCodes = Array.isArray(failed) ? failed : []
      if (failedCodes.length) console.warn('GLB download failed', failedCodes)
    }).finally(() => {
      busy = false
      syncState()
    })
  })
  remove.addEventListener('click', () => {
    if (busy) return
    if (!window.confirm(t(
      'pwa.remove.confirm',
      'Remove all saved 3D models from this browser? This frees space, but they will need a connection to open again.',
    ))) return
    busy = true
    button.disabled = true
    button.classList.remove('is-saved')
    remove.disabled = true
    remove.textContent = t('pwa.remove.busy', 'Removing saved models…')
    clearModelCache().then((ok) => {
      packCached = 0
      failedCodes = []
      progress.textContent = t(
        ok ? 'pwa.remove.done' : 'pwa.remove.empty',
        ok ? 'Saved models were removed from this browser.' : 'No saved models in this browser.',
      )
    }).finally(() => {
      busy = false
      syncState()
    })
  })
}

async function storageFree() {
  if (!navigator.storage || !navigator.storage.estimate) return null
  try {
    const estimate = await navigator.storage.estimate()
    if (!estimate || !Number.isFinite(estimate.quota)) return null
    return Math.max(0, estimate.quota - (estimate.usage || 0))
  } catch {
    return null
  }
}

async function downloadModels(progress, button, fact) {
  button.textContent = t('pwa.download.busy', 'Saving models on this device…')
  await persistStorage()
  let pack
  try {
    pack = await loadPack()
  } catch {
    progress.textContent = t('pwa.download.needOnline', 'Connect once to save models for offline use.')
    return
  }
  const urls = pack.urls
  const free = await storageFree()
  progress.textContent = fill(
    'pwa.download.estimate',
    'Full set is about {size}. About {free} is free for this site.',
    {
      size: formatBytes(pack.bytes),
      free: free == null ? t('pwa.bytesUnknown', 'an unknown amount') : formatBytes(free),
    },
  )
  if (!navigator.onLine && urls.length) {
    const cache = await caches.open(MODEL_CACHE)
    const first = await cache.match(urls[0]) || await cache.match(urls[0], { ignoreSearch: true })
    if (!first) {
      progress.textContent = t('pwa.download.needOnline', 'Connect once to save models for offline use.')
      return
    }
  }
  const cache = await caches.open(MODEL_CACHE)
  const stopFacts = rotateFacts(fact)
  let done = 0
  let bytes = 0
  const failed = []
  try {
    for (const url of urls) {
      try {
        const hit = await cache.match(url) || await cache.match(url, { ignoreSearch: true })
        if (hit) {
          bytes += await responseBytes(hit)
        } else {
          bytes += await fetchModel(cache, url)
        }
        done += 1
      } catch (err) {
        failed.push(codeFromUrl(url))
        console.warn('GLB download failed', codeFromUrl(url), err && err.message)
      }
      progress.textContent = fill('pwa.download.progress', '{done}/{total} · {size}', {
        done,
        total: urls.length,
        size: formatBytes(bytes),
      })
    }
    for (const url of pack.light || []) {
      try {
        const hit = await cache.match(url) || await cache.match(url, { ignoreSearch: true })
        if (!hit) await fetchModel(cache, url)
      } catch {
        console.warn('GLB light preview failed', codeFromUrl(url))
      }
    }
    progress.textContent = t('pwa.download.scan', 'Saving scan model…')
    const scanCache = await caches.open(SCAN_CACHE)
    for (const url of SCAN_URLS) {
      try {
        const hit = await scanCache.match(url) || await scanCache.match(url, { ignoreSearch: true })
        if (!hit) await fetchModel(scanCache, url)
      } catch {
        console.warn('Scan asset cache failed', url)
      }
    }
    if (!failed.length) {
      progress.textContent = fill(
        'pwa.download.done',
        'All {total} models are saved in this browser, not in Downloads.',
        { total: urls.length },
      )
    }
    return failed
  } finally {
    stopFacts()
  }
}

if ('serviceWorker' in navigator) {
  const hadController = Boolean(navigator.serviceWorker.controller)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || window.__pwaReloaded) return
    window.__pwaReloaded = true
    location.reload()
  })
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { type: 'module', updateViaCache: 'none' }).catch(() => {})
  })
}

if (document.body) mount()
else document.addEventListener('DOMContentLoaded', mount)
