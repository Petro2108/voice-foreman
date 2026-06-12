const CACHE = 'vf-v1'
const OFFLINE_QUEUE_KEY = 'vf-offline-queue'

// Кэшируем статику при установке
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(['/', '/dashboard', '/offline.html']))
  )
  self.skipWaiting()
})

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    )
  )
  self.clients.claim()
})

// Fetch: network-first для API, cache-first для статики
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url)

  if (url.pathname.startsWith('/api/') || url.hostname.includes('supabase')) {
    e.respondWith(
      fetch(e.request).catch(() =>
        new Response(JSON.stringify({ error: 'offline' }), {
          status: 503,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    )
    return
  }

  e.respondWith(
    caches.match(e.request).then(cached => cached || fetch(e.request))
  )
})

// Background Sync — отправляем накопленные отчёты
self.addEventListener('sync', e => {
  if (e.tag === 'sync-reports') {
    e.waitUntil(syncOfflineReports())
  }
})

async function syncOfflineReports() {
  const db = await openDB()
  const tx = db.transaction('queue', 'readwrite')
  const store = tx.objectStore('queue')
  const items = await promisify(store.getAll())

  for (const item of items) {
    try {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(item.data),
      })
      if (res.ok) {
        const delTx = db.transaction('queue', 'readwrite')
        delTx.objectStore('queue').delete(item.id)
      }
    } catch {
      // Оставляем в очереди — попробуем при следующей синхронизации
    }
  }
}

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('vf-offline', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('queue', { keyPath: 'id', autoIncrement: true })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

function promisify(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
