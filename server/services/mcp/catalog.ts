import { getExecutionRecipe, type ExecutionRecipe } from '~~/app/agent/recipe'
import { discoverable, registration } from '~~/app/agent/registry'
import type { Locale } from '~~/app/config/locales'
import { tools } from '~~/app/data/tools'

// Only the card's two short fields are extracted from each app/i18n catalog.
// catalog.test.ts checks all locales against the originals without bundling the full catalogs here.
const summaries = {
  'compress-image': {
    'en': { name: 'Compress Image', description: 'Compress JPEG, WebP, and PNG images directly in your browser.' },
    'zh-cn': { name: '压缩图片', description: '在浏览器中压缩 JPEG、WebP 和 PNG 图片。' },
    'zh-tw': { name: '壓縮圖片', description: '在瀏覽器中直接壓縮 JPEG、WebP 與 PNG 圖片。' },
    'ja': { name: '画像を圧縮', description: 'JPEG、WebP、PNG をブラウザで圧縮できます。' },
    'es': { name: 'Comprimir imagen', description: 'Comprime imágenes JPEG, WebP y PNG directamente en tu navegador.' },
  },
  'resize-image': {
    'en': { name: 'Resize Image', description: 'Resize image dimensions directly in your browser.' },
    'zh-cn': { name: '调整图片尺寸', description: '在浏览器中调整图片的宽高。' },
    'zh-tw': { name: '調整圖片尺寸', description: '在瀏覽器中直接調整圖片尺寸。' },
    'ja': { name: '画像をリサイズ', description: '画像の幅と高さをブラウザで変更できます。' },
    'es': { name: 'Cambiar tamaño de imagen', description: 'Cambia las dimensiones de la imagen directamente en tu navegador.' },
  },
  'convert-image': {
    'en': { name: 'Image Converter', description: 'Convert images between common formats directly in your browser.' },
    'zh-cn': { name: '图片转换', description: '在浏览器中转换常见图片格式。' },
    'zh-tw': { name: '圖片轉換', description: '在瀏覽器中直接在常見格式之間轉換圖片。' },
    'ja': { name: '画像変換', description: '一般的な形式のあいだで画像を変換できます。' },
    'es': { name: 'Convertidor de imágenes', description: 'Convierte imágenes entre formatos habituales directamente en tu navegador.' },
  },
  'merge-pdf': {
    'en': { name: 'Merge PDF', description: 'Combine multiple PDF files into one.' },
    'zh-cn': { name: '合并 PDF', description: '把多个 PDF 合并成一个。' },
    'zh-tw': { name: '合併 PDF', description: '將多個 PDF 檔案合併為一個。' },
    'ja': { name: 'PDF を結合', description: '複数の PDF を 1 つにまとめます。' },
    'es': { name: 'Combinar PDF', description: 'Combina varios archivos PDF en uno.' },
  },
  'exif-viewer': {
    'en': { name: 'EXIF Viewer', description: 'View EXIF and image metadata directly in your browser.' },
    'zh-cn': { name: 'EXIF 查看器', description: '在浏览器中查看 EXIF 和图片元数据。' },
    'zh-tw': { name: 'EXIF 檢視器', description: '在瀏覽器中直接查看 EXIF 與圖片中繼資料。' },
    'ja': { name: 'EXIF ビューア', description: 'EXIF と画像メタデータをブラウザで確認できます。' },
    'es': { name: 'Visor de EXIF', description: 'Consulta EXIF y los metadatos de la imagen directamente en tu navegador.' },
  },
  'video-trimmer': {
    'en': { name: 'Video Trimmer', description: 'Trim videos directly in your browser. No uploads required.' },
    'zh-cn': { name: '视频裁剪', description: '直接在浏览器中裁剪视频，无需上传。' },
    'zh-tw': { name: '影片裁剪', description: '直接在瀏覽器中裁剪影片，無須上傳。' },
    'ja': { name: '動画トリミング', description: 'ブラウザ内で動画をトリミング。アップロードは不要です。' },
    'es': { name: 'Recortador de videos', description: 'Recorta videos directamente en tu navegador. Sin subir archivos.' },
  },
} satisfies Record<ExecutionRecipe['toolId'], Record<Locale, { name: string, description: string }>>

type RecipeLookup =
  | { ok: true, value: { url: string, recipe: ExecutionRecipe } }
  | { ok: false, error: 'unknown_tool' | 'unsupported_tool' | 'recipe_not_available' | 'invalid_recipe' | 'unsupported_recipe_version' }

export function lookupRecipe(toolId: string, locale: Locale, local = false): RecipeLookup {
  if (!tools.some(tool => tool.id === toolId)) return { ok: false, error: 'unknown_tool' }
  const entry = registration(toolId)
  if (!entry || !discoverable(entry.status, local) || !Object.hasOwn(summaries, toolId)) return { ok: false, error: 'unsupported_tool' }

  // Phase 4 already validates the complete recipe and returns an independent copy.
  const found = getExecutionRecipe(toolId, locale)
  if (!found.ok) {
    if (found.error === 'unsupported_recipe_version') return { ok: false, error: found.error }
    if (found.error === 'unsupported_tool') return { ok: false, error: 'recipe_not_available' }
    return { ok: false, error: 'invalid_recipe' }
  }
  const { recipe } = found
  if (recipe.toolId !== toolId || recipe.page.locale !== locale) return { ok: false, error: 'invalid_recipe' }
  const url = new URL('https://webify.tools')
  url.pathname = recipe.page.path
  url.searchParams.set('mode', recipe.page.mode)
  return { ok: true, value: { url: url.href, recipe } }
}

export function listTools(locale: Locale, local = false) {
  const available = tools.flatMap((tool) => {
    if (!Object.hasOwn(summaries, tool.id)) return []
    const lookup = lookupRecipe(tool.id, locale, local)
    if (!lookup.ok) return []
    const { url, recipe } = lookup.value
    return [{
      toolId: recipe.toolId,
      ...summaries[recipe.toolId][locale],
      category: tool.category,
      executionMode: recipe.executionMode,
      agentModeSupported: recipe.page.mode === 'agent',
      ...(recipe.schemaVersion !== '1' && { schemaVersion: recipe.schemaVersion }),
      contractVersion: recipe.contractVersion,
      recipeVersion: recipe.recipeVersion,
      availability: 'ready' as const,
      url,
    }]
  })
  return { tools: available }
}
