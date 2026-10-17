import { isSupportedLocale, type Locale } from '../config/locales'

/**
 * Long-form copy for the Document Viewer page.
 *
 * English is the source and Simplified Chinese is authored alongside it; other site
 * languages fall back to English through `documentViewerCopy()`. The tool's registry
 * and SEO entries live in the i18n catalogs instead, because every catalog has to
 * carry those keys.
 *
 * The copy for the security section is not decoration. This tool asks a reader to
 * open an untrusted file, so the page states what the viewer does with it in the
 * same place the reader is deciding whether to trust it.
 */

export interface DocumentViewerFaqItem {
  question: string
  answer: string
}

export interface DocumentViewerContent {
  drop: string
  formats: string
  reading: string
  verifying: string
  parsing: string
  rendering: string
  workspaceTitle: string
  replace: string
  reset: string
  previewTitle: string
  blockedImageNote: string
  truncatedNote: string
  linksTitle: string
  linksHint: string
  pageLabel: string
  previousPage: string
  nextPage: string
  securityTitle: string
  securityPoints: readonly string[]
  howToTitle: string
  howToSteps: readonly string[]
  howItWorksTitle: string
  howItWorksParagraphs: readonly string[]
  faqTitle: string
  faqItems: readonly DocumentViewerFaqItem[]
  relatedTitle: string
}

const en: DocumentViewerContent = {
  drop: 'Drop a document to open it',
  formats: 'PDF · DOC · DOCX · TXT · Markdown',
  reading: 'Reading file…',
  verifying: 'Checking the file…',
  parsing: 'Preparing the preview…',
  rendering: 'Rendering pages…',
  workspaceTitle: 'Document preview',
  replace: 'Open another',
  reset: 'Close',
  previewTitle: 'Preview',
  blockedImageNote: 'Image blocked',
  truncatedNote: 'Only the beginning of this file is shown.',
  linksTitle: 'Links in this document',
  linksHint: 'Links are listed here instead of being clickable inside the preview, so the preview itself can never navigate anywhere.',
  pageLabel: 'Page {page} of {total}',
  previousPage: 'Previous page',
  nextPage: 'Next page',
  securityTitle: 'How this preview stays safe',
  securityPoints: [
    'Your file is read in the browser and is never uploaded.',
    'The file is treated as untrusted input, and its contents are checked against its extension before anything is parsed.',
    'Text is drawn as text, documents are drawn on a canvas or inside a sandbox with no scripts, and no page can reach this site\'s data.',
    'Scripts, macros, embedded objects and remote images are never run or loaded.',
  ],
  howToTitle: 'How to use it',
  howToSteps: [
    'Choose or drop a PDF, DOC, DOCX, TXT or Markdown file.',
    'Wait while the file is verified and parsed — this happens on your device.',
    'Read the preview, scroll through PDF pages, and open any links from the list below it.',
    'Close the document or open another file when you are done.',
  ],
  howItWorksTitle: 'How the viewer works',
  howItWorksParagraphs: [
    'Every file is treated as hostile. Before a renderer sees it, the viewer checks that the file name, the reported type and the actual bytes agree. If they do not — a spreadsheet renamed to .docx, for example — the preview is refused rather than guessed at.',
    'Each format then takes the narrowest path that can display it. Plain text is drawn as text. A DOCX becomes a small set of semantic tags, and a Markdown file is rendered with raw HTML switched off; both are then filtered against a strict allowlist and placed in a sandboxed frame with an opaque origin and no network access. A legacy DOC contributes only its body text. A PDF is drawn onto a canvas, with no scripting engine involved.',
    'Nothing in a document can run code, load a remote image, read a cookie or reach this page. A file that cannot be verified is refused with an explanation instead of being opened on a guess.',
  ],
  faqTitle: 'Questions',
  faqItems: [
    {
      question: 'Are my documents uploaded to a server?',
      answer: 'No. The file is read by your browser and never leaves your device. There is no upload step, and the viewer works offline once the page has loaded.',
    },
    {
      question: 'Can a malicious document harm me here?',
      answer: 'The viewer is built so that it cannot. Scripts and macros are never executed, embedded objects are never activated, remote images are never fetched, and document markup is filtered and confined to a sandbox that has no access to this site or its data.',
    },
    {
      question: 'Which formats are supported?',
      answer: 'PDF, DOC, DOCX, TXT and Markdown. Password-protected files are not supported yet, and a file whose contents do not match its extension is refused.',
    },
    {
      question: 'Why is my .docx file refused?',
      answer: 'The extension must match the contents. A .docx is a ZIP package that has to contain a Word document part, so a .xlsx or a plain ZIP renamed to .docx is rejected instead of being handed to a parser that would have to guess.',
    },
    {
      question: 'Why do links open in a new tab instead of inside the preview?',
      answer: 'The preview runs in a sandbox with no navigation permission at all. That is what stops a document from being able to steer this page, so links are listed separately and opened safely in a new tab.',
    },
    {
      question: 'Why is an image in my document missing?',
      answer: 'Images are only displayed when they are embedded raster data. Remote images are blocked so that opening a file cannot tell a third party that you opened it, and vector formats such as SVG or EMF are refused because they can carry script.',
    },
  ],
  relatedTitle: 'Related tools',
}

const zhCn: DocumentViewerContent = {
  drop: '拖入文档即可打开',
  formats: 'PDF · DOC · DOCX · TXT · Markdown',
  reading: '正在读取文件…',
  verifying: '正在校验文件…',
  parsing: '正在准备预览…',
  rendering: '正在渲染页面…',
  workspaceTitle: '文档预览',
  replace: '打开其他文件',
  reset: '关闭',
  previewTitle: '预览',
  blockedImageNote: '图片已拦截',
  truncatedNote: '仅显示该文件的开头部分。',
  linksTitle: '文档中的链接',
  linksHint: '链接集中列在这里，而不是在预览中可直接点击，这样预览本身就无法导航到任何地方。',
  pageLabel: '第 {page} 页，共 {total} 页',
  previousPage: '上一页',
  nextPage: '下一页',
  securityTitle: '这个预览如何保证安全',
  securityPoints: [
    '文件只在浏览器中读取，绝不会被上传。',
    '文件一律视为不可信输入，解析前会先核对其内容与扩展名是否一致。',
    '文本按文本绘制，文档绘制在画布中或运行在无脚本的沙箱内，任何页面都无法访问本站数据。',
    '脚本、宏、嵌入对象和远程图片都不会被执行或加载。',
  ],
  howToTitle: '使用方法',
  howToSteps: [
    '选择或拖入一个 PDF、DOC、DOCX、TXT 或 Markdown 文件。',
    '等待文件完成校验与解析 —— 这些都在你的设备上完成。',
    '阅读预览内容，滚动浏览 PDF 页面，并从下方列表中打开文档里的链接。',
    '阅读完毕后关闭文档，或直接打开另一个文件。',
  ],
  howItWorksTitle: '预览器的工作原理',
  howItWorksParagraphs: [
    '每个文件都被当作敌意输入。在交给渲染器之前，预览器会核对文件名、浏览器报告的类型和文件实际字节三者是否一致。只要不一致 —— 例如把表格文件改名为 .docx —— 就会直接拒绝预览，而不是去猜。',
    '随后每种格式都走能够显示它的最窄路径。纯文本按文本绘制；DOCX 只转换为一小组语义标签，Markdown 渲染时关闭原始 HTML；两者都会再经过严格白名单过滤，并放入具备不透明源、无法访问网络的沙箱框架中。旧版 DOC 只提取正文文字。PDF 则绘制到画布上，全程不涉及脚本引擎。',
    '文档中的任何内容都无法执行代码、加载远程图片、读取 cookie 或接触本页面。无法确认安全的文件会被明确拒绝并给出说明，而不是凭猜测打开。',
  ],
  faqTitle: '常见问题',
  faqItems: [
    {
      question: '我的文档会被上传到服务器吗？',
      answer: '不会。文件由你的浏览器读取，始终不会离开你的设备。整个流程没有上传环节，页面加载完成后即使离线也能使用。',
    },
    {
      question: '恶意文档会在这里伤害到我吗？',
      answer: '预览器的设计目标就是让它无法做到。脚本和宏不会被运行，嵌入对象不会被激活，远程图片不会被请求，文档标记会经过过滤并被限制在无法访问本站及其数据的沙箱中。',
    },
    {
      question: '支持哪些格式？',
      answer: '支持 PDF、DOC、DOCX、TXT 和 Markdown。受密码保护的文件暂不支持；内容与扩展名不一致的文件会被拒绝。',
    },
    {
      question: '为什么我的 .docx 文件被拒绝了？',
      answer: '扩展名必须与内容一致。.docx 是一个 ZIP 包，其中必须包含 Word 文档部件，因此把 .xlsx 或普通 ZIP 改名为 .docx 会被拒绝，而不会交给需要靠猜测的解析器。',
    },
    {
      question: '为什么链接在新标签页打开，而不是在预览里？',
      answer: '预览运行在一个完全没有导航权限的沙箱里。正是这一点让文档无法操纵本页面，因此链接会单独列出，并在新标签页中安全打开。',
    },
    {
      question: '为什么文档里的图片不显示了？',
      answer: '只有当图片以嵌入的位图数据形式存在时才会显示。远程图片会被拦截，这样打开文件就不会向第三方泄露你打开过它；SVG、EMF 等矢量格式也会被拒绝，因为它们可能携带脚本。',
    },
  ],
  relatedTitle: '相关工具',
}

const content: Partial<Record<Locale, DocumentViewerContent>> = {
  'zh-cn': zhCn,
}

/** English is the fallback for every locale without authored copy. */
export function documentViewerCopy(locale: string): DocumentViewerContent {
  if (isSupportedLocale(locale) && locale !== 'en') {
    const localized = content[locale]
    if (localized) return localized
  }
  return en
}
