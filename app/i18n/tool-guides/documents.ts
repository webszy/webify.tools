import type { ToolGuideCatalog } from './types'

export const documentGuides = {
  en: {
    'merge-pdf': {
      sections: [{
        title: 'Check the order of the combined pages',
        body: 'Arrange the file list from cover to appendix. Every page of the first file comes before the first page of the second file. Compare the total page count with the sum of the inputs, then open the download and check where each file begins.',
      }],
      faq: [{
        question: 'Will a merged file keep its forms and signatures?',
        answer: 'The merger copies pages into a new PDF. Keep the originals if you need the signed documents, and check bookmarks and interactive fields in the combined copy before distributing it.',
      }],
      related: {
        'split-pdf': 'Extract only the pages you want from an input before merging.',
        'document-viewer': 'Open the merged PDF to check page order at each file boundary.',
      },
    },
    'split-pdf': {
      sections: [{
        title: 'Choose a file per page or a file per range',
        body: 'Every page creates one PDF per source page. In custom mode, each comma-separated group becomes its own PDF. For example, 4-6, 1 creates a three-page PDF first and a one-page PDF second. Page numbers start at 1 and refer to positions in the file, which can differ from printed page labels.',
      }],
      faq: [{
        question: 'Why was my page range rejected?',
        answer: 'In each range, the first page must come before or equal the last. Keep every number within the source page count and use each page at most once. For example, change 1-3, 3-5 to 1-3, 4-5. Check the listed groups before downloading.',
      }],
      related: {
        'merge-pdf': 'Join downloaded parts in the order you need for a new PDF.',
        'document-viewer': 'Find the page positions in the original PDF before entering a range.',
      },
    },
  },
  'zh-cn': {
    'merge-pdf': {
      sections: [{
        title: '核对合并后的页序',
        body: '在文件列表中按封面到附录的顺序排列。第一份文件的所有页面都在第二份文件的第一页之前。确认结果页数等于各源文件页数之和，再打开下载文件，核对每份文档的起始页。',
      }],
      faq: [{
        question: '合并后的文件会保留表单和签名吗？',
        answer: '工具把页面复制到新的 PDF。需要保留已签名的文件时，请留存源文件。分发合并版之前，检查书签和可交互的表单字段。',
      }],
      related: {
        'split-pdf': '合并之前，先从某份源文件中拆出需要的页面。',
        'document-viewer': '打开合并后的 PDF，检查各文件交接处的页序。',
      },
    },
    'split-pdf': {
      sections: [{
        title: '选择逐页拆分或按范围拆分',
        body: '逐页模式为每个源页面生成一份 PDF。自定义模式下，逗号分隔的每一组都会单独生成一份 PDF。例如输入 4-6, 1，会先生成一份三页 PDF，再生成一份单页 PDF。页码从 1 开始，表示页面在文件中的位置，可能与印在页面上的编号不同。',
      }],
      faq: [{
        question: '为什么输入的页码范围无效？',
        answer: '每段范围的起始页必须在结束页之前或与其相同，页码不能超出总页数，同一页也只能使用一次。例如把 1-3, 3-5 改为 1-3, 4-5。下载前核对列出的页码分组。',
      }],
      related: {
        'merge-pdf': '把拆出的文件按需要的顺序合成一份 PDF。',
        'document-viewer': '输入范围前，先打开源 PDF 确认页面位置。',
      },
    },
  },
  'zh-tw': {
    'merge-pdf': {
      sections: [{
        title: '確認合併檔的頁面順序',
        body: '在檔案清單中依序排列封面到附錄。第一份檔案的所有頁面都會排在第二份檔案的第一頁之前。確認結果頁數等於各來源檔案的頁數總和，再開啟下載的 PDF，檢查每份文件從哪一頁開始。',
      }],
      faq: [{
        question: '合併後的檔案會保留表單和簽章嗎？',
        answer: '工具會將頁面複製到新的 PDF。若需要已簽章的文件，請保留原檔。分享合併版本前，請檢查書籤與可互動的表單欄位。',
      }],
      related: {
        'split-pdf': '合併前先從來源 PDF 分割出所需頁面。',
        'document-viewer': '開啟合併後的 PDF，確認各檔案交界處的頁序。',
      },
    },
    'split-pdf': {
      sections: [{
        title: '選擇逐頁分割或依範圍分割',
        body: '逐頁模式會為原檔的每一頁產生一份 PDF。自訂模式會依逗號分隔的每一組各產生一份 PDF。例如輸入 4-6, 1，會先產生三頁的 PDF，再產生單頁 PDF。頁碼從 1 起算，代表頁面在檔案中的位置，可能不同於印在頁面上的編號。',
      }],
      faq: [{
        question: '為什麼輸入的頁碼範圍無效？',
        answer: '每個範圍的起始頁必須小於或等於結束頁，頁碼須在總頁數內，同一頁也只能出現一次。例如將 1-3, 3-5 改成 1-3, 4-5。下載前請確認顯示的分組。',
      }],
      related: {
        'merge-pdf': '依所需順序將分割出的檔案合成一份 PDF。',
        'document-viewer': '填寫範圍前，先在來源 PDF 中確認頁面位置。',
      },
    },
  },
  ja: {
    'merge-pdf': {
      sections: [{
        title: '結合後のページ順を確認する',
        body: 'ファイル一覧を表紙から付録までの順に並べます。最初のファイルの全ページに続いて、次のファイルの先頭ページが入ります。出力の総ページ数を元のファイルの合計と照合し、ダウンロードした PDF で各ファイルの開始ページを確認してください。',
      }],
      faq: [{
        question: '結合後もフォームや署名は保持されますか？',
        answer: '各ページは新しい PDF にコピーされます。署名済みの文書が必要なら原本を保管し、結合した PDF を配布する前にしおりや入力欄の動作を確認してください。',
      }],
      related: {
        'split-pdf': '結合前に、元の PDF から必要なページだけを取り出します。',
        'document-viewer': '結合した PDF を開き、ファイルのつなぎ目を確認します。',
      },
    },
    'split-pdf': {
      sections: [{
        title: 'ページ単位または範囲単位で分割する',
        body: '全ページモードでは、元の文書の各ページから 1 ファイルずつ作成します。範囲指定では、カンマで区切ったグループごとに PDF を作成します。たとえば 4-6, 1 と入力すると、先に 3 ページの PDF、次に 1 ページの PDF が作成されます。番号はファイル内の位置を 1 から数えたもので、紙面に印字されたページ番号と異なる場合があります。',
      }],
      faq: [{
        question: '入力した範囲がエラーになるのはなぜですか？',
        answer: '総ページ数以内で、開始ページが終了ページ以下になるように指定します。同じページを複数のグループには含められません。たとえば 1-3, 3-5 は 1-3, 4-5 に変更し、ダウンロード前にグループを確認してください。',
      }],
      related: {
        'merge-pdf': '取り出したファイルを必要な順に並べ、1 つの PDF に結合します。',
        'document-viewer': '範囲を入力する前に、元の PDF でページの位置を確認します。',
      },
    },
  },
  es: {
    'merge-pdf': {
      sections: [{
        title: 'Comprueba el orden del PDF combinado',
        body: 'Organiza la lista desde la portada hasta los anexos. Todas las páginas del primer archivo quedan antes de la primera página del siguiente. Compara el total con la suma de páginas de los originales y abre el PDF descargado para comprobar dónde empieza cada documento.',
      }],
      faq: [{
        question: '¿Se conservan los formularios y las firmas al unir archivos?',
        answer: 'La herramienta copia las páginas en un PDF nuevo. Conserva los originales si necesitas los documentos firmados y comprueba los marcadores y los campos interactivos en la copia antes de compartirla.',
      }],
      related: {
        'split-pdf': 'Extrae las páginas que necesitas de un archivo antes de unirlo con otros.',
        'document-viewer': 'Abre el PDF combinado y revisa el orden en la unión de cada archivo.',
      },
    },
    'split-pdf': {
      sections: [{
        title: 'Elige un archivo por página o por intervalo',
        body: 'El modo de todas las páginas crea un PDF por cada página del original. En el modo personalizado, cada grupo separado por comas genera su propio PDF. Por ejemplo, 4-6, 1 crea primero un PDF de tres páginas y luego otro de una. La numeración empieza en 1 y se refiere a la posición en el archivo, que puede diferir del número impreso.',
      }],
      faq: [{
        question: '¿Por qué se rechaza mi intervalo de páginas?',
        answer: 'Dentro de cada intervalo, la primera página debe ser menor o igual que la última. Mantén la numeración dentro del total e incluye cada página una sola vez. Por ejemplo, cambia 1-3, 3-5 por 1-3, 4-5. Revisa los grupos antes de descargar.',
      }],
      related: {
        'merge-pdf': 'Une las partes descargadas en el orden que necesites para crear otro PDF.',
        'document-viewer': 'Consulta las posiciones de las páginas del original antes de escribir un intervalo.',
      },
    },
  },
} satisfies ToolGuideCatalog
