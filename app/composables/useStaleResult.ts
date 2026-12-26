export function useStaleResult<Result>(result: Readonly<Ref<Result | null>>, differs: (output: Result) => boolean) {
  const stale = ref(false)
  watch([result, () => result.value !== null && differs(result.value)], ([current, changed], [previous]) => {
    if (current !== previous || changed) stale.value = changed
  }, { flush: 'sync', immediate: true })
  return stale
}
