import { isSupportedLocale, type Locale } from '../config/locales'

/**
 * Long-form copy for the Document Viewer page.
 *
 * Every supported site language has authored page copy. Unknown locales fall
 * back to English. Registry and SEO entries remain in the i18n catalogs.
 *
 * The copy for the security section is not decoration. This tool asks a reader to
 * open an untrusted file, so the page states what the viewer does with it in the
 * same place the reader is deciding whether to trust it.
 */

export interface DocumentViewerFaqItem {
  question: string
  answer: string
}

export interface DocumentViewerContent {
  drop: string
  formats: string
  reading: string
  verifying: string
  parsing: string
  rendering: string
  workspaceTitle: string
  replace: string
  reset: string
  previewTitle: string
  blockedImageNote: string
  truncatedNote: string
  linksTitle: string
  linksHint: string
  pageLabel: string
  previousPage: string
  nextPage: string
  securityTitle: string
  securityPoints: readonly string[]
  howToTitle: string
  howToSteps: readonly string[]
  howItWorksTitle: string
  howItWorksParagraphs: readonly string[]
  faqTitle: string
  faqItems: readonly DocumentViewerFaqItem[]
  relatedTitle: string
}

const en: DocumentViewerContent = {
  drop: 'Drop a document to open it',
  formats: 'PDF · DOC · DOCX · TXT · Markdown',
  reading: 'Reading file…',
  verifying: 'Checking the file…',
  parsing: 'Preparing the preview…',
  rendering: 'Rendering pages…',
  workspaceTitle: 'Document preview',
  replace: 'Open another',
  reset: 'Close',
  previewTitle: 'Preview',
  blockedImageNote: 'Image blocked',
  truncatedNote: 'Only the beginning of this file is shown.',
  linksTitle: 'Links in this document',
  linksHint: 'Links from the DOCX or Markdown preview are listed here. Check the destination before opening a link.',
  pageLabel: 'Page {page} of {total}',
  previousPage: 'Previous page',
  nextPage: 'Next page',
  securityTitle: 'How the preview handles documents',
  securityPoints: [
    'The viewer checks the file contents against the declared format before rendering.',
    'DOCX and Markdown are filtered and displayed in a sandboxed frame with scripts disabled. Remote images are blocked in that frame.',
    'PDF pages are rendered on a canvas with PDF scripting and XFA forms disabled.',
  ],
  howToTitle: 'How to use it',
  howToSteps: [
    'Choose or drop a PDF, DOC, DOCX, TXT or Markdown file.',
    'Wait for the preview to load, then read the document or scroll through the PDF pages.',
    'Close the document or open another file when you are done.',
  ],
  howItWorksTitle: 'What the preview preserves',
  howItWorksParagraphs: [
    'PDF previews show the page layout on a canvas. Use the original file if you need interactive forms or internal PDF navigation.',
    'DOCX and Markdown previews show supported text, headings and tables. Word-specific layout can change. For legacy DOC, the preview shows the extracted body text.',
  ],
  faqTitle: 'Questions',
  faqItems: [
    {
      question: 'Are my documents uploaded to a server?',
      answer: 'The browser reads the file on your device. The page and uncached parser resources may still require a connection.',
    },
    {
      question: 'Why is my .docx file refused?',
      answer: 'The extension must match the contents. A .docx is a ZIP package that has to contain a Word document part, so a .xlsx or a plain ZIP renamed to .docx is rejected instead of being handed to a parser that would have to guess.',
    },
    {
      question: 'Where can I find links from the document?',
      answer: 'Supported external links from DOCX and Markdown appear below the preview. Supported PDF links appear on the canvas as clickable overlays. Check the destination before following a link from an unfamiliar document.',
    },
    {
      question: 'Why is an image missing in a DOCX or Markdown preview?',
      answer: 'The preview displays supported embedded raster images. Remote images and vector images such as SVG or EMF are replaced with placeholders or omitted.',
    },
  ],
  relatedTitle: 'Related tools',
}

const zhCn: DocumentViewerContent = {
  drop: '拖入文档即可打开',
  formats: 'PDF · DOC · DOCX · TXT · Markdown',
  reading: '正在读取文件…',
  verifying: '正在校验文件…',
  parsing: '正在准备预览…',
  rendering: '正在渲染页面…',
  workspaceTitle: '文档预览',
  replace: '打开其他文件',
  reset: '关闭',
  previewTitle: '预览',
  blockedImageNote: '图片已拦截',
  truncatedNote: '仅显示该文件的开头部分。',
  linksTitle: '文档中的链接',
  linksHint: '这里列出 DOCX 或 Markdown 预览中的链接。打开前请确认链接指向的地址。',
  pageLabel: '第 {page} 页，共 {total} 页',
  previousPage: '上一页',
  nextPage: '下一页',
  securityTitle: '预览如何处理文档',
  securityPoints: [
    '渲染前会核对文件内容与声明的格式。',
    'DOCX 和 Markdown 内容经过过滤，在禁用脚本的沙箱框架中显示。框架会阻止加载远程图片。',
    'PDF 页面绘制在画布上，禁用 PDF 脚本和 XFA 表单。',
  ],
  howToTitle: '使用方法',
  howToSteps: [
    '选择或拖入一个 PDF、DOC、DOCX、TXT 或 Markdown 文件。',
    '等待预览加载，然后阅读文档或滚动浏览 PDF 页面。',
    '阅读完毕后关闭文档，或直接打开另一个文件。',
  ],
  howItWorksTitle: '预览会保留哪些内容',
  howItWorksParagraphs: [
    'PDF 在画布上显示页面版式。需要使用交互式表单或 PDF 内部跳转时，请使用源文件。',
    'DOCX 和 Markdown 会显示受支持的文字、标题和表格。Word 的专用版式可能变化。旧版 DOC 预览显示提取出的正文。',
  ],
  faqTitle: '常见问题',
  faqItems: [
    {
      question: '我的文档会被上传到服务器吗？',
      answer: '文件由浏览器在设备上读取。加载网页和尚未缓存的解析资源时，仍可能需要联网。',
    },
    {
      question: '为什么我的 .docx 文件被拒绝了？',
      answer: '扩展名必须与内容一致。.docx 是一个 ZIP 包，其中必须包含 Word 文档部件，因此把 .xlsx 或普通 ZIP 改名为 .docx 会被拒绝，而不会交给需要靠猜测的解析器。',
    },
    {
      question: '在哪里可以找到文档里的链接？',
      answer: 'DOCX 和 Markdown 中受支持的外部链接在预览下方列出。PDF 中受支持的链接以可点击区域显示在画布上。打开陌生文档中的链接前，请先确认目标地址。',
    },
    {
      question: '为什么 DOCX 或 Markdown 预览中有图片没显示？',
      answer: '预览可以显示受支持的内嵌位图。远程图片和 SVG、EMF 等矢量图片会被占位提示替换或省略。',
    },
  ],
  relatedTitle: '相关工具',
}

const content: Record<Locale, DocumentViewerContent> = {
  en,
  'zh-cn': zhCn,
  'zh-tw': {
    drop: '拖入文件即可開啟',
    formats: 'PDF · DOC · DOCX · TXT · Markdown',
    reading: '正在讀取檔案…',
    verifying: '正在檢查檔案…',
    parsing: '正在準備預覽…',
    rendering: '正在繪製頁面…',
    workspaceTitle: '文件預覽',
    replace: '開啟其他檔案',
    reset: '關閉',
    previewTitle: '預覽',
    blockedImageNote: '圖片已封鎖',
    truncatedNote: '僅顯示這個檔案的開頭部分。',
    linksTitle: '文件中的連結',
    linksHint: '這裡列出 DOCX 或 Markdown 預覽中的連結。開啟前請確認網址。',
    pageLabel: '第 {page} 頁，共 {total} 頁',
    previousPage: '上一頁',
    nextPage: '下一頁',
    securityTitle: '預覽如何處理文件',
    securityPoints: [
      '顯示前會檢查檔案內容與宣告格式是否相符。',
      'DOCX 與 Markdown 內容經過過濾，並在停用指令碼的沙箱框架內顯示。框架會封鎖遠端圖片。',
      'PDF 頁面繪製到畫布上，並停用 PDF 指令碼和 XFA 表單。',
    ],
    howToTitle: '使用方法',
    howToSteps: [
      '選擇或拖入一個 PDF、DOC、DOCX、TXT 或 Markdown 檔案。',
      '等待預覽載入，再閱讀文件或捲動瀏覽 PDF 頁面。',
      '閱讀完畢後關閉文件，或開啟另一個檔案。',
    ],
    howItWorksTitle: '預覽保留的內容',
    howItWorksParagraphs: [
      'PDF 會在畫布上呈現頁面版面。若要使用互動表單或 PDF 內部跳轉，請使用原檔。',
      'DOCX 與 Markdown 會顯示支援的文字、標題與表格。Word 的專用版面可能改變。舊版 DOC 會顯示擷取出的正文。',
    ],
    faqTitle: '常見問題',
    faqItems: [
      {
        question: '文件會上傳到伺服器嗎？',
        answer: '檔案由瀏覽器在裝置上讀取。載入網頁及尚未快取的解析資源時，仍可能需要網路。',
      },
      {
        question: '為什麼 .docx 檔案被拒絕？',
        answer: '副檔名必須符合內容。.docx 是包含 Word 文件部件的 ZIP 套件，因此將 .xlsx 或一般 ZIP 改名為 .docx 無法通過檢查。',
      },
      {
        question: '在哪裡可以找到文件內的連結？',
        answer: 'DOCX 和 Markdown 中支援的外部連結會列在預覽下方。PDF 中支援的連結會顯示為畫布上的可點選區域。開啟陌生文件中的連結前，請先確認網址。',
      },
      {
        question: '為什麼 DOCX 或 Markdown 預覽中有圖片沒顯示？',
        answer: '預覽可顯示支援的內嵌點陣圖片。遠端圖片與 SVG、EMF 等向量圖片會顯示為預留提示或省略。',
      },
    ],
    relatedTitle: '相關工具',
  },
  ja: {
    drop: '文書をドロップして開く',
    formats: 'PDF · DOC · DOCX · TXT · Markdown',
    reading: 'ファイルを読み込み中…',
    verifying: 'ファイルを確認中…',
    parsing: 'プレビューを準備中…',
    rendering: 'ページを描画中…',
    workspaceTitle: '文書のプレビュー',
    replace: '別のファイルを開く',
    reset: '閉じる',
    previewTitle: 'プレビュー',
    blockedImageNote: '画像をブロックしました',
    truncatedNote: 'ファイルの先頭部分のみ表示しています。',
    linksTitle: '文書内のリンク',
    linksHint: 'DOCX や Markdown のプレビューから取得したリンクです。開く前にリンク先を確認してください。',
    pageLabel: '{total} ページ中 {page} ページ',
    previousPage: '前のページ',
    nextPage: '次のページ',
    securityTitle: 'プレビューでの文書の扱い',
    securityPoints: [
      '表示する前に、ファイルの内容と指定された形式が一致するか確認します。',
      'DOCX と Markdown の内容をフィルタリングし、スクリプトと外部画像を制限したサンドボックス内に表示します。',
      'PDF は、PDF スクリプトと XFA フォームを無効にした状態でキャンバスに描画します。',
    ],
    howToTitle: '使い方',
    howToSteps: [
      'PDF、DOC、DOCX、TXT、Markdown ファイルを選択するかドロップします。',
      'プレビューが表示されたら、文書を読むか PDF のページをスクロールします。',
      '読み終えたら閉じるか、別のファイルを開きます。',
    ],
    howItWorksTitle: 'プレビューに表示される内容',
    howItWorksParagraphs: [
      'PDF は紙面のレイアウトをキャンバスに表示します。入力フォームや PDF 内のページ移動を使う場合は、元のファイルを使ってください。',
      'DOCX と Markdown では、対応するテキスト、見出し、表を表示します。Word 固有のレイアウトは変わる場合があります。旧 DOC では抽出した本文を表示します。',
    ],
    faqTitle: 'よくある質問',
    faqItems: [
      {
        question: '文書はサーバーにアップロードされますか？',
        answer: 'ファイルは端末上のブラウザで読み込みます。ページや未キャッシュの解析用リソースを読み込む際は、通信が必要になる場合があります。',
      },
      {
        question: 'DOCX ファイルが拒否されるのはなぜですか？',
        answer: 'DOCX は Word の文書部品を含む ZIP パッケージである必要があります。XLSX や通常の ZIP を .docx に改名しても開けません。',
      },
      {
        question: '文書のリンクはどこに表示されますか？',
        answer: 'DOCX と Markdown の対応する外部リンクはプレビューの下に表示します。PDF の対応リンクはキャンバスの上でクリックできます。見慣れない文書のリンクを開く前に、リンク先を確認してください。',
      },
      {
        question: 'DOCX や Markdown の一部の画像が表示されないのはなぜですか？',
        answer: '対応する埋め込みラスター画像を表示します。外部画像や SVG・EMF などのベクター画像は、代替表示になるか省略されます。',
      },
    ],
    relatedTitle: '関連ツール',
  },
  es: {
    drop: 'Arrastra un documento para abrirlo',
    formats: 'PDF · DOC · DOCX · TXT · Markdown',
    reading: 'Leyendo el archivo…',
    verifying: 'Comprobando el archivo…',
    parsing: 'Preparando la vista previa…',
    rendering: 'Dibujando las páginas…',
    workspaceTitle: 'Vista previa del documento',
    replace: 'Abrir otro archivo',
    reset: 'Cerrar',
    previewTitle: 'Vista previa',
    blockedImageNote: 'Imagen bloqueada',
    truncatedNote: 'Solo se muestra el principio de este archivo.',
    linksTitle: 'Enlaces del documento',
    linksHint: 'Aquí aparecen los enlaces de la vista previa de DOCX o Markdown. Comprueba el destino antes de abrirlos.',
    pageLabel: 'Página {page} de {total}',
    previousPage: 'Página anterior',
    nextPage: 'Página siguiente',
    securityTitle: 'Cómo se procesan los documentos',
    securityPoints: [
      'El visor comprueba que el contenido coincida con el formato declarado antes de mostrarlo.',
      'El contenido DOCX y Markdown se filtra y se muestra en un marco aislado con los scripts desactivados y las imágenes remotas bloqueadas.',
      'Las páginas PDF se dibujan en un lienzo con los scripts PDF y los formularios XFA desactivados.',
    ],
    howToTitle: 'Cómo usarlo',
    howToSteps: [
      'Elige o arrastra un archivo PDF, DOC, DOCX, TXT o Markdown.',
      'Espera a que se cargue la vista previa y lee el documento o recorre las páginas del PDF.',
      'Cierra el documento o abre otro archivo cuando termines.',
    ],
    howItWorksTitle: 'Qué conserva la vista previa',
    howItWorksParagraphs: [
      'El PDF muestra la disposición de las páginas en un lienzo. Usa el original si necesitas formularios interactivos o navegar a destinos internos del PDF.',
      'DOCX y Markdown muestran texto, encabezados y tablas compatibles. La maquetación específica de Word puede cambiar. La vista previa de DOC antiguo muestra el cuerpo de texto extraído.',
    ],
    faqTitle: 'Preguntas frecuentes',
    faqItems: [
      {
        question: '¿Se suben mis documentos a un servidor?',
        answer: 'El navegador lee el archivo en tu dispositivo. La página y los recursos de análisis que aún no estén en caché pueden requerir conexión.',
      },
      {
        question: '¿Por qué se rechaza mi archivo DOCX?',
        answer: 'Un DOCX debe ser un paquete ZIP con una parte de documento de Word. Renombrar un XLSX o un ZIP normal a .docx no lo convierte en un documento válido.',
      },
      {
        question: '¿Dónde están los enlaces del documento?',
        answer: 'Los enlaces externos compatibles de DOCX y Markdown aparecen debajo de la vista previa. Los enlaces PDF compatibles aparecen como zonas que puedes pulsar sobre el lienzo. Comprueba el destino antes de seguir un enlace de un documento desconocido.',
      },
      {
        question: '¿Por qué falta una imagen en la vista previa de DOCX o Markdown?',
        answer: 'La vista previa muestra imágenes ráster incrustadas compatibles. Las imágenes remotas y las imágenes vectoriales como SVG o EMF se omiten o se sustituyen por un aviso.',
      },
    ],
    relatedTitle: 'Herramientas relacionadas',
  },
}

/** Unknown locales fall back to English. */
export function documentViewerCopy(locale: string): DocumentViewerContent {
  return isSupportedLocale(locale) ? content[locale] : en
}
