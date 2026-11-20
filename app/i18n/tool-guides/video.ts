import type { ToolGuideCatalog } from './types'

export const videoGuides = {
  en: {
    'video-frame-extractor': {
      sections: [{
        title: 'Choose a time interval or a target count',
        points: [
          'Use the interval when you need an image at a regular time step, such as one every two seconds. Sampling starts at the beginning. Increase the interval if the planned count exceeds 100.',
          'Use a frame count when you need a fixed number of stills across the clip. A count of one samples the middle. Check the frame previews before downloading the ZIP.',
        ],
      }],
      faq: [{
        question: 'Why do two extracted images look the same?',
        answer: 'Nearby sample times can reach the same decoded frame, and some scenes change very little. Try a longer interval or a lower count to sample farther apart.',
      }],
      related: {
        'video-thumbnail': 'Choose one frame, crop it for a cover and add an optional title.',
        'video-contact-sheet': 'Compare sampled frames in a single grid with timestamps.',
      },
    },
    'video-thumbnail': {
      sections: [{
        title: 'Frame the cover for where it will appear',
        body: 'Use Original to keep the full frame, 16:9 for a widescreen cover, 9:16 for a vertical cover or 1:1 for a square. After picking a fixed ratio, drag the picture to keep the subject in view. If you add a title, check that it fits and remains legible over the selected frame.',
      }],
      faq: [{
        question: 'Why is my thumbnail smaller than the source frame?',
        answer: 'The saved size comes from the crop. Large crops may be scaled down to meet the output limit. The preview shows the chosen crop and title before you export.',
      }],
      related: {
        'video-contact-sheet': 'Review the clip at a glance when deciding where to look for a cover frame.',
        'video-frame-extractor': 'Save separate JPEG stills at their decoded size.',
      },
    },
    'video-contact-sheet': {
      sections: [{
        title: 'Set the sampling density and grid width',
        body: 'Each frame comes from the middle of an equal slice of the timeline. More frames give you a closer look at how the clip changes over time. Choose the column count to fit the space where you will share the sheet. For a review handoff, enable timestamps so readers can find each sample in the video.',
      }],
      faq: [{
        question: 'Why can I see less detail than in a standalone frame?',
        answer: 'The tool fits all samples on one canvas and may reduce their size further for a large grid. Use the contact sheet to locate a moment, then extract individual frames when you need finer detail.',
      }],
      related: {
        'video-frame-extractor': 'Download individual frames for a closer inspection.',
        'video-thumbnail': 'Make a cover from a selected moment in the source clip.',
      },
    },
    'video-mute': {
      sections: [{
        title: 'Use a video-only copy for silent delivery',
        body: 'Use this tool when the recipient needs a file without any audio track. The export keeps the first actual video stream, so check the source first if you need alternate angles or subtitles. The tool verifies that the exported file contains zero audio tracks before it offers the download.',
      }],
      faq: [{
        question: 'Why is the remove button unavailable for a silent video?',
        answer: 'The tool checks for audio streams before it enables removal. If the check finds zero audio tracks, the file is already video-only with respect to audio. A silent track still counts as audio if the file contains one.',
      }],
      related: {
        'decrease-video-volume': 'Keep the sound and reduce its loudness.',
        'video-trimmer': 'Cut the video to the section you plan to share.',
      },
    },
  },
  'zh-cn': {
    'video-frame-extractor': {
      sections: [{
        title: '按时间间隔或目标张数提取',
        points: [
          '需要定时截取画面时，选择时间间隔，例如每隔两秒提取一张。从视频开头开始采样。如果预计超过 100 张，请增大间隔。',
          '需要从整段视频中拿到指定张数时，选择帧数。设置为 1 张时会提取中间的画面。下载 ZIP 前可以先查看每张预览。',
        ],
      }],
      faq: [{
        question: '为什么提取出的两张图片看起来一样？',
        answer: '相邻的采样时间可能落在同一个解码帧上，有些场景本身也几乎没有变化。可以增大间隔或减少张数，使采样点隔得更远。',
      }],
      related: {
        'video-thumbnail': '选择单帧，裁成封面，按需加上标题。',
        'video-contact-sheet': '把抽样帧放在一张带时间戳的网格图中对比。',
      },
    },
    'video-thumbnail': {
      sections: [{
        title: '按封面使用场景选择构图',
        body: '要保留整帧就选原始比例。横版选 16:9，竖版选 9:16，方形选 1:1。选择固定比例后可拖动画面，让主体留在裁剪框内。添加标题时，检查文字是否放得下，以及在所选画面上是否清楚。',
      }],
      faq: [{
        question: '为什么导出的封面比源视频帧小？',
        answer: '保存尺寸取决于裁剪范围。裁剪区域过大时，工具可能缩小图片以符合输出上限。导出前可在预览中核对裁剪和标题。',
      }],
      related: {
        'video-contact-sheet': '快速浏览整段视频，找出适合做封面的时段。',
        'video-frame-extractor': '按解码后的尺寸保存独立的 JPEG 视频帧。',
      },
    },
    'video-contact-sheet': {
      sections: [{
        title: '选择抽样密度和网格宽度',
        body: '工具把时间轴均分，并从每段中间选一帧。增加帧数可以更细致地观察画面变化。按分享时可用的宽度调整列数。交给别人审阅时，可显示时间戳，方便在原视频中找到对应画面。',
      }],
      faq: [{
        question: '为什么拼图里的画面没有独立视频帧清楚？',
        answer: '工具会将所有抽样画面放进同一张图，网格较大时还可能继续缩小单格。可先用拼图找到对应时间，再提取独立帧查看细节。',
      }],
      related: {
        'video-frame-extractor': '下载单张视频帧，放大查看细节。',
        'video-thumbnail': '选择源片段中的一帧制作封面。',
      },
    },
    'video-mute': {
      sections: [{
        title: '交付不含音轨的视频副本',
        body: '接收方要求文件完全没有音轨时，可使用这个工具。导出仅保留第一条实际视频流。需要其他机位或字幕时，请先检查源文件。工具会验证导出文件的音轨数为零，再提供下载。',
      }],
      faq: [{
        question: '为什么没有声音的视频无法点击移除按钮？',
        answer: '开启移除操作前会先检查音轨。如果检测到零条音轨，文件已经符合无音轨要求。即使一条音轨听起来完全安静，只要它存在，仍会被计为音轨。',
      }],
      related: {
        'decrease-video-volume': '保留声音，同时降低音频响度。',
        'video-trimmer': '把视频剪到准备分享的那一段。',
      },
    },
  },
  'zh-tw': {
    'video-frame-extractor': {
      sections: [{
        title: '依時間間隔或指定張數擷取',
        points: [
          '需要定時截取畫面時，選擇時間間隔，例如每兩秒擷取一張。取樣從影片開頭開始。若預計超過 100 張，請拉長間隔。',
          '需要從整段影片取得指定張數的畫面時，選擇影格數。設為 1 張時會擷取影片中間的畫面。下載 ZIP 之前可先查看每張預覽。',
        ],
      }],
      faq: [{
        question: '為什麼擷取出的兩張圖片看起來一樣？',
        answer: '相近的取樣時間可能對應到同一個解碼影格，有些場景本身也幾乎沒有變化。拉長間隔或減少張數，可讓取樣點分得更開。',
      }],
      related: {
        'video-thumbnail': '選擇單一影格，裁成封面並視需要加上標題。',
        'video-contact-sheet': '把取樣影格放入一張附時間標記的格狀圖片中比較。',
      },
    },
    'video-thumbnail': {
      sections: [{
        title: '依封面的用途選擇構圖',
        body: '要保留完整影格就選原始比例。橫式選 16:9，直式選 9:16，正方形選 1:1。選擇固定比例後，可以拖曳畫面把主體留在裁切框內。若加上標題，請確認文字放得下，並且在選定的畫面上清楚易讀。',
      }],
      faq: [{
        question: '為什麼匯出的封面比原始影格小？',
        answer: '儲存尺寸取決於裁切範圍。裁切區域過大時，工具可能縮小圖片以符合輸出上限。匯出前可以在預覽中確認裁切與標題。',
      }],
      related: {
        'video-contact-sheet': '快速瀏覽整段影片，找出適合當封面的時段。',
        'video-frame-extractor': '以解碼後的尺寸儲存個別 JPEG 影格。',
      },
    },
    'video-contact-sheet': {
      sections: [{
        title: '選擇取樣密度與網格欄數',
        body: '工具將時間軸等分，從每段的中間擷取一個影格。增加張數可更細緻地檢查影片的變化。依分享時可用的寬度選擇欄數。交給別人審查時，可顯示時間標記，讓讀者在影片中找到對應的畫面。',
      }],
      faq: [{
        question: '為什麼格狀圖比單一影格少了些細節？',
        answer: '工具會把所有影格排在同一張圖上，網格較大時可能進一步縮小。可以先用格狀圖找時間點，再擷取個別的影格來檢查細節。',
      }],
      related: {
        'video-frame-extractor': '下載個別影格，放大查看細節。',
        'video-thumbnail': '選擇來源影片中的一個影格製作封面。',
      },
    },
    'video-mute': {
      sections: [{
        title: '交付沒有音軌的影片副本',
        body: '接收者需要完全沒有音軌的影片時，可以用這個工具。匯出只保留第一個實際的視訊串流。若需要其他拍攝角度或字幕，請先檢查原檔。工具會確認匯出檔案中有零條音軌，再提供下載。',
      }],
      faq: [{
        question: '為什麼沒有聲音的影片無法使用移除按鈕？',
        answer: '啟用移除按鈕前，工具會先檢查音軌。若發現零條音軌，檔案已符合無音軌的要求。只要音軌存在，即使聽起來完全無聲，也會計入。',
      }],
      related: {
        'decrease-video-volume': '保留聲音並降低它的響度。',
        'video-trimmer': '將影片裁剪成準備分享的片段。',
      },
    },
  },
  ja: {
    'video-frame-extractor': {
      sections: [{
        title: '時間間隔または枚数を指定する',
        points: [
          '2 秒ごとなど一定の間隔で画像が必要なときは、時間間隔を指定します。先頭から抽出するので、予定枚数が 100 枚を超える場合は間隔を長くしてください。',
          '動画全体から決まった数の静止画が必要なときは、枚数を指定します。1 枚なら動画の中央を抽出します。ZIP をダウンロードする前にプレビューを確認してください。',
        ],
      }],
      faq: [{
        question: '同じような画像が 2 枚抽出されるのはなぜですか？',
        answer: '近い時刻では同じフレームが取得されることがあり、ほとんど動かない場面もあります。抽出間隔を長くするか、枚数を減らしてフレーム同士の間隔を広げてください。',
      }],
      related: {
        'video-thumbnail': '1 フレームを選び、表紙用に切り抜いて必要に応じてタイトルを加えます。',
        'video-contact-sheet': '抽出したフレームをタイムスタンプ付きの一覧画像で比較します。',
      },
    },
    'video-thumbnail': {
      sections: [{
        title: '掲載先に合わせて構図を調整する',
        body: 'フレーム全体を使う場合は元の比率を選びます。横長は 16:9、縦長は 9:16、正方形は 1:1 です。固定比率を選んだ後、被写体が枠に入るよう画像をドラッグします。タイトルを加えた場合は、枠内に収まり、背景の上で読みやすいか確認してください。',
      }],
      faq: [{
        question: '保存したサムネイルが元のフレームより小さいのはなぜですか？',
        answer: '出力サイズは切り抜いた範囲で決まります。範囲が大きい場合は、出力上限に収まるよう縮小されることがあります。書き出す前に切り抜きとタイトルをプレビューで確認できます。',
      }],
      related: {
        'video-contact-sheet': '動画全体を一覧にして、表紙に使いたい場面を探します。',
        'video-frame-extractor': 'デコードしたサイズのまま、個別の静止画を JPEG で保存します。',
      },
    },
    'video-contact-sheet': {
      sections: [{
        title: '抽出する枚数と列数を選ぶ',
        body: '時間軸を等分し、それぞれの区間の中央から 1 フレームを抽出します。枚数を増やすと場面の変化を細かく確認できます。共有先の幅に合わせて列数を調整します。レビュー用なら時刻を表示して、元の動画の該当箇所を見つけやすくしてください。',
      }],
      faq: [{
        question: '単独のフレームより細部が見えにくいのはなぜですか？',
        answer: '全フレームを 1 枚に収めるため、グリッドが大きいと各画像がさらに縮小されることがあります。一覧で時刻を確認し、細部が必要なら個別のフレームを抽出してください。',
      }],
      related: {
        'video-frame-extractor': '個別のフレームをダウンロードして細部を確認します。',
        'video-thumbnail': '元のクリップから選んだフレームで表紙画像を作成します。',
      },
    },
    'video-mute': {
      sections: [{
        title: '音声トラックのない動画を渡す',
        body: '受け取り側が音声トラックのないファイルを必要とするときに使います。書き出しには最初の実映像ストリームが入ります。別アングルや字幕が必要なら、元のファイルを確認してください。出力の音声トラック数がゼロであることを確認してからダウンロードできます。',
      }],
      faq: [{
        question: '無音の動画で削除ボタンが使えないのはなぜですか？',
        answer: 'ボタンを有効にする前に音声トラックの有無を調べます。音声トラックがゼロならすでに削除する必要はありません。音が入っていなくても、トラック自体があれば音声ありと数えます。',
      }],
      related: {
        'decrease-video-volume': '音声を残したままラウドネスを下げます。',
        'video-trimmer': '共有したい区間に動画を切り詰めます。',
      },
    },
  },
  es: {
    'video-frame-extractor': {
      sections: [{
        title: 'Elige un intervalo o una cantidad de imágenes',
        points: [
          'Usa un intervalo si quieres una imagen a cada paso fijo, por ejemplo, cada dos segundos. El muestreo empieza al principio del vídeo. Aumenta el intervalo si se prevén más de 100 imágenes.',
          'Usa una cantidad fija para repartir los fotogramas por todo el vídeo. Si indicas uno solo, se toma del punto medio. Revisa las vistas previas antes de descargar el ZIP.',
        ],
      }],
      faq: [{
        question: '¿Por qué dos imágenes extraídas parecen iguales?',
        answer: 'Dos tiempos cercanos pueden corresponder al mismo fotograma decodificado. También hay escenas donde apenas cambia la imagen. Prueba un intervalo mayor o una cantidad menor para separar las muestras.',
      }],
      related: {
        'video-thumbnail': 'Elige un fotograma, recórtalo para la portada y añade un título si lo necesitas.',
        'video-contact-sheet': 'Compara los fotogramas en una sola cuadrícula con marcas de tiempo.',
      },
    },
    'video-thumbnail': {
      sections: [{
        title: 'Ajusta el encuadre al destino de la portada',
        body: 'Elige la proporción original para conservar todo el fotograma. Usa 16:9 para una portada panorámica, 9:16 para una vertical o 1:1 para una cuadrada. Con una proporción fija, arrastra la imagen para mantener el motivo dentro del recorte. Si añades un título, comprueba que quepa y se lea sobre el fondo.',
      }],
      faq: [{
        question: '¿Por qué la miniatura es más pequeña que el fotograma?',
        answer: 'El tamaño guardado depende del recorte. Los recortes grandes pueden reducirse para ajustarse al límite de salida. En la vista previa puedes revisar el recorte y el título antes de exportar.',
      }],
      related: {
        'video-contact-sheet': 'Revisa el vídeo de un vistazo para localizar una escena que sirva de portada.',
        'video-frame-extractor': 'Guarda fotogramas JPEG independientes al tamaño decodificado.',
      },
    },
    'video-contact-sheet': {
      sections: [{
        title: 'Ajusta el número de muestras y el ancho de la cuadrícula',
        body: 'Cada fotograma se toma del centro de un tramo de igual duración. Aumenta la cantidad para ver mejor cómo cambia el vídeo. Ajusta las columnas al espacio disponible. Si vas a compartir la hoja para revisión, activa las marcas de tiempo para que se pueda localizar cada muestra.',
      }],
      faq: [{
        question: '¿Por qué hay menos detalle que en un fotograma suelto?',
        answer: 'La herramienta reúne todas las muestras en una sola imagen y puede reducirlas más si la cuadrícula es grande. Usa la hoja para localizar un momento y extrae fotogramas individuales cuando necesites ver más detalle.',
      }],
      related: {
        'video-frame-extractor': 'Descarga fotogramas individuales para examinarlos de cerca.',
        'video-thumbnail': 'Crea una portada a partir de un momento elegido del vídeo.',
      },
    },
    'video-mute': {
      sections: [{
        title: 'Entrega una copia sin pistas de audio',
        body: 'Usa esta herramienta si el destinatario necesita un archivo sin ninguna pista de audio. La exportación conserva el primer flujo de vídeo real. Revisa el original si necesitas otros ángulos o subtítulos. La herramienta comprueba que el archivo exportado tenga cero pistas de audio antes de ofrecer la descarga.',
      }],
      faq: [{
        question: '¿Por qué el botón de eliminar está desactivado en un vídeo silencioso?',
        answer: 'La herramienta busca pistas de audio antes de activar el botón. Si detecta cero, el archivo ya cumple el requisito. Una pista muda sigue contando como audio si existe en el archivo.',
      }],
      related: {
        'decrease-video-volume': 'Conserva el sonido y reduce su sonoridad.',
        'video-trimmer': 'Recorta el vídeo al tramo que quieras compartir.',
      },
    },
  },
} satisfies ToolGuideCatalog
