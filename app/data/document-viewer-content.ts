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
  linksHint: 'Links are listed here instead of being clickable inside the preview, so the preview itself can never navigate anywhere.',
  pageLabel: 'Page {page} of {total}',
  previousPage: 'Previous page',
  nextPage: 'Next page',
  securityTitle: 'How this preview stays safe',
  securityPoints: [
    'Your file is read in the browser and is never uploaded.',
    'The file is treated as untrusted input, and its contents are checked against its extension before anything is parsed.',
    'Text is drawn as text, documents are drawn on a canvas or inside a sandbox with no scripts, and no page can reach this site\'s data.',
    'Scripts, macros, embedded objects and remote images are never run or loaded.',
  ],
  howToTitle: 'How to use it',
  howToSteps: [
    'Choose or drop a PDF, DOC, DOCX, TXT or Markdown file.',
    'Wait while the file is verified and parsed — this happens on your device.',
    'Read the preview, scroll through PDF pages, and open any links from the list below it.',
    'Close the document or open another file when you are done.',
  ],
  howItWorksTitle: 'How the viewer works',
  howItWorksParagraphs: [
    'Every file is treated as hostile. Before a renderer sees it, the viewer checks that the file name, the reported type and the actual bytes agree. If they do not — a spreadsheet renamed to .docx, for example — the preview is refused rather than guessed at.',
    'Each format then takes the narrowest path that can display it. Plain text is drawn as text. A DOCX becomes a small set of semantic tags, and a Markdown file is rendered with raw HTML switched off; both are then filtered against a strict allowlist and placed in a sandboxed frame with an opaque origin and no network access. A legacy DOC contributes only its body text. A PDF is drawn onto a canvas, with no scripting engine involved.',
    'Nothing in a document can run code, load a remote image, read a cookie or reach this page. A file that cannot be verified is refused with an explanation instead of being opened on a guess.',
  ],
  faqTitle: 'Questions',
  faqItems: [
    {
      question: 'Are my documents uploaded to a server?',
      answer: 'No. The file is read by your browser and never leaves your device. There is no upload step, and the viewer works offline once the page has loaded.',
    },
    {
      question: 'Can a malicious document harm me here?',
      answer: 'The viewer is built so that it cannot. Scripts and macros are never executed, embedded objects are never activated, remote images are never fetched, and document markup is filtered and confined to a sandbox that has no access to this site or its data.',
    },
    {
      question: 'Which formats are supported?',
      answer: 'PDF, DOC, DOCX, TXT and Markdown. Password-protected files are not supported yet, and a file whose contents do not match its extension is refused.',
    },
    {
      question: 'Why is my .docx file refused?',
      answer: 'The extension must match the contents. A .docx is a ZIP package that has to contain a Word document part, so a .xlsx or a plain ZIP renamed to .docx is rejected instead of being handed to a parser that would have to guess.',
    },
    {
      question: 'Why do links open in a new tab instead of inside the preview?',
      answer: 'The preview runs in a sandbox with no navigation permission at all. That is what stops a document from being able to steer this page, so links are listed separately and opened safely in a new tab.',
    },
    {
      question: 'Why is an image in my document missing?',
      answer: 'Images are only displayed when they are embedded raster data. Remote images are blocked so that opening a file cannot tell a third party that you opened it, and vector formats such as SVG or EMF are refused because they can carry script.',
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
  linksHint: '链接集中列在这里，而不是在预览中可直接点击，这样预览本身就无法导航到任何地方。',
  pageLabel: '第 {page} 页，共 {total} 页',
  previousPage: '上一页',
  nextPage: '下一页',
  securityTitle: '这个预览如何保证安全',
  securityPoints: [
    '文件只在浏览器中读取，绝不会被上传。',
    '文件一律视为不可信输入，解析前会先核对其内容与扩展名是否一致。',
    '文本按文本绘制，文档绘制在画布中或运行在无脚本的沙箱内，任何页面都无法访问本站数据。',
    '脚本、宏、嵌入对象和远程图片都不会被执行或加载。',
  ],
  howToTitle: '使用方法',
  howToSteps: [
    '选择或拖入一个 PDF、DOC、DOCX、TXT 或 Markdown 文件。',
    '等待文件完成校验与解析 —— 这些都在你的设备上完成。',
    '阅读预览内容，滚动浏览 PDF 页面，并从下方列表中打开文档里的链接。',
    '阅读完毕后关闭文档，或直接打开另一个文件。',
  ],
  howItWorksTitle: '预览器的工作原理',
  howItWorksParagraphs: [
    '每个文件都被当作敌意输入。在交给渲染器之前，预览器会核对文件名、浏览器报告的类型和文件实际字节三者是否一致。只要不一致 —— 例如把表格文件改名为 .docx —— 就会直接拒绝预览，而不是去猜。',
    '随后每种格式都走能够显示它的最窄路径。纯文本按文本绘制；DOCX 只转换为一小组语义标签，Markdown 渲染时关闭原始 HTML；两者都会再经过严格白名单过滤，并放入具备不透明源、无法访问网络的沙箱框架中。旧版 DOC 只提取正文文字。PDF 则绘制到画布上，全程不涉及脚本引擎。',
    '文档中的任何内容都无法执行代码、加载远程图片、读取 cookie 或接触本页面。无法确认安全的文件会被明确拒绝并给出说明，而不是凭猜测打开。',
  ],
  faqTitle: '常见问题',
  faqItems: [
    {
      question: '我的文档会被上传到服务器吗？',
      answer: '不会。文件由你的浏览器读取，始终不会离开你的设备。整个流程没有上传环节，页面加载完成后即使离线也能使用。',
    },
    {
      question: '恶意文档会在这里伤害到我吗？',
      answer: '预览器的设计目标就是让它无法做到。脚本和宏不会被运行，嵌入对象不会被激活，远程图片不会被请求，文档标记会经过过滤并被限制在无法访问本站及其数据的沙箱中。',
    },
    {
      question: '支持哪些格式？',
      answer: '支持 PDF、DOC、DOCX、TXT 和 Markdown。受密码保护的文件暂不支持；内容与扩展名不一致的文件会被拒绝。',
    },
    {
      question: '为什么我的 .docx 文件被拒绝了？',
      answer: '扩展名必须与内容一致。.docx 是一个 ZIP 包，其中必须包含 Word 文档部件，因此把 .xlsx 或普通 ZIP 改名为 .docx 会被拒绝，而不会交给需要靠猜测的解析器。',
    },
    {
      question: '为什么链接在新标签页打开，而不是在预览里？',
      answer: '预览运行在一个完全没有导航权限的沙箱里。正是这一点让文档无法操纵本页面，因此链接会单独列出，并在新标签页中安全打开。',
    },
    {
      question: '为什么文档里的图片不显示了？',
      answer: '只有当图片以嵌入的位图数据形式存在时才会显示。远程图片会被拦截，这样打开文件就不会向第三方泄露你打开过它；SVG、EMF 等矢量格式也会被拒绝，因为它们可能携带脚本。',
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
    linksHint: '連結集中列在這裡，不在文件預覽內啟用，因此預覽本身無法導向其他網頁。',
    pageLabel: '第 {page} 頁，共 {total} 頁',
    previousPage: '上一頁',
    nextPage: '下一頁',
    securityTitle: '預覽的安全措施',
    securityPoints: [
      '檔案在瀏覽器內讀取，不會上傳。',
      '檔案會視為不可信的輸入，解析前先檢查內容與副檔名是否相符。',
      '純文字以文字顯示；文件以畫布或不允許指令碼的沙箱顯示，避免文件標記存取本站資料。',
      '不執行指令碼或巨集，不啟用嵌入物件，也不載入遠端圖片。',
    ],
    howToTitle: '使用方法',
    howToSteps: [
      '選擇或拖入一個 PDF、DOC、DOCX、TXT 或 Markdown 檔案。',
      '等待裝置完成檔案檢查與解析。',
      '閱讀預覽、捲動 PDF 頁面，或從下方清單開啟文件連結。',
      '閱讀完畢後關閉文件，或開啟另一個檔案。',
    ],
    howItWorksTitle: '檢視器的運作原理',
    howItWorksParagraphs: [
      '檢視器會核對檔名、瀏覽器回報的類型及實際內容。例如將試算表改名為 .docx，會遭到拒絕，而不是猜測其格式。',
      '純文字直接以文字顯示。DOCX 轉為少量語義標籤；Markdown 關閉原始 HTML。兩者會經過允許清單過濾，再放入無網路存取權的不透明來源沙箱。舊版 DOC 只擷取正文，PDF 則繪製至畫布。',
      '預覽不執行文件指令碼或巨集，也不載入遠端圖片。不支援或無法驗證的檔案會顯示原因，檔案內容不會上傳。',
    ],
    faqTitle: '常見問題',
    faqItems: [
      {
        question: '文件會上傳到伺服器嗎？',
        answer: '不會。檔案由瀏覽器在裝置上讀取。載入頁面與尚未快取的解析資源仍需要網路，但不會上傳文件內容。',
      },
      {
        question: '預覽如何處理不可信的文件？',
        answer: '不執行指令碼或巨集，不啟用嵌入物件，不請求遠端圖片。文件標記會經過過濾並放入沙箱，限制其存取本站與資料。',
      },
      {
        question: '支援哪些檔案格式？',
        answer: '支援 PDF、DOC、DOCX、TXT 和 Markdown。暫不支援受密碼保護的檔案，內容與副檔名不符的檔案也會被拒絕。',
      },
      {
        question: '為什麼 .docx 檔案被拒絕？',
        answer: '副檔名必須符合內容。.docx 是包含 Word 文件部件的 ZIP 套件，因此將 .xlsx 或一般 ZIP 改名為 .docx 無法通過檢查。',
      },
      {
        question: '為什麼連結在新分頁開啟？',
        answer: '沙箱中的文件標記沒有導覽權限。連結會另行列出，並在新分頁開啟，避免文件取代目前頁面。',
      },
      {
        question: '為什麼文件內的圖片沒有顯示？',
        answer: 'DOCX 和 Markdown 預覽只允許內嵌點陣圖片。遠端圖片與 SVG、EMF 等向量格式會被封鎖，避免外部請求與主動內容。',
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
    linksHint: 'プレビュー内のリンクを有効にせず、ここに一覧表示します。文書内から別のページへ移動することを防ぎます。',
    pageLabel: '{total} ページ中 {page} ページ',
    previousPage: '前のページ',
    nextPage: '次のページ',
    securityTitle: 'プレビューの安全対策',
    securityPoints: [
      'ファイルはブラウザで読み込み、アップロードしません。',
      'ファイルを信頼できない入力として扱い、解析前に内容と拡張子が一致するかを確認します。',
      '文字はテキストとして、文書はキャンバスまたはスクリプトを許可しないサンドボックスで表示します。',
      'スクリプトやマクロは実行せず、埋め込みオブジェクトや外部画像も読み込みません。',
    ],
    howToTitle: '使い方',
    howToSteps: [
      'PDF、DOC、DOCX、TXT、Markdown ファイルを選択するかドロップします。',
      '端末上での確認と解析が終わるまで待ちます。',
      'プレビューを読み、PDF のページをスクロールします。文書内のリンクは下の一覧から開けます。',
      '読み終えたら閉じるか、別のファイルを開きます。',
    ],
    howItWorksTitle: 'ビューアーのしくみ',
    howItWorksParagraphs: [
      'ファイル名、ブラウザが報告する種類、実際のバイト列を確認します。表計算ファイルを .docx に改名した場合などは、推測で開かずに拒否します。',
      'プレーンテキストは文字として表示します。DOCX は限られた HTML 要素に変換し、Markdown は生の HTML を無効にします。両者を許可リストでフィルタリングし、ネットワークアクセスのない不透明オリジンのサンドボックスに表示します。旧 DOC は本文のみを抽出し、PDF はキャンバスに描画します。',
      '文書のスクリプトやマクロは実行せず、外部画像も読み込みません。対応していないファイルや検証できないファイルには理由を表示します。文書の内容は送信しません。',
    ],
    faqTitle: 'よくある質問',
    faqItems: [
      {
        question: '文書はサーバーにアップロードされますか？',
        answer: 'いいえ。ファイルはブラウザ内で読み込みます。ページや未キャッシュの解析用リソースの読み込みには通信が必要ですが、文書の内容はアップロードしません。',
      },
      {
        question: '信頼できない文書にどのような対策をしていますか？',
        answer: 'スクリプト・マクロ・埋め込みオブジェクトを実行せず、外部画像を取得しません。文書のマークアップはフィルタリングし、サイトのデータにアクセスできないサンドボックスに隔離します。',
      },
      {
        question: 'どの形式に対応していますか？',
        answer: 'PDF、DOC、DOCX、TXT、Markdown です。パスワード付きファイルは非対応です。内容と拡張子が一致しない場合も拒否します。',
      },
      {
        question: 'DOCX ファイルが拒否されるのはなぜですか？',
        answer: 'DOCX は Word の文書部品を含む ZIP パッケージである必要があります。XLSX や通常の ZIP を .docx に改名しても開けません。',
      },
      {
        question: 'リンクが新しいタブで開くのはなぜですか？',
        answer: '文書のマークアップはサンドボックス内から移動できません。リンクを別途一覧表示して新しいタブで開くことで、現在のページが文書によって置き換えられるのを防ぎます。',
      },
      {
        question: '文書の画像が表示されないのはなぜですか？',
        answer: 'DOCX と Markdown のプレビューでは埋め込みのラスター画像のみを許可します。外部画像や SVG・EMF などは、外部通信や能動的なコンテンツを避けるためにブロックします。',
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
    linksHint: 'Los enlaces se muestran aquí en lugar de activarse dentro de la vista previa, para impedir que el documento navegue a otra página.',
    pageLabel: 'Página {page} de {total}',
    previousPage: 'Página anterior',
    nextPage: 'Página siguiente',
    securityTitle: 'Medidas de seguridad de la vista previa',
    securityPoints: [
      'El archivo se lee en el navegador y nunca se sube.',
      'Se trata como entrada no fiable y se comprueba que el contenido coincida con la extensión antes de analizarlo.',
      'El texto se muestra como texto y los documentos se dibujan en un lienzo o se aíslan en un entorno sin scripts.',
      'No se ejecutan scripts ni macros, ni se activan objetos incrustados o imágenes remotas.',
    ],
    howToTitle: 'Cómo usarlo',
    howToSteps: [
      'Elige o arrastra un archivo PDF, DOC, DOCX, TXT o Markdown.',
      'Espera a que se compruebe y analice en tu dispositivo.',
      'Lee la vista previa, recorre las páginas del PDF y abre enlaces desde la lista situada debajo.',
      'Cierra el documento o abre otro archivo cuando termines.',
    ],
    howItWorksTitle: 'Cómo funciona el visor',
    howItWorksParagraphs: [
      'El visor comprueba el nombre, el tipo declarado por el navegador y los bytes reales del archivo. Si no coinciden, por ejemplo una hoja de cálculo renombrada a .docx, lo rechaza en lugar de adivinar su formato.',
      'El texto plano se muestra como texto. DOCX se convierte en un conjunto limitado de etiquetas y Markdown se procesa con HTML sin formato desactivado. Ambos se filtran con una lista de elementos permitidos y se aíslan en un marco de origen opaco sin acceso a la red. Los DOC antiguos aportan solo el cuerpo de texto y los PDF se dibujan en un lienzo.',
      'No se ejecutan scripts ni macros del documento y no se cargan imágenes remotas. Los archivos no admitidos o que no se pueden verificar muestran una explicación. El contenido no se sube.',
    ],
    faqTitle: 'Preguntas frecuentes',
    faqItems: [
      {
        question: '¿Se suben mis documentos a un servidor?',
        answer: 'No. El archivo se lee en el navegador. Cargar la página y los recursos de análisis aún no almacenados en caché requiere conexión, pero el contenido del documento no se sube.',
      },
      {
        question: '¿Cómo se aísla un documento no fiable?',
        answer: 'No se ejecutan scripts, macros ni objetos incrustados, ni se solicitan imágenes remotas. El marcado del documento se filtra y se aísla en un entorno sin acceso al sitio ni a sus datos.',
      },
      {
        question: '¿Qué formatos se admiten?',
        answer: 'PDF, DOC, DOCX, TXT y Markdown. No se admiten archivos protegidos con contraseña ni aquellos cuyo contenido no coincida con la extensión.',
      },
      {
        question: '¿Por qué se rechaza mi archivo DOCX?',
        answer: 'Un DOCX debe ser un paquete ZIP con una parte de documento de Word. Renombrar un XLSX o un ZIP normal a .docx no lo convierte en un documento válido.',
      },
      {
        question: '¿Por qué los enlaces se abren en una pestaña nueva?',
        answer: 'El marcado del documento no tiene permisos de navegación dentro del entorno aislado. Los enlaces se muestran por separado y se abren en una pestaña nueva para que el documento no sustituya esta página.',
      },
      {
        question: '¿Por qué falta una imagen del documento?',
        answer: 'Las vistas previas de DOCX y Markdown solo permiten imágenes ráster incrustadas. Las imágenes remotas y los formatos como SVG o EMF se bloquean para evitar peticiones externas y contenido activo.',
      },
    ],
    relatedTitle: 'Herramientas relacionadas',
  },
}

/** Unknown locales fall back to English. */
export function documentViewerCopy(locale: string): DocumentViewerContent {
  return isSupportedLocale(locale) ? content[locale] : en
}
