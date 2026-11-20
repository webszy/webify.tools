import type { Locale } from '../config/locales'

interface SpriteCopy {
  tool: {
    name: string
    description: string
    keywords: string
    detail: string
    badge: string
    seoTitle: string
    seoDescription: string
    facts: { input: string, output: string, how: string, limitations: string }
  }
  ui: {
    heading: string
    drop: string
    inputHint: string
    local: string
    workspace: string
    remove: string
    original: string
    normal: string
    lighting: string
    zoom: string
    fit: string
    settings: string
    strength: string
    detail: string
    smoothing: string
    volume: string
    format: string
    sheet: string
    frameWidth: string
    frameHeight: string
    reset: string
    downloadNormal: string
    downloadAtlas: string
    downloadColor: string
    downloadFrames: string
    intensity: string
    resetLight: string
    lightMove: string
    awaitingMap: string
    generating: string
    generated: string
    previous: string
    staticPng: string
    invalidPng: string
    animated: string
    fileTooLarge: string
    pixelLimit: string
    oneFile: string
    frameGrid: string
    wasmUnavailable: string
    generationFailed: string
    downloadFailed: string
    webglUnavailable: string
    lightingFailed: string
    aboutTitle: string
    about: string
    howTitle: string
    steps: string[]
    enginesTitle: string
    engines: string
    credit: string
    faqTitle: string
    faq: { question: string, answer: string }[]
    related: string
  }
}

export const spriteNormalMapCopy: Record<Locale, SpriteCopy> = {
  en: {
    tool: {
      name: 'Sprite Normal Map Generator',
      description: 'Turn a PNG sprite or sprite sheet into a normal map. Tune the surface relief, move a light across the sprite, and export at the original pixel size.',
      keywords: 'sprite normal map generator pixel art normal texture 2D sprite sheet Unity Godot OpenGL DirectX',
      detail: 'PNG sprites and sprite sheets',
      badge: '',
      seoTitle: 'Sprite Normal Map Generator — Free Online Tool | Webify',
      seoDescription: 'Generate normal maps for pixel art sprites and sprite sheets directly in your browser. Adjust surface details, preview dynamic lighting, and export PNG normal maps.',
      facts: {
        input: 'One static PNG sprite or a uniformly spaced PNG sprite sheet, including transparent images.',
        output: 'A transparent OpenGL or DirectX normal map PNG at the original size. Sprite sheets can also export a color atlas PNG and frame metadata JSON.',
        how: 'Choose a PNG. For a sheet, enter a frame width and height that divide the image exactly. Adjust the relief, move the preview light, choose a normal format, and download.',
        limitations: '64 MiB per file and 4,194,304 pixels including processing padding. The lighting preview needs WebGL2. GIF, animated PNG, JPEG and WebP are unsupported.',
      },
    },
    ui: {
      heading: 'Generate Normal Maps for 2D Sprites',
      drop: 'Drop a PNG sprite or sprite sheet',
      inputHint: 'Static PNG · Up to 64 MiB',
      local: 'Processed locally · No uploads',
      workspace: 'Sprite preview workspace',
      remove: 'Remove image',
      original: 'Original sprite',
      normal: 'Generated normal map',
      lighting: 'Lighting preview',
      zoom: 'Preview scale',
      fit: 'Fit to view',
      settings: 'Normal map settings',
      strength: 'Normal strength',
      detail: 'Detail strength',
      smoothing: 'Detail smoothing',
      volume: 'Shape strength',
      format: 'Normal format',
      sheet: 'Sprite sheet mode',
      frameWidth: 'Frame width (px)',
      frameHeight: 'Frame height (px)',
      reset: 'Reset settings',
      downloadNormal: 'Download normal map',
      downloadAtlas: 'Download normal atlas',
      downloadColor: 'Download color atlas',
      downloadFrames: 'Download frame metadata',
      intensity: 'Light intensity',
      resetLight: 'Reset light position',
      lightMove: 'Light position. Drag or use the arrow keys to move the light.',
      awaitingMap: 'Waiting for a normal map.',
      generating: 'Generating the normal map…',
      generated: 'Normal map ready.',
      previous: 'Showing the last successfully generated map.',
      staticPng: 'Choose a static PNG sprite or sprite sheet.',
      invalidPng: 'This PNG could not be decoded. Try saving it again as a static PNG.',
      animated: 'Animated PNGs are unsupported. Choose a static sprite or sprite sheet.',
      fileTooLarge: 'Choose a PNG no larger than 64 MiB.',
      pixelLimit: 'The image and processing padding exceed 4,194,304 pixels. Try a smaller PNG or reduce detail smoothing if you increased it.',
      oneFile: 'Choose one PNG at a time.',
      frameGrid: 'Enter positive whole numbers that divide the image width and height exactly.',
      wasmUnavailable: 'Could not load the local normal map engine. Check your browser and connection, then try again.',
      generationFailed: 'Could not generate the normal map. Try again or choose a smaller PNG.',
      downloadFailed: 'Could not start the download. Try again.',
      webglUnavailable: 'This browser could not start WebGL2. You can still preview and download the normal map.',
      lightingFailed: 'The lighting preview could not render this image. You can still preview and download the normal map.',
      aboutTitle: 'What is a sprite normal map?',
      about: 'A normal map stores the direction each pixel faces in its RGB channels. A game can read those directions to shade a flat sprite as lights move around it. The generator estimates relief from the sprite’s silhouette and shading, so painted highlights can affect the result.',
      howTitle: 'How to generate a normal map',
      steps: [
        'Upload one static PNG sprite or sprite sheet.',
        'Adjust strength, detail, smoothing and shape. For a uniform sheet, enter the width and height of a single frame.',
        'Drag the light across the lighting preview and adjust its intensity.',
        'Select the OpenGL or DirectX convention your game uses.',
        'Download the normal map PNG. In sheet mode you can also save the color atlas and frame metadata.',
      ],
      enginesTitle: 'Normal maps for Unity and Godot',
      engines: 'Import the normal PNG as a normal map or non-sRGB data texture in a workflow that supports sprite lighting. Match the engine or shader’s normal Y-axis convention: OpenGL and DirectX use opposite green-channel directions. The generated directions estimate relief from the sprite and do not reconstruct 3D geometry.',
      credit: 'Normal map algorithm by Sprite Fusion',
      faqTitle: 'Frequently asked questions',
      faq: [
        { question: 'What is a sprite normal map?', answer: 'It is a data texture with a direction for each pixel. A lighting shader uses those directions to shade a 2D sprite.' },
        { question: 'How do I generate a normal map from pixel art?', answer: 'Upload a static PNG at its native resolution, adjust the relief, and download the PNG. Both the source dimensions and alpha channel are retained.' },
        { question: 'Can I generate normal maps for sprite sheets?', answer: 'Yes. Enable sheet mode and enter a frame size that divides the image evenly. The cells are processed independently and exported in the original grid.' },
        { question: 'How do OpenGL and DirectX normal maps differ?', answer: 'They use opposite Y directions in the green channel. The lighting preview accounts for the selected convention so that the light moves in the same direction in either mode.' },
        { question: 'Can I use these normal maps in Unity or Godot?', answer: 'Yes, in a sprite lighting workflow that accepts normal maps. Import the PNG as non-sRGB normal data and match the Y convention expected by your shader.' },
        { question: 'Are my sprites uploaded to a server?', answer: 'No. All images are processed directly in your browser. The site serves the WebAssembly engine, and your file stays on your device.' },
      ],
      related: 'Related image tools',
    },
  },
  'zh-cn': {
    tool: {
      name: '精灵图法线贴图生成器',
      description: '将 PNG 精灵图或精灵图表转换为法线贴图。调整表面起伏，拖动光源预览，并按原始像素尺寸导出。',
      keywords: '精灵图 法线贴图 生成器 像素画 法线纹理 图集 Unity Godot OpenGL DirectX',
      detail: '支持 PNG 精灵图和精灵图表',
      badge: '',
      seoTitle: '精灵图法线贴图生成器：在线生成 PNG 法线 | Webify',
      seoDescription: '在浏览器中为像素画和 PNG 精灵图表生成法线贴图。可调节表面细节、预览动态光照并导出原尺寸 PNG。',
      facts: {
        input: '单张静态 PNG 精灵图或规则网格 PNG 精灵图表，支持透明背景。',
        output: '保持原始尺寸和透明度的 OpenGL 或 DirectX 法线 PNG。图表模式还可导出彩色图集 PNG 和帧元数据 JSON。',
        how: '选择 PNG。处理图表时，输入能分别整除图片宽高的帧宽和帧高。调整表面起伏，移动预览光源，选择法线格式后下载。',
        limitations: '单个文件最大 64 MiB，处理像素上限为 4,194,304（含填充边缘）。动态光照需要 WebGL2。不支持 GIF、动态 PNG、JPEG 或 WebP。',
      },
    },
    ui: {
      heading: '为 2D 精灵图生成法线贴图',
      drop: '拖入 PNG 精灵图或精灵图表',
      inputHint: '静态 PNG · 最大 64 MiB',
      local: '浏览器本地处理 · 无需上传',
      workspace: '精灵图预览区',
      remove: '移除图片',
      original: '原始精灵图',
      normal: '生成的法线贴图',
      lighting: '光照预览',
      zoom: '预览缩放',
      fit: '适应预览区域',
      settings: '法线贴图设置',
      strength: '法线强度',
      detail: '细节强度',
      smoothing: '细节平滑',
      volume: '轮廓立体感',
      format: '法线格式',
      sheet: '精灵图表模式',
      frameWidth: '帧宽度（像素）',
      frameHeight: '帧高度（像素）',
      reset: '恢复默认设置',
      downloadNormal: '下载法线贴图',
      downloadAtlas: '下载法线图集',
      downloadColor: '下载彩色图集',
      downloadFrames: '下载帧元数据',
      intensity: '光照强度',
      resetLight: '重置光源位置',
      lightMove: '光源位置。拖动或使用方向键移动光源。',
      awaitingMap: '等待生成法线贴图。',
      generating: '正在生成法线贴图…',
      generated: '法线贴图已生成。',
      previous: '当前显示上一次成功生成的贴图。',
      staticPng: '请选择静态 PNG 精灵图或精灵图表。',
      invalidPng: '无法解码此 PNG。请尝试将它重新保存为静态 PNG。',
      animated: '不支持动态 PNG。请选择静态精灵图或精灵图表。',
      fileTooLarge: '请选择不超过 64 MiB 的 PNG。',
      pixelLimit: '图片和处理填充合计超过 4,194,304 像素。请选择更小的 PNG，或调低细节平滑。',
      oneFile: '每次请选择一张 PNG。',
      frameGrid: '请输入正整数，帧宽和帧高必须分别整除图片的宽和高。',
      wasmUnavailable: '无法加载本地法线引擎。请检查浏览器和网络连接，然后重试。',
      generationFailed: '无法生成法线贴图。请重试或选择较小的 PNG。',
      downloadFailed: '无法开始下载，请重试。',
      webglUnavailable: '浏览器无法启动 WebGL2。你仍可查看和下载法线贴图。',
      lightingFailed: '无法渲染此图片的光照效果。你仍可查看和下载法线贴图。',
      aboutTitle: '什么是精灵图法线贴图？',
      about: '法线贴图用 RGB 通道记录每个像素朝向。光源移动时，游戏可以据此计算平面精灵图的明暗。生成器根据轮廓和明暗估算表面起伏，原图中绘制的高光也会影响结果。',
      howTitle: '如何生成法线贴图',
      steps: [
        '选择一张静态 PNG 精灵图或精灵图表。',
        '调整法线强度、细节强度、平滑和轮廓立体感。使用规则图表时，输入单帧的宽度和高度。',
        '拖动预览中的光源，并调节光照强度。',
        '选择游戏所用的 OpenGL 或 DirectX 法线格式。',
        '下载法线 PNG。图表模式下还可以下载彩色图集和帧元数据。',
      ],
      enginesTitle: '在 Unity 和 Godot 中使用法线贴图',
      engines: '在支持精灵图光照的工作流中，将 PNG 按法线或非 sRGB 数据纹理导入。OpenGL 和 DirectX 的法线 Y 轴约定相反，请匹配引擎或着色器预期的绿色通道方向。贴图根据原图估算起伏，并不会重建 3D 几何。',
      credit: '法线生成算法来自 Sprite Fusion',
      faqTitle: '常见问题',
      faq: [
        { question: '什么是精灵图法线贴图？', answer: '它是记录每个像素朝向的数据纹理。光照着色器可以据此计算 2D 精灵图的明暗。' },
        { question: '如何从像素画生成法线贴图？', answer: '选择原始分辨率的静态 PNG，调整起伏后下载。导出会保留原图尺寸和透明度。' },
        { question: '可以为精灵图表生成法线贴图吗？', answer: '可以。开启图表模式并输入能整除图片的单帧宽高。每帧独立处理，导出保持原始网格排列。' },
        { question: 'OpenGL 和 DirectX 法线贴图有什么区别？', answer: '两种格式在绿色通道中记录的 Y 方向相反。光照预览会按结果对应的格式处理，保证移动光源时方向一致。' },
        { question: '可以在 Unity 或 Godot 中使用这些法线贴图吗？', answer: '可以在支持法线贴图的精灵光照流程中使用。请按非 sRGB 法线数据导入，并匹配着色器的 Y 轴约定。' },
        { question: '我的精灵图会上传到服务器吗？', answer: '不会。图片直接在浏览器内处理。网站提供 WebAssembly 引擎，文件始终留在你的设备上。' },
      ],
      related: '相关图片工具',
    },
  },
  'zh-tw': {
    tool: {
      name: '精靈圖法線貼圖產生器',
      description: '將 PNG 精靈圖或精靈圖表轉為法線貼圖。調整表面起伏、拖曳光源預覽，並以原始像素尺寸匯出。',
      keywords: '精靈圖 法線貼圖 產生器 像素藝術 法線紋理 圖集 Unity Godot OpenGL DirectX',
      detail: '支援 PNG 精靈圖和精靈圖表',
      badge: '',
      seoTitle: '精靈圖法線貼圖產生器：線上產生 PNG 法線 | Webify',
      seoDescription: '在瀏覽器中為像素圖和 PNG 精靈圖表產生法線貼圖。可調整表面細節、預覽動態光照，並匯出原始大小的 PNG。',
      facts: {
        input: '單張靜態 PNG 精靈圖或規則格線的 PNG 精靈圖表，支援透明背景。',
        output: '保留原始尺寸和透明度的 OpenGL 或 DirectX 法線 PNG。圖表模式也能匯出彩色圖集 PNG 與影格中繼資料 JSON。',
        how: '選擇 PNG。使用圖表時，填入能分別整除圖片寬高的影格尺寸。調整表面起伏、移動預覽光源、選擇法線格式後下載。',
        limitations: '單檔上限 64 MiB，處理上限 4,194,304 像素（含邊緣填補）。動態光照需要 WebGL2。不支援 GIF、動畫 PNG、JPEG 或 WebP。',
      },
    },
    ui: {
      heading: '為 2D 精靈圖產生法線貼圖',
      drop: '拖入 PNG 精靈圖或精靈圖表',
      inputHint: '靜態 PNG · 上限 64 MiB',
      local: '在瀏覽器本機處理 · 無須上傳',
      workspace: '精靈圖預覽區',
      remove: '移除圖片',
      original: '原始精靈圖',
      normal: '產生的法線貼圖',
      lighting: '光照預覽',
      zoom: '預覽縮放',
      fit: '符合預覽區域大小',
      settings: '法線貼圖設定',
      strength: '法線強度',
      detail: '細節強度',
      smoothing: '細節平滑',
      volume: '輪廓立體感',
      format: '法線格式',
      sheet: '精靈圖表模式',
      frameWidth: '影格寬度（像素）',
      frameHeight: '影格高度（像素）',
      reset: '還原預設設定',
      downloadNormal: '下載法線貼圖',
      downloadAtlas: '下載法線圖集',
      downloadColor: '下載彩色圖集',
      downloadFrames: '下載影格中繼資料',
      intensity: '光照強度',
      resetLight: '重設光源位置',
      lightMove: '光源位置。拖曳或使用方向鍵移動光源。',
      awaitingMap: '等待產生法線貼圖。',
      generating: '正在產生法線貼圖…',
      generated: '法線貼圖已產生。',
      previous: '目前顯示上一次成功產生的貼圖。',
      staticPng: '請選擇靜態 PNG 精靈圖或精靈圖表。',
      invalidPng: '無法解碼這張 PNG。請試著重新儲存為靜態 PNG。',
      animated: '不支援動畫 PNG。請選擇靜態精靈圖或精靈圖表。',
      fileTooLarge: '請選擇不超過 64 MiB 的 PNG。',
      pixelLimit: '圖片加上處理所需的邊緣填補超過 4,194,304 像素。請選擇較小的 PNG，或調低細節平滑。',
      oneFile: '每次請選擇一張 PNG。',
      frameGrid: '請輸入正整數，影格寬高必須分別整除圖片的寬和高。',
      wasmUnavailable: '無法載入本機法線引擎。請檢查瀏覽器和網路連線後再試一次。',
      generationFailed: '無法產生法線貼圖。請再試一次，或選擇較小的 PNG。',
      downloadFailed: '無法開始下載。請再試一次。',
      webglUnavailable: '瀏覽器無法啟動 WebGL2。你仍可預覽和下載法線貼圖。',
      lightingFailed: '無法算繪這張圖片的光照效果。你仍可預覽和下載法線貼圖。',
      aboutTitle: '什麼是精靈圖法線貼圖？',
      about: '法線貼圖用 RGB 色版記錄每個像素的朝向。遊戲可依照這些方向計算移動光源下的明暗。產生器透過輪廓與明暗估算表面起伏，原圖畫上的高光也會影響結果。',
      howTitle: '如何產生法線貼圖',
      steps: [
        '選擇一張靜態 PNG 精靈圖或精靈圖表。',
        '調整強度、細節、平滑和輪廓立體感。使用規則圖表時，填入單一影格的寬度和高度。',
        '拖曳預覽中的光源，並調整光照強度。',
        '選擇遊戲使用的 OpenGL 或 DirectX 法線格式。',
        '下載法線 PNG。圖表模式也能下載彩色圖集和影格中繼資料。',
      ],
      enginesTitle: '在 Unity 和 Godot 中使用法線貼圖',
      engines: '在支援精靈圖光照的工作流程中，將 PNG 以法線或非 sRGB 資料紋理匯入。OpenGL 和 DirectX 的法線 Y 軸約定相反，請配合引擎或著色器所需的綠色色版方向。貼圖根據原圖估算起伏，並未重建 3D 幾何。',
      credit: '法線產生演算法來自 Sprite Fusion',
      faqTitle: '常見問題',
      faq: [
        { question: '什麼是精靈圖法線貼圖？', answer: '這是記錄每個像素朝向的資料紋理。光照著色器可以依此計算 2D 精靈圖的明暗。' },
        { question: '如何從像素圖產生法線貼圖？', answer: '選擇原始解析度的靜態 PNG，調整起伏後下載。匯出會保留原始尺寸和透明度。' },
        { question: '可以為精靈圖表產生法線貼圖嗎？', answer: '可以。開啟圖表模式，輸入能整除圖片的影格尺寸。每格會獨立處理並依原有格線匯出。' },
        { question: 'OpenGL 和 DirectX 法線貼圖有什麼差別？', answer: '兩種格式的綠色色版表示相反的 Y 方向。光照預覽會依照格式解讀，讓兩種模式下的光源方向一致。' },
        { question: '可以在 Unity 或 Godot 使用這些法線貼圖嗎？', answer: '可以在接受法線貼圖的精靈光照工作流程中使用。請匯入為非 sRGB 法線資料，並配合著色器的 Y 軸約定。' },
        { question: '我的精靈圖會上傳到伺服器嗎？', answer: '不會。圖片直接在瀏覽器內處理。網站提供 WebAssembly 引擎，檔案留在你的裝置上。' },
      ],
      related: '相關圖片工具',
    },
  },
  ja: {
    tool: {
      name: 'スプライト法線マップ生成',
      description: 'PNG スプライトやスプライトシートから法線マップを生成します。凹凸を調整し、光源を動かして確認し、元の解像度で書き出せます。',
      keywords: 'スプライト 法線マップ ノーマルマップ ドット絵 生成 Unity Godot OpenGL DirectX',
      detail: 'PNG スプライトとスプライトシート',
      badge: '',
      seoTitle: 'スプライト法線マップ生成｜PNG・ドット絵対応 | Webify',
      seoDescription: 'ドット絵や PNG スプライトシートの法線マップをブラウザーで生成。凹凸を調整し、動く光源で確認して PNG を書き出せます。',
      facts: {
        input: '静止 PNG スプライトまたは等間隔の PNG スプライトシートを 1 枚。透過画像に対応します。',
        output: '元のサイズと透過を保った OpenGL または DirectX の法線 PNG。シートではカラーアトラス PNG とフレーム情報 JSON も書き出せます。',
        how: 'PNG を選びます。シートの場合は画像の幅と高さをそれぞれ割り切れるフレームサイズを入力します。凹凸を調整して光源を動かし、法線形式を選んでダウンロードします。',
        limitations: '1 ファイルあたり 64 MiB、処理用の余白を含めて 4,194,304 ピクセルまで。光のプレビューには WebGL2 が必要です。GIF、アニメーション PNG、JPEG、WebP は非対応です。',
      },
    },
    ui: {
      heading: '2D スプライトの法線マップを作成',
      drop: 'PNG スプライトまたはスプライトシートをドロップ',
      inputHint: '静止 PNG · 最大 64 MiB',
      local: 'ブラウザー内で処理 · アップロード不要',
      workspace: 'スプライトのプレビュー',
      remove: '画像を削除',
      original: '元のスプライト',
      normal: '生成した法線マップ',
      lighting: 'ライティングプレビュー',
      zoom: '表示倍率',
      fit: '表示領域に合わせる',
      settings: '法線マップの設定',
      strength: '法線の強さ',
      detail: '細部の強さ',
      smoothing: '細部の平滑化',
      volume: '輪郭の立体感',
      format: '法線形式',
      sheet: 'スプライトシートモード',
      frameWidth: 'フレーム幅 (px)',
      frameHeight: 'フレーム高さ (px)',
      reset: '設定を初期化',
      downloadNormal: '法線マップをダウンロード',
      downloadAtlas: '法線アトラスをダウンロード',
      downloadColor: 'カラーアトラスをダウンロード',
      downloadFrames: 'フレーム情報をダウンロード',
      intensity: '光の強さ',
      resetLight: '光源の位置を戻す',
      lightMove: '光源の位置。ドラッグまたは矢印キーで光源を動かせます。',
      awaitingMap: '法線マップの生成を待っています。',
      generating: '法線マップを生成中…',
      generated: '法線マップができました。',
      previous: '最後に生成できたマップを表示しています。',
      staticPng: '静止 PNG のスプライトまたはスプライトシートを選んでください。',
      invalidPng: 'この PNG を読み込めません。静止 PNG として保存し直してください。',
      animated: 'アニメーション PNG には対応していません。静止画像またはスプライトシートを選んでください。',
      fileTooLarge: '64 MiB 以下の PNG を選んでください。',
      pixelLimit: '画像と処理用の余白が 4,194,304 ピクセルを超えています。小さい PNG を使うか、細部の平滑化を弱めてください。',
      oneFile: 'PNG は 1 枚ずつ選んでください。',
      frameGrid: '画像の幅と高さがそれぞれ割り切れるよう、フレームの寸法を正の整数で入力してください。',
      wasmUnavailable: '法線マップの生成エンジンを読み込めません。ブラウザーと通信環境を確認して再試行してください。',
      generationFailed: '法線マップを生成できません。再試行するか、小さい PNG を選んでください。',
      downloadFailed: 'ダウンロードを開始できません。もう一度お試しください。',
      webglUnavailable: 'WebGL2 を起動できません。法線マップの表示とダウンロードは引き続き使えます。',
      lightingFailed: 'この画像のライティングを表示できません。法線マップの表示とダウンロードは引き続き使えます。',
      aboutTitle: 'スプライトの法線マップとは？',
      about: '法線マップは各ピクセルが向く方向を RGB チャンネルに記録します。ゲームはその情報を使い、光源の位置に応じて平面のスプライトに陰影を付けられます。輪郭と明暗から凹凸を推定するため、描かれたハイライトも結果に影響します。',
      howTitle: '法線マップの作り方',
      steps: [
        '静止 PNG のスプライトまたはスプライトシートを 1 枚選びます。',
        '法線の強さ、細部、平滑化、輪郭の立体感を調整します。等間隔のシートでは、1 フレームの幅と高さを入力します。',
        'プレビュー上の光源をドラッグし、光の強さを調整します。',
        'ゲームで使う OpenGL または DirectX の法線形式を選びます。',
        '法線 PNG をダウンロードします。シートモードではカラーアトラスとフレーム情報も保存できます。',
      ],
      enginesTitle: 'Unity と Godot での法線マップの使い方',
      engines: 'スプライトのライティングに対応した環境で、PNG を法線マップまたは非 sRGB のデータテクスチャとして取り込みます。OpenGL と DirectX では緑チャンネルの Y 方向が逆なので、エンジンやシェーダーに合わせて選んでください。このマップは画像の凹凸を推定するもので、3D 形状を復元するものではありません。',
      credit: '法線マップ生成アルゴリズムは Sprite Fusion 提供',
      faqTitle: 'よくある質問',
      faq: [
        { question: 'スプライトの法線マップとは何ですか？', answer: '各ピクセルの向きを記録するデータテクスチャです。シェーダーがその情報を使って 2D スプライトに陰影を付けます。' },
        { question: 'ドット絵から法線マップを作るには？', answer: '元の解像度の静止 PNG を選び、凹凸を調整してダウンロードします。画像のサイズと透過情報は保たれます。' },
        { question: 'スプライトシートの法線マップも作れますか？', answer: 'はい。シートモードを有効にし、画像を均等に分割できる寸法を指定します。各セルを個別に処理し、元の並び順で書き出します。' },
        { question: 'OpenGL と DirectX の法線マップの違いは？', answer: '緑チャンネルに記録する Y の向きが逆です。プレビューは形式に合わせて処理するので、どちらでも同じ向きに光が当たります。' },
        { question: 'Unity や Godot でも使えますか？', answer: 'はい。法線マップを扱えるスプライトのライティングで使えます。非 sRGB の法線データとして取り込み、シェーダーの Y 方向に合わせてください。' },
        { question: '画像はサーバーにアップロードされますか？', answer: '画像はブラウザー内で処理されます。サイトが配信するのは WebAssembly エンジンで、画像ファイルは端末に残ります。' },
      ],
      related: '関連する画像ツール',
    },
  },
  es: {
    tool: {
      name: 'Generador de mapas de normales para sprites',
      description: 'Crea un mapa de normales a partir de un sprite o una hoja de sprites PNG. Ajusta el relieve, mueve la luz y exporta el resultado al tamaño original.',
      keywords: 'generador mapas de normales sprites pixel art hoja de sprites Unity Godot OpenGL DirectX',
      detail: 'Sprites y hojas de sprites en PNG',
      badge: '',
      seoTitle: 'Generador de mapas de normales para sprites PNG | Webify',
      seoDescription: 'Genera mapas de normales para pixel art y hojas de sprites en el navegador. Ajusta el relieve, prueba la iluminación dinámica y exporta el mapa como PNG.',
      facts: {
        input: 'Un sprite PNG estático o una hoja PNG con una cuadrícula regular. Se admite la transparencia.',
        output: 'Un mapa de normales PNG en formato OpenGL o DirectX, con el tamaño y la transparencia originales. Para las hojas también se puede exportar un atlas de color PNG y los datos de fotogramas en JSON.',
        how: 'Elige un PNG. Si es una hoja, indica un ancho y un alto de fotograma que dividan exactamente las dimensiones de la imagen. Ajusta el relieve, mueve la luz, elige el formato y descarga el mapa.',
        limitations: 'Hasta 64 MiB por archivo y 4.194.304 píxeles con el relleno de procesamiento incluido. La vista de iluminación requiere WebGL2. No admite GIF, PNG animado, JPEG ni WebP.',
      },
    },
    ui: {
      heading: 'Genera mapas de normales para sprites 2D',
      drop: 'Arrastra un sprite PNG o una hoja de sprites',
      inputHint: 'PNG estático · Hasta 64 MiB',
      local: 'Procesamiento local · Sin subir archivos',
      workspace: 'Área de previsualización de sprites',
      remove: 'Quitar imagen',
      original: 'Sprite original',
      normal: 'Mapa de normales generado',
      lighting: 'Vista de iluminación',
      zoom: 'Escala de la vista',
      fit: 'Ajustar a la vista',
      settings: 'Ajustes del mapa de normales',
      strength: 'Intensidad de las normales',
      detail: 'Intensidad del detalle',
      smoothing: 'Suavizado del detalle',
      volume: 'Relieve de la silueta',
      format: 'Formato de normales',
      sheet: 'Modo hoja de sprites',
      frameWidth: 'Ancho del fotograma (px)',
      frameHeight: 'Alto del fotograma (px)',
      reset: 'Restablecer ajustes',
      downloadNormal: 'Descargar mapa de normales',
      downloadAtlas: 'Descargar atlas de normales',
      downloadColor: 'Descargar atlas de color',
      downloadFrames: 'Descargar datos de fotogramas',
      intensity: 'Intensidad de la luz',
      resetLight: 'Restablecer posición de la luz',
      lightMove: 'Posición de la luz. Arrastra o usa las teclas de flecha para moverla.',
      awaitingMap: 'Esperando el mapa de normales.',
      generating: 'Generando el mapa de normales…',
      generated: 'Mapa de normales listo.',
      previous: 'Se muestra el último mapa generado correctamente.',
      staticPng: 'Elige un sprite PNG estático o una hoja de sprites.',
      invalidPng: 'No se pudo decodificar este PNG. Prueba a guardarlo de nuevo como PNG estático.',
      animated: 'No se admiten PNG animados. Elige un sprite estático o una hoja de sprites.',
      fileTooLarge: 'Elige un PNG de 64 MiB o menos.',
      pixelLimit: 'La imagen y el relleno de procesamiento superan los 4.194.304 píxeles. Prueba con un PNG más pequeño o reduce el suavizado.',
      oneFile: 'Elige un solo PNG cada vez.',
      frameGrid: 'Introduce números enteros positivos que dividan exactamente el ancho y el alto de la imagen.',
      wasmUnavailable: 'No se pudo cargar el motor local de mapas de normales. Comprueba el navegador y la conexión y vuelve a intentarlo.',
      generationFailed: 'No se pudo generar el mapa. Inténtalo de nuevo o elige un PNG más pequeño.',
      downloadFailed: 'No se pudo iniciar la descarga. Inténtalo de nuevo.',
      webglUnavailable: 'No se pudo iniciar WebGL2. Puedes seguir viendo y descargando el mapa de normales.',
      lightingFailed: 'No se pudo mostrar la iluminación de esta imagen. Puedes seguir viendo y descargando el mapa de normales.',
      aboutTitle: '¿Qué es un mapa de normales para sprites?',
      about: 'Un mapa de normales codifica en RGB la orientación de cada píxel. Un juego usa esas direcciones para sombrear un sprite plano cuando se mueve la luz. El generador estima el relieve a partir de la silueta y los tonos de la imagen, por lo que los brillos pintados también influyen.',
      howTitle: 'Cómo generar un mapa de normales',
      steps: [
        'Elige un sprite PNG estático o una hoja de sprites.',
        'Ajusta la intensidad, el detalle, el suavizado y el relieve de la silueta. Para una hoja regular, indica el tamaño de un fotograma.',
        'Arrastra la luz sobre la vista previa y ajusta su intensidad.',
        'Elige la convención OpenGL o DirectX que use tu juego.',
        'Descarga el PNG de normales. En el modo hoja también puedes guardar el atlas de color y los datos de fotogramas.',
      ],
      enginesTitle: 'Mapas de normales para Unity y Godot',
      engines: 'Importa el PNG como mapa de normales o textura de datos sin sRGB en un flujo compatible con iluminación de sprites. OpenGL y DirectX usan sentidos opuestos para Y en el canal verde. Elige el que espere el motor o el sombreador. El mapa estima el relieve de la imagen y no reconstruye la geometría 3D.',
      credit: 'Algoritmo de mapas de normales de Sprite Fusion',
      faqTitle: 'Preguntas frecuentes',
      faq: [
        { question: '¿Qué es un mapa de normales para sprites?', answer: 'Es una textura de datos que almacena una dirección por píxel. El sombreador utiliza esas direcciones para iluminar un sprite 2D.' },
        { question: '¿Cómo genero un mapa de normales a partir de pixel art?', answer: 'Elige un PNG estático a su resolución nativa, ajusta el relieve y descarga el resultado. Se conservan las dimensiones y el canal alfa.' },
        { question: '¿Puedo generar mapas de normales para hojas de sprites?', answer: 'Sí. Activa el modo hoja e introduce un tamaño de fotograma que divida la imagen de forma exacta. Las celdas se procesan por separado y se exportan en la cuadrícula original.' },
        { question: '¿En qué se diferencian los mapas OpenGL y DirectX?', answer: 'El sentido de Y en el canal verde es opuesto. La vista previa interpreta la convención elegida para que la luz se mueva en la misma dirección en ambos modos.' },
        { question: '¿Puedo usar estos mapas en Unity o Godot?', answer: 'Sí, en un flujo de iluminación de sprites que acepte mapas de normales. Importa el PNG como datos sin sRGB y usa el sentido de Y que espere el sombreador.' },
        { question: '¿Se suben mis sprites a un servidor?', answer: 'Las imágenes se procesan en tu navegador. El sitio sirve el motor WebAssembly y el archivo permanece en tu dispositivo.' },
      ],
      related: 'Herramientas de imagen relacionadas',
    },
  },
}
