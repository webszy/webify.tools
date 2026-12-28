import type { MemoryEstimate } from '../../processing/local-llm-hardware/engine'

// Raw values only. Never bind arbitrary search text, localized labels or source URLs.
export function estimateAttributes(
  estimate: MemoryEstimate, model: string, quantization: string, parameterCount?: number,
) {
  return {
    'data-agent-model': model,
    'data-agent-quantization': quantization,
    'data-agent-parameter-count': parameterCount,
    'data-agent-weight-gib': estimate.weight?.giB,
    'data-agent-weight-source': estimate.weight?.source,
    'data-agent-kv-cache-gib': estimate.kvCacheGiB,
    'data-agent-overhead-gib': estimate.overheadGiB,
    'data-agent-total-gib': estimate.totalGiB,
    'data-agent-available-gib': estimate.availableGiB,
    'data-agent-remaining-gib': estimate.remainingGiB,
    'data-agent-status': estimate.status,
    'data-agent-issues': estimate.issues.join(',') || undefined,
  }
}
