/** Called by listing pages, never by individual cards. */
export function useToolStats() {
  return useFetch<Record<string, number>>('/api/tool-stats', {
    key: 'tool-stats',
    server: false,
    lazy: true,
    retry: 0,
    timeout: 5000,
  })
}
