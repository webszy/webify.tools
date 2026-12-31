import type { ToolGuideCatalog } from './types'

export const workflowGuides = {
  en: {
    'smart-print': { related: {
      'save-your-paper': 'Compare paper use with the same batch before choosing how many pictures to print per page.',
      'chinese-homework-printer': 'Use the worksheet checklist when small characters and pinyin need to stay legible.',
    } },
    'save-your-paper': { related: {
      'smart-print': 'Arrange photos on A4 when the layout matters more than minimizing the page count.',
    } },
    'chinese-homework-printer': { related: {
      'crop-image': 'Trim the desk or other borders from a worksheet photo before arranging it for print.',
    } },
    'qr-generator': { related: {
      'smart-print': 'Arrange downloaded PNG codes on an A4 sheet. Scan a test print at the intended size.',
    } },
    'word-counter': { related: {
      'file-text-count': 'Count the text in a PDF, Word, TXT or Markdown file without pasting it.',
      'sensitive-text-redactor': 'Review and mask private details before sharing the text you just counted.',
    } },
    'file-text-count': { related: {
      'word-counter': 'Count just the excerpt you paste into the editor.',
      'document-viewer': 'Inspect the original pages when a scan or unusual layout results in a low count.',
    } },
    'document-viewer': { related: {
      'file-text-count': 'Count the text in the document after checking its contents.',
      'split-pdf': 'Save just the PDF pages you need to send.',
    } },
    'markdown-to-html': { related: {
      'document-viewer': 'Read a local Markdown file when you only need a preview.',
      'word-counter': 'Check the length of an excerpt before converting it.',
    } },
    'document-field-extractor': { related: {
      'document-viewer': 'Open a supported source document to check a match in context.',
      'sensitive-file-redactor': 'Review and mask sensitive data before sharing a supported source file.',
    } },
    'document-metadata-remover': { related: {
      'sensitive-file-redactor': 'Mask private details that appear in the body of a supported document.',
      'remove-metadata': 'Use the photo tool for location and camera metadata in JPG, PNG or WebP.',
    } },
    'sensitive-text-redactor': { related: {
      'sensitive-file-redactor': 'Scan a supported file and download a copy with the reviewed redactions applied.',
      'screenshot-redactor': 'Cover sensitive text that appears as pixels in a screenshot.',
    } },
    'sensitive-file-redactor': { related: {
      'sensitive-text-redactor': 'Review text pasted from a message or a short excerpt.',
      'document-metadata-remover': 'Inspect author and other file properties in a supported Office document or PDF.',
    } },
    'face-blur': { related: {
      'screenshot-redactor': 'Cover visible names, badges or other areas outside the detected faces.',
      'remove-metadata': 'Remove location tags when sharing a photo that otherwise needs no edits.',
    } },
    'make-picture-black-and-white': { related: {
      'png-optimizer': 'Reduce the size of a PNG export without changing its pixels.',
      'resize-image': 'Set a required width and height for the converted picture.',
    } },
    'sprite-normal-map-generator': { related: {
      'png-optimizer': 'Reduce the size of the normal map while retaining its decoded channel values.',
      'crop-image': 'Isolate an asset from a larger sheet before generating its normal map.',
    } },
    'favicon-generator': { related: {
      'svg-optimizer': 'Inspect and simplify an SVG logo before using it as the icon source.',
      'resize-image': 'Prepare a raster asset at a particular size for a custom icon workflow.',
    } },
    'audio-trimmer': { related: { 'video-trimmer': 'Working with a video instead? Cut the picture and its soundtrack together.' } },
    'video-trimmer': { related: {
      'video-mute': 'Strip the audio tracks from a compatible clip before sharing it silently.',
      'video-thumbnail': 'Turn a representative frame from the trimmed clip into a cover image.',
    } },
    'increase-video-volume': { related: {
      'decrease-video-volume': 'Lower the measured loudness when a source is already too loud.',
      'video-trimmer': 'Isolate the section to deliver before measuring its loudness.',
    } },
    'decrease-video-volume': { related: {
      'increase-video-volume': 'Raise the measured loudness when the source is too quiet.',
      'video-mute': 'Remove the audio tracks entirely when delivering a silent video.',
    } },
  },
  'zh-cn': {
    'smart-print': { related: {
      'save-your-paper': '用同一批图片比较用纸量，再决定每页放几张。',
      'chinese-homework-printer': '打印前按作业检查清单确认小字和拼音清晰可读。',
    } },
    'save-your-paper': { related: {
      'smart-print': '更重视照片的 A4 排版时，可以按需要布置每页内容。',
    } },
    'chinese-homework-printer': { related: {
      'crop-image': '排版打印前，裁掉作业照片里的桌面或多余边缘。',
    } },
    'qr-generator': { related: {
      'smart-print': '把下载的 PNG 二维码排在一张 A4 上，并按实际尺寸试印扫码。',
    } },
    'word-counter': { related: {
      'file-text-count': '直接统计 PDF、Word、TXT 或 Markdown 文件中的文字。',
      'sensitive-text-redactor': '分享刚统计的文字前，检查并遮盖私密信息。',
    } },
    'file-text-count': { related: {
      'word-counter': '把需要的片段粘贴到编辑框，单独统计。',
      'document-viewer': '扫描件或特殊版式导致统计偏少时，打开源文件查看页面内容。',
    } },
    'document-viewer': { related: {
      'file-text-count': '查看文档内容后，统计其中的文字。',
      'split-pdf': '单独保存需要发送的 PDF 页面。',
    } },
    'markdown-to-html': { related: {
      'document-viewer': '只需看看文件内容时，可直接预览本地 Markdown。',
      'word-counter': '转换前统计需要的片段长度。',
    } },
    'document-field-extractor': { related: {
      'document-viewer': '打开源文档，核对匹配结果所在页面的上下文。',
      'sensitive-file-redactor': '分享受支持的源文件之前，检查并遮盖敏感数据。',
    } },
    'document-metadata-remover': { related: {
      'sensitive-file-redactor': '遮盖受支持文档正文中可见的私密信息。',
      'remove-metadata': '用照片工具清除 JPG、PNG 或 WebP 中的位置与相机信息。',
    } },
    'sensitive-text-redactor': { related: {
      'sensitive-file-redactor': '扫描受支持的文件，下载应用了已确认遮盖的副本。',
      'screenshot-redactor': '遮住截图画面中的敏感文字。',
    } },
    'sensitive-file-redactor': { related: {
      'sensitive-text-redactor': '检查从消息中复制的文字或简短片段。',
      'document-metadata-remover': '检查受支持 Office 文件或 PDF 的作者信息和其他属性。',
    } },
    'face-blur': { related: {
      'screenshot-redactor': '遮盖人脸以外的可见姓名、工牌或其他区域。',
      'remove-metadata': '照片画面无需编辑时，可单独移除位置标签后再分享。',
    } },
    'make-picture-black-and-white': { related: {
      'png-optimizer': '缩小导出 PNG 的体积，同时保留原像素。',
      'resize-image': '设置转换后图片所需的宽度和高度。',
    } },
    'sprite-normal-map-generator': { related: {
      'png-optimizer': '缩小法线贴图体积，保留解码后的通道数值。',
      'crop-image': '生成贴图前，从较大的图集中裁出所需素材。',
    } },
    'favicon-generator': { related: {
      'svg-optimizer': '把 SVG 标志用作图标源文件前，先检查并精简它。',
      'resize-image': '自定义图标需要特定像素尺寸时，可先调整位图素材。',
    } },
    'audio-trimmer': { related: { 'video-trimmer': '如果原文件是视频，可一起剪辑画面和声音。' } },
    'video-trimmer': { related: {
      'video-mute': '分享静音片段前，移除受支持视频中的音轨。',
      'video-thumbnail': '从剪好的片段中选择一帧制作封面。',
    } },
    'increase-video-volume': { related: {
      'decrease-video-volume': '源视频太响时，降低实测响度。',
      'video-trimmer': '先截出要交付的片段，再测量该片段的响度。',
    } },
    'decrease-video-volume': { related: {
      'increase-video-volume': '源视频太轻时，提高实测响度。',
      'video-mute': '交付无声视频时，彻底移除音轨。',
    } },
  },
  'zh-tw': {
    'smart-print': { related: {
      'save-your-paper': '用同一批圖片比較用紙量，再決定每頁印幾張。',
      'chinese-homework-printer': '列印前依作業檢查清單確認小字和拼音清楚可讀。',
    } },
    'save-your-paper': { related: {
      'smart-print': '想優先調整 A4 版面時，依需要安排每頁的相片。',
    } },
    'chinese-homework-printer': { related: {
      'crop-image': '排版列印前，裁掉作業相片中的桌面或多餘邊緣。',
    } },
    'qr-generator': { related: {
      'smart-print': '將下載的 PNG QR Code 排在 A4 上，並以實際尺寸試印掃描。',
    } },
    'word-counter': { related: {
      'file-text-count': '直接統計 PDF、Word、TXT 或 Markdown 檔案中的文字。',
      'sensitive-text-redactor': '分享剛統計的文字前，檢查並遮蔽私密資訊。',
    } },
    'file-text-count': { related: {
      'word-counter': '將需要的段落貼到編輯欄，單獨統計。',
      'document-viewer': '掃描檔或特殊版面讓統計偏少時，開啟原檔確認頁面內容。',
    } },
    'document-viewer': { related: {
      'file-text-count': '檢視文件後，統計其中的文字。',
      'split-pdf': '另存需要傳送的 PDF 頁面。',
    } },
    'markdown-to-html': { related: {
      'document-viewer': '只要閱讀內容時，可直接預覽裝置上的 Markdown 檔案。',
      'word-counter': '轉換前統計指定段落的長度。',
    } },
    'document-field-extractor': { related: {
      'document-viewer': '開啟來源文件，核對比對結果所在頁面的上下文。',
      'sensitive-file-redactor': '分享支援的來源檔案之前，檢查並遮蔽敏感資料。',
    } },
    'document-metadata-remover': { related: {
      'sensitive-file-redactor': '遮蔽支援的文件正文中可見的私密資訊。',
      'remove-metadata': '清除 JPG、PNG 或 WebP 相片中的位置與相機資訊。',
    } },
    'sensitive-text-redactor': { related: {
      'sensitive-file-redactor': '掃描支援的文件，下載已套用確認遮蔽項目的副本。',
      'screenshot-redactor': '蓋住出現在螢幕截圖中的敏感文字。',
    } },
    'sensitive-file-redactor': { related: {
      'sensitive-text-redactor': '檢查從訊息中複製的文字或簡短段落。',
      'document-metadata-remover': '檢查支援的 Office 檔案或 PDF 作者資訊與其他屬性。',
    } },
    'face-blur': { related: {
      'screenshot-redactor': '遮蔽人臉以外可見的姓名、識別證或其他區域。',
      'remove-metadata': '相片本身無需編輯時，只移除位置標籤再分享。',
    } },
    'make-picture-black-and-white': { related: {
      'png-optimizer': '縮小匯出 PNG 的檔案大小並保留像素。',
      'resize-image': '設定轉換後圖片所需的寬度和高度。',
    } },
    'sprite-normal-map-generator': { related: {
      'png-optimizer': '縮小法線貼圖的檔案大小，保留解碼後的色版數值。',
      'crop-image': '產生貼圖前，先從大圖集裁出所需圖像。',
    } },
    'favicon-generator': { related: {
      'svg-optimizer': '將 SVG 標誌用作圖示來源前，先檢查並簡化它。',
      'resize-image': '自訂圖示需特定像素尺寸時，可先調整點陣圖。',
    } },
    'audio-trimmer': { related: { 'video-trimmer': '若原始檔是影片，可一起剪輯畫面與聲音。' } },
    'video-trimmer': { related: {
      'video-mute': '分享靜音片段前，移除支援影片中的音軌。',
      'video-thumbnail': '從裁剪後的片段取出代表性影格做封面。',
    } },
    'increase-video-volume': { related: {
      'decrease-video-volume': '原始影片太響時，降低實測響度。',
      'video-trimmer': '先裁出要交付的片段，再量測該片段的響度。',
    } },
    'decrease-video-volume': { related: {
      'increase-video-volume': '原始影片聲音太小時，提高實測響度。',
      'video-mute': '需要交付無聲影片時，完全移除音軌。',
    } },
  },
  ja: {
    'smart-print': { related: {
      'save-your-paper': '同じ写真で用紙の使用枚数を比べ、1 ページに何枚配置するか決めます。',
      'chinese-homework-printer': '小さな漢字やピンインが読めるか、宿題用のチェック項目で確認します。',
    } },
    'save-your-paper': { related: {
      'smart-print': '用紙枚数よりレイアウトを重視する場合に、写真を A4 に配置します。',
    } },
    'chinese-homework-printer': { related: {
      'crop-image': '印刷用に並べる前に、プリントの写真から机や余分な縁を切り落とします。',
    } },
    'qr-generator': { related: {
      'smart-print': 'ダウンロードした PNG のコードを A4 に並べ、実寸で試し刷りして読み取ります。',
    } },
    'word-counter': { related: {
      'file-text-count': 'PDF、Word、TXT、Markdown の本文をファイルから直接数えます。',
      'sensitive-text-redactor': '数えた文章を共有する前に、機密情報を確認してマスクします。',
    } },
    'file-text-count': { related: {
      'word-counter': '抜粋をエディターに貼り付け、その部分だけを数えます。',
      'document-viewer': 'スキャンや特殊なレイアウトで集計が少ないときに、元のページを確認します。',
    } },
    'document-viewer': { related: {
      'file-text-count': '文書を確認した後、ファイル内のテキストを数えます。',
      'split-pdf': '送付に必要なページだけを別の PDF に保存します。',
    } },
    'markdown-to-html': { related: {
      'document-viewer': '読むだけなら、端末内の Markdown をそのままプレビューできます。',
      'word-counter': '変換する前に、必要な抜粋の長さを確認します。',
    } },
    'document-field-extractor': { related: {
      'document-viewer': '元文書を開き、一致箇所の前後を確認します。',
      'sensitive-file-redactor': '対応する元ファイルを共有する前に機密情報を確認してマスクします。',
    } },
    'document-metadata-remover': { related: {
      'sensitive-file-redactor': '対応する文書の本文に含まれる機密情報をマスクします。',
      'remove-metadata': 'JPG、PNG、WebP の写真から位置情報やカメラ情報を削除します。',
    } },
    'sensitive-text-redactor': { related: {
      'sensitive-file-redactor': '対応するファイルを調べ、確認済みのマスクを適用したコピーを保存します。',
      'screenshot-redactor': 'スクリーンショットに写り込んだ文字を隠します。',
    } },
    'sensitive-file-redactor': { related: {
      'sensitive-text-redactor': 'メッセージから貼り付けた文章や短い抜粋を確認します。',
      'document-metadata-remover': '対応する Office 文書や PDF の作成者情報などのプロパティを確認します。',
    } },
    'face-blur': { related: {
      'screenshot-redactor': '顔の外に見える氏名、名札、その他の範囲を隠します。',
      'remove-metadata': '写真に手を加える必要がなければ、共有前に位置情報タグだけを削除できます。',
    } },
    'make-picture-black-and-white': { related: {
      'png-optimizer': '画素を保ったまま、書き出した PNG の容量を小さくします。',
      'resize-image': '変換した画像の縦横のピクセル数を指定します。',
    } },
    'sprite-normal-map-generator': { related: {
      'png-optimizer': 'デコード後のチャンネル値を保ち、ノーマルマップの容量を減らします。',
      'crop-image': 'ノーマルマップを作る前に、大きなシートから素材を切り出します。',
    } },
    'favicon-generator': { related: {
      'svg-optimizer': 'アイコンの元にする SVG ロゴを確認し、ファイルを簡素化します。',
      'resize-image': '用途に合わせたピクセル数にラスター画像を調整します。',
    } },
    'audio-trimmer': { related: { 'video-trimmer': '動画の場合は、映像と音声をまとめてカットできます。' } },
    'video-trimmer': { related: {
      'video-mute': '対応するクリップを無音で共有できるよう、音声トラックを削除します。',
      'video-thumbnail': '切り出したクリップから代表的なフレームを選び、表紙画像を作ります。',
    } },
    'increase-video-volume': { related: {
      'decrease-video-volume': '元のラウドネスが高すぎる場合に下げます。',
      'video-trimmer': '納品する区間を切り出してから、その区間のラウドネスを測ります。',
    } },
    'decrease-video-volume': { related: {
      'increase-video-volume': '元の音が小さい場合にラウドネスを上げます。',
      'video-mute': '無音の動画が必要な場合に音声トラックをすべて削除します。',
    } },
  },
  es: {
    'smart-print': { related: {
      'save-your-paper': 'Compara cuántas hojas usa el mismo lote antes de decidir cuántas imágenes poner por página.',
      'chinese-homework-printer': 'Usa la lista de revisión para comprobar que los caracteres pequeños y el pinyin se lean bien.',
    } },
    'save-your-paper': { related: {
      'smart-print': 'Organiza fotos en A4 cuando la disposición sea más importante que el número de hojas.',
    } },
    'chinese-homework-printer': { related: {
      'crop-image': 'Recorta la mesa y los bordes sobrantes de la foto antes de preparar la impresión.',
    } },
    'qr-generator': { related: {
      'smart-print': 'Coloca los códigos PNG descargados en una hoja A4. Escanea una impresión de prueba al tamaño final.',
    } },
    'word-counter': { related: {
      'file-text-count': 'Cuenta el texto de un PDF, Word, TXT o Markdown directamente desde el archivo.',
      'sensitive-text-redactor': 'Revisa y enmascara los datos personales antes de compartir el texto que acabas de contar.',
    } },
    'file-text-count': { related: {
      'word-counter': 'Pega el fragmento en el editor para contar solo esa parte.',
      'document-viewer': 'Inspecciona las páginas originales si el recuento es bajo por un escaneo o una maquetación poco habitual.',
    } },
    'document-viewer': { related: {
      'file-text-count': 'Cuenta el texto del archivo después de revisar el documento.',
      'split-pdf': 'Guarda solo las páginas del PDF que necesitas enviar.',
    } },
    'markdown-to-html': { related: {
      'document-viewer': 'Lee un Markdown local cuando solo necesites una vista previa.',
      'word-counter': 'Comprueba la extensión del fragmento antes de convertirlo.',
    } },
    'document-field-extractor': { related: {
      'document-viewer': 'Abre el original para revisar el contexto de una coincidencia.',
      'sensitive-file-redactor': 'Revisa y enmascara datos sensibles antes de compartir un archivo compatible.',
    } },
    'document-metadata-remover': { related: {
      'sensitive-file-redactor': 'Enmascara datos privados visibles en el cuerpo de un documento compatible.',
      'remove-metadata': 'Borra los datos de ubicación y cámara de fotos JPG, PNG o WebP.',
    } },
    'sensitive-text-redactor': { related: {
      'sensitive-file-redactor': 'Analiza un archivo compatible y descarga una copia con los datos ocultos que hayas confirmado.',
      'screenshot-redactor': 'Tapa los datos de texto que aparecen en una captura de pantalla.',
    } },
    'sensitive-file-redactor': { related: {
      'sensitive-text-redactor': 'Revisa el texto pegado de un mensaje o un fragmento breve.',
      'document-metadata-remover': 'Inspecciona el autor y otras propiedades en un documento de Office compatible o PDF.',
    } },
    'face-blur': { related: {
      'screenshot-redactor': 'Tapa nombres, credenciales y otras zonas visibles fuera de las caras.',
      'remove-metadata': 'Elimina las etiquetas de ubicación si la foto no requiere retoques antes de compartirla.',
    } },
    'make-picture-black-and-white': { related: {
      'png-optimizer': 'Reduce el tamaño del PNG exportado sin cambiar sus píxeles.',
      'resize-image': 'Fija la anchura y la altura necesarias para la imagen convertida.',
    } },
    'sprite-normal-map-generator': { related: {
      'png-optimizer': 'Reduce el tamaño del mapa conservando los valores decodificados de sus canales.',
      'crop-image': 'Aísla una pieza de una hoja más grande antes de generar su mapa normal.',
    } },
    'favicon-generator': { related: {
      'svg-optimizer': 'Revisa y simplifica un logotipo SVG antes de usarlo como origen del icono.',
      'resize-image': 'Prepara una imagen ráster a un tamaño concreto para tu icono.',
    } },
    'audio-trimmer': { related: { 'video-trimmer': 'Si partes de un vídeo, recorta la imagen y el sonido a la vez.' } },
    'video-trimmer': { related: {
      'video-mute': 'Quita las pistas de audio de un clip compatible antes de compartirlo en silencio.',
      'video-thumbnail': 'Crea una portada con un fotograma representativo del clip recortado.',
    } },
    'increase-video-volume': { related: {
      'decrease-video-volume': 'Reduce la sonoridad medida cuando el original ya suena demasiado alto.',
      'video-trimmer': 'Aísla el fragmento que vas a entregar antes de medir su sonoridad.',
    } },
    'decrease-video-volume': { related: {
      'increase-video-volume': 'Eleva la sonoridad medida cuando el original suena demasiado bajo.',
      'video-mute': 'Elimina por completo las pistas de audio para entregar un vídeo silencioso.',
    } },
  },
} satisfies ToolGuideCatalog
