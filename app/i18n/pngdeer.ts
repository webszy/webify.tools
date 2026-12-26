export const slimdeerRepository = 'https://github.com/heydeer/slimdeer'

export const pngdeerCopy = {
  "en": {
    "tool": {
      "name": "Compress Images with slimdeer",
      "description": "Automatically compress images with the open-source slimdeer engine, directly in your browser.",
      "seoTitle": "Compress Images with slimdeer — Free Online Compression | Webify",
      "seoDescription": "Compress images with slimdeer, formerly pngdeer. Automatically balance file size and visual quality directly in your browser. No uploads required.",
      "facts": {
        "input": "One PNG, animated APNG or 8-bit RGB or grayscale JPEG at a time.",
        "output": "Compressed PNG/APNG or JPEG in the original format; original bytes when no smaller.",
        "how": "Choose an image, compress with automatic quality, preview the result, and download.",
        "limitations": "Up to 10 MiB, 8192 pixels per side and 4 million pixels (canvas pixels × frame count for APNG). Lossy compression may change colors or transparency. CMYK JPEG is not supported. Requires WebAssembly, Workers and sufficient memory. WebP is an upstream output option, not a supported input here."
      },
      "keywords": "slimdeer pngdeer PNG APNG JPEG JPG image compressor automatic quality compress images with slimdeer compress images with pngdeer",
      "detail": "Automatic lossy compression",
      "badge": "",
      "story": {
        "paragraphs": [
          "While building Webify, we're always looking for better ways to solve everyday problems. Sometimes, the best solution already exists in the open-source community.",
          "One project that caught our attention was pngdeer, an open-source image compression engine developed by heydeer. What interested us was its approach to compression: instead of asking users to guess the right quality settings, it automatically searches for a balance between file size and visual quality.",
          "We decided to bring this engine into Webify, making it available alongside our other image tools. No command line, no installation, and no need to upload your images.",
          "The original project has since been renamed to slimdeer, and we've updated our tool to reflect its new name.",
          "Not every tool needs to be built from scratch. Sometimes, building something useful means bringing existing work to more people and giving credit to the developers who made it possible."
        ],
        "source": {
          "attribution": "Powered by Open Source · slimdeer (formerly pngdeer) · Developed by heydeer · MIT License",
          "href": slimdeerRepository,
          "label": "View slimdeer on GitHub"
        }
      },
      "content": {
        "geoDescription": "Compress Images with slimdeer is a browser-based image compression tool on Webify powered by the open-source slimdeer project, formerly known as pngdeer. It automatically searches for a balance between image size and visual quality while processing supported images locally on the user's device.\n\nThe underlying compression engine is developed by heydeer and distributed under the MIT License.",
        "license": "Compression engine: slimdeer · Open Source · MIT License",
        "licenses": "Third-party licenses",
        "faqTitle": "Frequently asked questions",
        "related": "Related image tools",
        "faq": {
          "0": {
            "question": "Why is the original offered after compression?",
            "answer": "If the compressed file takes up as much space or more, the preview and download use the original bytes. A file that was already optimized can reach this outcome."
          },
          "1": {
            "question": "How does slimdeer compress PNG images?",
            "answer": "It searches color palettes and dithering options, scores candidates using perceptual quality metrics, and selects a small result that meets its automatically chosen quality target."
          },
          "2": {
            "question": "Is slimdeer compression lossy?",
            "answer": "Yes. Color quantization may change colors and transparency. Preview the result before using it, and keep your original when exact pixels matter."
          },
          "3": {
            "question": "Is my PNG image uploaded to a server?",
            "answer": "No. Your PNG is processed in a local browser Worker. The page and engine assets load from the site; image contents, filenames and metadata are not uploaded or saved."
          },
          "4": {
            "question": "What is the difference between slimdeer and lossless PNG optimization?",
            "answer": "slimdeer can change pixel values to reduce file size. Lossless PNG optimization preserves decoded pixels by optimizing the encoding. Use PNG Optimizer when exact pixels are required."
          },
          "5": {
            "question": "Which input formats are supported?",
            "answer": "slimdeer supports PNG, animated APNG and JPEG input. This tool keeps the source format and preserves APNG animation."
          },
          "6": {
            "question": "Is slimdeer the same project as pngdeer?",
            "answer": "Yes. The original open-source project developed by heydeer was called pngdeer before version 0.3.0. It has since been renamed to slimdeer. Webify has updated the tool's name to reflect this change.\n\nThis naming update does not necessarily mean that Webify has upgraded to the latest version of the compression engine. Webify still uses version 0.2.1."
          }
        }
      }
    },
    "ui": {
      "privacy": "Free · Private · No Uploads",
      "automatic": "Automatic lossy compression",
      "note": "slimdeer supports PNG, animated APNG and JPEG input. This tool keeps the source format and preserves APNG animation.",
      "limits": "PNG / APNG / JPEG · 10 MiB · 4 MP total · 8192 px per side",
      "action": "Compress image",
      "outputLabel": "Compressed image",
      "placeholder": "Your compressed image will appear here.",
      "waiting": "Choose an image to begin.",
      "workspace": "slimdeer image compression workspace",
      "settings": "Image compression",
      "saved": "Saved {size} ({percent}%)",
      "loading": "Loading slimdeer…",
      "compressing": "Compressing with slimdeer…",
      "done": "Done. Your image is ready to download.",
      "kept": "The result is not smaller. Preview and download keep your original image.",
      "cancelled": "Compression cancelled. Your original image is ready.",
      "invalid": "Choose a valid PNG, APNG or JPEG image.",
      "tooLarge": "PNG / APNG / JPEG · 10 MiB · 4 MP total · 8192 px per side",
      "unsupportedJpeg": "Use an 8-bit RGB or grayscale JPEG. CMYK JPEG is not supported.",
      "init": "Unable to load slimdeer. Check your connection and WebAssembly support, then retry.",
      "memory": "Not enough memory to compress this image. Try a smaller image.",
      "failed": "Unable to compress this image. Try again or choose a smaller image.",
      "downloadFailed": "Unable to download the image. Try again.",
      "one": "Choose one image at a time.",
      "drop": "Drop your PNG, APNG or JPEG here"
    }
  },
  "zh-cn": {
    "tool": {
      "name": "使用 slimdeer 压缩图片",
      "description": "使用开源 slimdeer 引擎，在浏览器中自动压缩图片。",
      "seoTitle": "使用 slimdeer 免费在线压缩图片 | Webify",
      "seoDescription": "使用 slimdeer（原名 pngdeer）压缩图片。直接在浏览器中自动平衡文件大小与画质，无需上传。",
      "facts": {
        "input": "一次可选择一张 PNG、APNG 动画或 8 位 RGB／灰度 JPEG 图片。",
        "output": "保留原格式的 PNG/APNG 或 JPEG；结果未变小时保留原始文件。",
        "how": "选择图片，使用自动画质压缩，预览结果后下载。",
        "limitations": "最大 10 MiB、单边 8192 像素、总计 400 万像素（APNG 按画布像素 × 帧数计算）。有损压缩可能改变颜色和透明度。不支持 CMYK JPEG。需要 WebAssembly、Worker 和足够内存。WebP 是上游输出选项，不是此工具支持的输入格式。"
      },
      "keywords": "slimdeer pngdeer PNG APNG JPEG JPG 图片压缩 自动压缩 使用 pngdeer 压缩图片",
      "detail": "自动有损压缩",
      "badge": "",
      "story": {
        "paragraphs": [
          "在开发 Webify 的过程中，我们一直在寻找解决日常问题的更好方式。有时候，优秀的解决方案早已存在于开源社区中。",
          "pngdeer 就是其中一个吸引我们注意的项目。这是由 heydeer 开发的开源图片压缩引擎。它的压缩思路很有意思：不需要用户反复猜测应该设置怎样的压缩质量，而是自动寻找文件大小与视觉质量之间的平衡。",
          "于是，我们决定将这个压缩引擎集成到 Webify 中，让用户可以像使用其他图片工具一样直接使用它。不需要命令行，不需要安装软件，也不需要上传图片。",
          "后来，原始项目正式更名为 slimdeer，我们也将 Webify 中的工具更新为新的名称。",
          "并不是每一个工具都需要从头开发。有时候，让已有的优秀技术被更多人使用，并向创造这些技术的开发者致谢，本身就是一件有价值的事情。"
        ],
        "source": {
          "attribution": "开源项目支持 · slimdeer（原名 pngdeer）· 由 heydeer 开发 · MIT 许可证",
          "href": slimdeerRepository,
          "label": "在 GitHub 上查看 slimdeer"
        }
      },
      "content": {
        "geoDescription": "「使用 slimdeer 压缩图片」是 Webify 集成开源项目 slimdeer（原名 pngdeer）提供的浏览器工具。它在用户设备上处理支持的图片格式，自动寻找文件大小与画质之间的平衡。\n\n底层压缩引擎由 heydeer 开发，采用 MIT 许可证。",
        "license": "压缩引擎：slimdeer · 开源 · MIT 许可证",
        "licenses": "第三方许可声明",
        "faqTitle": "常见问题",
        "related": "相关图片工具",
        "faq": {
          "0": {
            "question": "为什么压缩后还是原文件？",
            "answer": "如果压缩结果等于或大于原文件，预览和下载都使用原文件数据。已优化过的图片可能出现这种情况。"
          },
          "1": {
            "question": "slimdeer 如何压缩 PNG？",
            "answer": "它搜索不同调色板和抖动方案，通过感知画质指标评估候选结果，选择满足自动画质目标的较小文件。"
          },
          "2": {
            "question": "slimdeer 是有损压缩吗？",
            "answer": "是。颜色量化可能改变颜色和透明度。使用前请预览结果；需要像素完全一致时，请保留原图。"
          },
          "3": {
            "question": "PNG 图片会上传到服务器吗？",
            "answer": "不会。PNG 在浏览器本地 Worker 中处理。网页和引擎资源会从网站加载，但图片内容、文件名和元数据不会上传或保存。"
          },
          "4": {
            "question": "slimdeer 与 PNG 无损优化有什么区别？",
            "answer": "slimdeer 可以通过改变像素值缩小文件，无损优化则通过改进编码保留解码后的像素。需要像素完全一致时，请使用 PNG Optimizer。"
          },
          "5": {
            "question": "支持哪些输入格式？",
            "answer": "slimdeer 支持 PNG、APNG 动画和 JPEG 输入。本工具保留原格式，并保留 APNG 动画。"
          },
          "6": {
            "question": "slimdeer 和 pngdeer 是同一个项目吗？",
            "answer": "是的。由 heydeer 开发的原始开源项目在 v0.3.0 之前名为 pngdeer，之后正式更名为 slimdeer。Webify 同步更新了工具名称。\n\n此次名称更新并不意味着 Webify 已经升级至压缩引擎的最新版本。目前使用的仍是 0.2.1 版。"
          }
        }
      }
    },
    "ui": {
      "privacy": "免费 · 隐私保护 · 无需上传",
      "automatic": "自动有损压缩",
      "note": "slimdeer 支持 PNG、APNG 动画和 JPEG 输入。本工具保留原格式，并保留 APNG 动画。",
      "limits": "PNG / APNG / JPEG · 10 MiB · 总计 400 万像素 · 单边 8192 像素",
      "action": "压缩图片",
      "outputLabel": "压缩后的图片",
      "placeholder": "压缩后的图片将显示在这里。",
      "waiting": "选择图片开始。",
      "workspace": "slimdeer 图片压缩工作区",
      "settings": "图片压缩",
      "saved": "节省 {size}（{percent}%）",
      "loading": "正在加载 slimdeer…",
      "compressing": "正在使用 slimdeer 压缩…",
      "done": "处理完成，图片已可下载。",
      "kept": "压缩结果未变小，预览和下载将保留原始图片。",
      "cancelled": "已取消压缩，可重新处理原始图片。",
      "invalid": "请选择有效的 PNG、APNG 或 JPEG 图片。",
      "tooLarge": "PNG / APNG / JPEG · 10 MiB · 总计 400 万像素 · 单边 8192 像素",
      "unsupportedJpeg": "请选择 8 位 RGB 或灰度 JPEG，暂不支持 CMYK JPEG。",
      "init": "无法加载 slimdeer，请检查网络连接及 WebAssembly 支持后重试。",
      "memory": "内存不足，无法压缩此图片。请尝试较小的图片。",
      "failed": "无法压缩此图片，请重试或选择较小的图片。",
      "downloadFailed": "无法下载图片，请重试。",
      "one": "一次请选择一张图片。",
      "drop": "拖入 PNG、APNG 或 JPEG 图片"
    }
  },
  "zh-tw": {
    "tool": {
      "name": "使用 slimdeer 壓縮圖片",
      "description": "使用開放原始碼的 slimdeer 引擎，直接在瀏覽器中自動壓縮圖片。",
      "seoTitle": "使用 slimdeer 免費線上壓縮圖片 | Webify",
      "seoDescription": "使用 slimdeer（原名 pngdeer）壓縮圖片。直接在瀏覽器中自動權衡檔案大小與畫質，無須上傳。",
      "facts": {
        "input": "一次可選一張 PNG、APNG 動畫或 8 位元 RGB／灰階 JPEG 圖片。",
        "output": "保留原格式的 PNG/APNG 或 JPEG；結果未變小時保留原始檔案。",
        "how": "選擇圖片，以自動畫質壓縮，預覽結果後下載。",
        "limitations": "最大 10 MiB、單邊 8192 像素、合計 400 萬像素（APNG 以畫布像素 × 影格數計算）。有損壓縮可能改變色彩與透明度。不支援 CMYK JPEG。需要 WebAssembly、Worker 及足夠記憶體。WebP 是上游輸出選項，不是此工具支援的輸入格式。"
      },
      "keywords": "slimdeer pngdeer PNG APNG JPEG JPG 圖片壓縮 自動壓縮 使用 pngdeer 壓縮圖片",
      "detail": "自動有損壓縮",
      "badge": "",
      "story": {
        "paragraphs": [
          "開發 Webify 時，我們一直在找更好的方法來解決日常問題。有時候，開源社群裡已經有人找到了好方法。",
          "pngdeer 就是其中一個吸引我們注意的專案。這是 heydeer 開發的開源圖片壓縮引擎。我們欣賞它選擇畫質的方式：使用者不必反覆猜測該選哪個設定，引擎會自動找出兼顧檔案大小與畫質的選項。",
          "於是，我們決定將這個引擎整合進 Webify，讓大家能像使用站上的其他圖片工具一樣，直接在瀏覽器裡壓縮圖片。無須使用指令列、安裝軟體或上傳圖片。",
          "後來，原專案更名為 slimdeer，我們也同步更新了 Webify 上的工具名稱。",
          "並非每一款工具都得從頭開發。有時候，讓更多人用得上既有的好技術，並且清楚標示誰開發了它，本身就很有價值。"
        ],
        "source": {
          "attribution": "開源專案致謝 · slimdeer（原名 pngdeer）· 由 heydeer 開發 · MIT 授權條款",
          "href": slimdeerRepository,
          "label": "在 GitHub 上查看 slimdeer"
        }
      },
      "content": {
        "geoDescription": "「使用 slimdeer 壓縮圖片」是 Webify 整合開放原始碼專案 slimdeer（原名 pngdeer）提供的瀏覽器工具。它會在使用者的裝置上處理支援的圖片格式，自動找出兼顧檔案大小與畫質的壓縮設定。\n\n底層壓縮引擎由 heydeer 開發，採用 MIT 授權條款。",
        "license": "壓縮引擎：slimdeer · 開放原始碼 · MIT 授權條款",
        "licenses": "第三方授權聲明",
        "faqTitle": "常見問題",
        "related": "相關圖片工具",
        "faq": {
          "0": {
            "question": "為什麼壓縮後仍是原檔？",
            "answer": "若壓縮後檔案大小等於或大於原檔，預覽和下載都會使用原檔的位元組。先前已最佳化的圖片可能出現這種情況。"
          },
          "1": {
            "question": "slimdeer 如何壓縮 PNG？",
            "answer": "它搜尋不同調色盤與抖色方案，以感知畫質指標評估候選結果，選擇符合自動畫質目標的較小檔案。"
          },
          "2": {
            "question": "slimdeer 是有損壓縮嗎？",
            "answer": "是。色彩量化可能改變色彩與透明度。使用前請預覽結果；需要像素完全相同時，請保留原圖。"
          },
          "3": {
            "question": "PNG 圖片會上傳至伺服器嗎？",
            "answer": "不會。PNG 在瀏覽器本機 Worker 中處理。網頁與引擎資源會從網站載入，但圖片內容、檔名及中繼資料不會上傳或儲存。"
          },
          "4": {
            "question": "slimdeer 與 PNG 無損最佳化有什麼差別？",
            "answer": "slimdeer 可以透過改變像素值縮小檔案，無損最佳化則透過改善編碼保留解碼後的像素。需要像素完全相同時，請使用 PNG Optimizer。"
          },
          "5": {
            "question": "支援哪些輸入格式？",
            "answer": "slimdeer 支援 PNG、APNG 動畫與 JPEG 輸入。本工具保留原格式，並保留 APNG 動畫。"
          },
          "6": {
            "question": "slimdeer 和 pngdeer 是同一個專案嗎？",
            "answer": "是的。heydeer 開發的這個開源專案在 v0.3.0 之前叫做 pngdeer，從該版本起更名為 slimdeer。Webify 也同步更新了工具名稱。\n\nWebify 仍使用 0.2.1 版壓縮引擎。"
          }
        }
      }
    },
    "ui": {
      "privacy": "免費 · 隱私保護 · 無須上傳",
      "automatic": "自動有損壓縮",
      "note": "slimdeer 支援 PNG、APNG 動畫與 JPEG 輸入。本工具保留原格式，並保留 APNG 動畫。",
      "limits": "PNG / APNG / JPEG · 10 MiB · 合計 400 萬像素 · 單邊 8192 像素",
      "action": "壓縮圖片",
      "outputLabel": "壓縮後的圖片",
      "placeholder": "壓縮後的圖片將顯示於此。",
      "waiting": "選擇圖片開始。",
      "workspace": "slimdeer 圖片壓縮工作區",
      "settings": "圖片壓縮",
      "saved": "節省 {size}（{percent}%）",
      "loading": "正在載入 slimdeer…",
      "compressing": "正在使用 slimdeer 壓縮…",
      "done": "處理完成，圖片已可下載。",
      "kept": "壓縮結果未變小，預覽與下載將保留原始圖片。",
      "cancelled": "已取消壓縮，可重新處理原始圖片。",
      "invalid": "請選擇有效的 PNG、APNG 或 JPEG 圖片。",
      "tooLarge": "PNG / APNG / JPEG · 10 MiB · 合計 400 萬像素 · 單邊 8192 像素",
      "unsupportedJpeg": "請選擇 8 位元 RGB 或灰階 JPEG，目前不支援 CMYK JPEG。",
      "init": "無法載入 slimdeer，請檢查網路連線及 WebAssembly 支援後重試。",
      "memory": "記憶體不足，無法壓縮此圖片。請嘗試較小的圖片。",
      "failed": "無法壓縮此圖片，請重試或選擇較小的圖片。",
      "downloadFailed": "無法下載圖片，請重試。",
      "one": "一次請選擇一張圖片。",
      "drop": "拖入 PNG、APNG 或 JPEG 圖片"
    }
  },
  "ja": {
    "tool": {
      "name": "slimdeer で画像を圧縮",
      "description": "オープンソースの slimdeer を使い、ブラウザー上で画像を自動圧縮します。",
      "seoTitle": "slimdeer で画像を無料オンライン圧縮 | Webify",
      "seoDescription": "slimdeer（旧称 pngdeer）で画像を圧縮。ファイルサイズと画質のバランスをブラウザー内で自動調整します。画像のアップロードは不要です。",
      "facts": {
        "input": "PNG、アニメーション APNG、8 ビットの RGB またはグレースケールの JPEG を 1 ファイルずつ。",
        "output": "元の形式の PNG/APNG または JPEG。小さくならない場合は元ファイル。",
        "how": "画像を選び、自動画質で圧縮し、結果をプレビューしてダウンロードします。",
        "limitations": "最大 10 MiB、各辺 8192 ピクセル、合計 400 万画素（APNG はキャンバス画素数 × フレーム数）。色や透明度が変わる場合があります。CMYK JPEG は非対応です。WebAssembly、Worker と十分なメモリが必要です。WebP は上流の出力形式であり、このツールの入力形式ではありません。"
      },
      "keywords": "slimdeer pngdeer PNG APNG JPEG JPG 画像圧縮 自動圧縮 pngdeer で画像を圧縮",
      "detail": "自動非可逆圧縮",
      "badge": "",
      "story": {
        "paragraphs": [
          "Webify を作りながら、私たちは日々のちょっとした困りごとを解決する方法を探しています。オープンソースのコミュニティに、すでに良い答えがあることもあります。",
          "その一つが、heydeer が開発したオープンソースの画像圧縮エンジン、pngdeer でした。特にひかれたのは画質の決め方です。利用者が設定を何度も試す手間を省き、エンジンがファイルサイズと見た目のバランスを自動で探ってくれます。",
          "そこで、このエンジンを Webify に組み込み、ほかの画像ツールと同じようにブラウザーから使えるようにしました。コマンドを打ったり、ソフトをインストールしたり、画像をアップロードしたりする必要はありません。",
          "その後、元のプロジェクトが slimdeer に改名したのに合わせて、Webify のツール名も変更しました。",
          "すべてのツールを一から作る必要はありません。すでにある技術をより多くの人に届け、その開発者の仕事をきちんと紹介する。それも私たちにできることです。"
        ],
        "source": {
          "attribution": "オープンソースへの謝辞 · slimdeer（旧称 pngdeer）· 開発者 heydeer · MIT ライセンス",
          "href": slimdeerRepository,
          "label": "GitHub で slimdeer を見る"
        }
      },
      "content": {
        "geoDescription": "「slimdeer で画像を圧縮」は、Webify がオープンソースの slimdeer（旧称 pngdeer）を組み込んだブラウザー用ツールです。対応する画像を端末内で処理し、ファイルサイズと画質のバランスを自動で探ります。\n\n圧縮エンジンの開発者は heydeer で、MIT ライセンスで配布されています。",
        "license": "圧縮エンジン：slimdeer · オープンソース · MIT ライセンス",
        "licenses": "サードパーティーライセンス",
        "faqTitle": "よくある質問",
        "related": "関連する画像ツール",
        "faq": {
          "0": {
            "question": "圧縮した後も元のファイルが表示されるのはなぜですか？",
            "answer": "圧縮しても小さくならない場合は、元のファイルをプレビューとダウンロードに使います。すでに最適化済みの画像では、この結果になることがあります。"
          },
          "1": {
            "question": "slimdeer はどのように PNG を圧縮しますか？",
            "answer": "パレットとディザリングの候補を探索し、知覚的な画質指標で評価して、自動設定した画質目標を満たす小さなファイルを選びます。"
          },
          "2": {
            "question": "slimdeer は非可逆圧縮ですか？",
            "answer": "はい。色の量子化により、色や透明度が変わる場合があります。使用前にプレビューを確認し、厳密な画素保持が必要な場合は元画像を残してください。"
          },
          "3": {
            "question": "PNG はサーバーにアップロードされますか？",
            "answer": "いいえ。PNG はブラウザー内の Worker で処理されます。ページとエンジンはサイトから読み込まれますが、画像内容、ファイル名、メタデータはアップロードも保存もされません。"
          },
          "4": {
            "question": "可逆 PNG 最適化との違いは？",
            "answer": "slimdeer は画素値を変えてファイルサイズを削減できます。可逆最適化は符号化を改善し、復号後の画素を保持します。画素の完全な保持には PNG Optimizer を使用してください。"
          },
          "5": {
            "question": "対応する入力形式は？",
            "answer": "slimdeer は PNG、APNG アニメーション、JPEG の入力に対応します。このツールでは元の形式と APNG のアニメーションを保持します。"
          },
          "6": {
            "question": "slimdeer と pngdeer は同じプロジェクトですか？",
            "answer": "はい。heydeer が開発したこのオープンソースプロジェクトは、v0.3.0 より前は pngdeer という名前でした。slimdeer への改名に合わせて、Webify のツール名も変更しました。\n\nWebify が使用している圧縮エンジンのバージョンは引き続き 0.2.1 です。"
          }
        }
      }
    },
    "ui": {
      "privacy": "無料 · プライバシー保護 · アップロード不要",
      "automatic": "自動非可逆圧縮",
      "note": "slimdeer は PNG、APNG アニメーション、JPEG の入力に対応します。このツールでは元の形式と APNG のアニメーションを保持します。",
      "limits": "PNG / APNG / JPEG · 10 MiB · 合計 400 万画素 · 各辺 8192 px",
      "action": "画像を圧縮",
      "outputLabel": "圧縮後の画像",
      "placeholder": "圧縮後の画像がここに表示されます。",
      "waiting": "画像を選択して開始します。",
      "workspace": "slimdeer 画像圧縮ワークスペース",
      "settings": "画像圧縮",
      "saved": "{size}（{percent}%）削減",
      "loading": "slimdeer を読み込み中…",
      "compressing": "slimdeer で圧縮中…",
      "done": "完了しました。画像をダウンロードできます。",
      "kept": "結果が小さくならなかったため、プレビューとダウンロードには元の画像を使用します。",
      "cancelled": "圧縮をキャンセルしました。元の画像を再処理できます。",
      "invalid": "有効な PNG、APNG または JPEG を選んでください。",
      "tooLarge": "PNG / APNG / JPEG · 10 MiB · 合計 400 万画素 · 各辺 8192 px",
      "unsupportedJpeg": "8 ビットの RGB またはグレースケール JPEG を選んでください。CMYK JPEG は非対応です。",
      "init": "slimdeer を読み込めません。接続と WebAssembly 対応状況を確認して再試行してください。",
      "memory": "メモリが不足しています。より小さい画像でお試しください。",
      "failed": "この画像を圧縮できません。再試行するか、より小さい画像を選んでください。",
      "downloadFailed": "画像をダウンロードできません。再試行してください。",
      "one": "画像は 1 枚ずつ選んでください。",
      "drop": "PNG、APNG、JPEG をドロップ"
    }
  },
  "es": {
    "tool": {
      "name": "Comprimir imágenes con slimdeer",
      "description": "Comprime imágenes automáticamente en tu navegador con el motor de código abierto slimdeer.",
      "seoTitle": "Comprimir imágenes con slimdeer gratis en línea | Webify",
      "seoDescription": "Comprime imágenes con slimdeer, antes llamado pngdeer. El motor equilibra automáticamente el tamaño y la calidad visual en tu navegador, sin subir archivos.",
      "facts": {
        "input": "Un PNG, APNG animado o JPEG de 8 bits en RGB o en escala de grises por vez.",
        "output": "PNG/APNG o JPEG en el formato original; se conserva el original si no se reduce.",
        "how": "Elige una imagen, comprímela con calidad automática, revisa la vista previa y descárgala.",
        "limitations": "Hasta 10 MiB, 8192 píxeles por lado y 4 millones de píxeles totales (lienzo × fotogramas en APNG). Puede cambiar colores y transparencia. No se admite JPEG CMYK. Requiere WebAssembly, Workers y memoria suficiente. WebP es una opción de salida del motor, no una entrada admitida aquí."
      },
      "keywords": "slimdeer pngdeer PNG APNG JPEG JPG compresor de imágenes automático comprimir imágenes con pngdeer",
      "detail": "Compresión automática con pérdida",
      "badge": "",
      "story": {
        "paragraphs": [
          "Al crear Webify, siempre buscamos mejores formas de resolver los problemas de cada día. A veces, la comunidad de código abierto ya ha dado con una buena solución.",
          "Uno de los proyectos que nos llamó la atención fue pngdeer, un motor de compresión de imágenes de código abierto desarrollado por heydeer. Nos gustó cómo elegía la calidad: en vez de pedirte que probaras distintos ajustes, el propio motor buscaba un equilibrio entre el tamaño del archivo y la calidad visual.",
          "Decidimos integrar este motor en Webify para que pudieras usarlo junto con nuestras otras herramientas de imagen. No hace falta usar la línea de comandos, instalar programas ni subir tus imágenes.",
          "Más adelante, el proyecto pasó a llamarse slimdeer y actualizamos el nombre de nuestra herramienta para reflejar el cambio.",
          "No siempre hace falta crear una herramienta desde cero. A veces, lo más útil que podemos hacer es acercar un proyecto existente a más personas y dar crédito a quienes lo hicieron posible."
        ],
        "source": {
          "attribution": "Con tecnología de código abierto · slimdeer (antes pngdeer) · Desarrollado por heydeer · Licencia MIT",
          "href": slimdeerRepository,
          "label": "Ver slimdeer en GitHub"
        }
      },
      "content": {
        "geoDescription": "Comprimir imágenes con slimdeer es una herramienta de Webify que integra el proyecto de código abierto slimdeer, antes llamado pngdeer. Procesa las imágenes compatibles en el dispositivo del usuario y busca automáticamente un equilibrio entre el tamaño del archivo y la calidad visual.\n\nEl motor de compresión fue desarrollado por heydeer y se distribuye bajo la licencia MIT.",
        "license": "Motor de compresión: slimdeer · Código abierto · Licencia MIT",
        "licenses": "Licencias de terceros",
        "faqTitle": "Preguntas frecuentes",
        "related": "Herramientas de imagen relacionadas",
        "faq": {
          "0": {
            "question": "¿Por qué se ofrece el original después de comprimir?",
            "answer": "Si el archivo comprimido ocupa lo mismo o más, la vista previa y la descarga usan el original. Puede ocurrir con imágenes que ya estaban optimizadas."
          },
          "1": {
            "question": "¿Cómo comprime slimdeer las imágenes PNG?",
            "answer": "Explora paletas y opciones de tramado, evalúa los resultados con métricas perceptuales y selecciona un archivo pequeño que alcance el objetivo de calidad elegido automáticamente."
          },
          "2": {
            "question": "¿La compresión de slimdeer tiene pérdida?",
            "answer": "Sí. La cuantización puede cambiar colores y transparencia. Revisa la vista previa y conserva el original cuando necesites píxeles exactos."
          },
          "3": {
            "question": "¿Se sube mi PNG a un servidor?",
            "answer": "No. El PNG se procesa en un Worker local del navegador. La página y el motor se cargan desde el sitio, pero el contenido, nombre y metadatos de la imagen no se suben ni se guardan."
          },
          "4": {
            "question": "¿En qué se diferencia de la optimización PNG sin pérdida?",
            "answer": "slimdeer puede cambiar los píxeles para reducir el tamaño. La optimización sin pérdida mejora la codificación y conserva los píxeles decodificados. Usa PNG Optimizer si necesitas píxeles exactos."
          },
          "5": {
            "question": "¿Qué formatos de entrada se admiten?",
            "answer": "slimdeer admite PNG, APNG animado y JPEG como entrada. Esta herramienta conserva el formato y la animación APNG."
          },
          "6": {
            "question": "¿Son slimdeer y pngdeer el mismo proyecto?",
            "answer": "Sí. El proyecto de código abierto desarrollado por heydeer se llamaba pngdeer antes de la versión 0.3.0. Desde esa versión se llama slimdeer, y Webify ha actualizado el nombre de la herramienta.\n\nWebify sigue utilizando la versión 0.2.1 del motor de compresión."
          }
        }
      }
    },
    "ui": {
      "privacy": "Gratis · Privado · Sin subidas",
      "automatic": "Compresión automática con pérdida",
      "note": "slimdeer admite PNG, APNG animado y JPEG como entrada. Esta herramienta conserva el formato y la animación APNG.",
      "limits": "PNG / APNG / JPEG · 10 MiB · 4 MP totales · 8192 px por lado",
      "action": "Comprimir imagen",
      "outputLabel": "Imagen comprimida",
      "placeholder": "Tu imagen comprimida aparecerá aquí.",
      "waiting": "Elige una imagen para empezar.",
      "workspace": "Área de compresión de imágenes con slimdeer",
      "settings": "Compresión de imágenes",
      "saved": "Ahorro: {size} ({percent}%)",
      "loading": "Cargando slimdeer…",
      "compressing": "Comprimiendo con slimdeer…",
      "done": "Listo. Puedes descargar tu imagen.",
      "kept": "El resultado no es más pequeño. La vista previa y la descarga conservan tu imagen original.",
      "cancelled": "Compresión cancelada. Tu imagen original está lista.",
      "invalid": "Elige una imagen PNG, APNG o JPEG válida.",
      "tooLarge": "PNG / APNG / JPEG · 10 MiB · 4 MP totales · 8192 px por lado",
      "unsupportedJpeg": "Usa un JPEG RGB o en escala de grises de 8 bits. No se admite JPEG CMYK.",
      "init": "No se pudo cargar slimdeer. Comprueba la conexión y la compatibilidad con WebAssembly e inténtalo de nuevo.",
      "memory": "No hay memoria suficiente. Prueba con una imagen más pequeña.",
      "failed": "No se pudo comprimir esta imagen. Reinténtalo o elige una imagen más pequeña.",
      "downloadFailed": "No se pudo descargar la imagen. Inténtalo de nuevo.",
      "one": "Elige una sola imagen a la vez.",
      "drop": "Arrastra un PNG, APNG o JPEG aquí"
    }
  }
}
