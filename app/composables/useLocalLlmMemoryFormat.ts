import { fill } from '~/i18n/translate'
import type { FitStatus, ModelCandidate } from '~/processing/local-llm-hardware/engine'

const fitStyles = {
  fits: { color: 'success', text: 'text-green-800' },
  tight: { color: 'warning', text: 'text-amber-900' },
  'too-large': { color: 'error', text: 'text-red-800' },
  insufficient: { color: 'neutral', text: 'text-slate-700' },
} as const satisfies Record<FitStatus, { color: string, text: string }>

export function fitBadge(status: FitStatus) {
  const { color, text } = fitStyles[status]
  return { color, variant: 'subtle' as const, ui: { base: `whitespace-normal leading-tight ${text}` } }
}

export type LocalLlmResultRow = Omit<ModelCandidate, 'model'> & { model?: ModelCandidate['model'] }

export function useLocalLlmMemoryFormat() {
  const { htmlLang, messages } = useI18n()
  const copy = computed(() => messages.value.tools['local-llm-hardware-calculator'].ui)
  const numbers = computed(() => new Intl.NumberFormat(htmlLang.value, { maximumFractionDigits: 2 }))
  const memoryNumbers = computed(() => new Intl.NumberFormat(htmlLang.value, { minimumFractionDigits: 2, maximumFractionDigits: 2 }))
  const formatNumber = (number: number) => numbers.value.format(number)
  const formatMemory = (number: number | null) => number === null ? '—' : `${memoryNumbers.value.format(number)} GiB`
  const formatRemaining = (number: number | null) => number !== null && number < 0
    ? fill(copy.value.shortfall, { memory: formatMemory(-number) })
    : formatMemory(number)

  const columns = ['model', 'parameters', 'quantization', 'weight', 'cacheMemory', 'total', 'remaining', 'statusColumn'] as const

  function rowValues({ model, quantization, estimate }: LocalLlmResultRow): Record<typeof columns[number], string> {
    return {
      model: model?.name ?? '',
      parameters: model ? `${formatNumber(model.parameterCount / 1e9)}B` : '',
      quantization,
      weight: formatMemory(estimate.weight?.giB ?? null),
      cacheMemory: formatMemory(estimate.kvCacheGiB),
      total: formatMemory(estimate.totalGiB),
      remaining: formatRemaining(estimate.remainingGiB),
      statusColumn: copy.value.status[estimate.status],
    }
  }

  return { copy, columns, rowValues, formatNumber, formatMemory, formatRemaining }
}
