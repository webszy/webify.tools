import type { ToolGuideCatalog } from './types'

export const privacyGuides = {
  en: {
    'exif-viewer': {
      sections: [{
        title: 'Read capture details and location',
        points: [
          'Date taken comes from the image’s capture metadata. An offset appears when the file provides one. Without it, the displayed time may be local to the camera.',
          'Orientation describes how a viewer should rotate or mirror the saved pixels. The image dimensions are read from the browser’s decoded preview.',
          'Latitude and longitude come from stored GPS tags. Check them before sharing an original photo if the capture location is sensitive.',
        ],
      }],
      faq: [{
        question: 'Why can I see dimensions but no camera or GPS fields?',
        answer: 'Dimensions come from the image itself. The camera may have saved no tags, or a previous export may have stripped them. The viewer shows only the fields it can read, and it inspects the EXIF chunk in WebP.',
      }],
      related: {
        'remove-metadata': 'Save a sharing copy with capture and location tags removed.',
      },
    },
    'remove-metadata': {
      sections: [{
        title: 'Inspect the copy you plan to share',
        body: 'Open the downloaded image in EXIF Viewer and look for the location and capture fields you wanted to clear. Check the visible image and its filename separately. Removing metadata leaves identifying details in the picture and name untouched.',
      }],
      faq: [{
        question: 'Why is there still an orientation field?',
        answer: 'The tool can keep a minimal orientation tag so the image still displays upright. It also preserves compatible color information and the original encoded image. Basic file information such as dimensions stays visible in a metadata viewer.',
      }],
      related: {
        'exif-viewer': 'Inspect readable metadata in the original and the downloaded copy.',
        'document-metadata-remover': 'Clear author and document properties in supported Office files or PDFs.',
      },
    },
    'screenshot-redactor': {
      sections: [{
        title: 'Review every covered area at full size',
        body: 'Use a solid cover and leave a margin around sensitive text so letter edges are covered. Open the exported image and zoom in on each region. Check nearby details such as account names, notifications and identifying images before sharing.',
      }],
      faq: [{
        question: 'Can the edit be undone in the exported image?',
        answer: 'The export is a new raster image with the selected treatment applied to its pixels. The source file stays available on your device, so share the exported copy and keep the original private.',
      }],
      related: {
        'face-blur': 'Detect and cover faces when the sensitive content is a person in a photo.',
        'sensitive-file-redactor': 'Review and mask matches in the text of a supported document or data file.',
      },
    },
  },
  'zh-cn': {
    'exif-viewer': {
      sections: [{
        title: '解读拍摄详情和位置',
        points: [
          '拍摄时间来自图片中的拍摄元数据。文件提供时区偏移量时会一并显示。缺少偏移量时，显示的可能是相机的本地时间。',
          '方向标签告诉查看器如何旋转或镜像保存的像素。图片尺寸来自浏览器解码后的预览。',
          '经纬度来自文件中保存的 GPS 标签。如果拍摄地点涉及隐私，分享原图前请先检查这些坐标。',
        ],
      }],
      faq: [{
        question: '为什么能看到图片尺寸，却看不到相机或 GPS 信息？',
        answer: '尺寸可直接从图片读取。相机可能没有保存这些标签，也可能在之前导出时被清除了。查看器只显示能够读取的字段，对 WebP 仅读取 EXIF 数据块。',
      }],
      related: {
        'remove-metadata': '生成已移除拍摄信息和位置标签的分享副本。',
      },
    },
    'remove-metadata': {
      sections: [{
        title: '检查准备分享的图片副本',
        body: '在 EXIF 查看器中打开下载的图片，核对需要清除的位置和拍摄字段。再单独检查图片内容和文件名。移除元数据后，画面中和文件名里的可识别信息仍会保留。',
      }],
      faq: [{
        question: '为什么还能看到方向字段？',
        answer: '工具可能保留最少的方向信息，让图片继续按正确方向显示。它也会保留兼容的色彩信息和原有的图像编码。尺寸等基本信息仍能在元数据查看器中看到。',
      }],
      related: {
        'exif-viewer': '查看原图和下载副本中可以读取的元数据。',
        'document-metadata-remover': '清除受支持 Office 文件或 PDF 的作者信息与文档属性。',
      },
    },
    'screenshot-redactor': {
      sections: [{
        title: '放大检查每处遮盖区域',
        body: '用实色覆盖敏感文字，并在周围留出余量，把字的边缘也盖住。打开导出的图片，放大逐处检查。分享前再看看附近的账号名称、通知或可识别身份的图片。',
      }],
      faq: [{
        question: '可以撤销导出图片中的遮盖吗？',
        answer: '工具会将选定效果写入像素，导出成一张新的位图。源文件仍在你的设备上，请分享导出的副本并妥善保管原图。',
      }],
      related: {
        'face-blur': '照片里需要遮盖的是人物时，可以检测并遮盖人脸。',
        'sensitive-file-redactor': '检查并遮盖受支持文档或数据文件正文中匹配到的内容。',
      },
    },
  },
  'zh-tw': {
    'exif-viewer': {
      sections: [{
        title: '查看拍攝資訊與位置',
        points: [
          '拍攝時間取自相片內的拍攝中繼資料。檔案提供時區偏移量時會一併顯示。沒有偏移量時，顯示的可能是相機的本地時間。',
          '方向標籤指示檢視器如何旋轉或鏡射儲存的像素。圖片尺寸來自瀏覽器解碼的預覽。',
          '經緯度來自檔案內的 GPS 標籤。若拍攝地點涉及隱私，分享相片原檔前請檢查這些座標。',
        ],
      }],
      faq: [{
        question: '為什麼有圖片尺寸，卻沒有相機或 GPS 欄位？',
        answer: '尺寸可直接從圖片讀取。相機可能未儲存標籤，標籤也可能在先前匯出時被移除。檢視器只顯示可讀取的欄位，且 WebP 僅讀取 EXIF 區塊。',
      }],
      related: {
        'remove-metadata': '產生已移除拍攝資訊與位置標籤的分享副本。',
      },
    },
    'remove-metadata': {
      sections: [{
        title: '檢查準備分享的圖片副本',
        body: '用 EXIF 檢視器開啟下載的圖片，確認要清除的位置和拍攝欄位。接著另行檢查圖片內容與檔名。移除中繼資料後，畫面和檔名中的可識別資訊仍會保留。',
      }],
      faq: [{
        question: '為什麼還看得到方向欄位？',
        answer: '工具可能保留最少的方向資訊，讓圖片依正確方向顯示。相容的色彩資訊和原本的影像編碼也會保留。尺寸等基本資訊仍可在中繼資料檢視器中查看。',
      }],
      related: {
        'exif-viewer': '查看原圖與下載副本中可讀取的中繼資料。',
        'document-metadata-remover': '清除支援的 Office 檔案或 PDF 中的作者資訊與文件屬性。',
      },
    },
    'screenshot-redactor': {
      sections: [{
        title: '放大確認每一處遮蔽',
        body: '用純色蓋住敏感文字，並在周圍留出一些空間以遮住字的邊緣。開啟匯出的圖片並逐處放大檢查。分享前也要留意附近的帳號名稱、通知和可辨識身分的圖片。',
      }],
      faq: [{
        question: '可以復原匯出圖片中的遮蔽嗎？',
        answer: '所選效果會套用到像素，匯出成新的點陣圖。原檔仍留在裝置上，請分享匯出的版本並妥善保管原檔。',
      }],
      related: {
        'face-blur': '偵測並遮蔽相片中的人臉。',
        'sensitive-file-redactor': '檢視並遮蔽支援的文件或資料檔中符合條件的文字。',
      },
    },
  },
  ja: {
    'exif-viewer': {
      sections: [{
        title: '撮影情報と位置情報の読み方',
        points: [
          '撮影日時は画像の撮影メタデータから取得します。ファイルに時差の情報があれば併記します。時差がない場合は、カメラの現地時刻である可能性があります。',
          '向きのタグは、保存された画素を回転または反転して表示する方法を示します。画像サイズはブラウザがデコードしたプレビューから読み取ります。',
          '緯度と経度はファイル内の GPS タグに由来します。撮影場所を公開したくない場合は、元の写真を共有する前に確認してください。',
        ],
      }],
      faq: [{
        question: '画像サイズは表示されるのに、カメラや GPS の情報がないのはなぜですか？',
        answer: 'サイズは画像から直接読み取れます。カメラがタグを記録していないか、以前の書き出しで削除された可能性があります。読み取れる項目のみを表示し、WebP では EXIF チャンクを調べます。',
      }],
      related: {
        'remove-metadata': '撮影情報や位置情報のタグを取り除いた共有用の画像を保存します。',
      },
    },
    'remove-metadata': {
      sections: [{
        title: '共有用の画像を確認する',
        body: 'ダウンロードした画像を EXIF ビューアーで開き、削除したい撮影情報や位置情報を確認します。画像の内容とファイル名も別に確認してください。画像に写った情報やファイル名自体はそのままです。',
      }],
      faq: [{
        question: '向きの項目が残るのはなぜですか？',
        answer: '正しい向きで表示するために、最小限の向きのタグが保持されることがあります。対応する色情報と画像の符号化も維持します。縦横のサイズなどの基本情報は引き続きビューアーに表示されます。',
      }],
      related: {
        'exif-viewer': '元画像とダウンロードした画像のメタデータを確認します。',
        'document-metadata-remover': '対応する Office 文書や PDF の作成者情報と文書プロパティを削除します。',
      },
    },
    'screenshot-redactor': {
      sections: [{
        title: '書き出した画像を拡大して確認する',
        body: '機密性の高い文字は単色で塗りつぶし、文字の端まで隠れるよう余白を取ります。書き出した画像を開き、範囲ごとに拡大してください。共有前に付近のアカウント名、通知、人物を特定できる写真も確認します。',
      }],
      faq: [{
        question: '書き出した画像の編集を取り消せますか？',
        answer: '選んだ処理が画素に適用された新しいラスター画像を書き出します。元ファイルは端末に残るので、共有には書き出した画像を使い、元ファイルは非公開で保管してください。',
      }],
      related: {
        'face-blur': '写真に写る人物の顔を検出して隠します。',
        'sensitive-file-redactor': '対応する文書やデータファイルの本文から、該当する情報を確認してマスクします。',
      },
    },
  },
  es: {
    'exif-viewer': {
      sections: [{
        title: 'Interpreta los datos de captura y ubicación',
        points: [
          'La fecha de la toma procede de los metadatos de captura. Si el archivo incluye el desfase horario, también se muestra. En su ausencia, la hora puede ser la hora local de la cámara.',
          'La orientación indica cómo girar o reflejar los píxeles guardados. Las dimensiones se leen de la imagen decodificada por el navegador.',
          'La latitud y la longitud proceden de las etiquetas GPS guardadas. Compruébalas antes de compartir la foto original si la ubicación es privada.',
        ],
      }],
      faq: [{
        question: '¿Por qué aparecen las dimensiones pero faltan los datos de cámara o GPS?',
        answer: 'Las dimensiones se obtienen de la propia imagen. Es posible que la cámara no guardara esas etiquetas o que se eliminaran al exportar. El visor muestra los campos que puede leer y, en WebP, inspecciona el bloque EXIF.',
      }],
      related: {
        'remove-metadata': 'Guarda una copia para compartir sin las etiquetas de captura y ubicación.',
      },
    },
    'remove-metadata': {
      sections: [{
        title: 'Revisa la copia que vas a compartir',
        body: 'Abre la imagen descargada en el visor EXIF y busca los campos de ubicación y captura que querías borrar. Revisa por separado la imagen y el nombre del archivo, ya que ambos conservan los detalles identificativos que contienen.',
      }],
      faq: [{
        question: '¿Por qué sigue apareciendo el campo de orientación?',
        answer: 'La herramienta puede conservar una etiqueta mínima para que la imagen se siga mostrando en la orientación correcta. También conserva la información de color compatible y la codificación original. El visor seguirá mostrando datos básicos como las dimensiones.',
      }],
      related: {
        'exif-viewer': 'Consulta los metadatos legibles del original y de la copia descargada.',
        'document-metadata-remover': 'Elimina el autor y las propiedades de documentos de Office compatibles o PDF.',
      },
    },
    'screenshot-redactor': {
      sections: [{
        title: 'Amplía la imagen para revisar cada zona tapada',
        body: 'Cubre el texto sensible con un color sólido y deja un margen para tapar los bordes de las letras. Abre la imagen exportada y amplía cada zona. Antes de compartirla, fíjate también en los nombres de cuenta, las notificaciones y las imágenes que puedan identificar a alguien.',
      }],
      faq: [{
        question: '¿Se puede deshacer un retoque en la imagen exportada?',
        answer: 'La exportación crea una imagen ráster nueva con el tratamiento aplicado a los píxeles. El original sigue en tu dispositivo. Comparte la copia exportada y conserva el original en privado.',
      }],
      related: {
        'face-blur': 'Detecta y cubre caras si necesitas ocultar a alguien en una foto.',
        'sensitive-file-redactor': 'Revisa y enmascara las coincidencias en el texto de un documento o archivo de datos compatible.',
      },
    },
  },
} satisfies ToolGuideCatalog
