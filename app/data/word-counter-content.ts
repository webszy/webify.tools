import { isSupportedLocale, type Locale } from '../config/locales'

/**
 * Long-form copy for the Text Word Counter page.
 *
 * Every supported site language has authored page copy. Unknown locales fall
 * back to English. Tool and category registry entries remain in the catalogs.
 */

/** Metrics rendered as small cards. Total Words, Characters and Reading Time have their own emphasis. */
export type WordCounterMetricKey = 'chineseCharacters' | 'englishWords' | 'charactersWithoutSpaces' | 'sentences' | 'paragraphs' | 'lines'

export const WORD_COUNTER_METRIC_KEYS = [
  'chineseCharacters',
  'englishWords',
  'charactersWithoutSpaces',
  'sentences',
  'paragraphs',
  'lines',
] as const satisfies readonly WordCounterMetricKey[]

export interface WordCounterMetricCopy {
  label: string
  hint: string
}

export interface WordCounterFaqItem {
  question: string
  answer: string
}

export interface WordCounterContent {
  editorLabel: string
  placeholder: string
  paste: string
  copy: string
  copied: string
  clear: string
  pasteFailed: string
  copyFailed: string
  statsTitle: string
  totalLabel: string
  totalHint: string
  charactersLabel: string
  readingTimeLabel: string
  readingTimeUnderMinute: string
  readingTimeMinutes: string
  metrics: Record<WordCounterMetricKey, WordCounterMetricCopy>
  totalNote: string
  readingTimeNote: string
  howToTitle: string
  howToSteps: readonly string[]
  howItWorksTitle: string
  howItWorksParagraphs: readonly string[]
  faqTitle: string
  faqItems: readonly WordCounterFaqItem[]
  relatedTitle: string
}

export const wordCounterContent: Record<Locale, WordCounterContent> = {
  en: {
    editorLabel: 'Text to count',
    placeholder: 'Type or paste text here. Counting starts as you type.',
    paste: 'Paste',
    copy: 'Copy',
    copied: 'Copied',
    clear: 'Clear',
    pasteFailed: 'Your browser blocked clipboard access. Paste with ⌘V or Ctrl+V instead.',
    copyFailed: 'Your browser blocked clipboard access. Select the text and copy it manually.',
    statsTitle: 'Text statistics',
    totalLabel: 'Total Words',
    totalHint: 'Chinese characters + English words + numbers',
    charactersLabel: 'Characters',
    readingTimeLabel: 'Reading Time',
    readingTimeUnderMinute: '< 1 min',
    readingTimeMinutes: '{count} min',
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
    howToTitle: 'How to Use',
    howToSteps: [
      'Type or paste your text into the editor on the left.',
      'Every statistic updates as you type. There is no submit button.',
      'Read Total Words and Characters first, then the smaller cards for detail.',
      'Use Copy for the original text, or Clear to start over.',
    ],
    howItWorksTitle: 'How Word Counting Works',
    howItWorksParagraphs: [
      'Total Words adds three groups: Chinese characters, English words, and numbers. The groups are counted separately, so nothing is counted twice. “Hello 世界” has 1 English word and 2 Chinese characters, for a total of 3.',
      'Chinese characters: every Han character counts as one, in simplified or traditional form. Chinese punctuation such as 。，！ is not counted.',
      'English words: Latin-letter groups are separated by whitespace and punctuation. Contractions and hyphenated words stay single words, so don\'t is 1 word and state-of-the-art is 1 word.',
      'Numbers: each number or decimal, such as 2026 or 3.50, counts as one item. Numbers are part of Total Words but are not English words, so 3.50 is a total of 1.',
      'Characters: visible characters are counted as Unicode grapheme clusters, so a combined emoji or an accented letter is one character. Characters includes spaces, tabs, and line breaks; Characters Without Spaces removes all of them.',
      'Sentences, paragraphs, and lines: sentences end with . ! ? … 。！？ and repeated marks count once. Paragraphs are blocks separated by a blank line, and lines follow the real line breaks, including empty lines.',
      'Reading time: English words are estimated at 200 words per minute and Chinese characters at 300 characters per minute. Mixed text adds both estimates together.',
    ],
    faqTitle: 'FAQ',
    faqItems: [
      {
        question: 'How are words counted in mixed Chinese and English text?',
        answer: 'Total Words adds Chinese characters, English words, and numbers together. “Hello 世界” is 1 English word plus 2 Chinese characters, for a total of 3. No item is counted twice.',
      },
      {
        question: 'Are numbers counted as words?',
        answer: 'Numbers count as their own item. “2026” and “3.50” each add 1 to Total Words, and they are reported separately from English Words.',
      },
      {
        question: 'Are emoji and special characters counted?',
        answer: 'Characters are counted as Unicode grapheme clusters. A combined emoji such as 👨‍👩‍👧‍👦 counts as one character, and a letter with a combining accent also counts as one.',
      },
      {
        question: 'Is my text uploaded or saved?',
        answer: 'No. Your text stays in this browser tab and is counted on your device. It is not sent to a server, written to storage, or added to analytics.',
      },
      {
        question: 'How is reading time estimated?',
        answer: 'English words are estimated at 200 words per minute and Chinese characters at 300 characters per minute. Mixed text adds both estimates. Anything under a minute shows as < 1 min.',
      },
    ],
    relatedTitle: 'Related Tools',
  },
  'zh-cn': {
    editorLabel: '待统计文本',
    placeholder: '在此输入或粘贴文本，输入时自动统计。',
    paste: '粘贴',
    copy: '复制',
    copied: '已复制',
    clear: '清空',
    pasteFailed: '浏览器拒绝了剪贴板访问，请改用 ⌘V 或 Ctrl+V 粘贴。',
    copyFailed: '浏览器拒绝了剪贴板访问，请手动选中文本后复制。',
    statsTitle: '统计结果',
    totalLabel: '总字数',
    totalHint: '中文汉字 + 英文单词 + 数字项',
    charactersLabel: '字符数',
    readingTimeLabel: '预计阅读时间',
    readingTimeUnderMinute: '< 1 分钟',
    readingTimeMinutes: '{count} 分钟',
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
    howToTitle: '如何使用',
    howToSteps: [
      '在左侧文本框中输入或粘贴文本。',
      '输入时所有数据会自动更新，不需要点击提交。',
      '先看总字数和字符数，再看下方各项细分统计。',
      '需要时用“复制”复制原始文本，或用“清空”重新开始。',
    ],
    howItWorksTitle: '统计规则说明',
    howItWorksParagraphs: [
      '总字数由三部分组成：中文汉字、英文单词和数字项。三类分别统计，互不重复。例如 “Hello 世界” 有 1 个英文单词、2 个汉字，总字数为 3。',
      '中文汉字：每个汉字计为一个字，简体和繁体都支持。中文标点（如 。，！）不计入字数。',
      '英文单词：识别拉丁字母组成的词，空白和标点可分隔单词。缩写和连字符词算作一个单词，例如 don\'t 计为 1 个词，state-of-the-art 计为 1 个词。',
      '数字项：每个连续数字或小数（如 2026、3.50）计为 1 个数字项。数字项计入总字数，但不计入英文单词，因此 3.50 的总字数为 1。',
      '字符数：按 Unicode 字形簇统计可见字符，一个组合 emoji 或带组合重音的字母都算 1 个字符。字符数包含空格、Tab 和换行，不含空格字符数会排除全部空白字符。',
      '句子、段落与行：句子以 . ! ? … 。！？ 结尾，连续句末标点只计一次。段落按空行分隔的非空文本块统计；行数按实际换行统计，包含空行。',
      '阅读时间：英文按每分钟 200 个单词、中文按每分钟 300 个汉字估算，中英混排时两部分相加。',
    ],
    faqTitle: '常见问题',
    faqItems: [
      {
        question: '中英文混排时字数是怎么统计的？',
        answer: '总字数会把中文汉字、英文单词和数字项相加。例如 “Hello 世界” 是 1 个英文单词加 2 个汉字，总字数为 3，不会重复计数。',
      },
      {
        question: '数字算不算单词？',
        answer: '数字单独作为数字项统计。“2026” 和 “3.50” 各计 1 个数字项并计入总字数，但不会计入英文单词。',
      },
      {
        question: 'emoji 和特殊字符如何统计？',
        answer: '字符数按 Unicode 字形簇统计，👨‍👩‍👧‍👦 这样的组合 emoji 计为 1 个字符，带组合重音的字母也计为 1 个字符。',
      },
      {
        question: '我的文本会上传或被保存吗？',
        answer: '不会。文本只留在当前浏览器标签页中，并在你的设备上完成统计；不会发送到服务器，不会写入本地存储，也不会进入分析数据。',
      },
      {
        question: '阅读时间是怎么估算的？',
        answer: '英文按每分钟 200 个单词、中文按每分钟 300 个汉字估算，中英混排时两部分相加。不足一分钟显示为 < 1 分钟。',
      },
    ],
    relatedTitle: '相关工具',
  },
  'zh-tw': {
    editorLabel: '待統計文字',
    placeholder: '在此輸入或貼上文字，輸入時會自動統計。',
    paste: '貼上',
    copy: '複製',
    copied: '已複製',
    clear: '清空',
    pasteFailed: '瀏覽器拒絕存取剪貼簿，請改用 ⌘V 或 Ctrl+V 貼上。',
    copyFailed: '瀏覽器拒絕存取剪貼簿，請手動選取文字後複製。',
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
    howToTitle: '使用方法',
    howToSteps: [
      '在文字框中輸入或貼上文字。',
      '統計資料會自動更新，無須按下提交。',
      '先查看總字數和字元數，再查看各項細分統計。',
      '使用「複製」取得原始文字，或按「清空」重新開始。',
    ],
    howItWorksTitle: '字數統計規則',
    howItWorksParagraphs: [
      '總字數包含中文漢字、英文字詞與數字項，三類分別計算，互不重複。例如 Hello 世界有 1 個英文字詞與 2 個漢字，總字數為 3。',
      '每個漢字計為一字，支援簡體和繁體。中文標點符號不計入字數。',
      '英文字詞依拉丁字母群組辨識。空白與標點可分隔詞，縮寫和內含連字號的詞各算一詞，例如 don’t 和 state-of-the-art。',
      '每個連續數字或小數（例如 2026、3.50）計為一個數字項，計入總字數，但不計入英文字詞。',
      '字元數以 Unicode 字形簇計算，組合 emoji 和帶重音的字母各算一個字元。字元數包含空格、Tab 與換行；不含空白字元數會排除這些字元。',
      '句末標點 . ! ? … 。！？ 用於計算句子，連續句末標點只算一次。段落是以空白行分隔的非空文字區塊，行數則包含空白行。',
      '閱讀時間以英文每分鐘 200 詞、中文每分鐘 300 字估算，中英混排時將兩者相加。',
    ],
    faqTitle: '常見問題',
    faqItems: [
      {
        question: '中英文混排如何計算？',
        answer: '中文漢字、英文字詞與數字項會相加。Hello 世界是 1 詞加 2 字，總字數為 3，不會重複計算。',
      },
      {
        question: '數字也算字數嗎？',
        answer: '數字單獨統計為數字項。2026 與 3.50 各為一項，會加入總字數，但不加入英文字詞。',
      },
      {
        question: 'emoji 與組合字元如何統計？',
        answer: '字元數以 Unicode 字形簇計算。👨‍👩‍👧‍👦 這類組合 emoji 和帶組合重音的字母各算一個字元。',
      },
      {
        question: '文字會上傳或儲存嗎？',
        answer: '不會。文字只在目前的瀏覽器分頁內處理，不會傳送到伺服器、寫入本機儲存空間或加入分析資料。',
      },
      {
        question: '閱讀時間如何估算？',
        answer: '英文以每分鐘 200 詞、中文以每分鐘 300 字估算，混合文字將兩者相加。不足一分鐘顯示為 < 1 分鐘。',
      },
    ],
    relatedTitle: '相關工具',
  },
  ja: {
    editorLabel: '集計するテキスト',
    placeholder: 'テキストを入力または貼り付けると、自動で集計します。',
    paste: '貼り付け',
    copy: 'コピー',
    copied: 'コピーしました',
    clear: 'クリア',
    pasteFailed: 'ブラウザがクリップボードへのアクセスを拒否しました。⌘V または Ctrl+V で貼り付けてください。',
    copyFailed: 'ブラウザがクリップボードへのアクセスを拒否しました。テキストを選択して手動でコピーしてください。',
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
    howToTitle: '使い方',
    howToSteps: [
      '入力欄にテキストを入力するか、貼り付けます。',
      '入力に合わせて集計結果が更新されます。送信操作は不要です。',
      '合計語数と文字数を確認し、各項目で詳しい内訳を見ます。',
      '元のテキストをコピーするか、「クリア」で最初からやり直します。',
    ],
    howItWorksTitle: '集計のしくみ',
    howItWorksParagraphs: [
      '合計語数は漢字、ラテン文字の単語、数値の合計です。Hello 世界は英単語 1 語と漢字 2 文字で、合計 3 になります。日本語の形態素解析は行いません。',
      '漢字は簡体字・繁体字を含めて 1 文字ずつ数えます。句読点は漢字数に含まれません。かなは合計語数ではなく文字数に含まれます。',
      '英単語はラテン文字のまとまりで判定します。空白や句読点で区切り、don’t や state-of-the-art のような短縮形・ハイフン語は 1 語とします。',
      '2026 や 3.50 のような連続した数値は 1 項目として数え、合計語数に加えます。英単語数には加えません。',
      '文字数は Unicode の書記素クラスタ単位です。複数のコードポイントからなる絵文字やアクセント付き文字も 1 文字です。空白・タブ・改行を含む値と、除く値を表示します。',
      '文は . ! ? … 。！？ で区切り、連続する終止符は 1 回とします。段落は空行で区切られた空でないブロック、行数は空行を含む実際の行数です。',
      '読了時間は英語を毎分 200 語、中国語の漢字を毎分 300 文字として加算します。日本語の読了時間を正確に推定するものではありません。',
    ],
    faqTitle: 'よくある質問',
    faqItems: [
      {
        question: '漢字と英単語が混在するときはどう数えますか？',
        answer: '漢字、ラテン文字の単語、数値を別々に数えて加算します。Hello 世界は合計 3 です。日本語のかなの単語分割は行いません。',
      },
      {
        question: '数値は語数に含まれますか？',
        answer: '2026 と 3.50 はそれぞれ数値 1 項目として合計語数に含めます。英単語数には含めません。',
      },
      {
        question: '絵文字や結合文字はどう数えますか？',
        answer: 'Unicode の書記素クラスタで数えるため、👨‍👩‍👧‍👦 のような絵文字や結合アクセント付き文字は 1 文字です。',
      },
      {
        question: '入力した文章は送信・保存されますか？',
        answer: 'いいえ。処理は現在のブラウザタブ内で完結します。文章をサーバーに送信したり、ストレージや解析データに保存したりしません。',
      },
      {
        question: '読了時間はどのように計算しますか？',
        answer: '英語は毎分 200 語、中国語の漢字は毎分 300 文字で推定し、両者を加算します。1 分に満たない場合は「1 分未満」と表示します。',
      },
    ],
    relatedTitle: '関連ツール',
  },
  es: {
    editorLabel: 'Texto para contar',
    placeholder: 'Escribe o pega el texto. El recuento se actualiza mientras escribes.',
    paste: 'Pegar',
    copy: 'Copiar',
    copied: 'Copiado',
    clear: 'Borrar',
    pasteFailed: 'El navegador ha bloqueado el portapapeles. Pega con ⌘V o Ctrl+V.',
    copyFailed: 'El navegador ha bloqueado el portapapeles. Selecciona el texto y cópialo manualmente.',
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
    howToTitle: 'Cómo usarlo',
    howToSteps: [
      'Escribe o pega el texto en el editor.',
      'Las estadísticas se actualizan automáticamente, sin pulsar un botón de envío.',
      'Consulta el total de palabras y caracteres y revisa el desglose de cada métrica.',
      'Copia el texto original o pulsa Borrar para empezar de nuevo.',
    ],
    howItWorksTitle: 'Cómo se cuentan las palabras',
    howItWorksParagraphs: [
      'El total suma caracteres chinos, palabras con letras latinas y números sin duplicarlos. Hello 世界 contiene 1 palabra latina y 2 caracteres chinos: el total es 3.',
      'Cada carácter Han, simplificado o tradicional, cuenta como uno. La puntuación china no se incluye en ese recuento.',
      'Las palabras se reconocen por sus grupos de letras latinas, incluidas las tildes. Los espacios y la puntuación separan palabras; don’t y state-of-the-art cuentan como una cada una.',
      'Cada número continuo o decimal, como 2026 o 3.50, suma un elemento al total. Los números no se incluyen en la métrica de palabras latinas.',
      'Los caracteres se cuentan como grupos de grafemas Unicode. Un emoji compuesto o una letra con acento combinado cuenta como un carácter. Se muestran recuentos con y sin espacios, tabulaciones y saltos de línea.',
      'Las oraciones se separan por . ! ? … 。！？ y una secuencia de signos finales cuenta una vez. Los párrafos son bloques no vacíos separados por líneas en blanco. El número de líneas incluye las vacías.',
      'El tiempo de lectura suma una estimación de 200 palabras inglesas por minuto y 300 caracteres chinos por minuto; no es una velocidad específica del español.',
    ],
    faqTitle: 'Preguntas frecuentes',
    faqItems: [
      {
        question: '¿Cómo se cuenta un texto que mezcla chino y letras latinas?',
        answer: 'Se suman caracteres chinos, palabras latinas y números. Hello 世界 tiene un total de 3, sin contar ningún elemento dos veces.',
      },
      {
        question: '¿Los números cuentan como palabras?',
        answer: '2026 y 3.50 cuentan como un elemento numérico cada uno y se suman al total. No forman parte del recuento de palabras latinas.',
      },
      {
        question: '¿Se cuentan los emoji y las letras con tildes?',
        answer: 'Los caracteres se cuentan por grupos de grafemas Unicode. Un emoji como 👨‍👩‍👧‍👦 o una letra con un acento combinado cuenta como un carácter.',
      },
      {
        question: '¿Se envía o guarda mi texto?',
        answer: 'No. El texto se procesa en la pestaña actual del navegador. No se envía a un servidor ni se guarda en almacenamiento o datos de analítica.',
      },
      {
        question: '¿Cómo se calcula el tiempo de lectura?',
        answer: 'Se estiman 200 palabras inglesas o 300 caracteres chinos por minuto y se suman ambas partes. Un resultado inferior a un minuto se muestra como < 1 min.',
      },
    ],
    relatedTitle: 'Herramientas relacionadas',
  },
}

/** Unknown locales fall back to English. */
export function wordCounterCopy(locale: string): WordCounterContent {
  return isSupportedLocale(locale) ? wordCounterContent[locale] : wordCounterContent.en
}

/**
 * Reading-time label from the engine's seconds value. Empty or punctuation-only text stays `0`.
 *
 * The parameter only requires the two reading-time strings, so the File Word
 * Counter reuses this formatter without adopting the whole page copy contract.
 */
export function readingTimeLabel(
  content: Pick<WordCounterContent, 'readingTimeUnderMinute' | 'readingTimeMinutes'>,
  readingSeconds: number,
): string {
  if (readingSeconds <= 0) return '0'
  if (readingSeconds < 60) return content.readingTimeUnderMinute
  const minutes = Math.max(1, Math.round(readingSeconds / 60))
  return content.readingTimeMinutes.replace('{count}', String(minutes))
}
