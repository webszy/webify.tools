type OfflineTool = 'sensitive-redactor' | 'video-loudness'

function scriptUrl(tool: OfflineTool, build: string) {
  return location.origin + '/' + tool + '-sw.js?build=' + encodeURIComponent(build)
}

export async function offlineController(tool: OfflineTool, build: string, scope: string) {
  if (!window.isSecureContext || !navigator.serviceWorker || !/^[\w-]+$/.test(build)) return null
  const url = scriptUrl(tool, build)
  const service = navigator.serviceWorker
  if (service.controller?.scriptURL === url && service.controller.state === 'activated') return service.controller
  if (!navigator.onLine) return null
  const registration = await service.register(url, { scope, updateViaCache: 'none' })
  const worker = [registration.installing, registration.waiting, registration.active].find(candidate => candidate?.scriptURL === url)
  if (!worker) return null
  // During an upgrade registration.active can still be the previous build.
  return new Promise<ServiceWorker | null>((resolve) => {
    function finish(result: ServiceWorker | null) {
      clearTimeout(timer)
      service.removeEventListener('controllerchange', check)
      worker?.removeEventListener('statechange', check)
      resolve(result)
    }
    function check() {
      if (worker?.state === 'redundant') finish(null)
      else if (worker?.state === 'activated' && service.controller === worker) finish(worker)
    }
    const timer = setTimeout(() => finish(null), 15_000)
    service.addEventListener('controllerchange', check)
    worker.addEventListener('statechange', check)
    check()
  })
}

export function requestCache(worker: ServiceWorker, type: string, urls: Set<string>, timeout: number) {
  return new Promise<boolean>((resolve) => {
    const channel = new MessageChannel()
    const timer = setTimeout(() => { channel.port1.close(); resolve(false) }, timeout)
    channel.port1.onmessage = ({ data }) => {
      clearTimeout(timer)
      channel.port1.close()
      resolve(data === true && navigator.serviceWorker.controller === worker)
    }
    worker.postMessage({ type, urls: [...urls] }, [channel.port2])
  })
}

/** Each SW commits its page last. The local request header lists its public dependencies. */
export async function offlineAvailable(tool: OfflineTool, build: string): Promise<boolean> {
  try {
    const worker = navigator.serviceWorker?.controller
    if (worker?.scriptURL !== scriptUrl(tool, build) || worker.state !== 'activated' || location.search) return false
    const name = 'webify-' + tool + '-' + build
    if (!await caches.has(name)) return false
    const entries = await (await caches.open(name)).keys()
    const page = entries.find(entry => entry.url === location.origin + location.pathname)
    const required = page?.headers.get('x-webify-required')
    if (!required || worker !== navigator.serviceWorker.controller) return false
    const paths = new Set(entries.map(entry => new URL(entry.url).pathname))
    return required.split(' ').every(path => paths.has(path))
  }
  catch { return false }
}
