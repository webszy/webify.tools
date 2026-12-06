import type { Locale } from '../config/locales'
import type { ToolStory } from '../utils/tool-story'
import { smartPrintCopy } from './smart-print'

const originalStoryUrl = 'https://x.com/WalterAIBuilder/status/2125603432929329562'

interface PrintToolCopy {
  story?: ToolStory
  name: string
  description: string
  keywords: string
  detail: string
  seoTitle: string
  seoDescription: string
  content: {
    drop: string
    howTitle: string
    steps: { add: string, adjust: string, download: string }
    faq: Record<'layout' | 'quality', { question: string, answer: string }>
  }
}

function printTool(locale: Locale, copy: PrintToolCopy) {
  const shared = smartPrintCopy[locale].tool
  return {
    ...copy,
    badge: shared.badge,
    facts: { ...shared.facts, how: Object.values(copy.content.steps).join(' ') },
    content: { ...copy.content, faqTitle: shared.content.faqTitle },
  }
}

export const printToolsCopy = {
  en: {
    'save-your-paper': printTool('en', {
      story: {
        author: 'Walter Sun — Founder of Webify',
        source: { href: originalStoryUrl, label: 'Read the original story on X' },
        paragraphs: [
          'I went through 500 sheets of paper in a single month printing homework for my son.',
          'His teacher sends assignments as images, and printing one image per page was driving me crazy. There was so much unused space on each sheet, but manually arranging the images in a document every time was just as frustrating.',
          'So I built Save Your Paper — a simple browser-based tool that automatically arranges multiple images onto a single PDF page, ready to print.',
          'What started as a small solution to an everyday problem at home eventually became three tools, all powered by the same layout engine, each designed for a different printing need.',
          'Sometimes the best product ideas don\'t come from market research. They just come from being a dad.',
        ],
      },
      name: 'Save Paper When Printing Images',
      description: 'Try different layouts for the same set of images. The A4 preview shows how many pages you’ll print and how much space each picture gets.',
      keywords: 'save your paper save paper printing photos fewer sheets A4',
      detail: 'Compare A4 page counts',
      seoTitle: 'Save Paper Printing Photos and Screenshots on A4 | Webify',
      seoDescription: 'Compare automatic and fixed layouts for your photos or screenshots. Check the A4 page count and image sizes before downloading a PDF to print.',
      content: {
        drop: 'Drop the images you want to print together',
        howTitle: 'How to use fewer sheets for the same images',
        steps: {
          add: 'Select the photos or screenshots you plan to print in one batch.',
          adjust: 'Check the page count in Auto, then try 4 or 6 per page. Compare the size of labels and details in the preview.',
          download: 'Download the layout you prefer. In the print dialog, choose A4, one PDF page per sheet and Actual Size (100%).',
        },
        faq: {
          layout: { question: 'How many pages will 10 pictures take?', answer: 'With 4 pictures per page, the PDF has 3 pages. With 6 per page it has 2. Switch between them to see whether the smaller pictures still work for you.' },
          quality: { question: 'Should I choose several pages per sheet again when printing?', answer: 'Each PDF page already contains your chosen layout. Select one PDF page per sheet to keep the image sizes you previewed.' },
        },
      },
    }),
    'chinese-homework-printer': printTool('en', {
      name: 'Print Chinese Homework Photos',
      description: 'Turn photos of Chinese worksheets, reading passages and handwritten exercises into an A4 PDF. Put the questions in order and check the size of the characters before printing.',
      keywords: 'Chinese homework printer Chinese worksheets hanzi pinyin exercise photos',
      detail: 'Arrange worksheet photos in reading order',
      seoTitle: 'Chinese Homework Printer for Worksheet Photos | Webify',
      seoDescription: 'Arrange Chinese homework photos in question order, rotate sideways worksheets and check characters and pinyin in the A4 preview. Download a printable PDF.',
      content: {
        drop: 'Drop photos of your Chinese homework or choose files',
        howTitle: 'How to print a set of Chinese homework photos',
        steps: {
          add: 'Choose photos of the worksheets or exercises. Move each photo into question order and rotate any sideways pages.',
          adjust: 'Start with one photo per page for dense text. Try two for short exercises, then check the character strokes and pinyin tone marks in the preview.',
          download: 'Download the PDF and print on A4 at Actual Size (100%) to keep the layout you checked.',
        },
        faq: {
          layout: { question: 'Can I keep a reading passage ahead of its questions?', answer: 'Yes. Move the passage photo before the question photos in the list. The preview and the PDF follow that order.' },
          quality: { question: 'How can I keep small characters and tone marks legible?', answer: 'Use a sharp original photo and choose fewer photos per page to give each character more space. If strokes are already blurred in the photo, retake it before printing.' },
        },
      },
    }),
  },
  'zh-cn': {
    'save-your-paper': printTool('zh-cn', {
      story: {
        author: 'Walter Sun — Webify 创始人',
        source: { href: originalStoryUrl, label: '在 X 上阅读原文' },
        paragraphs: [
          '有一个月，仅仅是给儿子打印家庭作业，我就用掉了整整 500 张纸。',
          '老师经常以图片的形式发送作业，一张图片打印一页纸让我很头疼。每张纸上都有大量的空白，但每次打开文档编辑器手动排版，也同样麻烦。',
          '于是我开发了 Save Your Paper，一个简单的浏览器工具，可以自动将多张图片排版到同一页 PDF 中，方便直接打印。',
          '这个最初为了解决家庭日常问题而开发的小工具，后来演变成了三个工具。它们共用同一个排版引擎，分别服务于不同的打印需求。',
          '有时候，最好的产品灵感并不来自市场调研，而仅仅来自做一个父亲的日常生活。',
        ],
      },
      name: '图片节纸打印',
      description: '同一组照片或截图，换一种排法要用几页纸？切换每页张数，对照 A4 预览里的页数和图片大小，再决定怎么打。',
      keywords: '节纸打印 省纸打印 照片 截图 合并打印 A4',
      detail: '比较不同排法的 A4 页数',
      seoTitle: '图片节纸打印：比较照片和截图的 A4 用纸页数 | Webify',
      seoDescription: '把照片或截图排在 A4 纸上，比较自动排版和每页 2、4、6 张时的页数。逐页检查小字和细节，选好后下载打印用 PDF。',
      content: {
        drop: '拖入或选择这次要一起打印的图片',
        howTitle: '怎样用更少的纸打印同一组图片',
        steps: {
          add: '把准备一起打印的照片、截图加进来。',
          adjust: '先看自动排版的总页数，再试每页 4 张或 6 张。对照预览，看看缩小后能否看清标注和细节。',
          download: '选好后下载 PDF。打印时选 A4、每张纸打印 1 页和“实际大小（100%）”。',
        },
        faq: {
          layout: { question: '10 张图片大概要打几页？', answer: '每页放 4 张，需要 3 页；每页放 6 张，需要 2 页。可以切换这两种排法，看看哪一种既省纸又看得清。' },
          quality: { question: '打印 PDF 时还要选“每张纸打印多页”吗？', answer: '选“每张纸打印 1 页”即可。每一页 PDF 都已经拼好了，再次合并会让图片比预览更小。' },
        },
      },
    }),
    'chinese-homework-printer': printTool('zh-cn', {
      name: '语文作业照片打印',
      description: '把阅读材料、习题和手写作业的照片按题号排好，转正横着拍的页面。打印前，先在 A4 预览里看看汉字笔画和拼音声调是否清楚。',
      keywords: '语文作业打印 中文作业 习题照片 阅读理解 拼音 练习册',
      detail: '按题号整理作业照片',
      seoTitle: '语文作业照片打印：按题号整理成 A4 PDF | Webify',
      seoDescription: '把语文练习册、阅读题和抄写作业的照片整理成可打印的 A4 PDF。支持按题号排序、旋转照片，逐页检查汉字和拼音的大小。',
      content: {
        drop: '拖入或选择语文作业照片',
        howTitle: '怎样把语文作业照片打印成一份练习',
        steps: {
          add: '添加课文和习题照片，按阅读顺序移动图片，把横着拍的作业转正。',
          adjust: '字多的阅读题先试每页 1 张，短题可试每页 2 张。逐页检查生字的笔画和拼音声调，留意最小的字。',
          download: '确认题目顺序后下载 PDF，打印时选择 A4 和“实际大小（100%）”。',
        },
        faq: {
          layout: { question: '阅读材料和题目分开拍了，怎样放在一起？', answer: '在图片列表里，把材料移到对应题目前面。预览和导出的 PDF 都会沿用这个顺序。' },
          quality: { question: '怎样让拼音声调和细笔画看得清？', answer: '优先选对焦清楚的原图，再减少每页的照片数，让每个字印得大一些。如果原图里的声调已经模糊，重新拍摄效果更好。' },
        },
      },
    }),
  },
  'zh-tw': {
    'save-your-paper': printTool('zh-tw', {
      story: {
        author: 'Walter Sun — Webify 創辦人',
        source: { href: originalStoryUrl, label: '到 X 閱讀原文' },
        paragraphs: [
          '有一個月，光是幫兒子印回家作業，我就用掉了整整 500 張紙。',
          '老師常常把作業以圖片的形式傳來。一張圖印一頁，紙上總會留下大片空白，看了實在心疼。可是每次都要打開文書軟體，一張一張把圖片排好，也很傷腦筋。',
          '於是我做了 Save Your Paper。這個小工具直接在瀏覽器裡就能用，會自動把多張圖片排在同一頁 PDF 上，排好就能印。',
          '原本只是想解決家裡的一件小事，後來卻陸續做出了三個工具。它們共用同一套排版引擎，各自處理不同的列印需求。',
          '有時候，最好的產品點子並不是做市場調查得來的。當了爸爸，靈感就藏在這些日常小事裡。',
        ],
      },
      name: '圖片省紙列印',
      description: '同一批相片或螢幕截圖，不同排法會用掉幾頁？切換每頁張數，在 A4 預覽中比較頁數和圖片大小，再決定怎麼印。',
      keywords: '省紙列印 相片 螢幕截圖 合併列印 A4',
      detail: '比較不同排法的 A4 頁數',
      seoTitle: '圖片省紙列印：比較相片與截圖的 A4 頁數 | Webify',
      seoDescription: '將相片或截圖排在 A4 紙上，比較自動配置與每頁 2、4、6 張的頁數。預覽小字與細節，挑好版面後下載 PDF 列印。',
      content: {
        drop: '拖入或選取這次要一起列印的圖片',
        howTitle: '如何用較少的紙印出同一批圖片',
        steps: {
          add: '加入想一起列印的相片或螢幕截圖。',
          adjust: '先看自動配置的總頁數，再試試每頁 4 張或 6 張。比較預覽中標註和細節的大小。',
          download: '下載選好的版面。列印時選擇 A4、每張紙印 1 頁及「實際大小（100%）」。',
        },
        faq: {
          layout: { question: '10 張圖片需要幾頁？', answer: '每頁排 4 張會產生 3 頁，排 6 張則是 2 頁。可以切換版面，看看縮小後的圖片是否還看得清楚。' },
          quality: { question: '列印 PDF 時還要設定每張紙印多頁嗎？', answer: '選每張紙印 1 頁即可。PDF 的每一頁都已排好，再次合併會讓圖片比預覽時更小。' },
        },
      },
    }),
    'chinese-homework-printer': printTool('zh-tw', {
      name: '國語作業照片列印',
      description: '將課文、習作與生字練習的照片依題號排好，把橫著拍的頁面轉正。列印前，先在 A4 預覽裡確認國字筆畫與注音符號的大小。',
      keywords: '國語作業列印 中文作業 習作 生字 注音 閱讀測驗',
      detail: '依題號整理習作照片',
      seoTitle: '國語作業照片列印：依題號整理成 A4 PDF | Webify',
      seoDescription: '把國語習作、閱讀測驗和生字作業的照片整理成 A4 PDF。調整順序與方向，在預覽裡確認國字和注音清楚後下載列印。',
      content: {
        drop: '拖入或選取國語作業照片',
        howTitle: '如何把國語作業照片印成一份練習',
        steps: {
          add: '加入課文和習作照片，依閱讀順序移動圖片，將橫著拍的作業轉正。',
          adjust: '文字較多的閱讀測驗先試每頁 1 張，短題可試每頁 2 張。逐頁確認生字的筆畫、注音和聲調。',
          download: '確認題目順序後下載 PDF，列印時選 A4 和「實際大小（100%）」。',
        },
        faq: {
          layout: { question: '文章和題目分開拍了，怎麼接在一起？', answer: '在圖片清單中，把文章移到對應的題目之前。預覽和匯出的 PDF 都會依這個順序排列。' },
          quality: { question: '怎麼讓注音符號和細筆畫更清楚？', answer: '選擇對焦清楚的原始相片，再減少每頁張數，讓每個字印得大一些。若原圖的符號已經模糊，建議重新拍攝。' },
        },
      },
    }),
  },
  ja: {
    'save-your-paper': printTool('ja', {
      story: {
        author: 'Walter Sun — Webify 創業者',
        source: { href: originalStoryUrl, label: 'Xで元の投稿を読む' },
        paragraphs: [
          'ある月、息子の宿題を印刷するだけで、紙を500枚も使ってしまいました。',
          '先生から届く宿題は画像です。画像を1枚ずつ印刷すると、どの紙にも大きな余白が残るのが気になって仕方ありませんでした。かといって、毎回文書を開いて画像を手で並べるのもひと苦労です。',
          'そこで作ったのが Save Your Paper です。ブラウザー上で複数の画像をPDFの1ページに自動で並べて、そのまま印刷できるシンプルなツールです。',
          '最初はわが家のちょっとした困りごとを解決するためのものでした。それがやがて、同じレイアウトエンジンを使いながら、それぞれ違う印刷の用途に応える3つのツールになりました。',
          'いい製品のアイデアは、いつも市場調査から生まれるわけではありません。父親として過ごす毎日の中で、ふと思いつくこともあるんです。',
        ],
      },
      name: '写真をまとめて用紙を節約',
      description: '同じ写真やスクリーンショットでも、並べ方によって必要なページ数が変わります。A4のプレビューで枚数と細部の見やすさを比べてから印刷できます。',
      keywords: '節約印刷 用紙節約 写真 スクリーンショット まとめて印刷 A4',
      detail: '配置ごとにA4のページ数を比較',
      seoTitle: '写真の節約印刷：A4のページ数を配置別に比較 | Webify',
      seoDescription: '写真やスクリーンショットの自動配置と、1ページに2・4・6枚の配置を比較。ページ数と文字の大きさを確認して印刷用PDFを保存できます。',
      content: {
        drop: 'まとめて印刷する画像をドロップ、または選択',
        howTitle: '同じ写真を少ない枚数の用紙で印刷するには',
        steps: {
          add: '一緒に印刷したい写真やスクリーンショットを選びます。',
          adjust: '自動配置のページ数を確認し、1ページ4枚や6枚も試します。プレビューで縮小した文字や細部を読み取れるか確認します。',
          download: 'PDFを保存し、印刷画面でA4、用紙1枚につき1ページ、「実際のサイズ（100%）」を選びます。',
        },
        faq: {
          layout: { question: '写真10枚を印刷すると何ページになりますか？', answer: '1ページに4枚なら3ページ、6枚なら2ページです。切り替えて、見やすい大きさを選べます。' },
          quality: { question: '印刷時にも集約印刷を設定しますか？', answer: '用紙1枚につきPDFの1ページを印刷してください。PDFにはすでに複数の画像が配置されているため、再度集約すると画像がさらに小さくなります。' },
        },
      },
    }),
    'chinese-homework-printer': printTool('ja', {
      name: '中国語の宿題写真を印刷',
      description: '中国語の読解問題や漢字の書き取りを撮った写真を、問題の順にまとめます。横向きの写真を回転し、漢字の線やピンインの声調記号をA4のプレビューで確認できます。',
      keywords: '中国語 宿題 印刷 プリント 漢字 ピンイン 写真',
      detail: '中国語の課題写真を問題順に整理',
      seoTitle: '中国語の宿題を印刷：ノートや問題集の写真をA4 PDFに | Webify',
      seoDescription: '中国語の問題集やノートの写真を並べ替え、向きを直してA4 PDFにまとめます。印刷前に漢字やピンインの大きさを確認できます。',
      content: {
        drop: '中国語の宿題の写真をドロップ、または選択',
        howTitle: '中国語の課題写真を問題順に印刷するには',
        steps: {
          add: '本文と問題の写真を選び、読む順番に並べます。横向きのページは回転させます。',
          adjust: '文字が多い読解問題は1ページ1枚から、短い練習問題は2枚から試します。小さな漢字とピンインの声調記号を確認します。',
          download: '順番を確認してPDFを保存し、A4の「実際のサイズ（100%）」で印刷します。',
        },
        faq: {
          layout: { question: '別々に撮影した本文と設問を続けて印刷できますか？', answer: '画像一覧で本文の写真を対応する設問の前へ移動します。プレビューとPDFの両方にその順番が反映されます。' },
          quality: { question: '細い線や声調記号を読みやすくするには？', answer: 'ピントの合った写真を使い、1ページの写真を減らすと、文字を大きく印刷できます。元の写真で記号がぼやけている場合は撮り直してください。' },
        },
      },
    }),
  },
  es: {
    'save-your-paper': printTool('es', {
      story: {
        author: 'Walter Sun — fundador de Webify',
        source: { href: originalStoryUrl, label: 'Leer la historia original en X' },
        paragraphs: [
          'En un solo mes gasté 500 hojas de papel solo para imprimir los deberes de mi hijo.',
          'Su profesor envía las tareas como imágenes. Me sacaba de quicio imprimir una por página y ver cuánto espacio quedaba en blanco. Pero abrir un documento y colocar las imágenes a mano cada vez era igual de frustrante.',
          'Así nació Save Your Paper. Es una herramienta sencilla que funciona en el navegador y coloca automáticamente varias imágenes en una sola página de un PDF, lista para imprimir.',
          'Lo que empecé para resolver un problema cotidiano en casa acabó dando lugar a tres herramientas. Las tres comparten el mismo motor de maquetación y cada una responde a una necesidad de impresión distinta.',
          'A veces las mejores ideas para un producto no salen de un estudio de mercado. A mí esta se me ocurrió, sencillamente, por ser padre.',
        ],
      },
      name: 'Ahorra papel al imprimir imágenes',
      description: 'Prueba distintas distribuciones con las mismas fotos o capturas. La vista previa en A4 muestra cuántas páginas ocuparán y a qué tamaño quedará cada imagen.',
      keywords: 'ahorrar papel imprimir fotos capturas menos hojas A4',
      detail: 'Compara el número de páginas A4',
      seoTitle: 'Ahorra papel al imprimir fotos y capturas en A4 | Webify',
      seoDescription: 'Compara la distribución automática con varias imágenes por página. Comprueba el total de páginas A4 y el tamaño de los detalles antes de descargar el PDF.',
      content: {
        drop: 'Arrastra o selecciona las imágenes que quieres imprimir juntas',
        howTitle: 'Cómo imprimir las mismas imágenes en menos hojas',
        steps: {
          add: 'Selecciona las fotos o capturas que quieres imprimir juntas.',
          adjust: 'Mira el total de páginas en modo automático y prueba con 4 o 6 imágenes por página. Comprueba si se leen las anotaciones en la vista previa.',
          download: 'Descarga el PDF que prefieras. Para imprimir, elige A4, una página por hoja y tamaño real (100 %).',
        },
        faq: {
          layout: { question: '¿Cuántas páginas necesito para 10 fotos?', answer: 'Con 4 fotos por página, el PDF tendrá 3 páginas. Con 6 tendrá 2. Alterna entre ambas opciones para ver si el tamaño más pequeño te sirve.' },
          quality: { question: '¿Debo volver a elegir varias páginas por hoja al imprimir?', answer: 'Elige una página del PDF por hoja. Cada página ya contiene las imágenes que has agrupado. Si las agrupas otra vez, se imprimirán más pequeñas que en la vista previa.' },
        },
      },
    }),
    'chinese-homework-printer': printTool('es', {
      name: 'Imprimir fotos de deberes de chino',
      description: 'Reúne fotos de lecturas, fichas y ejercicios escritos a mano en un PDF A4. Ordena las preguntas y comprueba el tamaño de los caracteres y de los tonos del pinyin antes de imprimir.',
      keywords: 'imprimir deberes de chino fichas ejercicios caracteres pinyin fotos',
      detail: 'Ordena las fotos por ejercicio',
      seoTitle: 'Imprimir deberes de chino: de fotos de ejercicios a PDF A4 | Webify',
      seoDescription: 'Ordena fotos de tus ejercicios de chino, gira las fichas que estén de lado y revisa los caracteres y el pinyin en la vista previa. Descarga el PDF en A4.',
      content: {
        drop: 'Arrastra o selecciona fotos de tus deberes de chino',
        howTitle: 'Cómo imprimir tus ejercicios de chino en orden',
        steps: {
          add: 'Añade las fotos del texto y de las preguntas. Colócalas en orden de lectura y gira las que estén de lado.',
          adjust: 'Prueba con una foto por página para las lecturas densas y dos para ejercicios cortos. Revisa los trazos finos y las marcas de tono del pinyin.',
          download: 'Comprueba el orden, descarga el PDF e imprime en A4 a tamaño real (100 %).',
        },
        faq: {
          layout: { question: '¿Cómo coloco un texto antes de sus preguntas?', answer: 'En la lista, mueve la foto de la lectura delante de las fotos de las preguntas. Ese orden se conserva en la vista previa y en el PDF.' },
          quality: { question: '¿Cómo puedo imprimir con claridad los tonos y los trazos finos?', answer: 'Usa una foto bien enfocada y coloca menos fotos en cada página para que los caracteres salgan más grandes. Si las marcas ya se ven borrosas en la foto, vuelve a fotografiar el ejercicio.' },
        },
      },
    }),
  },
} satisfies Record<Locale, Record<'save-your-paper' | 'chinese-homework-printer', ReturnType<typeof printTool>>>
