import { isSupportedLocale, type Locale } from '../config/locales'
import type { TextStatsMetricKey } from '../processing/text-stats/types'

/**
 * Long-form copy for the File Word Counter page.
 *
 * Every supported site language has authored page copy. Unknown locales fall
 * back to English. Registry and SEO entries remain in the i18n catalogs.
 */

/** Statistics rendered as small detail cards. */
export const FILE_TEXT_METRIC_KEYS = [
  'chineseCharacters',
  'englishWords',
  'charactersWithoutSpaces',
  'sentences',
  'paragraphs',
  'lines',
] as const satisfies readonly TextStatsMetricKey[]

export type FileTextMetricKey = typeof FILE_TEXT_METRIC_KEYS[number]

export interface FileTextCountMetricCopy {
  label: string
  hint: string
}

export interface FileTextCountFaqItem {
  question: string
  answer: string
}

export interface FileTextCountContent {
  drop: string
  formats: string
  reading: string
  extracting: string
  counting: string
  workspaceTitle: string
  fileInfoTitle: string
  sizeLabel: string
  replace: string
  reset: string
  statsTitle: string
  totalLabel: string
  totalHint: string
  charactersLabel: string
  readingTimeLabel: string
  readingTimeUnderMinute: string
  readingTimeMinutes: string
  pagesLabel: string
  metrics: Record<FileTextMetricKey, FileTextCountMetricCopy>
  totalNote: string
  readingTimeNote: string
  privacyNote: string
  howToTitle: string
  howToSteps: readonly string[]
  howItWorksTitle: string
  howItWorksParagraphs: readonly string[]
  faqTitle: string
  faqItems: readonly FileTextCountFaqItem[]
  relatedTitle: string
}

export const fileTextCountContent: Record<Locale, FileTextCountContent> = {
  en: {
    drop: 'Drop your file here',
    formats: 'PDF · DOC · DOCX · TXT · Markdown',
    reading: 'Reading file…',
    extracting: 'Extracting text…',
    counting: 'Counting words…',
    workspaceTitle: 'File word count workspace',
    fileInfoTitle: 'File',
    sizeLabel: 'File size',
    replace: 'Choose another file',
    reset: 'Reset',
    statsTitle: 'Text statistics',
    totalLabel: 'Total Words',
    totalHint: 'Chinese characters + English words + numbers',
    charactersLabel: 'Characters',
    readingTimeLabel: 'Reading Time',
    readingTimeUnderMinute: '< 1 min',
    readingTimeMinutes: '{count} min',
    pagesLabel: 'Pages',
    metrics: {
      chineseCharacters: { label: 'Chinese Characters', hint: 'One per Han character' },
      englishWords: { label: 'English Words', hint: 'Contractions and hyphens stay one word' },
      charactersWithoutSpaces: { label: 'Characters Without Spaces', hint: 'All whitespace removed' },
      sentences: { label: 'Sentences', hint: '. ! ? … 。！？' },
      paragraphs: { label: 'Paragraphs', hint: 'Split by a blank line' },
      lines: { label: 'Lines', hint: 'Empty lines included' },
    },
    totalNote: 'Total Words adds Chinese characters, English words, and numbers. Each item is counted once, so mixed text is never double counted.',
    readingTimeNote: 'Estimated at 200 English words or 300 Chinese characters per minute.',
    privacyNote: 'Your file is read and counted in this browser tab. It is never uploaded, stored, or sent to analytics.',
    howToTitle: 'How to Use',
    howToSteps: [
      'Choose a PDF, DOC, DOCX, TXT, or Markdown file, or drop it onto the upload area.',
      'The file is parsed in your browser and the statistics appear automatically. There is no submit button.',
      'Read Total Words and Characters first, then the smaller cards for detail. PDFs also show their page count.',
      'Use Choose another file to count a different document, or Reset to start over.',
    ],
    howItWorksTitle: 'How File Word Counting Works',
    howItWorksParagraphs: [
      'The file is turned into plain text on your device, then handed to the same counting engine the Text Word Counter uses. The two tools therefore report identical numbers for identical text.',
      'PDF: the text layer of every page is extracted. A scanned or image-only PDF has no text layer, so the tool reports that instead of showing 0 words. OCR is not included.',
      'DOCX: document text is extracted, keeping paragraphs, headings, list items, table cell text, and links. Fonts, colours, sizes, and layout are ignored because they do not affect the word count.',
      'DOC (Word 97–2003): the legacy binary format is read directly, including text stored as Windows-1252 or UTF-16. Text marked as deleted by tracked changes is left out.',
      'Markdown: syntax is removed so only readable text is counted. "# Hello" counts as Hello, **bold** counts as bold, and link labels are counted without their URLs.',
      'TXT: UTF-8 is the default; a byte order mark also identifies UTF-16LE or UTF-16BE. Windows, macOS, and Unix line endings are handled the same way.',
      'Words, characters, sentences, paragraphs, lines, and reading time all come from the shared engine, so the rules match the Text Word Counter exactly.',
    ],
    faqTitle: 'FAQ',
    faqItems: [
      {
        question: 'Are my files uploaded to a server?',
        answer: 'No. The file is read in your browser and the text is counted on your device. Nothing is uploaded, stored, or sent to analytics — not even the file name.',
      },
      {
        question: 'Why does my scanned PDF show an error instead of 0 words?',
        answer: 'A scanned PDF is a picture of text, not text. This version has no OCR, so there is nothing to count. Reporting 0 words would be misleading, so the page explains that no text layer was found.',
      },
      {
        question: 'Does the File Word Counter give the same numbers as the Text Word Counter?',
        answer: 'Yes. Both tools call the same counting engine. If you paste the same text into the Text Word Counter and upload a TXT file with that text here, every statistic matches.',
      },
      {
        question: 'Are Chinese and English counted the same way?',
        answer: 'Yes. Total Words adds Chinese characters, English words, and numbers together, counting each item once, so mixed Chinese and English text is never double counted.',
      },
      {
        question: 'Which file formats are supported?',
        answer: 'PDF, DOC, DOCX, TXT, and Markdown. Password-protected PDFs, DOC files, and DOCX files are not supported yet, and other formats are rejected with a clear message.',
      },
      {
        question: 'Does Markdown syntax count as words?',
        answer: 'No. Heading marks, list bullets, emphasis markers, code fences, and link targets are stripped before counting, so only the text a reader sees is counted.',
      },
    ],
    relatedTitle: 'Related Tools',
  },
  'zh-cn': {
    drop: '把文件拖到这里',
    formats: 'PDF · DOC · DOCX · TXT · Markdown',
    reading: '正在读取文件…',
    extracting: '正在提取文字…',
    counting: '正在统计字数…',
    workspaceTitle: '文件字数统计工作区',
    fileInfoTitle: '文件信息',
    sizeLabel: '文件大小',
    replace: '重新选择文件',
    reset: '重置',
    statsTitle: '统计结果',
    totalLabel: '总字数',
    totalHint: '中文汉字 + 英文单词 + 数字项',
    charactersLabel: '字符数',
    readingTimeLabel: '预计阅读时间',
    readingTimeUnderMinute: '< 1 分钟',
    readingTimeMinutes: '{count} 分钟',
    pagesLabel: '页数',
    metrics: {
      chineseCharacters: { label: '中文汉字', hint: '每个汉字计为一个字' },
      englishWords: { label: '英文单词', hint: '缩写与连字符词计为一个' },
      charactersWithoutSpaces: { label: '不含空格字符数', hint: '排除全部空白字符' },
      sentences: { label: '句子数', hint: '. ! ? … 。！？' },
      paragraphs: { label: '段落数', hint: '以空行分隔' },
      lines: { label: '行数', hint: '包含空行' },
    },
    totalNote: '总字数 = 中文汉字数 + 英文单词数 + 数字项数，每一项只统计一次，中英混排不会重复计数。',
    readingTimeNote: '按英文每分钟 200 个单词、中文每分钟 300 个汉字估算。',
    privacyNote: '文件仅在当前浏览器标签页中读取和统计，不会上传、不会保存，也不会发送到分析服务。',
    howToTitle: '如何使用',
    howToSteps: [
      '选择或拖入 PDF、DOC、DOCX、TXT 或 Markdown 文件。',
      '文件会在浏览器中解析，统计结果自动显示，不需要点击提交。',
      '先看总字数和字符数，再看下方各项细分统计；PDF 还会显示页数。',
      '需要统计其他文件时点击“重新选择文件”，或点击“重置”重新开始。',
    ],
    howItWorksTitle: '文件字数统计说明',
    howItWorksParagraphs: [
      '文件会在你的设备上转换为纯文本，然后交给与“在线字数统计器”相同的统计引擎，因此相同文本在两个工具中的结果完全一致。',
      'PDF：逐页提取文字层。扫描件或纯图片 PDF 没有文字层，工具会明确提示，而不是显示 0 个字；本版本不包含 OCR。',
      'DOCX：提取文档正文，保留段落、标题、列表项、表格单元格文字和链接。字体、颜色、字号和版式会被忽略，因为它们不影响字数。',
      'DOC（Word 97–2003）：直接解析旧版二进制格式，同时支持 Windows-1252 与 UTF-16 存储的文字，并排除修订记录中被删除的内容。',
      'Markdown：先去掉语法再统计，只统计可读文字。“# Hello” 按 Hello 统计，“**粗体**” 按 粗体 统计，链接只统计文字不统计网址。',
      'TXT：默认按 UTF-8 读取，带 BOM 时也识别 UTF-16LE 或 UTF-16BE；Windows、macOS 和 Unix 三种换行符的处理结果一致。',
      '字数、字符数、句子、段落、行数和阅读时间全部来自共享统计引擎，规则与“在线字数统计器”完全相同。',
    ],
    faqTitle: '常见问题',
    faqItems: [
      {
        question: '我的文件会被上传到服务器吗？',
        answer: '不会。文件只在浏览器中读取，并在你的设备上完成统计；不会上传、不会保存，也不会进入分析数据，连文件名都不会外传。',
      },
      {
        question: '为什么扫描版 PDF 显示错误，而不是 0 个字？',
        answer: '扫描版 PDF 本质是文字的图片，不是文字。本版本不包含 OCR，没有可统计的内容，显示 0 个字会产生误导，因此页面会明确说明没有找到文字层。',
      },
      {
        question: '文件字数统计和在线字数统计器的结果一致吗？',
        answer: '一致。两个工具调用同一个统计引擎。把同样的文本粘贴到在线字数统计器，再上传内容相同的 TXT 文件，所有统计项都完全相同。',
      },
      {
        question: '中文和英文的统计方式一样吗？',
        answer: '一样。总字数会把中文汉字、英文单词和数字项相加，每一项只计一次，因此中英混排不会重复计数。',
      },
      {
        question: '支持哪些文件格式？',
        answer: '支持 PDF、DOC、DOCX、TXT 和 Markdown。受密码保护的 PDF、DOC、DOCX 暂不支持，其他格式会给出明确提示。',
      },
      {
        question: 'Markdown 的语法符号会被算作文字吗？',
        answer: '不会。标题符号、列表符号、强调符号、代码块围栏和链接地址都会在统计前去掉，只统计读者真正看到的文字。',
      },
    ],
    relatedTitle: '相关工具',
  },
  'zh-tw': {
    drop: '將檔案拖曳到這裡',
    formats: 'PDF · DOC · DOCX · TXT · Markdown',
    reading: '正在讀取檔案…',
    extracting: '正在擷取文字…',
    counting: '正在統計字數…',
    workspaceTitle: '檔案字數統計工作區',
    fileInfoTitle: '檔案資訊',
    sizeLabel: '檔案大小',
    replace: '選擇其他檔案',
    reset: '重設',
    pagesLabel: '頁數',
    privacyNote: '檔案只在目前的瀏覽器分頁讀取和統計，不會上傳、儲存或傳送至分析服務。',
    howToTitle: '使用方法',
    howToSteps: [
      '選擇或拖入一個 PDF、DOC、DOCX、TXT 或 Markdown 檔案。',
      '瀏覽器會自動解析並顯示統計結果，無須按下提交。',
      '先查看總字數與字元數，再看細分統計；PDF 也會顯示頁數。',
      '按「選擇其他檔案」統計另一份文件，或按「重設」重新開始。',
    ],
    howItWorksTitle: '檔案字數統計原理',
    howItWorksParagraphs: [
      '檔案會在裝置上轉為純文字，再交給線上字數統計器使用的同一個統計引擎。相同文字在兩個工具中的統計結果一致。',
      'PDF：逐頁擷取文字層。掃描或純圖片 PDF 沒有可統計的文字層，工具會顯示說明而不是回報 0 字。本工具不含 OCR。',
      'DOCX：擷取正文、段落、標題、列表、表格儲存格與連結文字，忽略不影響字數的字型、顏色、大小和版面。',
      'DOC（Word 97–2003）：直接讀取舊版二進位格式，支援 Windows-1252 和 UTF-16 文字，排除追蹤修訂中標記為刪除的文字。',
      'Markdown：先移除語法再統計。標題標記、粗體標記與連結網址不計入字數，保留可閱讀的文字。',
      'TXT：預設以 UTF-8 讀取，遇到 BOM 時可辨識 UTF-16LE 或 UTF-16BE。Windows、macOS 和 Unix 換行會採用相同規則。',
      '字數、字元數、句子、段落、行數和閱讀時間都來自共享引擎，規則與線上字數統計器相同。',
    ],
    faqTitle: '常見問題',
    faqItems: [
      {
        question: '檔案會上傳到伺服器嗎？',
        answer: '不會。瀏覽器在你的裝置上讀取並統計文字，不會上傳、儲存或傳送至分析服務，檔名也不會外傳。',
      },
      {
        question: '為什麼掃描 PDF 顯示錯誤，而不是 0 字？',
        answer: '掃描 PDF 是文字的圖片，沒有可擷取的文字層。本工具沒有 OCR，會說明無法取得文字，避免以 0 字誤導。',
      },
      {
        question: '結果和線上字數統計器一致嗎？',
        answer: '一致。兩個工具使用相同引擎；上傳與貼上相同的純文字內容時，各項統計會一致。',
      },
      {
        question: '中英文混排如何統計？',
        answer: '總字數為中文漢字、英文字詞和數字項之和，每個項目只計算一次，不會重複計數。',
      },
      {
        question: '支援哪些格式？',
        answer: '支援 PDF、DOC、DOCX、TXT 和 Markdown。暫不支援受密碼保護的 PDF、DOC 與 DOCX，其他格式會顯示錯誤提示。',
      },
      {
        question: 'Markdown 語法會算進字數嗎？',
        answer: '不會。標題、列表、強調標記、程式碼圍欄和連結網址會先移除，再統計可閱讀文字。',
      },
    ],
    statsTitle: '統計結果',
    totalLabel: '總字數',
    totalHint: '中文漢字 + 英文字詞 + 數字項',
    charactersLabel: '字元數',
    readingTimeLabel: '預估閱讀時間',
    readingTimeUnderMinute: '< 1 分鐘',
    readingTimeMinutes: '{count} 分鐘',
    metrics: {
      chineseCharacters: {
        label: '中文漢字',
        hint: '每個漢字計為一字',
      },
      englishWords: {
        label: '英文字詞',
        hint: '縮寫與連字號詞各計為一詞',
      },
      charactersWithoutSpaces: {
        label: '不含空白字元數',
        hint: '排除所有空白字元',
      },
      sentences: {
        label: '句子數',
        hint: '. ! ? … 。！？',
      },
      paragraphs: {
        label: '段落數',
        hint: '以空白行分隔',
      },
      lines: {
        label: '行數',
        hint: '包含空白行',
      },
    },
    totalNote: '總字數為中文漢字、英文字詞與數字項的總和。每一項只統計一次，中英混排不會重複計數。',
    readingTimeNote: '以英文每分鐘 200 詞、中文每分鐘 300 字估算。',
    relatedTitle: '相關工具',
  },
  ja: {
    drop: 'ここにファイルをドロップ',
    formats: 'PDF · DOC · DOCX · TXT · Markdown',
    reading: 'ファイルを読み込み中…',
    extracting: 'テキストを抽出中…',
    counting: '文字数を集計中…',
    workspaceTitle: 'ファイルの文字数集計',
    fileInfoTitle: 'ファイル情報',
    sizeLabel: 'ファイルサイズ',
    replace: '別のファイルを選択',
    reset: 'リセット',
    pagesLabel: 'ページ',
    privacyNote: 'ファイルは現在のブラウザタブで読み込み、集計します。アップロード、保存、解析サービスへの送信は行いません。',
    howToTitle: '使い方',
    howToSteps: [
      'PDF、DOC、DOCX、TXT、Markdown ファイルを選択するか、ドロップします。',
      'ブラウザが自動で解析し、集計結果を表示します。送信操作は不要です。',
      '合計語数と文字数、各項目の内訳を確認します。PDF はページ数も表示します。',
      '別の文書を集計する場合は「別のファイルを選択」、最初からやり直す場合は「リセット」を押します。',
    ],
    howItWorksTitle: 'ファイル集計のしくみ',
    howItWorksParagraphs: [
      'ファイルを端末上でプレーンテキストに変換し、テキスト文字数カウンターと同じエンジンで集計します。同じテキストなら結果も一致します。',
      'PDF：各ページのテキスト層を抽出します。スキャンや画像のみの PDF には読み取れる文字がないため、0 語と表示せず、その理由を案内します。OCR は行いません。',
      'DOCX：本文、段落、見出し、リスト、表のセル、リンクのテキストを抽出します。フォント、色、文字サイズ、レイアウトは集計に使いません。',
      'DOC（Word 97–2003）：バイナリ形式を直接解析し、Windows-1252 と UTF-16 の文字を読み取ります。変更履歴で削除済みとされた文字は除外します。',
      'Markdown：見出しや強調の記号、リンク先 URL などの構文を取り除いてから、表示されるテキストを集計します。',
      'TXT：通常は UTF-8 で読み込み、BOM があれば UTF-16LE と UTF-16BE にも対応します。Windows、macOS、Unix の改行は同じ規則で扱います。',
      '文字数にはかなも含まれます。合計語数は漢字・ラテン文字の単語・数値の合計であり、日本語の形態素解析ではありません。文、段落、行、読了時間も共有エンジンで計算します。',
    ],
    faqTitle: 'よくある質問',
    faqItems: [
      {
        question: 'ファイルはサーバーに送信されますか？',
        answer: 'いいえ。ファイルの読み込みと集計は端末内で完結します。ファイル名も含め、アップロード、保存、解析サービスへの送信は行いません。',
      },
      {
        question: 'スキャン PDF が 0 語ではなくエラーになるのはなぜですか？',
        answer: 'スキャン PDF は文字の画像で、抽出できるテキスト層がありません。OCR は非対応のため、0 語と誤解させずに理由を表示します。',
      },
      {
        question: 'テキスト文字数カウンターと同じ結果になりますか？',
        answer: 'はい。同じエンジンを使っています。同一内容の TXT ファイルを選択し、その文字列をテキストカウンターに貼り付けると各項目が一致します。',
      },
      {
        question: '漢字と英単語が混在する場合はどう数えますか？',
        answer: '漢字、ラテン文字の単語、数値を別々に数えて加算します。かなは文字数には含まれますが、合計語数には含まれません。',
      },
      {
        question: '対応形式は何ですか？',
        answer: 'PDF、DOC、DOCX、TXT、Markdown です。パスワード付きの PDF、DOC、DOCX は非対応です。その他の形式はエラーを表示します。',
      },
      {
        question: 'Markdown の記号も語数に含まれますか？',
        answer: 'いいえ。見出し、リスト、強調記号、コードフェンス、リンク先 URL を取り除き、読めるテキストを集計します。',
      },
    ],
    statsTitle: 'テキストの集計',
    totalLabel: '合計語数',
    totalHint: '漢字 + ラテン文字の単語 + 数値',
    charactersLabel: '文字数',
    readingTimeLabel: '推定読了時間',
    readingTimeUnderMinute: '1 分未満',
    readingTimeMinutes: '{count} 分',
    metrics: {
      chineseCharacters: {
        label: '漢字数',
        hint: '漢字 1 文字を 1 として集計',
      },
      englishWords: {
        label: '英単語数',
        hint: '短縮形やハイフン語は 1 語',
      },
      charactersWithoutSpaces: {
        label: '空白を除く文字数',
        hint: '空白・タブ・改行を除外',
      },
      sentences: {
        label: '文の数',
        hint: '. ! ? … 。！？',
      },
      paragraphs: {
        label: '段落数',
        hint: '空行で区切られた段落',
      },
      lines: {
        label: '行数',
        hint: '空行も含めて集計',
      },
    },
    totalNote: '合計語数は漢字、ラテン文字の単語、数値をそれぞれ数えて加算します。かなや他の文字は文字数に含まれますが、この語数には含まれません。',
    readingTimeNote: '英語は毎分 200 語、中国語の漢字は毎分 300 文字で推定します。',
    relatedTitle: '関連ツール',
  },
  es: {
    drop: 'Arrastra aquí tu archivo',
    formats: 'PDF · DOC · DOCX · TXT · Markdown',
    reading: 'Leyendo el archivo…',
    extracting: 'Extrayendo el texto…',
    counting: 'Contando las palabras…',
    workspaceTitle: 'Recuento de palabras del archivo',
    fileInfoTitle: 'Archivo',
    sizeLabel: 'Tamaño del archivo',
    replace: 'Elegir otro archivo',
    reset: 'Restablecer',
    pagesLabel: 'Páginas',
    privacyNote: 'El archivo se lee y se cuenta en esta pestaña del navegador. Nunca se sube, se guarda ni se envía a servicios de analítica.',
    howToTitle: 'Cómo usarlo',
    howToSteps: [
      'Elige o arrastra un archivo PDF, DOC, DOCX, TXT o Markdown.',
      'El navegador lo analiza y muestra las estadísticas automáticamente, sin botón de envío.',
      'Consulta palabras, caracteres y sus desgloses. Los PDF también muestran el número de páginas.',
      'Pulsa Elegir otro archivo para analizar otro documento o Restablecer para empezar de nuevo.',
    ],
    howItWorksTitle: 'Cómo se cuenta el texto de un archivo',
    howItWorksParagraphs: [
      'El archivo se convierte en texto plano en tu dispositivo y se analiza con el mismo motor del contador de texto. El mismo texto produce las mismas estadísticas en ambas herramientas.',
      'PDF: se extrae la capa de texto de cada página. Un PDF escaneado o formado solo por imágenes no tiene texto extraíble; la herramienta lo explica en lugar de mostrar 0 palabras. No incluye OCR.',
      'DOCX: se extraen párrafos, títulos, listas, texto de celdas y enlaces. Se ignoran fuentes, colores, tamaños y diseño, ya que no cambian el recuento.',
      'DOC (Word 97–2003): se analiza el formato binario, incluido texto Windows-1252 y UTF-16. Se excluye el texto marcado como eliminado en el control de cambios.',
      'Markdown: se quita la sintaxis antes de contar. Se conservan las palabras de títulos, negritas y enlaces, sin contar los marcadores ni las URL de destino.',
      'TXT: se usa UTF-8 por defecto. Con una marca BOM también se reconocen UTF-16LE y UTF-16BE. Los saltos de línea de Windows, macOS y Unix siguen las mismas reglas.',
      'Las palabras, caracteres, oraciones, párrafos, líneas y tiempo de lectura proceden del motor compartido, con las mismas reglas que el contador de texto.',
    ],
    faqTitle: 'Preguntas frecuentes',
    faqItems: [
      {
        question: '¿Mis archivos se suben a un servidor?',
        answer: 'No. El archivo se lee y se cuenta en tu dispositivo. No se sube, se guarda ni se envía a analítica, ni siquiera su nombre.',
      },
      {
        question: '¿Por qué un PDF escaneado muestra un error en lugar de 0 palabras?',
        answer: 'Un PDF escaneado es una imagen de texto. No incluye una capa de texto y esta herramienta no hace OCR, por lo que explica la limitación en lugar de dar un recuento engañoso.',
      },
      {
        question: '¿Coincide con el contador de texto?',
        answer: 'Sí. Ambas herramientas utilizan el mismo motor. Si pegas un texto y subes un TXT con exactamente ese contenido, todas las estadísticas coinciden.',
      },
      {
        question: '¿Cómo se cuentan los textos mixtos?',
        answer: 'El total suma caracteres chinos, palabras con letras latinas y números. Cada elemento se cuenta una sola vez, sin duplicarlo.',
      },
      {
        question: '¿Qué formatos se admiten?',
        answer: 'PDF, DOC, DOCX, TXT y Markdown. No se admiten PDF, DOC o DOCX protegidos con contraseña. Los demás formatos muestran un aviso de error.',
      },
      {
        question: '¿Se cuenta la sintaxis de Markdown?',
        answer: 'No. Se eliminan marcadores de títulos, listas, énfasis, cercas de código y URL de destino antes de contar el texto legible.',
      },
    ],
    statsTitle: 'Estadísticas del texto',
    totalLabel: 'Palabras totales',
    totalHint: 'Caracteres chinos + palabras latinas + números',
    charactersLabel: 'Caracteres',
    readingTimeLabel: 'Tiempo de lectura',
    readingTimeUnderMinute: '< 1 min',
    readingTimeMinutes: '{count} min',
    metrics: {
      chineseCharacters: {
        label: 'Caracteres chinos',
        hint: 'Cada carácter Han cuenta una vez',
      },
      englishWords: {
        label: 'Palabras latinas',
        hint: 'Contracciones y palabras con guion cuentan como una',
      },
      charactersWithoutSpaces: {
        label: 'Caracteres sin espacios',
        hint: 'Excluye todos los espacios en blanco',
      },
      sentences: {
        label: 'Oraciones',
        hint: '. ! ? … 。！？',
      },
      paragraphs: {
        label: 'Párrafos',
        hint: 'Separados por una línea en blanco',
      },
      lines: {
        label: 'Líneas',
        hint: 'Incluye las líneas vacías',
      },
    },
    totalNote: 'El total suma caracteres chinos, palabras con letras latinas y números. Cada elemento se cuenta una sola vez, incluso en textos mixtos.',
    readingTimeNote: 'Estimación de 200 palabras inglesas o 300 caracteres chinos por minuto.',
    relatedTitle: 'Herramientas relacionadas',
  },
}

/** Unknown locales fall back to English. */
export function fileTextCountCopy(locale: string): FileTextCountContent {
  return isSupportedLocale(locale) ? fileTextCountContent[locale] : fileTextCountContent.en
}
