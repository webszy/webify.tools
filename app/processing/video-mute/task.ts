export interface MuteTask {
  id: number
  signal: AbortSignal
}

/**
 * One in-flight media task. `cancel` and `invalidate` bump the generation so
 * a late callback from the old task cannot publish its result.
 */
export function createMuteTasks() {
  let generation = 0
  let running = false
  let controller: AbortController | undefined
  return {
    get running() {
      return running
    },
    start(): MuteTask | undefined {
      if (running) return undefined
      controller?.abort()
      controller = new AbortController()
      running = true
      generation += 1
      return { id: generation, signal: controller.signal }
    },
    isCurrent(id: number) {
      return running && id === generation
    },
    finish(id: number) {
      if (id !== generation) return
      running = false
      controller = undefined
    },
    cancel() {
      generation += 1
      running = false
      controller?.abort()
      controller = undefined
    },
    invalidate() {
      generation += 1
      running = false
      controller?.abort()
      controller = undefined
    },
  }
}
