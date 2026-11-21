import type { Locale } from '../config/locales'
import type { ToolCopy } from './en'

type Answer = { question: string, answer: string }
type Guide = {
  heading: string
  howTitle: string
  steps: { upload: string, refine: string, save: string }
  formatsTitle: string
  formatsBody: string
  methodTitle: string
  methodBody: string
  faqTitle: string
  faq: { extraction: Answer, copy: Answer, count: Answer, privacy: Answer }
  related: string
}
type Tool = ToolCopy & { facts: NonNullable<ToolCopy['facts']>, content: Guide }

export const paletteTools = {
  en: {
    name: 'Palette Extractor',
    description: 'Find the main colors in a photo or graphic and turn them into a palette.',
    keywords: 'image color palette extractor dominant color photo palette',
    detail: 'HEX, RGB, HSL · Up to 12 colors', badge: '',
    seoTitle: 'Image Color Palette Extractor — Free Online | Webify',
    seoDescription: 'Extract beautiful color palettes from JPG, PNG, and WebP images. Copy HEX, RGB, and HSL colors or export your palette. Free and private.',
    facts: {
      input: 'One static JPG, JPEG, PNG or WebP image.',
      output: 'Up to 12 sRGB colors. Copy HEX, RGB or HSL, or download CSS, JSON or a PNG color chart.',
      how: 'Choose an image, adjust the color count or white filter, then copy the color values or download the palette.',
      limitations: 'Up to 25 MiB, 16 megapixels and 8192 pixels on the longest side. Color order estimates how prominent the colors are in the sample.',
    },
    content: {
      heading: 'Extract Color Palettes from Images',
      howTitle: 'How to Extract Colors from an Image',
      steps: { upload: 'Choose or drop an image. The palette appears automatically.', refine: 'Set the color count and decide whether to skip near-white pixels.', save: 'Choose HEX, RGB or HSL to copy, or export a CSS, JSON or PNG file.' },
      formatsTitle: 'Supported Image Formats',
      formatsBody: 'Use static JPG, JPEG, PNG or WebP files. PNG and WebP can have transparent backgrounds.',
      methodTitle: 'How Color Extraction Works',
      methodBody: 'The tool samples the image and groups similar colors in OKLCH. It reports sRGB colors, ordered by their estimated prominence. Fully transparent pixels are skipped, while partly transparent pixels have less weight.',
      faqTitle: 'Palette Extractor FAQ',
      faq: {
        extraction: { question: 'How do I extract colors from an image?', answer: 'Add a photo or graphic and wait for the palette. Adjust the color count or the white filter to refine it.' },
        copy: { question: 'Can I copy HEX and RGB color codes?', answer: 'Yes. Choose HEX, RGB or HSL, then click a swatch to copy its code or select Copy all for the entire palette.' },
        count: { question: 'How many colors can I extract?', answer: 'Choose 4, 6, 8 or 12 colors. If the image has fewer usable colors, the result can contain fewer swatches.' },
        privacy: { question: 'Are my images uploaded to a server?', answer: 'No. The image, sampled pixels and generated palette all stay in your browser.' },
      },
      related: 'Related tools',
    },
  },
  'zh-cn': {
    name: '图片配色提取',
    description: '从照片或图形中找出主要颜色，自动生成调色板。',
    keywords: '图片配色提取 图片取色 调色板生成 主色提取',
    detail: 'HEX、RGB、HSL · 最多 12 色', badge: '',
    seoTitle: '图片配色提取工具 — 在线生成调色板 | Webify',
    seoDescription: '从 JPG、PNG 或 WebP 图片提取配色，复制 HEX、RGB、HSL 色值，或导出 CSS、JSON 和 PNG 色卡。免费，浏览器本地处理。',
    facts: {
      input: '单张静态 JPG、JPEG、PNG 或 WebP 图片。',
      output: '最多 12 种 sRGB 颜色。可复制 HEX、RGB 或 HSL，也可下载 CSS、JSON 或 PNG 色卡。',
      how: '选择图片，调整颜色数量或近白过滤，再复制色值或下载调色板。',
      limitations: '单张图片最多 25 MiB、1600 万像素，最长边不超过 8192 像素。颜色顺序反映样本中估算的代表性。',
    },
    content: {
      heading: '从图片提取配色',
      howTitle: '如何从图片提取颜色',
      steps: { upload: '选择或拖入一张图片，工具会自动生成调色板。', refine: '调整颜色数量，并选择是否忽略接近白色的像素。', save: '选择 HEX、RGB 或 HSL 复制色值，或导出 CSS、JSON、PNG。' },
      formatsTitle: '支持的图片格式', formatsBody: '支持静态 JPG、JPEG、PNG 和 WebP。PNG 和 WebP 可以带透明背景。',
      methodTitle: '颜色提取原理', methodBody: '工具对图片采样，使用 OKLCH 将相近颜色分组，输出按估算代表性排序的 sRGB 色值。完全透明的像素会跳过，半透明像素的权重较低。',
      faqTitle: '图片配色提取常见问题',
      faq: {
        extraction: { question: '如何从图片提取颜色？', answer: '添加照片或图形后，调色板会自动显示。你可以调整颜色数量或近白过滤。' },
        copy: { question: '可以复制 HEX 和 RGB 色值吗？', answer: '可以。选择 HEX、RGB 或 HSL，点击色块复制单个色值，或点击「复制全部」复制整组。' },
        count: { question: '最多可以提取多少种颜色？', answer: '可选 4、6、8 或 12 色。图片中可用颜色较少时，结果也会少一些。' },
        privacy: { question: '图片会上传到服务器吗？', answer: '不会。图片、像素样本和生成的调色板都留在当前浏览器。' },
      },
      related: '相关工具',
    },
  },
  'zh-tw': {
    name: '圖片配色擷取',
    description: '找出照片或圖形的主要顏色，自動建立調色盤。',
    keywords: '圖片配色擷取 圖片取色 調色盤 主色擷取',
    detail: 'HEX、RGB、HSL · 最多 12 色', badge: '',
    seoTitle: '圖片配色擷取工具 — 線上建立調色盤 | Webify',
    seoDescription: '從 JPG、PNG 或 WebP 圖片擷取配色，複製 HEX、RGB、HSL 色碼，或匯出 CSS、JSON 和 PNG 色卡。免費在瀏覽器本機處理。',
    facts: {
      input: '單張靜態 JPG、JPEG、PNG 或 WebP 圖片。',
      output: '最多 12 種 sRGB 顏色。可複製 HEX、RGB 或 HSL，也可下載 CSS、JSON 或 PNG 色卡。',
      how: '選擇圖片，調整顏色數量或近白色過濾，再複製色碼或下載調色盤。',
      limitations: '單張圖片最多 25 MiB、1600 萬像素，長邊最多 8192 像素。顏色排序根據樣本中估計的代表性。',
    },
    content: {
      heading: '從圖片擷取配色',
      howTitle: '如何擷取圖片中的顏色',
      steps: { upload: '選擇或拖曳圖片，系統會自動建立調色盤。', refine: '選擇顏色數量，並決定是否略過接近白色的像素。', save: '選擇 HEX、RGB 或 HSL 複製色碼，或匯出 CSS、JSON、PNG。' },
      formatsTitle: '支援的圖片格式', formatsBody: '支援靜態 JPG、JPEG、PNG 與 WebP。PNG 和 WebP 可使用透明背景。',
      methodTitle: '顏色擷取原理', methodBody: '工具對圖片取樣，用 OKLCH 將相近顏色分組，再依估計的代表性排列 sRGB 顏色。完全透明的像素會略過，半透明像素權重較低。',
      faqTitle: '圖片配色擷取常見問題',
      faq: {
        extraction: { question: '如何擷取圖片中的顏色？', answer: '加入照片或圖形後，調色盤會自動顯示。也可以調整顏色數量或近白色過濾。' },
        copy: { question: '可以複製 HEX 和 RGB 色碼嗎？', answer: '可以。選擇 HEX、RGB 或 HSL，點一下色塊可複製單一色碼，或按「全部複製」。' },
        count: { question: '最多可以擷取多少種顏色？', answer: '可選 4、6、8 或 12 色。若圖片中的可用顏色較少，結果也會較少。' },
        privacy: { question: '圖片會上傳到伺服器嗎？', answer: '不會。圖片、取樣像素與產生的調色盤都留在瀏覽器裡。' },
      },
      related: '相關工具',
    },
  },
  ja: {
    name: '画像の配色抽出',
    description: '写真やイラストの主な色を見つけ、カラーパレットを作成します。',
    keywords: '画像 色抽出 カラーパレット 写真 配色 メインカラー',
    detail: 'HEX・RGB・HSL · 最大 12 色', badge: '',
    seoTitle: '画像から色を抽出する無料カラーパレットツール | Webify',
    seoDescription: 'JPG、PNG、WebP から配色を抽出。HEX、RGB、HSL をコピーし、CSS、JSON、PNG に書き出せます。無料でブラウザー内で処理します。',
    facts: {
      input: '静止画像の JPG、JPEG、PNG、WebP のうち 1 枚。',
      output: '最大 12 色の sRGB カラー。HEX、RGB、HSL のコピーや、CSS、JSON、PNG の保存に対応。',
      how: '画像を選び、色数や白系の除外を設定して、カラーコードをコピーするかパレットを保存します。',
      limitations: '最大 25 MiB、1600 万画素、長辺 8192 ピクセル。色の順番はサンプル内での目立ちやすさの推定値に基づきます。',
    },
    content: {
      heading: '画像からカラーパレットを抽出',
      howTitle: '画像から色を抽出する方法',
      steps: { upload: '画像を選択またはドロップすると、自動でパレットが作成されます。', refine: '色数を選び、白に近い色を除外するか決めます。', save: 'HEX、RGB、HSL のコードをコピーするか、CSS、JSON、PNG で保存します。' },
      formatsTitle: '対応画像形式', formatsBody: '静止画像の JPG、JPEG、PNG、WebP に対応しています。PNG と WebP は透明な背景も使えます。',
      methodTitle: '色抽出の仕組み', methodBody: '画像からピクセルを抽出し、OKLCH で近い色をまとめて、目立ちやすさの推定順に sRGB で表示します。完全に透明なピクセルは除外し、半透明のピクセルは重みを下げます。',
      faqTitle: '配色抽出のよくある質問',
      faq: {
        extraction: { question: '画像から色を抽出するには？', answer: '写真やイラストを追加するとパレットが表示されます。色数と白に近い色の除外は後から変更できます。' },
        copy: { question: 'HEX や RGB のコードをコピーできますか？', answer: 'はい。HEX、RGB、HSL を選び、色見本をクリックしてコピーするか、すべての色を一括でコピーできます。' },
        count: { question: '何色まで抽出できますか？', answer: '4、6、8、12 色から選べます。使える色が少ない画像では、結果の色数も少なくなります。' },
        privacy: { question: '画像はサーバーにアップロードされますか？', answer: 'いいえ。画像、サンプルのピクセル、作成したパレットはブラウザー内にとどまります。' },
      },
      related: '関連ツール',
    },
  },
  es: {
    name: 'Extractor de paletas',
    description: 'Encuentra los colores principales de una imagen y crea una paleta.',
    keywords: 'extraer colores de imagen generar paleta color dominante',
    detail: 'HEX, RGB y HSL · Hasta 12 colores', badge: '',
    seoTitle: 'Extrae paletas de colores de imágenes gratis | Webify',
    seoDescription: 'Extrae colores de JPG, PNG y WebP. Copia los códigos HEX, RGB y HSL o exporta la paleta en CSS, JSON o PNG. Gratis y sin subir archivos.',
    facts: {
      input: 'Una imagen estática JPG, JPEG, PNG o WebP.',
      output: 'Hasta 12 colores sRGB. Copia HEX, RGB o HSL o descarga la paleta en CSS, JSON o PNG.',
      how: 'Elige una imagen, ajusta el número de colores o el filtro de blancos y copia los códigos o descarga la paleta.',
      limitations: 'Hasta 25 MiB, 16 megapíxeles y 8192 píxeles en el lado más largo. El orden estima la relevancia de cada color en la muestra.',
    },
    content: {
      heading: 'Extrae paletas de colores de imágenes',
      howTitle: 'Cómo extraer colores de una imagen',
      steps: { upload: 'Elige o arrastra una imagen para que aparezca la paleta.', refine: 'Ajusta el número de colores y decide si quieres omitir los tonos casi blancos.', save: 'Copia códigos HEX, RGB o HSL, o exporta un archivo CSS, JSON o PNG.' },
      formatsTitle: 'Formatos de imagen compatibles', formatsBody: 'Admite imágenes estáticas JPG, JPEG, PNG y WebP. PNG y WebP pueden tener fondos transparentes.',
      methodTitle: 'Cómo funciona la extracción de colores', methodBody: 'La herramienta toma muestras y agrupa los colores similares en OKLCH. Los muestra en sRGB según su relevancia estimada. Omite los píxeles totalmente transparentes y da menos peso a los semitransparentes.',
      faqTitle: 'Preguntas frecuentes sobre la extracción de paletas',
      faq: {
        extraction: { question: '¿Cómo extraigo colores de una imagen?', answer: 'Añade una foto o un gráfico. La paleta aparece automáticamente y puedes ajustar el número de colores o el filtro de blancos.' },
        copy: { question: '¿Puedo copiar códigos de color HEX y RGB?', answer: 'Sí. Elige HEX, RGB o HSL y pulsa una muestra para copiar su código, o copia todos los colores a la vez.' },
        count: { question: '¿Cuántos colores puedo extraer?', answer: 'Puedes elegir 4, 6, 8 o 12. Si hay menos colores utilizables, la paleta tendrá menos muestras.' },
        privacy: { question: '¿Se suben mis imágenes a un servidor?', answer: 'No. La imagen, los píxeles de la muestra y la paleta se quedan en tu navegador.' },
      },
      related: 'Herramientas relacionadas',
    },
  },
} satisfies Record<Locale, Tool>

const englishUi = {
  upload: 'Drop an image here', formatsHint: 'JPG, PNG or WebP · Up to 25 MiB',
  source: 'Source image', remove: 'Remove', reading: 'Reading image…', extracting: 'Extracting colors…',
  dominant: 'Dominant Color', result: 'Extracted Palette', count: 'Color Count', format: 'Color Format',
  ignoreWhite: 'Ignore near-white colors', copyColor: 'Copy {color}', copyAll: 'Copy All', copied: 'Copied to clipboard',
  export: 'Export {format}', noColor: 'There are no visible colors in this image.', noColorFiltered: 'No visible colors remain after filtering near-white pixels.',
  errors: {
    tooLarge: 'Choose an image under 25 MiB, 16 megapixels and 8192 pixels on its longest side.',
    unsupportedFormat: 'Choose a JPG, PNG or WebP image.', invalidImage: 'This image could not be read. It may be damaged or in an unsupported format.',
    animated: 'Choose a still image. Animated files are unsupported.', singleImage: 'Choose one image at a time.',
    unsupportedBrowser: 'This browser cannot read image pixels.', extractFailed: 'The colors could not be extracted. Try another image.',
    clipboard: 'The clipboard is unavailable. Select a color value to copy it manually.', exportFailed: 'The palette could not be exported. Try again.',
  },
}

export const paletteUi = {
  en: englishUi,
  'zh-cn': {
    upload: '将图片拖到这里', formatsHint: 'JPG、PNG 或 WebP · 最大 25 MiB',
    source: '原图', remove: '移除', reading: '正在读取图片…', extracting: '正在提取颜色…',
    dominant: '主色', result: '提取的调色板', count: '颜色数量', format: '色值格式',
    ignoreWhite: '忽略接近白色的颜色', copyColor: '复制 {color}', copyAll: '复制全部', copied: '已复制到剪贴板',
    export: '导出 {format}', noColor: '这张图片没有可见颜色。', noColorFiltered: '过滤接近白色的像素后，已无可见颜色。',
    errors: {
      tooLarge: '请选择最多 25 MiB、1600 万像素且最长边不超过 8192 像素的图片。',
      unsupportedFormat: '请选择 JPG、PNG 或 WebP 图片。', invalidImage: '无法读取这张图片，文件可能已损坏或格式不受支持。',
      animated: '请选择静态图片，暂不支持动图。', singleImage: '每次请选择一张图片。',
      unsupportedBrowser: '当前浏览器无法读取图片像素。', extractFailed: '提取颜色失败，请换一张图片试试。',
      clipboard: '无法访问剪贴板。可以选中色值后手动复制。', exportFailed: '导出调色板失败，请重试。',
    },
  },
  'zh-tw': {
    upload: '將圖片拖曳至此', formatsHint: 'JPG、PNG 或 WebP · 最多 25 MiB',
    source: '原始圖片', remove: '移除', reading: '正在讀取圖片…', extracting: '正在擷取顏色…',
    dominant: '主色', result: '擷取的調色盤', count: '顏色數量', format: '色碼格式',
    ignoreWhite: '略過接近白色的顏色', copyColor: '複製 {color}', copyAll: '全部複製', copied: '已複製到剪貼簿',
    export: '匯出 {format}', noColor: '這張圖片沒有可見顏色。', noColorFiltered: '略過接近白色的像素後，沒有剩餘的可見顏色。',
    errors: {
      tooLarge: '請選擇不超過 25 MiB、1600 萬像素且長邊不超過 8192 像素的圖片。',
      unsupportedFormat: '請選擇 JPG、PNG 或 WebP 圖片。', invalidImage: '無法讀取這張圖片，檔案可能已損毀或格式不受支援。',
      animated: '請選擇靜態圖片，目前不支援動畫。', singleImage: '一次請選擇一張圖片。',
      unsupportedBrowser: '目前的瀏覽器無法讀取圖片像素。', extractFailed: '無法擷取顏色，請換一張圖片。',
      clipboard: '無法使用剪貼簿。可選取色碼後手動複製。', exportFailed: '無法匯出調色盤，請再試一次。',
    },
  },
  ja: {
    upload: 'ここに画像をドロップ', formatsHint: 'JPG・PNG・WebP · 最大 25 MiB',
    source: '元の画像', remove: '削除', reading: '画像を読み込み中…', extracting: '色を抽出中…',
    dominant: 'メインカラー', result: '抽出したパレット', count: '色数', format: 'カラーコード形式',
    ignoreWhite: '白に近い色を除外する', copyColor: '{color} をコピー', copyAll: 'すべてコピー', copied: 'クリップボードにコピーしました',
    export: '{format} で保存', noColor: 'この画像に表示できる色はありません。', noColorFiltered: '白に近い色を除くと、表示できる色は残りません。',
    errors: {
      tooLarge: '25 MiB、1600 万画素、長辺 8192 ピクセル以下の画像を選んでください。',
      unsupportedFormat: 'JPG、PNG、WebP の画像を選んでください。', invalidImage: '画像を読み込めません。破損しているか、対応していない形式です。',
      animated: '静止画像を選んでください。アニメーションには対応していません。', singleImage: '一度に画像を 1 枚選んでください。',
      unsupportedBrowser: 'このブラウザーでは画像のピクセルを読み込めません。', extractFailed: '色を抽出できませんでした。別の画像をお試しください。',
      clipboard: 'クリップボードを使えません。カラーコードを選択してコピーしてください。', exportFailed: 'パレットを保存できませんでした。もう一度お試しください。',
    },
  },
  es: {
    upload: 'Suelta una imagen aquí', formatsHint: 'JPG, PNG o WebP · Hasta 25 MiB',
    source: 'Imagen original', remove: 'Quitar', reading: 'Leyendo la imagen…', extracting: 'Extrayendo colores…',
    dominant: 'Color dominante', result: 'Paleta extraída', count: 'Número de colores', format: 'Formato de color',
    ignoreWhite: 'Omitir colores casi blancos', copyColor: 'Copiar {color}', copyAll: 'Copiar todo', copied: 'Copiado al portapapeles',
    export: 'Exportar {format}', noColor: 'Esta imagen no contiene colores visibles.', noColorFiltered: 'No quedan colores visibles al omitir los tonos casi blancos.',
    errors: {
      tooLarge: 'Elige una imagen de hasta 25 MiB, 16 megapíxeles y 8192 píxeles en el lado más largo.',
      unsupportedFormat: 'Elige una imagen JPG, PNG o WebP.', invalidImage: 'No se pudo leer la imagen. Puede estar dañada o tener un formato incompatible.',
      animated: 'Elige una imagen estática. No se admiten archivos animados.', singleImage: 'Elige una imagen cada vez.',
      unsupportedBrowser: 'Este navegador no puede leer los píxeles de la imagen.', extractFailed: 'No se pudieron extraer los colores. Prueba con otra imagen.',
      clipboard: 'El portapapeles no está disponible. Selecciona el código de color para copiarlo a mano.', exportFailed: 'No se pudo exportar la paleta. Vuelve a intentarlo.',
    },
  },
} satisfies Record<Locale, typeof englishUi>
