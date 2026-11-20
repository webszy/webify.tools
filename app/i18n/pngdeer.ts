// Authored pngdeer copy, merged into the existing locale catalogs.
export const pngdeerCopy = {
  "en": {
    "tool": {
      "name": "Compress Images with pngdeer",
      "description": "Compress PNG, animated APNG and JPEG images with automatic perceptual quality optimization, entirely in your browser.",
      "seoTitle": "Compress Images with pngdeer Online | Webify",
      "seoDescription": "Compress PNG, APNG and JPEG images locally with pngdeer. Automatic quality, original-format downloads and no image uploads.",
      "facts": {
        "input": "PNG, APNG or JPEG. One file at a time.",
        "output": "Compressed PNG/APNG or JPEG in the original format; original bytes when no smaller.",
        "how": "Choose an image, compress with automatic quality, preview the result, and download.",
        "limitations": "Up to 10 MiB, 8192 pixels per side and 4 million pixels (canvas pixels × frame count for APNG). Lossy compression may change colors or transparency. CMYK JPEG is not supported. Requires WebAssembly, Workers and sufficient memory. WebP is an upstream output option, not a supported input here."
      },
      "keywords": "pngdeer PNG APNG JPEG JPG Rust WASM Compress Images with pngdeer",
      "detail": "Automatic lossy compression",
      "badge": "",
      "content": {
        "engineTitle": "Powered by pngdeer",
        "engineBody": "pngdeer is an open-source PNG compression engine written in Rust. It uses perceptual quality metrics to find a balance between image quality and file size.",
        "github": "Explore pngdeer on GitHub",
        "license": "Compression engine: pngdeer · Open Source · MIT License",
        "licenses": "Third-party licenses",
        "faqTitle": "Frequently asked questions",
        "related": "Related image tools",
        "faq": {
          "0": {
            "question": "Why is the original offered after compression?",
            "answer": "If the compressed file takes up as much space or more, the preview and download use the original bytes. A file that was already optimized can reach this outcome."
          },
          "1": {
            "question": "How does pngdeer compress PNG images?",
            "answer": "It searches color palettes and dithering options, scores candidates using perceptual quality metrics, and selects a small result that meets its automatically chosen quality target."
          },
          "2": {
            "question": "Is pngdeer compression lossy?",
            "answer": "Yes. Color quantization may change colors and transparency. Preview the result before using it, and keep your original when exact pixels matter."
          },
          "3": {
            "question": "Is my PNG image uploaded to a server?",
            "answer": "No. Your PNG is processed in a local browser Worker. The page and engine assets load from the site; image contents, filenames and metadata are not uploaded or saved."
          },
          "4": {
            "question": "What is the difference between pngdeer and lossless PNG optimization?",
            "answer": "pngdeer can change pixel values to reduce file size. Lossless PNG optimization preserves decoded pixels by optimizing the encoding. Use PNG Optimizer when exact pixels are required."
          },
          "5": {
            "question": "Which input formats are supported?",
            "answer": "pngdeer supports PNG, animated APNG and JPEG input. This tool keeps the source format and preserves APNG animation."
          }
        }
      }
    },
    "ui": {
      "privacy": "Free · Private · No Uploads",
      "automatic": "Automatic lossy compression",
      "note": "pngdeer supports PNG, animated APNG and JPEG input. This tool keeps the source format and preserves APNG animation.",
      "limits": "PNG / APNG / JPEG · 10 MiB · 4 MP total · 8192 px per side",
      "action": "Compress image",
      "outputLabel": "Compressed image",
      "placeholder": "Your compressed image will appear here.",
      "waiting": "Choose an image to begin.",
      "workspace": "pngdeer image compression workspace",
      "settings": "Image compression",
      "saved": "Saved {size} ({percent}%)",
      "loading": "Loading pngdeer…",
      "compressing": "Compressing with pngdeer…",
      "done": "Done. Your image is ready to download.",
      "kept": "The result is not smaller. Preview and download keep your original image.",
      "cancelled": "Compression cancelled. Your original image is ready.",
      "invalid": "Choose a valid PNG, APNG or JPEG image.",
      "tooLarge": "PNG / APNG / JPEG · 10 MiB · 4 MP total · 8192 px per side",
      "unsupportedJpeg": "Use an 8-bit RGB or grayscale JPEG. CMYK JPEG is not supported.",
      "init": "Unable to load pngdeer. Check your connection and WebAssembly support, then retry.",
      "memory": "Not enough memory to compress this image. Try a smaller image.",
      "failed": "Unable to compress this image. Try again or choose a smaller image.",
      "downloadFailed": "Unable to download the image. Try again.",
      "one": "Choose one image at a time.",
      "drop": "Drop your PNG, APNG or JPEG here"
    }
  },
  "zh-cn": {
    "tool": {
      "name": "使用 pngdeer 压缩图片",
      "description": "使用 pngdeer 自动优化感知画质，压缩 PNG、APNG 动画和 JPEG 图片，全程在浏览器本地完成。",
      "seoTitle": "pngdeer 在线图片压缩：PNG、APNG、JPEG | Webify",
      "seoDescription": "使用 pngdeer 在本地压缩 PNG、APNG 动画和 JPEG。自动选择画质，保留原格式下载，无需上传图片。",
      "facts": {
        "input": "PNG、APNG 或 JPEG，一次一个文件。",
        "output": "保留原格式的 PNG/APNG 或 JPEG；结果未变小时保留原始文件。",
        "how": "选择图片，使用自动画质压缩，预览结果后下载。",
        "limitations": "最大 10 MiB、单边 8192 像素、总计 400 万像素（APNG 按画布像素 × 帧数计算）。有损压缩可能改变颜色和透明度。不支持 CMYK JPEG。需要 WebAssembly、Worker 和足够内存。WebP 是上游输出选项，不是此工具支持的输入格式。"
      },
      "keywords": "pngdeer PNG APNG JPEG JPG Rust WASM 使用 pngdeer 压缩图片",
      "detail": "自动有损压缩",
      "badge": "",
      "content": {
        "engineTitle": "由 pngdeer 驱动",
        "engineBody": "pngdeer 是使用 Rust 编写的开源 PNG 压缩引擎，通过感知画质指标平衡图片质量与文件大小。",
        "github": "在 GitHub 上了解 pngdeer",
        "license": "压缩引擎：pngdeer · 开源 · MIT 许可证",
        "licenses": "第三方许可声明",
        "faqTitle": "常见问题",
        "related": "相关图片工具",
        "faq": {
          "0": {
            "question": "为什么压缩后还是原文件？",
            "answer": "如果压缩结果等于或大于原文件，预览和下载都使用原文件数据。已优化过的图片可能出现这种情况。"
          },
          "1": {
            "question": "pngdeer 如何压缩 PNG？",
            "answer": "它搜索不同调色板和抖动方案，通过感知画质指标评估候选结果，选择满足自动画质目标的较小文件。"
          },
          "2": {
            "question": "pngdeer 是有损压缩吗？",
            "answer": "是。颜色量化可能改变颜色和透明度。使用前请预览结果；需要像素完全一致时，请保留原图。"
          },
          "3": {
            "question": "PNG 图片会上传到服务器吗？",
            "answer": "不会。PNG 在浏览器本地 Worker 中处理。网页和引擎资源会从网站加载，但图片内容、文件名和元数据不会上传或保存。"
          },
          "4": {
            "question": "pngdeer 与 PNG 无损优化有什么区别？",
            "answer": "pngdeer 可以通过改变像素值缩小文件，无损优化则通过改进编码保留解码后的像素。需要像素完全一致时，请使用 PNG Optimizer。"
          },
          "5": {
            "question": "支持哪些输入格式？",
            "answer": "pngdeer 支持 PNG、APNG 动画和 JPEG 输入。本工具保留原格式，并保留 APNG 动画。"
          }
        }
      }
    },
    "ui": {
      "privacy": "免费 · 隐私保护 · 无需上传",
      "automatic": "自动有损压缩",
      "note": "pngdeer 支持 PNG、APNG 动画和 JPEG 输入。本工具保留原格式，并保留 APNG 动画。",
      "limits": "PNG / APNG / JPEG · 10 MiB · 总计 400 万像素 · 单边 8192 像素",
      "action": "压缩图片",
      "outputLabel": "压缩后的图片",
      "placeholder": "压缩后的图片将显示在这里。",
      "waiting": "选择图片开始。",
      "workspace": "pngdeer 图片压缩工作区",
      "settings": "图片压缩",
      "saved": "节省 {size}（{percent}%）",
      "loading": "正在加载 pngdeer…",
      "compressing": "正在使用 pngdeer 压缩…",
      "done": "处理完成，图片已可下载。",
      "kept": "压缩结果未变小，预览和下载将保留原始图片。",
      "cancelled": "已取消压缩，可重新处理原始图片。",
      "invalid": "请选择有效的 PNG、APNG 或 JPEG 图片。",
      "tooLarge": "PNG / APNG / JPEG · 10 MiB · 总计 400 万像素 · 单边 8192 像素",
      "unsupportedJpeg": "请选择 8 位 RGB 或灰度 JPEG，暂不支持 CMYK JPEG。",
      "init": "无法加载 pngdeer，请检查网络连接及 WebAssembly 支持后重试。",
      "memory": "内存不足，无法压缩此图片。请尝试较小的图片。",
      "failed": "无法压缩此图片，请重试或选择较小的图片。",
      "downloadFailed": "无法下载图片，请重试。",
      "one": "一次请选择一张图片。",
      "drop": "拖入 PNG、APNG 或 JPEG 图片"
    }
  },
  "zh-tw": {
    "tool": {
      "name": "使用 pngdeer 壓縮圖片",
      "description": "使用 pngdeer 自動最佳化感知畫質，壓縮 PNG、APNG 動畫與 JPEG 圖片，全程在瀏覽器本機完成。",
      "seoTitle": "pngdeer 線上圖片壓縮：PNG、APNG、JPEG | Webify",
      "seoDescription": "使用 pngdeer 在本機壓縮 PNG、APNG 動畫與 JPEG。自動選擇畫質，保留原格式下載，無須上傳圖片。",
      "facts": {
        "input": "PNG、APNG 或 JPEG，一次一個檔案。",
        "output": "保留原格式的 PNG/APNG 或 JPEG；結果未變小時保留原始檔案。",
        "how": "選擇圖片，以自動畫質壓縮，預覽結果後下載。",
        "limitations": "最大 10 MiB、單邊 8192 像素、合計 400 萬像素（APNG 以畫布像素 × 影格數計算）。有損壓縮可能改變色彩與透明度。不支援 CMYK JPEG。需要 WebAssembly、Worker 及足夠記憶體。WebP 是上游輸出選項，不是此工具支援的輸入格式。"
      },
      "keywords": "pngdeer PNG APNG JPEG JPG Rust WASM 使用 pngdeer 壓縮圖片",
      "detail": "自動有損壓縮",
      "badge": "",
      "content": {
        "engineTitle": "由 pngdeer 驅動",
        "engineBody": "pngdeer 是以 Rust 編寫的開放原始碼 PNG 壓縮引擎，透過感知畫質指標平衡圖片品質與檔案大小。",
        "github": "在 GitHub 上探索 pngdeer",
        "license": "壓縮引擎：pngdeer · 開放原始碼 · MIT 授權條款",
        "licenses": "第三方授權聲明",
        "faqTitle": "常見問題",
        "related": "相關圖片工具",
        "faq": {
          "0": {
            "question": "為什麼壓縮後仍是原檔？",
            "answer": "若壓縮後檔案大小等於或大於原檔，預覽和下載都會使用原檔的位元組。先前已最佳化的圖片可能出現這種情況。"
          },
          "1": {
            "question": "pngdeer 如何壓縮 PNG？",
            "answer": "它搜尋不同調色盤與抖色方案，以感知畫質指標評估候選結果，選擇符合自動畫質目標的較小檔案。"
          },
          "2": {
            "question": "pngdeer 是有損壓縮嗎？",
            "answer": "是。色彩量化可能改變色彩與透明度。使用前請預覽結果；需要像素完全相同時，請保留原圖。"
          },
          "3": {
            "question": "PNG 圖片會上傳至伺服器嗎？",
            "answer": "不會。PNG 在瀏覽器本機 Worker 中處理。網頁與引擎資源會從網站載入，但圖片內容、檔名及中繼資料不會上傳或儲存。"
          },
          "4": {
            "question": "pngdeer 與 PNG 無損最佳化有什麼差別？",
            "answer": "pngdeer 可以透過改變像素值縮小檔案，無損最佳化則透過改善編碼保留解碼後的像素。需要像素完全相同時，請使用 PNG Optimizer。"
          },
          "5": {
            "question": "支援哪些輸入格式？",
            "answer": "pngdeer 支援 PNG、APNG 動畫與 JPEG 輸入。本工具保留原格式，並保留 APNG 動畫。"
          }
        }
      }
    },
    "ui": {
      "privacy": "免費 · 隱私保護 · 無須上傳",
      "automatic": "自動有損壓縮",
      "note": "pngdeer 支援 PNG、APNG 動畫與 JPEG 輸入。本工具保留原格式，並保留 APNG 動畫。",
      "limits": "PNG / APNG / JPEG · 10 MiB · 合計 400 萬像素 · 單邊 8192 像素",
      "action": "壓縮圖片",
      "outputLabel": "壓縮後的圖片",
      "placeholder": "壓縮後的圖片將顯示於此。",
      "waiting": "選擇圖片開始。",
      "workspace": "pngdeer 圖片壓縮工作區",
      "settings": "圖片壓縮",
      "saved": "節省 {size}（{percent}%）",
      "loading": "正在載入 pngdeer…",
      "compressing": "正在使用 pngdeer 壓縮…",
      "done": "處理完成，圖片已可下載。",
      "kept": "壓縮結果未變小，預覽與下載將保留原始圖片。",
      "cancelled": "已取消壓縮，可重新處理原始圖片。",
      "invalid": "請選擇有效的 PNG、APNG 或 JPEG 圖片。",
      "tooLarge": "PNG / APNG / JPEG · 10 MiB · 合計 400 萬像素 · 單邊 8192 像素",
      "unsupportedJpeg": "請選擇 8 位元 RGB 或灰階 JPEG，目前不支援 CMYK JPEG。",
      "init": "無法載入 pngdeer，請檢查網路連線及 WebAssembly 支援後重試。",
      "memory": "記憶體不足，無法壓縮此圖片。請嘗試較小的圖片。",
      "failed": "無法壓縮此圖片，請重試或選擇較小的圖片。",
      "downloadFailed": "無法下載圖片，請重試。",
      "one": "一次請選擇一張圖片。",
      "drop": "拖入 PNG、APNG 或 JPEG 圖片"
    }
  },
  "ja": {
    "tool": {
      "name": "pngdeer で画像を圧縮",
      "description": "PNG、アニメーション APNG、JPEG を自動の知覚画質最適化で圧縮。すべてブラウザー内で処理します。",
      "seoTitle": "pngdeer で画像圧縮：PNG・APNG・JPEG | Webify",
      "seoDescription": "pngdeer で PNG、APNG、JPEG をローカル圧縮。画質を自動調整し、元の形式でダウンロード。画像のアップロードは不要です。",
      "facts": {
        "input": "PNG、APNG または JPEG を 1 ファイルずつ。",
        "output": "元の形式の PNG/APNG または JPEG。小さくならない場合は元ファイル。",
        "how": "画像を選び、自動画質で圧縮し、結果をプレビューしてダウンロードします。",
        "limitations": "最大 10 MiB、各辺 8192 ピクセル、合計 400 万画素（APNG はキャンバス画素数 × フレーム数）。色や透明度が変わる場合があります。CMYK JPEG は非対応です。WebAssembly、Worker と十分なメモリが必要です。WebP は上流の出力形式であり、このツールの入力形式ではありません。"
      },
      "keywords": "pngdeer PNG APNG JPEG JPG Rust WASM pngdeer で画像を圧縮",
      "detail": "自動非可逆圧縮",
      "badge": "",
      "content": {
        "engineTitle": "pngdeer を使用",
        "engineBody": "pngdeer は Rust で書かれたオープンソースの PNG 圧縮エンジンです。知覚的な画質指標を用いて、画質とファイルサイズのバランスを調整します。",
        "github": "GitHub で pngdeer を見る",
        "license": "圧縮エンジン：pngdeer · オープンソース · MIT ライセンス",
        "licenses": "サードパーティーライセンス",
        "faqTitle": "よくある質問",
        "related": "関連する画像ツール",
        "faq": {
          "0": {
            "question": "圧縮した後も元のファイルが表示されるのはなぜですか？",
            "answer": "圧縮しても小さくならない場合は、元のファイルをプレビューとダウンロードに使います。すでに最適化済みの画像では、この結果になることがあります。"
          },
          "1": {
            "question": "pngdeer はどのように PNG を圧縮しますか？",
            "answer": "パレットとディザリングの候補を探索し、知覚的な画質指標で評価して、自動設定した画質目標を満たす小さなファイルを選びます。"
          },
          "2": {
            "question": "pngdeer は非可逆圧縮ですか？",
            "answer": "はい。色の量子化により、色や透明度が変わる場合があります。使用前にプレビューを確認し、厳密な画素保持が必要な場合は元画像を残してください。"
          },
          "3": {
            "question": "PNG はサーバーにアップロードされますか？",
            "answer": "いいえ。PNG はブラウザー内の Worker で処理されます。ページとエンジンはサイトから読み込まれますが、画像内容、ファイル名、メタデータはアップロードも保存もされません。"
          },
          "4": {
            "question": "可逆 PNG 最適化との違いは？",
            "answer": "pngdeer は画素値を変えてファイルサイズを削減できます。可逆最適化は符号化を改善し、復号後の画素を保持します。画素の完全な保持には PNG Optimizer を使用してください。"
          },
          "5": {
            "question": "対応する入力形式は？",
            "answer": "pngdeer は PNG、APNG アニメーション、JPEG の入力に対応します。このツールでは元の形式と APNG のアニメーションを保持します。"
          }
        }
      }
    },
    "ui": {
      "privacy": "無料 · プライバシー保護 · アップロード不要",
      "automatic": "自動非可逆圧縮",
      "note": "pngdeer は PNG、APNG アニメーション、JPEG の入力に対応します。このツールでは元の形式と APNG のアニメーションを保持します。",
      "limits": "PNG / APNG / JPEG · 10 MiB · 合計 400 万画素 · 各辺 8192 px",
      "action": "画像を圧縮",
      "outputLabel": "圧縮後の画像",
      "placeholder": "圧縮後の画像がここに表示されます。",
      "waiting": "画像を選択して開始します。",
      "workspace": "pngdeer 画像圧縮ワークスペース",
      "settings": "画像圧縮",
      "saved": "{size}（{percent}%）削減",
      "loading": "pngdeer を読み込み中…",
      "compressing": "pngdeer で圧縮中…",
      "done": "完了しました。画像をダウンロードできます。",
      "kept": "結果が小さくならなかったため、プレビューとダウンロードには元の画像を使用します。",
      "cancelled": "圧縮をキャンセルしました。元の画像を再処理できます。",
      "invalid": "有効な PNG、APNG または JPEG を選んでください。",
      "tooLarge": "PNG / APNG / JPEG · 10 MiB · 合計 400 万画素 · 各辺 8192 px",
      "unsupportedJpeg": "8 ビットの RGB またはグレースケール JPEG を選んでください。CMYK JPEG は非対応です。",
      "init": "pngdeer を読み込めません。接続と WebAssembly 対応状況を確認して再試行してください。",
      "memory": "メモリが不足しています。より小さい画像でお試しください。",
      "failed": "この画像を圧縮できません。再試行するか、より小さい画像を選んでください。",
      "downloadFailed": "画像をダウンロードできません。再試行してください。",
      "one": "画像は 1 枚ずつ選んでください。",
      "drop": "PNG、APNG、JPEG をドロップ"
    }
  },
  "es": {
    "tool": {
      "name": "Comprimir imágenes con pngdeer",
      "description": "Comprime PNG, APNG animados y JPEG con optimización automática de calidad perceptual, directamente en tu navegador.",
      "seoTitle": "Comprimir imágenes con pngdeer: PNG, APNG y JPEG | Webify",
      "seoDescription": "Comprime PNG, APNG y JPEG localmente con pngdeer. Calidad automática, descarga en el formato original y sin subir imágenes.",
      "facts": {
        "input": "Un archivo PNG, APNG o JPEG a la vez.",
        "output": "PNG/APNG o JPEG en el formato original; se conserva el original si no se reduce.",
        "how": "Elige una imagen, comprímela con calidad automática, revisa la vista previa y descárgala.",
        "limitations": "Hasta 10 MiB, 8192 píxeles por lado y 4 millones de píxeles totales (lienzo × fotogramas en APNG). Puede cambiar colores y transparencia. No se admite JPEG CMYK. Requiere WebAssembly, Workers y memoria suficiente. WebP es una opción de salida del motor, no una entrada admitida aquí."
      },
      "keywords": "pngdeer PNG APNG JPEG JPG Rust WASM Comprimir imágenes con pngdeer",
      "detail": "Compresión automática con pérdida",
      "badge": "",
      "content": {
        "engineTitle": "Con tecnología de pngdeer",
        "engineBody": "pngdeer es un motor de compresión PNG de código abierto escrito en Rust. Utiliza métricas de calidad perceptual para equilibrar la calidad de imagen y el tamaño del archivo.",
        "github": "Explorar pngdeer en GitHub",
        "license": "Motor de compresión: pngdeer · Código abierto · Licencia MIT",
        "licenses": "Licencias de terceros",
        "faqTitle": "Preguntas frecuentes",
        "related": "Herramientas de imagen relacionadas",
        "faq": {
          "0": {
            "question": "¿Por qué se ofrece el original después de comprimir?",
            "answer": "Si el archivo comprimido ocupa lo mismo o más, la vista previa y la descarga usan el original. Puede ocurrir con imágenes que ya estaban optimizadas."
          },
          "1": {
            "question": "¿Cómo comprime pngdeer las imágenes PNG?",
            "answer": "Explora paletas y opciones de tramado, evalúa los resultados con métricas perceptuales y selecciona un archivo pequeño que alcance el objetivo de calidad elegido automáticamente."
          },
          "2": {
            "question": "¿La compresión de pngdeer tiene pérdida?",
            "answer": "Sí. La cuantización puede cambiar colores y transparencia. Revisa la vista previa y conserva el original cuando necesites píxeles exactos."
          },
          "3": {
            "question": "¿Se sube mi PNG a un servidor?",
            "answer": "No. El PNG se procesa en un Worker local del navegador. La página y el motor se cargan desde el sitio, pero el contenido, nombre y metadatos de la imagen no se suben ni se guardan."
          },
          "4": {
            "question": "¿En qué se diferencia de la optimización PNG sin pérdida?",
            "answer": "pngdeer puede cambiar los píxeles para reducir el tamaño. La optimización sin pérdida mejora la codificación y conserva los píxeles decodificados. Usa PNG Optimizer si necesitas píxeles exactos."
          },
          "5": {
            "question": "¿Qué formatos de entrada se admiten?",
            "answer": "pngdeer admite PNG, APNG animado y JPEG como entrada. Esta herramienta conserva el formato y la animación APNG."
          }
        }
      }
    },
    "ui": {
      "privacy": "Gratis · Privado · Sin subidas",
      "automatic": "Compresión automática con pérdida",
      "note": "pngdeer admite PNG, APNG animado y JPEG como entrada. Esta herramienta conserva el formato y la animación APNG.",
      "limits": "PNG / APNG / JPEG · 10 MiB · 4 MP totales · 8192 px por lado",
      "action": "Comprimir imagen",
      "outputLabel": "Imagen comprimida",
      "placeholder": "Tu imagen comprimida aparecerá aquí.",
      "waiting": "Elige una imagen para empezar.",
      "workspace": "Área de compresión de imágenes con pngdeer",
      "settings": "Compresión de imágenes",
      "saved": "Ahorro: {size} ({percent}%)",
      "loading": "Cargando pngdeer…",
      "compressing": "Comprimiendo con pngdeer…",
      "done": "Listo. Puedes descargar tu imagen.",
      "kept": "El resultado no es más pequeño. La vista previa y la descarga conservan tu imagen original.",
      "cancelled": "Compresión cancelada. Tu imagen original está lista.",
      "invalid": "Elige una imagen PNG, APNG o JPEG válida.",
      "tooLarge": "PNG / APNG / JPEG · 10 MiB · 4 MP totales · 8192 px por lado",
      "unsupportedJpeg": "Usa un JPEG RGB o en escala de grises de 8 bits. No se admite JPEG CMYK.",
      "init": "No se pudo cargar pngdeer. Comprueba la conexión y la compatibilidad con WebAssembly e inténtalo de nuevo.",
      "memory": "No hay memoria suficiente. Prueba con una imagen más pequeña.",
      "failed": "No se pudo comprimir esta imagen. Reinténtalo o elige una imagen más pequeña.",
      "downloadFailed": "No se pudo descargar la imagen. Inténtalo de nuevo.",
      "one": "Elige una sola imagen a la vez.",
      "drop": "Arrastra un PNG, APNG o JPEG aquí"
    }
  }
}
