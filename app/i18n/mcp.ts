import type { Locale } from '../config/locales'
import type { DeepString } from './translate'

export const mcpEndpoint = 'https://webify.tools/api/mcp'
export const codexSetup = [`codex mcp add webify --url ${mcpEndpoint}`, 'codex mcp list']
export const mcpPrompt = `Connect to Webify MCP at ${mcpEndpoint} and use its execution recipes to run tools locally in my browser.`

const en = {
  setup: {
    title: 'Get started with one prompt.',
    hint: 'Paste this prompt into your AI agent’s chat.',
    copy: 'Copy Prompt',
    copied: 'Copied!',
    failed: 'Couldn’t copy the prompt. Select the text and copy it manually.',
    compatibility: 'Requires an MCP-compatible agent with browser and local file access.',
    permission: 'Your agent may ask for permission to connect to MCP or access local files.',
  },
  workflow: {
    title: 'Discover remotely. Execute locally.',
    steps: [
      { role: 'AI Agent', title: 'Discover tools', body: 'Your agent connects to Webify MCP and finds the right tool for your task.' },
      { role: 'Webify MCP', title: 'Get execution recipes', body: 'Webify provides structured instructions for operating the selected tool.' },
      { role: 'Your Browser', title: 'Process files locally', body: 'Your agent uses your browser to execute the tool and retrieve the result.' },
    ],
    note: 'Webify MCP provides the instructions. Your browser processes the files.',
  },
  why: {
    title: 'Why Webify MCP?',
    features: [
      { title: 'Local-first', body: 'Webify tools process your files locally in your browser without uploading them to Webify.' },
      { title: 'No executable downloads', body: 'No standalone Webify scripts to download and run.' },
      { title: 'Agent-optimized', body: 'Structured execution recipes help your agent operate tools with less unnecessary exploration.' },
      { title: 'Human & AI, same tools', body: 'Both humans and AI agents use the same Webify tools and processing capabilities.' },
    ],
  },
  tools: {
    title: 'Supported Tools',
    subtitle: 'Explore the Webify tools available to your AI agent.',
  },
}

export const mcpCopy = {
  en,
  'zh-cn': {
    setup: {
      title: '用一句提示词开始。',
      hint: '复制后，粘贴到 AI 智能体的对话框中。',
      copy: '复制提示词',
      copied: '已复制！',
      failed: '复制失败。请选中提示词并手动复制。',
      compatibility: '需要支持 MCP 且能访问浏览器和本地文件的 AI 智能体。',
      permission: '连接 MCP 或访问本地文件时，智能体可能会请求你的授权。',
    },
    workflow: {
      title: '远程查找工具，本地执行操作。',
      steps: [
        { role: 'AI 智能体', title: '查找工具', body: '智能体连接到 Webify MCP，为你的任务找到合适的工具。' },
        { role: 'Webify MCP', title: '获取操作步骤', body: 'Webify 向智能体提供所选工具的详细操作步骤。' },
        { role: '你的浏览器', title: '在本地处理文件', body: '智能体在你的浏览器中操作工具，并获取处理结果。' },
      ],
      note: 'Webify MCP 提供操作指引，文件由你的浏览器处理。',
    },
    why: {
      title: '为什么选择 Webify MCP？',
      features: [
        { title: '本地优先', body: 'Webify 工具在你的浏览器中处理文件，不会将文件上传到 Webify。' },
        { title: '无需下载可执行文件', body: '无需单独下载和运行 Webify 脚本。' },
        { title: '为智能体优化', body: '智能体可以按照明确的步骤操作工具，减少在页面上反复摸索的时间。' },
        { title: '人与 AI 共用同一套工具', body: '你和 AI 智能体使用相同的 Webify 工具和处理功能。' },
      ],
    },
    tools: {
      title: '支持的工具',
      subtitle: '查看你的 AI 智能体可以使用的 Webify 工具。',
    },
  },
  'zh-tw': {
    setup: {
      title: '用一句提示詞開始。',
      hint: '複製後，貼到 AI 代理程式的對話框中。',
      copy: '複製提示詞',
      copied: '已複製！',
      failed: '無法複製提示詞。請選取文字後手動複製。',
      compatibility: '需要支援 MCP 且能存取瀏覽器和本機檔案的 AI 代理程式。',
      permission: '連線至 MCP 或存取本機檔案時，代理程式可能會要求你授權。',
    },
    workflow: {
      title: '遠端尋找工具，在本機執行。',
      steps: [
        { role: 'AI 代理程式', title: '尋找工具', body: '代理程式會連上 Webify MCP，為你的任務找到合適的工具。' },
        { role: 'Webify MCP', title: '取得操作步驟', body: 'Webify 會向代理程式提供所選工具的詳細操作步驟。' },
        { role: '你的瀏覽器', title: '在本機處理檔案', body: '代理程式會在你的瀏覽器中操作工具，並取得處理結果。' },
      ],
      note: 'Webify MCP 提供操作說明，檔案由你的瀏覽器處理。',
    },
    why: {
      title: '為什麼選擇 Webify MCP？',
      features: [
        { title: '優先在本機處理', body: 'Webify 工具會在你的瀏覽器中處理檔案，不會將檔案上傳至 Webify。' },
        { title: '無須下載執行檔', body: '無須另外下載並執行 Webify 指令碼。' },
        { title: '為代理程式最佳化', body: '代理程式可以依照明確的步驟操作工具，減少在頁面上反覆摸索的時間。' },
        { title: '人與 AI 共用同一套工具', body: '你和 AI 代理程式都能使用相同的 Webify 工具和處理功能。' },
      ],
    },
    tools: {
      title: '支援的工具',
      subtitle: '查看你的 AI 代理程式可以使用的 Webify 工具。',
    },
  },
  ja: {
    setup: {
      title: 'プロンプトひとつで開始',
      hint: 'コピーして、AI エージェントのチャットに貼り付けてください。',
      copy: 'プロンプトをコピー',
      copied: 'コピーしました！',
      failed: 'コピーできませんでした。プロンプトを選択して手動でコピーしてください。',
      compatibility: 'ブラウザーとローカルファイルにアクセスできる MCP 対応の AI エージェントが必要です。',
      permission: 'MCP への接続時やローカルファイルへのアクセス時に、エージェントが許可を求める場合があります。',
    },
    workflow: {
      title: 'リモートで探して、手元で実行。',
      steps: [
        { role: 'AI エージェント', title: 'ツールを探す', body: 'エージェントが Webify MCP に接続して、目的に合ったツールを探します。' },
        { role: 'Webify MCP', title: '操作手順を取得する', body: 'Webify が選んだツールの操作手順をエージェントに伝えます。' },
        { role: 'お使いのブラウザー', title: '手元でファイルを処理する', body: 'エージェントがお使いのブラウザーでツールを操作し、結果を受け取ります。' },
      ],
      note: 'Webify MCP が手順を案内し、お使いのブラウザーがファイルを処理します。',
    },
    why: {
      title: 'Webify MCP を使うメリット',
      features: [
        { title: '手元のブラウザーで処理', body: 'Webify のツールはブラウザー内でファイルを処理します。ファイルが Webify にアップロードされることはありません。' },
        { title: '実行ファイルのダウンロード不要', body: 'Webify のスクリプトを別途ダウンロードして実行する必要はありません。' },
        { title: 'エージェント向けの操作手順', body: '手順が明確なので、エージェントがページ内で操作方法を探す手間を減らせます。' },
        { title: '人と AI が同じツールを利用', body: 'AI エージェントも、あなたと同じ Webify のツールと処理機能を使えます。' },
      ],
    },
    tools: {
      title: '対応ツール',
      subtitle: 'AI エージェントが利用できる Webify のツールをご覧ください。',
    },
  },
  es: {
    setup: {
      title: 'Empieza con una sola instrucción.',
      hint: 'Pega esta instrucción en el chat de tu agente de IA.',
      copy: 'Copiar instrucción',
      copied: '¡Copiada!',
      failed: 'No se pudo copiar la instrucción. Selecciona el texto y cópialo manualmente.',
      compatibility: 'Necesitas un agente compatible con MCP que tenga acceso al navegador y a los archivos locales.',
      permission: 'Tu agente puede pedirte permiso para conectarse a MCP o acceder a archivos locales.',
    },
    workflow: {
      title: 'Búsqueda remota. Ejecución local.',
      steps: [
        { role: 'Agente de IA', title: 'Buscar herramientas', body: 'Tu agente se conecta a Webify MCP y busca la herramienta adecuada para tu tarea.' },
        { role: 'Webify MCP', title: 'Obtener instrucciones', body: 'Webify proporciona instrucciones estructuradas para usar la herramienta seleccionada.' },
        { role: 'Tu navegador', title: 'Procesar archivos en local', body: 'Tu agente usa la herramienta en tu navegador y obtiene el resultado.' },
      ],
      note: 'Webify MCP proporciona las instrucciones. Tu navegador procesa los archivos.',
    },
    why: {
      title: '¿Por qué usar Webify MCP?',
      features: [
        { title: 'Procesamiento local', body: 'Las herramientas de Webify procesan tus archivos en tu navegador sin subirlos a Webify.' },
        { title: 'Sin descargar ejecutables', body: 'No tienes que descargar ni ejecutar scripts independientes de Webify.' },
        { title: 'Diseñado para agentes', body: 'Las instrucciones paso a paso ayudan a tu agente a usar las herramientas sin tener que explorar toda la página.' },
        { title: 'Las mismas herramientas para personas e IA', body: 'Tanto tú como tu agente de IA podéis usar las mismas herramientas y funciones de Webify.' },
      ],
    },
    tools: {
      title: 'Herramientas compatibles',
      subtitle: 'Descubre las herramientas de Webify que puede usar tu agente de IA.',
    },
  },
} satisfies Record<Locale, DeepString<typeof en>>

// The plain-text GET guide retains the Codex CLI instructions for each locale.
const guideEn = {
  interfaces: {
    agentBody: 'Discover tools through MCP and follow structured workflows using authorized browser automation.',
  },
  workflow: {
    plan: 'Add the read-only server to Codex CLI, then check that webify appears in the server list. These commands enable tool discovery and recipe lookup only.',
    setup: 'Set up browser access separately. Authorize one image and a separate output folder. A restricted local host must check the final site address, enforce file and network permissions, track the download and read the saved file back to verify it.',
  },
  example: {
    title: 'Example Workflow',
    prompt: '“Compress input.jpg at quality 65. Save a copy in output and keep the original.”',
  },
}

export const mcpGuideCopy = {
  en: guideEn,
  'zh-cn': {
    interfaces: {
      agentBody: '智能体通过 MCP 查找工具，再借助已获授权的浏览器自动化环境，按照结构化步骤操作。',
    },
    workflow: {
      plan: '在 Codex CLI 中添加只读服务器，再确认服务器列表中出现 webify。以下命令仅用于查找工具和获取操作步骤。',
      setup: '浏览器权限需要单独配置。请只授权一张图片和独立的输出目录。受限的本地宿主须核对最终访问的网址，限制文件和网络访问，跟踪下载进度，并读回保存的文件进行验证。',
    },
    example: {
      title: '流程示例',
      prompt: '“请将 input.jpg 按画质 65 压缩，把副本保存到 output 目录，保留原图。”',
    },
  },
  'zh-tw': {
    interfaces: {
      agentBody: '代理程式透過 MCP 尋找工具，再利用已獲授權的瀏覽器自動化環境，依照結構化步驟操作。',
    },
    workflow: {
      plan: '在 Codex CLI 加入唯讀伺服器，再確認伺服器清單中有 webify。以下指令僅供查詢工具與取得操作步驟。',
      setup: '瀏覽器權限需要另外設定。請只授權一張圖片與獨立的輸出資料夾。本機的受限主程式須確認最終網址，限制檔案和網路存取，追蹤下載進度，並讀回已儲存的檔案進行驗證。',
    },
    example: {
      title: '流程範例',
      prompt: '「請以畫質 65 壓縮 input.jpg，將副本存入 output 資料夾，並保留原圖。」',
    },
  },
  ja: {
    interfaces: {
      agentBody: 'MCP でツールを探し、許可されたブラウザー自動化環境で、指定の手順に沿って操作します。',
    },
    workflow: {
      plan: 'Codex CLI に読み取り専用サーバーを追加し、一覧に webify が表示されることを確認します。この設定で利用できるのはツールの検索と手順の取得だけです。',
      setup: 'ブラウザーは別途設定し、画像 1 枚と専用の出力フォルダーだけにアクセスを許可してください。権限を制限したローカルホスト側で最終的な接続先を確認し、ファイルと通信の範囲を制限します。ダウンロードの完了を確認し、保存したファイルを読み戻して検証する機能も必要です。',
    },
    example: {
      title: '操作の例',
      prompt: '「input.jpg を画質 65 で圧縮し、元の画像を残してコピーを output フォルダーに保存してください。」',
    },
  },
  es: {
    interfaces: {
      agentBody: 'El agente busca herramientas a través de MCP y sigue los pasos indicados con la automatización del navegador que hayas autorizado.',
    },
    workflow: {
      plan: 'Añade el servidor de solo lectura a Codex CLI y comprueba que webify aparece en la lista de servidores. Estos comandos solo permiten buscar la herramienta y consultar sus instrucciones.',
      setup: 'Configura el navegador por separado. Autoriza una sola imagen y una carpeta de salida aparte. El entorno local con permisos restringidos debe comprobar la dirección final, limitar el acceso a archivos y a la red, supervisar la descarga y volver a leer el archivo guardado para verificarlo.',
    },
    example: {
      title: 'Ejemplo de flujo de trabajo',
      prompt: '«Comprime input.jpg con calidad 65. Guarda una copia en la carpeta output y conserva el original».',
    },
  },
} satisfies Record<Locale, DeepString<typeof guideEn>>
