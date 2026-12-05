import type { ToolGuideCatalog } from './types'

export const imageGuides = {
  en: {
    'convert-image': {
      sections: [{
        title: 'Which format should you export?',
        points: [
          'Choose JPEG for a photo destined for a service that expects .jpg. Check the white background if the source has transparent areas.',
          'Choose PNG for screenshots or graphics with fine edges or transparency. WebP also supports transparency and is useful when the destination accepts WebP.',
        ],
      }],
      faq: [{
        question: 'Why does the converted file take up more space?',
        answer: 'The encoding changes while the pixel dimensions stay the same. A lossless PNG from a JPEG photo can be larger and cannot recover detail discarded by the JPEG. If the goal is a smaller file in the same format, use Compress Image.',
      }],
      related: {
        'heic-to-jpg': 'Start here when the source is an iPhone HEIC or HEIF file.',
        'compress-image': 'Keep the format and dimensions when you only need a smaller attachment.',
        'compress-image-to-target-size': 'After converting, compress the file to a maximum size in KB or MB.',
      },
    },
    'resize-image': {
      sections: [{
        title: 'Set pixel dimensions for the destination',
        body: 'For a width limit, leave the aspect ratio locked and enter the requested width. The height follows, rounded to a whole pixel. If the destination requires a different shape, crop to that shape first and then resize. Unlocking the ratio and entering both dimensions can stretch the image.',
      }],
      faq: [{
        question: 'Will enlarging a small image restore detail?',
        answer: 'The browser resamples the existing pixels to fill the larger canvas. Fine text or texture can look softer. Start with a larger source if the destination needs more detail.',
      }],
      related: {
        'crop-image': 'Choose the area to keep when a profile photo or banner needs a new shape.',
        'compress-image': 'Reduce bytes while keeping the existing width and height.',
        'compress-image-to-target-size': 'When the resized image still exceeds an upload limit, compress it to that size.',
      },
    },
    'crop-image': {
      sections: [{
        title: 'Check the crop before saving',
        body: 'Select 1:1 for a square image or 16:9 for a widescreen crop, then move the rectangle so the important subject stays inside it. Use the free ratio when only the edges need trimming. Zoom helps you place the handles. The pixel dimensions shown for the selection determine the export.',
        points: [
          'Use PNG for edges that need transparency. JPEG fills transparent areas with white.',
          'For a delivery specification that gives an exact width and height, resize the cropped file afterwards.',
        ],
      }],
      related: {
        'resize-image': 'Set the final pixel dimensions after choosing the right framing.',
        'screenshot-redactor': 'Cover sensitive details that must stay inside the cropped area.',
      },
    },
    'heic-to-jpg': {
      sections: [{
        title: 'What changes when you export JPG?',
        body: 'The converter exports a decoded still image to a single JPEG. Transparency gets a white background, and the download does not copy the source’s photo metadata. Keep the HEIC or HEIF original if you need its metadata or the other images in a sequence.',
      }],
      faq: [{
        question: 'What if the HEIC file cannot be decoded?',
        answer: 'Try the original file again in a browser with Worker support. If the encoding still fails, open the original on the device that created it and export a supported still image there.',
      }],
      related: {
        'convert-image': 'Convert a JPG, PNG or WebP after the HEIC source has been decoded.',
        'compress-image': 'Reduce the converted JPEG for a site with a file-size limit.',
      },
    },
    'png-optimizer': {
      sections: [{
        title: 'When is lossless PNG optimization useful?',
        body: 'Use it for assets such as interface icons, logos and screenshots that need the same decoded pixels. Compare the byte counts after processing. The optimizer can return the original file when a different encoding would take up as much space or more.',
      }],
      faq: [{
        question: 'Should I use the optimized PNG to remove location data?',
        answer: 'The optimizer can keep embedded metadata, and falling back to the original keeps all its bytes. Use the photo metadata remover and inspect the saved copy before sharing it.',
      }],
      related: {
        'compress-image-with-pngdeer': 'Try the APNG-compatible option when a visual change is acceptable.',
        'remove-metadata': 'Strip nonessential metadata from a static image before sharing it.',
        'compress-image-to-target-size': 'When lossless optimization is not small enough, set a target size and try another format or smaller dimensions.',
      },
    },
    'app-icon-alpha-remover': {
      sections: [{
        title: 'Choose a background for the icon edges',
        body: 'Use the preview to check the background behind transparent and partly transparent pixels. A soft shadow or an antialiased edge is composited onto the selected color. Pick the background that the artwork was designed for so outlines remain legible.',
      }],
      faq: [{
        question: 'Can a PNG that looks opaque still contain alpha?',
        answer: 'Yes. A PNG may store an alpha channel even when every visible pixel is opaque. The export is checked as an 8-bit RGB PNG with no transparency information. The tool accepts a static PNG up to 10 MiB, 16 million pixels and 8,192 pixels on either side.',
      }],
      related: {
        'resize-image': 'Set the required icon dimensions before exporting the opaque PNG.',
        'favicon-generator': 'Generate browser and PWA icon files from the artwork.',
      },
    },
    'svg-optimizer': {
      sections: [{
        title: 'Compare geometry and file size',
        body: 'Start with preserved coordinates for small icons or drawings with fine details. If you try lower precision, compare the previews at the size where the SVG will actually be used. Additional passes can change the output size. Keep the version that meets your visual and file-size requirements.',
      }],
      faq: [{
        question: 'Why did an animation or linked image disappear?',
        answer: 'The tool cleans the SVG before optimization. Scripts, SVG animation markup and external resources are removed, so a comparison with the source in its original application can look different. Keep the source if those features are required.',
      }],
      related: {
        'svg-animation-presets': 'Add a supported animation to a static SVG after checking the artwork.',
        'favicon-generator': 'Prepare browser icon files from a supported static SVG logo.',
      },
    },
  },
  'zh-cn': {
    'convert-image': {
      sections: [{
        title: '如何选择导出格式？',
        points: [
          '平台要求上传 .jpg 照片时，选择 JPEG。原图有透明区域的话，请检查转换后的白底是否合适。',
          '带细线或透明区域的截图和图形适合用 PNG。WebP 也支持透明度，适用于明确接受 WebP 的平台。',
        ],
      }],
      faq: [{
        question: '为什么转出来的文件更大？',
        answer: '转换会改变编码方式，像素宽高保持不变。照片从 JPEG 转成无损 PNG 后可能更大，也无法恢复 JPEG 已丢失的细节。想在相同格式下缩小文件时，可使用图片压缩工具。',
      }],
      related: {
        'heic-to-jpg': '原文件是 iPhone 拍摄的 HEIC 或 HEIF 时，先用这个工具转换。',
        'compress-image': '仅需缩小附件时，保留原格式和像素尺寸。',
        'compress-image-to-target-size': '转换完成后，可按 KB 或 MB 把文件压到指定上限。',
      },
    },
    'resize-image': {
      sections: [{
        title: '按使用场景设置像素宽高',
        body: '如果平台只限制宽度，保持锁定宽高比并输入目标宽度，高度会自动计算并取整。如果平台要求不同的画幅，可先裁出所需比例，再缩放到指定尺寸。解锁比例后分别设置宽高，可能拉伸图像。',
      }],
      faq: [{
        question: '放大小图可以恢复细节吗？',
        answer: '浏览器用现有像素重新采样，填满更大的画布。细字或纹理可能显得更模糊。如果对方要求更清晰的图片，优先使用尺寸更大的原图。',
      }],
      related: {
        'crop-image': '头像或横幅需要改变画幅时，先选出要保留的区域。',
        'compress-image': '保留像素宽高，只缩小文件体积。',
        'compress-image-to-target-size': '调整尺寸后如果仍超过上传限制，可以再压缩到该大小。',
      },
    },
    'crop-image': {
      sections: [{
        title: '下载前检查裁剪区域',
        body: '制作方图时选 1:1，制作宽屏图时选 16:9，然后移动选框，将主体留在框内。只想去掉边缘时可用自由比例。缩放预览方便摆放控制点，导出尺寸以选区显示的像素宽高为准。',
        points: [
          '需要透明边缘时选 PNG。JPEG 会用白色填充透明区域。',
          '交付规格有明确的像素宽高时，裁完后再调整尺寸。',
        ],
      }],
      related: {
        'resize-image': '构图确定后，将裁出的图片缩放到指定像素尺寸。',
        'screenshot-redactor': '遮盖裁剪范围内必须保留但不宜公开的信息。',
      },
    },
    'heic-to-jpg': {
      sections: [{
        title: '导出 JPG 会有哪些变化？',
        body: '工具将解码出的静态图像保存为一张 JPEG。透明区域会变成白底，下载文件不会复制源照片的元数据。需要保留元数据或序列中其他图像时，请留存 HEIC 或 HEIF 原文件。',
      }],
      faq: [{
        question: '无法解码 HEIC 怎么办？',
        answer: '请在支持 Worker 的浏览器中重新选择原文件。如果该编码仍无法处理，可在拍摄设备上打开原图，并用设备自带的导出功能保存为受支持的静态图片。',
      }],
      related: {
        'convert-image': '将解码后得到的 JPG 转成 PNG 或 WebP 等格式。',
        'compress-image': '平台限制文件大小时，进一步压缩转换后的 JPEG。',
      },
    },
    'png-optimizer': {
      sections: [{
        title: '什么时候适合无损优化 PNG？',
        body: '当界面图标、标志或截图需要保持解码后的像素不变时，可以用无损优化。处理后比较字节数。如果新编码并不能缩小文件，工具可能会返回原文件。',
      }],
      faq: [{
        question: '优化后的 PNG 可以用来去除位置信息吗？',
        answer: '优化可能保留嵌入的元数据，回退到原文件时则保留所有原始字节。分享前请用照片元数据移除工具处理，并检查保存的副本。',
      }],
      related: {
        'compress-image-with-pngdeer': '需要处理 APNG 且能接受画面变化时，使用支持动图的压缩工具。',
        'remove-metadata': '分享静态图片前，移除不必要的元数据。',
        'compress-image-to-target-size': '无损优化后仍然太大时，设定目标大小，或改用其他格式、缩小尺寸。',
      },
    },
    'app-icon-alpha-remover': {
      sections: [{
        title: '给图标边缘选合适的背景',
        body: '在预览中检查透明和半透明像素背后的颜色。柔和阴影和抗锯齿边缘都会与选定背景合成。选择适合原设计的背景，让轮廓保持清楚。',
      }],
      faq: [{
        question: '看起来完全不透明的 PNG 也会带 Alpha 通道吗？',
        answer: '会。即使所有可见像素都不透明，PNG 也可能储存 Alpha 通道。工具会验证导出结果为无透明信息的 8 位 RGB PNG。输入限静态 PNG，最大 10 MiB、1,600 万像素，任一边不超过 8,192 像素。',
      }],
      related: {
        'resize-image': '先调整到所需图标尺寸，再导出无透明通道的 PNG。',
        'favicon-generator': '用原图生成浏览器图标及 PWA 图标文件。',
      },
    },
    'svg-optimizer': {
      sections: [{
        title: '对比图形细节和文件大小',
        body: '小图标或包含细节的图形可先保留坐标精度。试用较低精度时，请按实际使用尺寸比较预览。多轮优化后体积也可能变化，选择外观和大小都符合要求的结果。',
      }],
      faq: [{
        question: '为什么动画或外链图片消失了？',
        answer: '优化前会清理 SVG，移除脚本、SVG 动画标记和外部资源。在原编辑器中的显示结果可能与此处不同。需要保留这些效果时，请留存源文件。',
      }],
      related: {
        'svg-animation-presets': '确认静态图形正常后，为 SVG 添加受支持的动画。',
        'favicon-generator': '使用受支持的静态 SVG 标志制作网站图标。',
      },
    },
  },
  'zh-tw': {
    'convert-image': {
      sections: [{
        title: '如何選擇匯出格式？',
        points: [
          '平台要求上傳 .jpg 照片時，選擇 JPEG。原圖若有透明區域，請確認轉換後的白底是否合適。',
          '有細線或透明區域的螢幕截圖及圖形適合使用 PNG。WebP 也支援透明度，適合接受 WebP 的平台。',
        ],
      }],
      faq: [{
        question: '為什麼轉換後的檔案更大？',
        answer: '轉換會改變編碼方式，像素寬高保持不變。照片從 JPEG 轉成無損 PNG 後可能更大，也無法還原 JPEG 已捨棄的細節。若要維持格式並縮小檔案，可使用圖片壓縮工具。',
      }],
      related: {
        'heic-to-jpg': '來源是 iPhone 拍攝的 HEIC 或 HEIF 時，先用此工具轉檔。',
        'compress-image': '只需要縮小附件時，保留原格式和像素尺寸。',
        'compress-image-to-target-size': '轉換完成後，可以依 KB 或 MB 把檔案壓到指定上限。',
      },
    },
    'resize-image': {
      sections: [{
        title: '依照用途設定像素寬高',
        body: '平台若只限制寬度，請保持鎖定長寬比並輸入目標寬度，高度會自動換算成整數像素。若平台需要不同的畫幅，可以先裁出所需比例，再縮放到指定尺寸。解除鎖定後分別設定寬高，可能會拉伸圖片。',
      }],
      faq: [{
        question: '放大小圖能還原細節嗎？',
        answer: '瀏覽器會把現有像素重新取樣到較大的畫布，細字或紋理可能顯得較模糊。如果需要更清楚的圖片，請優先使用尺寸較大的來源。',
      }],
      related: {
        'crop-image': '大頭照或橫幅需要改變畫幅時，先選出要保留的區域。',
        'compress-image': '保留像素寬高，縮小檔案大小。',
        'compress-image-to-target-size': '調整尺寸後若仍超過上傳限制，可以再壓縮到該大小。',
      },
    },
    'crop-image': {
      sections: [{
        title: '儲存前檢查裁切區域',
        body: '製作方形圖選 1:1，製作寬螢幕圖選 16:9，再移動選取框，讓主體留在框內。只想修掉邊緣時可用自由比例。縮放預覽方便定位控制點，匯出尺寸以選取區顯示的像素寬高為準。',
        points: [
          '需要透明邊緣時選 PNG。JPEG 會用白色填滿透明區域。',
          '交付規格有明確的像素寬高時，裁切後再調整尺寸。',
        ],
      }],
      related: {
        'resize-image': '構圖確定後，再把裁好的圖片縮放成指定像素尺寸。',
        'screenshot-redactor': '遮住裁切範圍內仍需保密的資訊。',
      },
    },
    'heic-to-jpg': {
      sections: [{
        title: '匯出 JPG 會改變什麼？',
        body: '工具會將解碼後的靜態影像儲存為一張 JPEG。透明區域會填上白底，下載檔也不會複製原始照片的中繼資料。若需要保留這些資料或序列內的其他影像，請留存 HEIC 或 HEIF 原檔。',
      }],
      faq: [{
        question: '無法解碼 HEIC 時怎麼辦？',
        answer: '請在支援 Worker 的瀏覽器中重新選取原檔。若該編碼仍無法處理，可以在拍攝裝置上開啟原圖，另存成受支援的靜態圖片。',
      }],
      related: {
        'convert-image': '將解碼後的 JPG 轉成 PNG 或 WebP 等格式。',
        'compress-image': '目的地有檔案大小限制時，進一步壓縮轉出的 JPEG。',
      },
    },
    'png-optimizer': {
      sections: [{
        title: '何時適合無損最佳化 PNG？',
        body: '介面圖示、標誌或螢幕截圖需要保留解碼後的像素時，可使用無損最佳化。處理後比較位元組數。如果新編碼沒有縮小檔案，工具可能會傳回原檔。',
      }],
      faq: [{
        question: '最佳化後的 PNG 能移除位置資訊嗎？',
        answer: '最佳化可能保留內嵌的中繼資料，傳回原檔時也會保留所有原始位元組。分享前請使用照片中繼資料移除工具，並檢查儲存後的副本。',
      }],
      related: {
        'compress-image-with-pngdeer': '要壓縮 APNG 且能接受畫面變化時，選擇支援動畫的工具。',
        'remove-metadata': '分享靜態圖片前，移除不必要的中繼資料。',
        'compress-image-to-target-size': '無損最佳化後仍然太大時，設定目標大小，或改用其他格式、縮小尺寸。',
      },
    },
    'app-icon-alpha-remover': {
      sections: [{
        title: '為圖示邊緣選擇背景色',
        body: '在預覽中檢查透明及半透明像素後方的色彩。柔和陰影與反鋸齒邊緣會與指定背景合成。請選擇搭配原設計的底色，讓輪廓保持清楚。',
      }],
      faq: [{
        question: '看起來完全不透明的 PNG 還可能有 Alpha 色版嗎？',
        answer: '可能。即使可見像素都是不透明的，PNG 還是可能儲存 Alpha 色版。工具會驗證匯出檔是沒有透明資訊的 8 位元 RGB PNG。只支援靜態 PNG，上限 10 MiB、1,600 萬像素，單邊不超過 8,192 像素。',
      }],
      related: {
        'resize-image': '先調到所需圖示尺寸，再匯出無 Alpha 的 PNG。',
        'favicon-generator': '用原圖製作瀏覽器與 PWA 圖示檔案。',
      },
    },
    'svg-optimizer': {
      sections: [{
        title: '比較圖形細節與檔案大小',
        body: '小圖示或細節多的圖形，建議先保留座標精度。降低精度時，請按照實際使用尺寸比較預覽。多次最佳化也可能改變檔案大小，請選擇外觀和大小都符合需求的版本。',
      }],
      faq: [{
        question: '為什麼動畫或外部圖片消失了？',
        answer: '工具會先清理 SVG，移除指令碼、SVG 動畫標記與外部資源。畫面可能與原編輯器不同。若這些效果是必要的，請保留來源檔。',
      }],
      related: {
        'svg-animation-presets': '確認靜態圖形正常後，為 SVG 加上支援的動畫。',
        'favicon-generator': '使用受支援的靜態 SVG 標誌製作網站圖示。',
      },
    },
  },
  ja: {
    'convert-image': {
      sections: [{
        title: '書き出し形式の選び方',
        points: [
          '写真の提出先が .jpg を指定しているなら JPEG を選びます。元の画像に透明部分がある場合は、変換後の白い背景を確認してください。',
          '細い線や透明部分があるスクリーンショットや画像には PNG が向いています。WebP も透過に対応しており、提出先が WebP を受け付ける場合に利用できます。',
        ],
      }],
      faq: [{
        question: '変換するとファイルが大きくなるのはなぜですか？',
        answer: '画像の縦横のピクセル数は同じですが、符号化方式が変わります。JPEG 写真を可逆圧縮の PNG にすると大きくなることがあり、JPEG 化の際に失われた細部は戻りません。形式を維持して容量を減らすには画像圧縮をお使いください。',
      }],
      related: {
        'heic-to-jpg': 'iPhone の HEIC・HEIF が元ファイルなら、こちらで先に変換します。',
        'compress-image': '添付ファイルの容量だけを減らしたい場合に形式とピクセル数を維持します。',
        'compress-image-to-target-size': '変換したあと、KB または MB で上限を指定してファイルを圧縮できます。',
      },
    },
    'resize-image': {
      sections: [{
        title: '用途に合わせたピクセル寸法の指定',
        body: '横幅に上限がある場合は、縦横比を固定したまま希望の幅を入力します。高さは整数ピクセルに丸められます。提出先の縦横比が異なる場合は、先にトリミングしてからサイズを変更すると構図を調整できます。固定を解除して両方の値を指定すると、画像が伸びることがあります。',
      }],
      faq: [{
        question: '小さい画像を拡大すると細部も復元されますか？',
        answer: '拡大では、ブラウザーが元のピクセルから大きい画像を補間します。細い文字や質感はぼやけることがあります。細部が必要なら、より大きい元画像をご用意ください。',
      }],
      related: {
        'crop-image': 'プロフィール写真やバナーに合わせて残す範囲を決めます。',
        'compress-image': '縦横のピクセル数を維持したまま容量を減らします。',
        'compress-image-to-target-size': 'サイズ変更後もアップロード上限を超える場合は、その容量まで圧縮できます。',
      },
    },
    'crop-image': {
      sections: [{
        title: '保存前に切り抜く範囲を確認',
        body: '正方形なら 1:1、横長なら 16:9 を選び、枠を動かして被写体を内側に収めます。端だけを切るなら自由比率を使います。表示を拡大するとハンドルを合わせやすく、書き出しサイズは選択範囲に示すピクセル数で決まります。',
        points: [
          '縁を透明にしておきたい場合は PNG を選びます。JPEG では透明部分が白になります。',
          '納品先が幅と高さのピクセル数を指定している場合は、トリミング後にリサイズします。',
        ],
      }],
      related: {
        'resize-image': '構図が決まった画像を指定のピクセル寸法に整えます。',
        'screenshot-redactor': '切り抜いた範囲に残る機密情報を隠します。',
      },
    },
    'heic-to-jpg': {
      sections: [{
        title: 'JPG への変換で変わる内容',
        body: '読み込んだ静止画を 1 枚の JPEG として保存します。透明部分は白になり、元の写真のメタデータはコピーされません。メタデータや連続画像のほかのコマが必要なときは、元の HEIC・HEIF を保管してください。',
      }],
      faq: [{
        question: 'HEIC を読み込めないときはどうすればよいですか？',
        answer: 'Worker 対応のブラウザーで元ファイルを開き直してください。符号化方式の違いなどで変換できない場合は、撮影した端末で元画像を開き、対応する静止画形式で書き出してください。',
      }],
      related: {
        'convert-image': '変換済みの JPG を PNG や WebP に書き出します。',
        'compress-image': '提出先の容量制限に合わせて変換後の JPEG を圧縮します。',
      },
    },
    'png-optimizer': {
      sections: [{
        title: '可逆圧縮が適した PNG',
        body: 'アイコンやロゴ、スクリーンショットのように復号後のピクセルを維持したい画像に使えます。処理の前後でバイト数を比べてください。再符号化しても小さくならない場合は元ファイルが返ります。',
      }],
      faq: [{
        question: '最適化した PNG から位置情報は消えますか？',
        answer: '最適化で埋め込みメタデータが残ることがあります。元ファイルが返る場合は元のバイトがそのまま残ります。共有前に写真のメタデータ削除ツールを使い、保存した画像を確認してください。',
      }],
      related: {
        'compress-image-with-pngdeer': '画質の変化を許容できる APNG の圧縮に使えます。',
        'remove-metadata': '共有する静止画から不要なメタデータを取り除きます。',
        'compress-image-to-target-size': '可逆圧縮では足りないとき、目標サイズを指定し、別の形式や小さい寸法を試せます。',
      },
    },
    'app-icon-alpha-remover': {
      sections: [{
        title: 'アイコンの縁に合う背景色を選ぶ',
        body: '透過と半透過の部分が選んだ背景色にどう重なるかをプレビューで確認します。柔らかい影やアンチエイリアス処理された縁も合成されます。輪郭が読めるよう、元のデザインに合った背景を選んでください。',
      }],
      faq: [{
        question: '完全に不透明に見える PNG にもアルファチャンネルがありますか？',
        answer: '見た目が不透明でもアルファチャンネルが保存されている場合があります。出力は透過情報を含まない 8 ビット RGB の PNG であることを確認します。入力は 10 MiB、1,600 万ピクセル、各辺 8,192 ピクセルまでの静止 PNG です。',
      }],
      related: {
        'resize-image': 'アルファを除去する前に指定のアイコン寸法に変更します。',
        'favicon-generator': '元画像からブラウザーや PWA 用のアイコン一式を作ります。',
      },
    },
    'svg-optimizer': {
      sections: [{
        title: '形状の違いとサイズを見比べる',
        body: '小さいアイコンや細かい図形では、まず座標を保持してください。桁数を減らす場合は、実際に使用する表示サイズで両方のプレビューを比べます。複数回の最適化でもサイズは変わり得ます。見た目と容量の条件を満たす結果を選んでください。',
      }],
      faq: [{
        question: 'アニメーションやリンクされた画像が消えたのはなぜですか？',
        answer: 'SVG を最適化する前に、スクリプト、SVG のアニメーション要素、外部リソースを除去します。元の編集ソフトで開いた表示と異なる場合があるため、必要な効果があるときは元ファイルを保管してください。',
      }],
      related: {
        'svg-animation-presets': '静止画の見た目を確認したあと、対応するアニメーションを追加します。',
        'favicon-generator': '対応する静止 SVG のロゴをブラウザー用のアイコンに変換します。',
      },
    },
  },
  es: {
    'convert-image': {
      sections: [{
        title: 'Cómo elegir el formato de exportación',
        points: [
          'Elige JPEG si vas a entregar una foto en un servicio que pide archivos .jpg. Comprueba el fondo blanco si la imagen original tenía zonas transparentes.',
          'Elige PNG para capturas o gráficos con trazos finos o zonas transparentes. WebP también admite transparencia y sirve si el destino acepta ese formato.',
        ],
      }],
      faq: [{
        question: '¿Por qué pesa más el archivo convertido?',
        answer: 'Cambia la codificación y se mantienen las dimensiones en píxeles. Un PNG sin pérdida generado a partir de una foto JPEG puede pesar más y no recupera el detalle que ya se perdió. Si solo quieres reducir el tamaño conservando el formato, usa el compresor de imágenes.',
      }],
      related: {
        'heic-to-jpg': 'Convierte primero los originales HEIC o HEIF de un iPhone.',
        'compress-image': 'Reduce el peso de un adjunto conservando su formato y dimensiones.',
        'compress-image-to-target-size': 'Después de convertir, comprime el archivo hasta un máximo en KB o MB.',
      },
    },
    'resize-image': {
      sections: [{
        title: 'Ajusta los píxeles a los requisitos de entrega',
        body: 'Si solo te piden un ancho máximo, mantén las proporciones bloqueadas e introduce ese ancho. El alto se calcula y se redondea a un píxel entero. Si el destino requiere otra relación de aspecto, recorta primero y luego cambia el tamaño. Al desbloquear las proporciones y fijar ambas medidas puedes estirar la imagen.',
      }],
      faq: [{
        question: '¿Ampliar una imagen pequeña recupera el detalle?',
        answer: 'El navegador interpola los píxeles existentes para llenar el lienzo más grande. El texto fino o las texturas pueden verse más borrosos. Usa un original de mayor tamaño si necesitas conservar esos detalles.',
      }],
      related: {
        'crop-image': 'Elige qué parte conservar cuando el perfil o el banner requieren otra proporción.',
        'compress-image': 'Reduce el peso del archivo conservando su ancho y alto.',
        'compress-image-to-target-size': 'Si la imagen redimensionada sigue superando un límite de subida, comprímela a ese tamaño.',
      },
    },
    'crop-image': {
      sections: [{
        title: 'Revisa el encuadre antes de guardar',
        body: 'Selecciona 1:1 para un recorte cuadrado o 16:9 para uno panorámico. Mueve el rectángulo para que el motivo quede dentro. Usa la proporción libre si solo quieres quitar bordes. El zoom ayuda a colocar los controles y las dimensiones en píxeles de la selección determinan la exportación.',
        points: [
          'Usa PNG si quieres bordes transparentes. JPEG rellena de blanco las zonas transparentes.',
          'Si la entrega exige un ancho y un alto exactos, cambia el tamaño del archivo después de recortarlo.',
        ],
      }],
      related: {
        'resize-image': 'Fija las dimensiones finales en píxeles una vez elegido el encuadre.',
        'screenshot-redactor': 'Cubre datos sensibles que siguen dentro de la zona recortada.',
      },
    },
    'heic-to-jpg': {
      sections: [{
        title: 'Qué cambia al exportar en JPG',
        body: 'El conversor guarda una imagen fija decodificada como un solo JPEG. Rellena de blanco las zonas transparentes y no copia los metadatos de la foto original. Conserva el HEIC o HEIF si necesitas esos datos u otras imágenes de una secuencia.',
      }],
      faq: [{
        question: '¿Qué hago si el HEIC no se puede abrir?',
        answer: 'Vuelve a seleccionar el original en un navegador que admita Workers. Si sigue fallando por el tipo de codificación, abre el archivo en el dispositivo que lo creó y expórtalo allí como imagen fija compatible.',
      }],
      related: {
        'convert-image': 'Convierte el JPG obtenido a PNG o WebP.',
        'compress-image': 'Reduce el peso del JPEG convertido si el destino limita el tamaño del archivo.',
      },
    },
    'png-optimizer': {
      sections: [{
        title: 'Cuándo conviene optimizar un PNG sin pérdida',
        body: 'Úsalo para iconos, logotipos y capturas que deben conservar exactamente los píxeles que se ven al decodificar la imagen. Compara el peso antes y después. Si la nueva codificación ocupa lo mismo o más, el optimizador puede devolver el original.',
      }],
      faq: [{
        question: '¿El PNG optimizado pierde los datos de ubicación?',
        answer: 'La optimización puede conservar los metadatos incrustados. Si devuelve el original, este conserva todos sus bytes. Elimina los metadatos con la herramienta para fotos y revisa la copia guardada antes de compartirla.',
      }],
      related: {
        'compress-image-with-pngdeer': 'Comprime APNG si puedes aceptar cambios en la imagen.',
        'remove-metadata': 'Quita los metadatos prescindibles de una imagen fija antes de compartirla.',
        'compress-image-to-target-size': 'Si la optimización sin pérdida no basta, fija un tamaño y prueba otro formato o dimensiones menores.',
      },
    },
    'app-icon-alpha-remover': {
      sections: [{
        title: 'Elige el fondo de los bordes del icono',
        body: 'Comprueba en la vista previa el color que queda detrás de los píxeles transparentes y semitransparentes. Las sombras suaves y los bordes suavizados se componen sobre ese color. Elige un fondo acorde con el diseño original para distinguir bien la silueta.',
      }],
      faq: [{
        question: '¿Un PNG que parece opaco puede tener canal alfa?',
        answer: 'Sí. El archivo puede contener alfa aunque todos los píxeles visibles sean opacos. La herramienta comprueba que el resultado sea un PNG RGB de 8 bits sin información de transparencia. Admite PNG estático de hasta 10 MiB, 16 millones de píxeles y 8192 píxeles por lado.',
      }],
      related: {
        'resize-image': 'Ajusta las dimensiones requeridas antes de exportar el PNG opaco.',
        'favicon-generator': 'Genera iconos para el navegador y una PWA a partir del diseño.',
      },
    },
    'svg-optimizer': {
      sections: [{
        title: 'Compara el dibujo y el tamaño del archivo',
        body: 'Empieza conservando las coordenadas si el icono es pequeño o tiene detalles finos. Si reduces la precisión, compara las vistas previas al tamaño de uso. Las pasadas adicionales pueden cambiar el peso del resultado. Elige la versión que cumpla tus requisitos de aspecto y tamaño.',
      }],
      faq: [{
        question: '¿Por qué desapareció una animación o una imagen enlazada?',
        answer: 'La herramienta limpia el SVG antes de optimizarlo. Elimina scripts, elementos de animación SVG y recursos externos. El resultado puede verse de otra manera en el editor original. Conserva el archivo fuente si necesitas esos efectos.',
      }],
      related: {
        'svg-animation-presets': 'Añade una animación compatible después de revisar el SVG estático.',
        'favicon-generator': 'Crea iconos para el navegador a partir de un logotipo SVG estático compatible.',
      },
    },
  },
} satisfies ToolGuideCatalog
