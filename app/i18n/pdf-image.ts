import type { Locale } from '../config/locales'
import type { ToolCopy } from './en'

type FaqEntry = { question: string, answer: string }
type ConverterCopy = ToolCopy & {
  facts: NonNullable<ToolCopy['facts']>
  content: { heading: string, faqTitle: string, faq: { first: FaqEntry, second: FaqEntry } }
}

export const pdfImageTools = {
  en: {
    'pdf-to-image': {
      name: 'PDF to Image',
      description: 'Convert PDF pages to PNG or JPG images directly in your browser. Free, private, and no uploads required.',
      keywords: 'pdf to image pdf to jpg convert pdf to png rasterize pdf pages',
      detail: 'PNG or JPG · Up to 300 DPI',
      badge: '',
      seoTitle: 'PDF to Image Converter – PNG or JPG | Webify',
      seoDescription: 'Convert PDF pages to PNG or JPG images directly in your browser. Free, private, and no uploads required.',
      facts: {
        input: 'One PDF, up to 50 MiB and 100 pages.',
        output: 'One PNG or JPG image for each selected page. Multiple images download in a ZIP file.',
        how: 'Choose a PDF and check the page thumbnails. Select all or specific pages, choose PNG or JPG and a resolution, then convert and download.',
        limitations: 'Encrypted PDFs and XFA forms are unsupported. Very large pages render at a lower resolution to fit browser limits. Results may total up to 128 MiB.',
      },
      content: {
        heading: 'Convert PDF to Images Online',
        faqTitle: 'PDF to Image FAQ',
        faq: {
          first: { question: 'What do the DPI presets change?', answer: 'Standard, High and Print render at pixel dimensions targeting 150, 216 and 300 DPI. A large page may be rendered at a lower resolution. These settings control pixel dimensions, and the image file’s DPI metadata may differ.' },
          second: { question: 'Does this extract the original photos from a PDF?', answer: 'The tool renders the entire page as an image. Text, graphics and photos become pixels in the same image. There is no OCR or extraction of embedded images.' },
        },
      },
    },
    'image-to-pdf': {
      name: 'Image to PDF',
      description: 'Combine JPG, PNG, and WebP images into one PDF directly in your browser. Free, private, and no uploads required.',
      keywords: 'image to pdf combine images into pdf jpg to pdf png to pdf webp to pdf',
      detail: 'JPG, PNG, WebP · One image per page',
      badge: '',
      seoTitle: 'Image to PDF Converter – JPG, PNG & WebP | Webify',
      seoDescription: 'Combine JPG, PNG, and WebP images into one PDF directly in your browser. Free, private, and no uploads required.',
      facts: {
        input: 'Up to 20 static JPG, PNG or WebP images, 25 MiB and 16 megapixels each, up to 80 MiB and 40 megapixels per batch.',
        output: 'One PDF with one centered image per page, in the displayed order.',
        how: 'Add images, drag to reorder or use the arrow buttons, choose a page size and margin, then create and download the PDF.',
        limitations: 'Animated files are unsupported. A single image can be up to 8192 pixels on its longest side. The export limit is 128 MiB.',
      },
      content: {
        heading: 'Convert Images to PDF Online',
        faqTitle: 'Image to PDF FAQ',
        faq: {
          first: { question: 'How does Fit to Image size the page?', answer: 'It sizes each page at 96 image pixels per inch and adds the selected margin around the image. A4 and US Letter use fixed paper sizes and choose portrait or landscape for each image.' },
          second: { question: 'What happens to photo orientation and transparency?', answer: 'The converter respects the source image’s EXIF orientation. PNG and WebP transparency is retained in the PDF. Most standard JPEGs are embedded directly, and images that need orientation correction are rendered at their full pixel dimensions.' },
        },
      },
    },
  },
  'zh-cn': {
    'pdf-to-image': {
      name: 'PDF 转图片',
      description: '直接在浏览器中将 PDF 页面转换为 PNG 或 JPG 图片。免费、本地处理，无需上传。',
      keywords: 'PDF转图片 PDF转JPG PDF转PNG PDF页面转图片',
      detail: 'PNG 或 JPG · 最高目标 300 DPI',
      badge: '',
      seoTitle: 'PDF 转图片工具 – 导出 PNG 或 JPG | Webify',
      seoDescription: '免费将 PDF 的全部或指定页面转换为 PNG 或 JPG，支持多页打包下载。文件在浏览器本地处理，无需上传。',
      facts: {
        input: '单个 PDF，最大 50 MiB、100 页。',
        output: '每个所选页面生成一张 PNG 或 JPG。多张图片打包为 ZIP。',
        how: '选择 PDF 并查看缩略图，选择全部或指定页面，设置图片格式和分辨率，然后转换并下载。',
        limitations: '暂不支持加密 PDF 和 XFA 表单。超大页面会降低分辨率以适应浏览器限制。导出结果上限为 128 MiB。',
      },
      content: {
        heading: '在线将 PDF 转换为图片',
        faqTitle: 'PDF 转图片常见问题',
        faq: {
          first: { question: 'DPI 预设会改变什么？', answer: '标准、高清和打印模式的目标分别为 150、216、300 DPI，用于计算导出像素尺寸。超大页面会适当降低分辨率。图片文件内标注的 DPI 可能与预设不同。' },
          second: { question: '可以提取 PDF 内的原始照片吗？', answer: '此工具将整页的文字、图形和照片渲染到同一张图片。暂不支持 OCR 或提取嵌入图片。' },
        },
      },
    },
    'image-to-pdf': {
      name: '图片转 PDF',
      description: '直接在浏览器中将 JPG、PNG 和 WebP 合并为一个 PDF。免费、本地处理，无需上传。',
      keywords: '图片转PDF JPG转PDF PNG转PDF WebP转PDF 多张图片合并PDF',
      detail: 'JPG、PNG、WebP · 每页一张',
      badge: '',
      seoTitle: '图片转 PDF 工具 – 合并 JPG、PNG 和 WebP | Webify',
      seoDescription: '免费将 JPG、PNG 或 WebP 合并成一个 PDF，可调整顺序、纸张和页边距。浏览器本地处理，无需上传。',
      facts: {
        input: '最多 20 张静态 JPG、PNG 或 WebP。每张最大 25 MiB、1600 万像素，整批最多 80 MiB、4000 万像素。',
        output: '一个 PDF，按列表顺序每页居中放置一张图片。',
        how: '添加图片，拖动或用箭头按钮调整顺序，选择纸张和页边距，然后生成并下载 PDF。',
        limitations: '不支持动图。单张图片长边上限为 8192 像素，导出上限为 128 MiB。',
      },
      content: {
        heading: '在线将图片转换为 PDF',
        faqTitle: '图片转 PDF 常见问题',
        faq: {
          first: { question: '「适应图片」如何确定页面尺寸？', answer: '按每英寸 96 个像素换算图片尺寸，再加上所选页边距。A4 和美式信纸使用固定纸张尺寸，并为每张图片选择横向或纵向。' },
          second: { question: '转换后会保留照片方向和透明背景吗？', answer: '转换时会遵循图片的 EXIF 方向，保留 PNG 和 WebP 的透明区域。多数普通 JPEG 会直接嵌入，需要纠正方向的图片会按原像素尺寸渲染。' },
        },
      },
    },
  },
  'zh-tw': {
    'pdf-to-image': {
      name: 'PDF 轉圖片',
      description: '直接在瀏覽器中將 PDF 頁面轉為 PNG 或 JPG 圖片。免費、本機處理，無需上傳。',
      keywords: 'PDF轉圖片 PDF轉JPG PDF轉PNG PDF頁面轉圖檔',
      detail: 'PNG 或 JPG · 最高目標 300 DPI',
      badge: '',
      seoTitle: 'PDF 轉圖片工具 – 轉為 PNG 或 JPG | Webify',
      seoDescription: '免費將 PDF 的全部或指定頁面轉成 PNG 或 JPG，支援多頁打包下載。檔案在瀏覽器本機處理，無需上傳。',
      facts: {
        input: '單一 PDF，最多 50 MiB、100 頁。',
        output: '每個選取頁面各產生一張 PNG 或 JPG。多張圖片會打包成 ZIP。',
        how: '選擇 PDF 並查看縮圖，選取全部或指定頁面，設定圖片格式及解析度，再轉換並下載。',
        limitations: '目前不支援加密 PDF 與 XFA 表單。特大頁面會降低解析度，以符合瀏覽器限制。匯出上限為 128 MiB。',
      },
      content: {
        heading: '線上將 PDF 轉換為圖片',
        faqTitle: 'PDF 轉圖片常見問題',
        faq: {
          first: { question: 'DPI 預設會改變什麼？', answer: '標準、高畫質和列印模式的目標分別為 150、216、300 DPI，用來計算匯出像素尺寸。特大頁面可能降低解析度。圖片檔案內的 DPI 標示可能與預設不同。' },
          second: { question: '可以擷取 PDF 裡的原始照片嗎？', answer: '此工具會將整頁的文字、圖形和照片轉成同一張圖片。這個版本不提供 OCR 或擷取內嵌圖片。' },
        },
      },
    },
    'image-to-pdf': {
      name: '圖片轉 PDF',
      description: '直接在瀏覽器中將 JPG、PNG 和 WebP 合併為一份 PDF。免費、本機處理，無需上傳。',
      keywords: '圖片轉PDF JPG轉PDF PNG轉PDF WebP轉PDF 多張圖片合併PDF',
      detail: 'JPG、PNG、WebP · 每頁一張',
      badge: '',
      seoTitle: '圖片轉 PDF 工具 – 合併 JPG、PNG 和 WebP | Webify',
      seoDescription: '免費將 JPG、PNG 或 WebP 合併成一份 PDF，可調整順序、紙張和邊界。瀏覽器本機處理，無需上傳。',
      facts: {
        input: '最多 20 張靜態 JPG、PNG 或 WebP。每張最多 25 MiB、1600 萬像素，整批最多 80 MiB、4000 萬像素。',
        output: '一份 PDF，依清單順序每頁置中放置一張圖片。',
        how: '新增圖片，拖曳或使用箭頭按鈕調整順序，選擇紙張和邊界，再建立並下載 PDF。',
        limitations: '不支援動畫圖片。單張圖片長邊上限為 8192 像素，匯出上限為 128 MiB。',
      },
      content: {
        heading: '線上將圖片轉換為 PDF',
        faqTitle: '圖片轉 PDF 常見問題',
        faq: {
          first: { question: '「符合圖片」如何決定頁面大小？', answer: '以每英吋 96 像素換算圖片尺寸，再加上選取的邊界。A4 和美式信紙使用固定紙張尺寸，並依每張圖片選擇橫向或直向。' },
          second: { question: '轉換後會保留照片方向和透明背景嗎？', answer: '轉換時會遵循圖片的 EXIF 方向，保留 PNG 和 WebP 的透明區域。多數一般 JPEG 會直接嵌入，需要校正方向的圖片會以原像素尺寸繪製。' },
        },
      },
    },
  },
  ja: {
    'pdf-to-image': {
      name: 'PDF を画像に変換',
      description: 'PDF のページをブラウザーで PNG または JPG に変換できます。無料で、ファイルのアップロードは不要です。',
      keywords: 'PDF 画像変換 PDF JPG 変換 PDF PNG 変換 ページ 画像化',
      detail: 'PNG または JPG · 最大 300 DPI を目安に出力',
      badge: '',
      seoTitle: 'PDF を画像に変換 – PNG・JPG | Webify',
      seoDescription: 'PDF の全ページまたは指定ページを無料で PNG や JPG に変換。複数ページの ZIP 保存に対応し、ファイルはブラウザー内で処理されます。',
      facts: {
        input: 'PDF 1 ファイル。最大 50 MiB、100 ページ。',
        output: '選択した各ページを PNG または JPG に変換します。複数の画像は ZIP にまとめます。',
        how: 'PDF を選び、サムネイルを確認します。すべてのページまたは必要なページを選び、形式と解像度を指定して変換・保存します。',
        limitations: '暗号化 PDF と XFA フォームには対応していません。大きすぎるページはブラウザーの上限に合わせて解像度を下げます。出力は最大 128 MiB です。',
      },
      content: {
        heading: 'PDF をオンラインで画像に変換',
        faqTitle: 'PDF の画像変換に関するよくある質問',
        faq: {
          first: { question: 'DPI プリセットで何が変わりますか？', answer: '標準、高画質、印刷用はそれぞれ 150、216、300 DPI を目安に出力画像のピクセル数を決めます。大きなページでは解像度が下がることがあります。画像ファイルに記録される DPI とは異なる場合があります。' },
          second: { question: 'PDF 内の元の写真を抽出できますか？', answer: '文字、図形、写真を含むページ全体を一枚の画像に変換します。OCR や埋め込まれた画像の取り出しには対応していません。' },
        },
      },
    },
    'image-to-pdf': {
      name: '画像を PDF に変換',
      description: 'JPG、PNG、WebP の画像をブラウザーで一つの PDF にまとめます。無料で、アップロードは不要です。',
      keywords: '画像 PDF 変換 JPG PDF PNG PDF WebP PDF 複数画像 結合',
      detail: 'JPG・PNG・WebP · 1 ページに 1 枚',
      badge: '',
      seoTitle: '画像を PDF に変換 – JPG・PNG・WebP | Webify',
      seoDescription: 'JPG、PNG、WebP を一つの PDF にまとめる無料ツール。画像の順番、用紙、余白を選べます。ファイルはブラウザー内で処理されます。',
      facts: {
        input: '静止画の JPG、PNG、WebP を最大 20 枚。1 枚あたり 25 MiB・1600 万画素、合計 80 MiB・4000 万画素まで。',
        output: '一覧の順番で、各ページの中央に画像を 1 枚ずつ配置した PDF。',
        how: '画像を追加し、ドラッグまたは矢印ボタンで並べ替えます。用紙と余白を選び、PDF を作成して保存します。',
        limitations: 'アニメーション画像には対応していません。画像の長辺は最大 8192 ピクセル、出力は最大 128 MiB です。',
      },
      content: {
        heading: '画像をオンラインで PDF に変換',
        faqTitle: '画像の PDF 変換に関するよくある質問',
        faq: {
          first: { question: '「画像に合わせる」ではページサイズをどう決めますか？', answer: '1 インチを 96 ピクセルとして画像サイズを換算し、選んだ余白を加えます。A4 と US レターでは用紙サイズが固定で、画像ごとに縦向きか横向きを選択します。' },
          second: { question: '写真の向きや画像の透過は維持されますか？', answer: 'EXIF の向きが反映され、PNG と WebP の透明部分も PDF に保持されます。一般的な JPEG の多くは直接埋め込み、方向の補正が必要な場合は元のピクセル寸法で描画します。' },
        },
      },
    },
  },
  es: {
    'pdf-to-image': {
      name: 'PDF a imagen',
      description: 'Convierte páginas de PDF a PNG o JPG directamente en tu navegador. Gratis y sin subir archivos.',
      keywords: 'convertir pdf a imagen pdf a jpg pdf a png convertir páginas pdf',
      detail: 'PNG o JPG · Hasta 300 ppp de resolución objetivo',
      badge: '',
      seoTitle: 'Convertir PDF a imagen PNG o JPG | Webify',
      seoDescription: 'Convierte todas las páginas de un PDF o solo algunas a PNG o JPG. Descarga varias imágenes en un ZIP. Gratis y sin subir archivos.',
      facts: {
        input: 'Un PDF de hasta 50 MiB y 100 páginas.',
        output: 'Una imagen PNG o JPG por página seleccionada. Si hay varias imágenes, se descargan en un ZIP.',
        how: 'Elige un PDF y revisa las miniaturas. Selecciona todas las páginas o solo las que quieras. Elige el formato y la resolución, convierte y descarga.',
        limitations: 'No admite PDF cifrados ni formularios XFA. Las páginas muy grandes se reducen para ajustarse a los límites del navegador. El límite de exportación es de 128 MiB.',
      },
      content: {
        heading: 'Convierte PDF a imágenes en línea',
        faqTitle: 'Preguntas frecuentes sobre PDF a imagen',
        faq: {
          first: { question: '¿Qué cambian los ajustes de resolución?', answer: 'Estándar, Alta e Impresión calculan el tamaño en píxeles con objetivos de 150, 216 y 300 ppp. Las páginas muy grandes se pueden exportar con una resolución inferior. Los ppp guardados como metadato pueden ser distintos.' },
          second: { question: '¿Puedo extraer las fotos originales del PDF?', answer: 'La herramienta convierte la página entera, incluido el texto, los gráficos y las fotos, en una sola imagen. No admite OCR ni la extracción de imágenes incrustadas.' },
        },
      },
    },
    'image-to-pdf': {
      name: 'Imagen a PDF',
      description: 'Combina imágenes JPG, PNG y WebP en un PDF directamente en tu navegador. Gratis y sin subir archivos.',
      keywords: 'convertir imágenes a pdf jpg a pdf png a pdf webp a pdf combinar fotos pdf',
      detail: 'JPG, PNG, WebP · Una imagen por página',
      badge: '',
      seoTitle: 'Convertir imágenes a PDF – JPG, PNG y WebP | Webify',
      seoDescription: 'Combina imágenes JPG, PNG y WebP en un PDF gratuito. Ajusta el orden, el papel y los márgenes en tu navegador, sin subir archivos.',
      facts: {
        input: 'Hasta 20 imágenes estáticas JPG, PNG o WebP, con un máximo de 25 MiB y 16 megapíxeles por imagen, y 80 MiB y 40 megapíxeles en total.',
        output: 'Un PDF con una imagen centrada por página, en el orden mostrado.',
        how: 'Añade imágenes y ordénalas arrastrándolas o usando las flechas. Elige el tamaño de página y el margen. Luego crea y descarga el PDF.',
        limitations: 'No admite imágenes animadas. El lado más largo de cada imagen puede medir hasta 8192 píxeles. El límite de exportación es de 128 MiB.',
      },
      content: {
        heading: 'Convierte imágenes a PDF en línea',
        faqTitle: 'Preguntas frecuentes sobre imagen a PDF',
        faq: {
          first: { question: '¿Cómo se calcula el tamaño al ajustar a la imagen?', answer: 'Usa 96 píxeles por pulgada para calcular el tamaño de cada página y añade el margen seleccionado. A4 y Carta de EE. UU. usan medidas fijas y eligen la orientación según cada imagen.' },
          second: { question: '¿Se conservan la orientación y la transparencia?', answer: 'Se respeta la orientación EXIF y se conserva la transparencia de los archivos PNG y WebP. La mayoría de los JPEG estándar se incrustan directamente. Las imágenes que requieren una corrección de orientación se dibujan con sus dimensiones originales en píxeles.' },
        },
      },
    },
  },
} satisfies Record<Locale, Record<'pdf-to-image' | 'image-to-pdf', ConverterCopy>>

const pdfImageUiEn = {
  format: 'Output format', previous: 'Previous pages', next: 'Next pages',
  converting: 'Converting {done} of {total}…', cancelled: 'Conversion cancelled. You can try again.',
  errors: {
    invalidPdf: 'This file is not a valid PDF or could not be opened.', password: 'Encrypted or password-protected PDFs are not supported.',
    tooManyPages: 'Choose a PDF with 100 pages or fewer.', invalidImage: 'This image is damaged or its format is unsupported.',
    animated: 'Choose a still image. Animated images are not supported.', tooLarge: 'This file or page is too large for the converter or your browser.',
    batchLimit: 'Use up to 20 images, 80 MiB and 40 megapixels in total.', outputLimit: 'The export exceeds 128 MiB. Try a smaller batch or a lower resolution.',
    unsupported: 'The required browser features or converter could not be loaded.', timeout: 'The browser took too long to read or render the file. Try a smaller file.',
    failed: 'Conversion failed. Try a smaller or different file.',
  },
  pdf: {
    drop: 'Drop a PDF here', inputLimit: '1 PDF · Up to 50 MiB and 100 pages',
    previews: 'Preparing thumbnails {done} of {total}…', pages: 'Pages to export', all: 'All pages', selected: 'Select specific pages',
    page: 'Page {page}', chosen: 'Selected pages: {count}', resolution: 'Resolution', quality: 'JPG quality',
    presets: { standard: 'Standard', high: 'High', print: 'Print' }, convert: 'Convert to images', reset: 'Replace or reset',
    packaging: 'Packaging images…', downloadZip: 'Download ZIP', reduced: 'Resolution was reduced on {count} page(s) to fit browser limits.',
  },
  image: {
    drop: 'Drop images here', add: 'Add more images', inputLimit: 'JPG, PNG, WebP · Up to 20 still images',
    preparing: 'Preparing images {done} of {total}…', order: 'Page order', clear: 'Clear all',
    sortHint: 'Drag images or use the arrow buttons to set their PDF page order.',
    paper: 'Page size', letter: 'US Letter', fit: 'Fit to Image', margin: 'Margin', none: 'None',
    orientation: 'Portrait or landscape is selected for each image. Images are centered and kept at their original proportions.',
    convert: 'Create PDF', saving: 'Saving PDF…',
  },
}

export const pdfImageUi = {
  en: pdfImageUiEn,
  'zh-cn': {
    format: '输出格式', previous: '上一组', next: '下一组',
    converting: '正在转换 {done}/{total}…', cancelled: '已取消转换，可以重新开始。',
    errors: {
      invalidPdf: '文件不是有效的 PDF，或无法打开。', password: '暂不支持加密或受密码保护的 PDF。',
      tooManyPages: '请选择不超过 100 页的 PDF。', invalidImage: '图片已损坏或格式不受支持。',
      animated: '请选择静态图片，暂不支持动图。', tooLarge: '文件或页面过大，超过转换工具或浏览器的限制。',
      batchLimit: '最多添加 20 张图片，总大小不超过 80 MiB、4000 万像素。', outputLimit: '导出超过 128 MiB，请减少转换数量或降低分辨率。',
      unsupported: '无法加载所需的浏览器功能或转换组件。', timeout: '读取或渲染超时，请尝试更小的文件。',
      failed: '转换失败，请尝试更小的文件或换一个文件。',
    },
    pdf: {
      drop: '将 PDF 拖到这里', inputLimit: '单个 PDF · 最多 50 MiB、100 页',
      previews: '正在生成缩略图 {done}/{total}…', pages: '导出页面', all: '全部页面', selected: '选择指定页面',
      page: '第 {page} 页', chosen: '已选 {count} 页', resolution: '分辨率', quality: 'JPG 质量',
      presets: { standard: '标准', high: '高清', print: '打印' }, convert: '转换为图片', reset: '更换或重置',
      packaging: '正在打包图片…', downloadZip: '下载 ZIP', reduced: '为适应浏览器限制，已降低 {count} 页的分辨率。',
    },
    image: {
      drop: '将图片拖到这里', add: '添加更多图片', inputLimit: 'JPG、PNG、WebP · 最多 20 张静态图片',
      preparing: '正在准备图片 {done}/{total}…', order: '页码顺序', clear: '清空全部',
      sortHint: '拖动图片或使用箭头按钮调整 PDF 的页码顺序。',
      paper: '页面尺寸', letter: '美式信纸', fit: '适应图片', margin: '页边距', none: '无',
      orientation: '每张图片自动选择横向或纵向，在页面中等比缩放并居中。',
      convert: '生成 PDF', saving: '正在保存 PDF…',
    },
  },
  'zh-tw': {
    format: '輸出格式', previous: '上一組', next: '下一組',
    converting: '正在轉換 {done}/{total}…', cancelled: '已取消轉換，可以重新開始。',
    errors: {
      invalidPdf: '檔案不是有效的 PDF，或無法開啟。', password: '目前不支援加密或有密碼保護的 PDF。',
      tooManyPages: '請選擇不超過 100 頁的 PDF。', invalidImage: '圖片已損毀或格式不受支援。',
      animated: '請選擇靜態圖片，目前不支援動畫圖片。', tooLarge: '檔案或頁面過大，超過轉換工具或瀏覽器的限制。',
      batchLimit: '最多新增 20 張圖片，總計不得超過 80 MiB、4000 萬像素。', outputLimit: '匯出超過 128 MiB，請減少轉換數量或降低解析度。',
      unsupported: '無法載入所需的瀏覽器功能或轉換元件。', timeout: '讀取或繪製逾時，請改用較小的檔案。',
      failed: '轉換失敗，請試用較小的檔案或更換檔案。',
    },
    pdf: {
      drop: '將 PDF 拖曳至此', inputLimit: '單一 PDF · 最多 50 MiB、100 頁',
      previews: '正在產生縮圖 {done}/{total}…', pages: '匯出頁面', all: '所有頁面', selected: '選取指定頁面',
      page: '第 {page} 頁', chosen: '已選取 {count} 頁', resolution: '解析度', quality: 'JPG 品質',
      presets: { standard: '標準', high: '高畫質', print: '列印' }, convert: '轉換為圖片', reset: '更換或重設',
      packaging: '正在打包圖片…', downloadZip: '下載 ZIP', reduced: '為符合瀏覽器限制，已降低 {count} 頁的解析度。',
    },
    image: {
      drop: '將圖片拖曳至此', add: '新增更多圖片', inputLimit: 'JPG、PNG、WebP · 最多 20 張靜態圖片',
      preparing: '正在準備圖片 {done}/{total}…', order: '頁面順序', clear: '全部清除',
      sortHint: '拖曳圖片或使用箭頭按鈕調整 PDF 的頁面順序。',
      paper: '頁面大小', letter: '美式信紙', fit: '符合圖片', margin: '邊界', none: '無',
      orientation: '依各張圖片自動選擇橫向或直向，等比例縮放並置中。',
      convert: '建立 PDF', saving: '正在儲存 PDF…',
    },
  },
  ja: {
    format: '出力形式', previous: '前のページ一覧', next: '次のページ一覧',
    converting: '変換中 {done}/{total}…', cancelled: '変換をキャンセルしました。もう一度実行できます。',
    errors: {
      invalidPdf: '有効な PDF ではないか、ファイルを開けませんでした。', password: '暗号化またはパスワードで保護された PDF には対応していません。',
      tooManyPages: '100 ページ以下の PDF を選んでください。', invalidImage: '画像が壊れているか、対応していない形式です。',
      animated: '静止画を選んでください。アニメーション画像には対応していません。', tooLarge: 'ファイルまたはページがツールやブラウザーの上限を超えています。',
      batchLimit: '画像は 20 枚、合計 80 MiB・4000 万画素までです。', outputLimit: '出力が 128 MiB を超えます。変換対象を減らすか解像度を下げてください。',
      unsupported: '必要なブラウザー機能または変換機能を読み込めませんでした。', timeout: '読み込みまたは描画がタイムアウトしました。より小さいファイルをお試しください。',
      failed: '変換できませんでした。サイズの小さいファイルや別のファイルをお試しください。',
    },
    pdf: {
      drop: 'ここに PDF をドロップ', inputLimit: 'PDF 1 ファイル · 最大 50 MiB、100 ページ',
      previews: 'サムネイルを作成中 {done}/{total}…', pages: '出力するページ', all: 'すべてのページ', selected: '指定したページ',
      page: '{page} ページ', chosen: '{count} ページを選択中', resolution: '解像度', quality: 'JPG 画質',
      presets: { standard: '標準', high: '高画質', print: '印刷用' }, convert: '画像に変換', reset: '変更・リセット',
      packaging: '画像をまとめています…', downloadZip: 'ZIP をダウンロード', reduced: 'ブラウザーの上限に合わせて {count} ページの解像度を下げました。',
    },
    image: {
      drop: 'ここに画像をドロップ', add: '画像を追加', inputLimit: 'JPG、PNG、WebP · 静止画 20 枚まで',
      preparing: '画像を準備中 {done}/{total}…', order: 'ページの順番', clear: 'すべてクリア',
      sortHint: '画像をドラッグするか矢印ボタンで PDF のページ順を変えられます。',
      paper: 'ページサイズ', letter: 'US レター', fit: '画像に合わせる', margin: '余白', none: 'なし',
      orientation: '画像ごとに縦向き・横向きを自動で選び、縦横比を保ったまま中央に配置します。',
      convert: 'PDF を作成', saving: 'PDF を保存中…',
    },
  },
  es: {
    format: 'Formato de salida', previous: 'Páginas anteriores', next: 'Páginas siguientes',
    converting: 'Convirtiendo {done} de {total}…', cancelled: 'Conversión cancelada. Puedes volver a intentarlo.',
    errors: {
      invalidPdf: 'El archivo no es un PDF válido o no se pudo abrir.', password: 'No se admiten PDF cifrados o protegidos con contraseña.',
      tooManyPages: 'Elige un PDF de hasta 100 páginas.', invalidImage: 'Esta imagen está dañada o tiene un formato incompatible.',
      animated: 'Elige una imagen estática. No se admiten imágenes animadas.', tooLarge: 'El archivo o la página supera el límite de la herramienta o del navegador.',
      batchLimit: 'Añade hasta 20 imágenes, 80 MiB y 40 megapíxeles en total.', outputLimit: 'La exportación supera los 128 MiB. Prueba con menos archivos o una resolución menor.',
      unsupported: 'No se pudo cargar el conversor o una función necesaria del navegador.', timeout: 'El navegador tardó demasiado en leer o dibujar el archivo. Prueba con uno más pequeño.',
      failed: 'No se pudo convertir. Prueba con otro archivo o con uno más pequeño.',
    },
    pdf: {
      drop: 'Suelta un PDF aquí', inputLimit: '1 PDF · Hasta 50 MiB y 100 páginas',
      previews: 'Preparando miniaturas {done} de {total}…', pages: 'Páginas para exportar', all: 'Todas las páginas', selected: 'Seleccionar páginas',
      page: 'Página {page}', chosen: 'Páginas seleccionadas: {count}', resolution: 'Resolución', quality: 'Calidad JPG',
      presets: { standard: 'Estándar', high: 'Alta', print: 'Impresión' }, convert: 'Convertir a imágenes', reset: 'Cambiar o reiniciar',
      packaging: 'Empaquetando imágenes…', downloadZip: 'Descargar ZIP', reduced: 'Se redujo la resolución en {count} página(s) para ajustarse a los límites del navegador.',
    },
    image: {
      drop: 'Suelta las imágenes aquí', add: 'Añadir más imágenes', inputLimit: 'JPG, PNG, WebP · Hasta 20 imágenes estáticas',
      preparing: 'Preparando imágenes {done} de {total}…', order: 'Orden de páginas', clear: 'Quitar todas',
      sortHint: 'Arrastra las imágenes o usa las flechas para cambiar su orden en el PDF.',
      paper: 'Tamaño de página', letter: 'Carta de EE. UU.', fit: 'Ajustar a la imagen', margin: 'Margen', none: 'Sin margen',
      orientation: 'Se elige la orientación vertical u horizontal según cada imagen, que queda centrada y conserva sus proporciones.',
      convert: 'Crear PDF', saving: 'Guardando el PDF…',
    },
  },
} satisfies Record<Locale, typeof pdfImageUiEn>
