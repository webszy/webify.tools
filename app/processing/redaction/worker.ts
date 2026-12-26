import entry from './redaction.worker.ts?worker&url'

export function createRedactionWorker(): Worker {
  const url = new URL(entry, location.origin)
  if (url.origin !== location.origin) throw new Error('worker-origin')
  // A direct /_nuxt/ worker entry is outside the locale's privacy-tools scope.
  // A local bootstrap inherits the page controller for the real module import.
  const controlled = navigator.serviceWorker?.controller?.scriptURL.startsWith(location.origin + '/sensitive-redactor-sw.js?')
  const bootstrap = controlled ? URL.createObjectURL(new Blob(['import ' + JSON.stringify(url.href)], { type: 'text/javascript' })) : null
  try {
    const worker = new Worker(bootstrap ?? url, { type: 'module' })
    worker.addEventListener('error', () => window.dispatchEvent(new Event('redaction-worker-error')), { once: true })
    return worker
  }
  finally { if (bootstrap) URL.revokeObjectURL(bootstrap) }
}
