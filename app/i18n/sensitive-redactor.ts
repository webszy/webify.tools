import { redactionRuntime } from './redaction-runtime'
import type { Locale } from '../config/locales'
import type { DeepString } from './translate'

const english = {
text: {
  "story": {
    "paragraphs": [
      "AI has become part of our everyday development workflow. When something breaks, one of the quickest ways to get help is to copy an error message, a configuration file, or a few lines of logs into an AI chat.",
      "But when you're focused on fixing a bug, it's easy to overlook what's inside that text. An API key, an access token, an email address, or other sensitive information can end up being shared along with the problem you're trying to solve.",
      "Manually searching through hundreds of lines of text is tedious. And uploading sensitive text to another online service just to redact it doesn't make much sense either.",
      "That's why we built Sensitive Text Redactor. It helps you identify and redact sensitive information directly in your browser, so you can review the text before sharing it with AI tools, technical communities, or anyone else.",
      "Share the problem, not your secrets."
    ]
  },
  "name": "Sensitive Text Redactor",
  "description": "Detect and redact sensitive information locally before sharing text. Review matches, keep false positives, and add your own redaction ranges.",
  "seoTitle": "Redact Sensitive Text Locally in Your Browser | Webify",
  "seoDescription": "Redact emails, phone numbers, IPv4 addresses, Luhn-valid card numbers and common credentials locally. Review matches, mask selected text and copy the actual result.",
  "keywords": "sensitive text redact email phone IP credit card API key token privacy",
  "detail": "Local text redaction",
  "badge": "",
  "facts": {
    "input": "Plain text, including Unicode, whitespace and line breaks.",
    "output": "Redacted text with [REDACTED], a type-specific partial mask, or a custom replacement; explicit Keep decisions remain visible.",
    "how": "Enter text, choose detection types and a replacement style, review matches or add a selection, then copy the result.",
    "limitations": "Up to 2 million UTF-16 code units and 10,000 matches. IPv4 only. Detection is heuristic and may miss information; review the entire result. A partial mask intentionally retains some characters."
  },
  "content": {
    "aboutTitle": "What Is Sensitive Text Redaction?",
    "aboutBody": "Text redaction removes or masks private details before sharing a message, support ticket, log, or document. This tool detects candidates in your browser and keeps detection separate from the decisions you review.",
    "howTitle": "How to Redact Sensitive Information",
    "steps": {
      "0": "Enter text and choose which sensitive data types to detect. Results update after a short pause.",
      "1": "Review masked matches and their locations. Keep false positives, or select text in the input and add a manual redaction.",
      "2": "Choose a replacement style, check the entire output, and copy the actual result. Kept matches are counted separately."
    },
    "dataTitle": "What Types of Data Can Be Detected?",
    "dataBody": "Common email addresses; international, North American and mainland Chinese phone formats; IPv4; 13–19 digit card candidates with Luhn validation; Bearer/Basic credentials, JWTs, several explicit API-key prefixes, and password/secret/token fields. IPv6 and every provider-specific credential format are not covered.",
    "privacyTitle": "Does My Text Leave This Browser Tab?",
    "privacyBody": "Input, matches and output stay in this tab’s memory. They are not uploaded, logged, or saved in browser storage. Application Google Analytics tracking is disabled on these routes. Hosting measurements are configured separately. Clear All removes the text and resets the settings. Loading application resources still uses the network.",
    "faqTitle": "Frequently Asked Questions",
    "faq": {
      "0": {
        "question": "Will automatic detection find every private detail?",
        "answer": "No. Names, unusual formats, context-dependent information and text outside the supported rules may be missed. Always review the complete result before sharing."
      },
      "1": {
        "question": "What does Keep do?",
        "answer": "Keep leaves that candidate in the output. The review panel shows how many matches remain unredacted. Repeated occurrences are separate decisions unless their ranges overlap."
      },
      "2": {
        "question": "How does Partial Mask work?",
        "answer": "Card numbers retain the last four digits, phone numbers the last two, and IPv4 addresses the first two octets. Email details are hidden; credentials and manual selections use a full label. Partial masking still reveals some information."
      },
      "3": {
        "question": "Can I use the tool offline?",
        "answer": "Use Prepare offline use while online to cache the application resources for these pages in the current language. Core processing can then run offline in this browser. The cache contains code and empty public pages, never your input or output."
      }
    }
  }
},
file: {
  "story": {
    "paragraphs": [
      "Sometimes, solving a problem means sharing an entire file. It could be a server log sent to technical support, a configuration file shared with another developer, or exported data needed by a colleague.",
      "But these files often contain more information than the recipient actually needs. Email addresses, API keys, access tokens, and other sensitive details can be buried among hundreds or thousands of lines. Manually reviewing every line takes time, and it's easy to miss something.",
      "We wanted a way to prepare files for sharing without sending their original contents to another server. After all, uploading a sensitive file just to remove sensitive information seems counterintuitive.",
      "That's why we built Sensitive File Redactor. It helps you identify and redact sensitive information locally in your browser, giving you the opportunity to review the processed file before sharing it.",
      "Share what matters. Keep the rest private."
    ]
  },
  "name": "Sensitive File Redactor",
  "description": "Redact sensitive information in text, data, Word and Excel files locally. Review real matches and download a validated output; Office rebuilds require your confirmation.",
  "seoTitle": "Redact Sensitive Data in Files Locally | Webify",
  "seoDescription": "Scan and redact TXT, MD, LOG, JSON, CSV, DOC/DOCX and XLS/XLSX locally. Review matches, confirm Office compatibility changes and download a validated redacted file.",
  "keywords": "sensitive file redact document Word Excel CSV JSON log privacy",
  "detail": "Local file redaction",
  "badge": "",
  "facts": {
    "input": "One TXT, MD, LOG, JSON, CSV, DOC, DOCX, XLS or XLSX file, verified from its content.",
    "output": "Same-format text/data output; rebuilt DOCX or data-only XLS/XLSX. Legacy DOC converts to a new DOCX with explicit confirmation.",
    "how": "Select a file, scan locally, review Keep/Redact decisions and compatibility notices, confirm any rebuild, apply, validate and download.",
    "limitations": "10 MiB input; 2 million UTF-16 code units; 500,000 per structured segment; 10,000 matches; 100,000 cells and 64 sheets. ZIP: 64 MiB expanded, 12 MiB per entry, ratio 200. Tasks time out after 30 seconds. Office layout and unsupported objects may be lost; images are not OCR-scanned."
  },
  "content": {
    "aboutTitle": "What Is Sensitive File Redaction?",
    "aboutBody": "File redaction removes or masks private information before sharing a file. This tool uses the same detection rules as the text redactor, with format-specific readers, location mapping, safe writers, and output validation.",
    "howTitle": "How to Remove Sensitive Information from Files",
    "steps": {
      "0": "Choose one file and scan it locally. Review masked values, confidence and the actual line, JSON path, table cell or document paragraph.",
      "1": "Keep false positives or select all redactions. Read compatibility warnings and explicitly confirm Office rebuilding, DOC-to-DOCX conversion, or JSON scalar type changes when requested.",
      "2": "Apply redactions. The tool reopens and checks the output before enabling download. Review the complete file yourself before sharing."
    },
    "dataTitle": "Supported File Formats",
    "dataBody": "TXT, MD and LOG preserve supported UTF-8/UTF-16 encoding, BOM and line endings. JSON edits preserve untouched formatting, duplicate keys and numeric spelling. CSV preserves cells and escapes formula prefixes. DOCX rebuilds basic paragraphs, tables and bold/italic/underline text; headers, footers and notes are appended as body paragraphs. DOC extracts body text into a new DOCX. XLSX and BIFF8 XLS rebuild cell data, including hidden sheets, and remove formulas and extra objects.",
    "privacyTitle": "Is My File Uploaded?",
    "privacyBody": "No. Parsing, detection, review and export run in this browser. File contents and names are not sent to APIs, analytics, logs or storage. Only an explicit download writes the output. Offline preparation caches application resources and empty pages, not documents.",
    "faqTitle": "Frequently Asked Questions",
    "faq": {
      "0": {
        "question": "Can complex Office files retain private information?",
        "answer": "Automatic detection may miss information in reviewed text. Images and unsupported objects are not extracted or OCR-scanned. Rebuilt output removes unreviewed objects, properties, relationships and history rather than copying the original package. This is not a guarantee that every private detail has been identified."
      },
      "1": {
        "question": "Will the output look exactly like the original?",
        "answer": "No. DOCX keeps basic paragraphs, tables and simple character formatting; headers and notes move into the body. Spreadsheet export keeps cell positions and supported scalar types, replacing formulas with cached values. Charts, comments, links, names and other extras are removed. You must confirm these changes."
      },
      "2": {
        "question": "How are JSON and CSV kept valid?",
        "answer": "JSON changes use AST offsets and JSON string escaping. Unchanged numeric and boolean values retain their original types; redacting a non-string value converts it to text only after confirmation. CSV uses a parser, correct quoting and formula-prefix escaping. Output is parsed again before download."
      },
      "3": {
        "question": "What happens to encrypted, damaged or oversized files?",
        "answer": "The tool rejects files that fail signature, parsing, encoding, decompression or resource checks. There is no fallback that downloads the original as a redacted result. You can cancel or choose another file."
      }
    }
  }
},
ui: { ...redactionRuntime["en"], ...{
  "noUpload": "No upload",
  "options": "Redaction Options",
  "detectionTypes": "Detection Types",
  "types": {
    "email": "Email Addresses",
    "phone": "Phone Numbers",
    "ip": "IPv4 Addresses",
    "card": "Credit Card Numbers",
    "token": "API Keys / Tokens"
  },
  "style": "Redaction Style",
  "styles": {
    "replace": "Replace with [REDACTED]",
    "partial": "Partial Mask",
    "custom": "Custom Replacement"
  },
  "replacementLabel": "Custom replacement text",
  "replacementPlaceholder": "e.g. [PRIVATE]",
  "chooseType": "Select at least one detection type.",
  "textWorkspace": "Sensitive text redaction workspace",
  "inputText": "Input Text",
  "outputText": "Redacted Text",
  "textPlaceholder": "Email: hello@example.com\nPhone: +1 415-555-0123\nIP Address: 192.168.1.100\nAPI Key: sk-example-not-real",
  "characters": "Characters: {count}",
  "copy": "Copy",
  "copyResult": "Copy Result",
  "matchesPending": "Matches: —",
  "readOnly": "Read-only",
  "redactText": "Redact Text",
  "clearAll": "Clear All",
  "workflow": "File redaction workflow",
  "steps": {
    "upload": "Upload",
    "configure": "Configure",
    "review": "Review",
    "export": "Export"
  },
  "fileWorkspace": "Sensitive file redaction workspace",
  "dropFile": "Drag & drop a file here",
  "browseFiles": "Browse Files",
  "supportedFormats": "Supported formats: {formats}",
  "replaceFile": "Replace File",
  "removeFile": "Remove",
  "unsupported": "Unsupported file type. Choose a TXT, MD, LOG, JSON, CSV, DOC, DOCX, XLS, or XLSX file.",
  "emptyFile": "This file is empty. Choose a file that contains data.",
  "selectionError": "File selection failed. Please choose the file again.",
  "oneFile": "Choose one file at a time.",
  "scan": "Scan for Sensitive Data",
  "reviewTitle": "Review Matches",
  "notScanned": "Not scanned",
  "scanning": "Scanning for sensitive data…",
  "reviewStates": {
    "empty": "Upload a file to get started."
  },
  "redactMatch": "Redact",
  "keepMatch": "Keep",
  "apply": "Apply Redactions",
  "exportTitle": "Export",
  "originalName": "Original File Name",
  "outputName": "Output File Name",
  "noFile": "No file selected",
  "download": "Download Redacted File",
  "anotherFile": "Process Another File",
  "related": "Related Privacy Tools"
} }
}

export const sensitiveRedactorCopy: Record<Locale, DeepString<typeof english>> = {
en: english,
"zh-cn": {
text: {
  "story": {
    "paragraphs": [
      "AI 已经成为我们日常开发工作的一部分。当程序出现问题时，最快的求助方式之一，就是将报错信息、配置文件或者几行运行日志复制到 AI 对话中。",
      "但当你专注于解决 Bug 时，很容易忽略这些文本中究竟包含了什么。API Key、Access Token、邮箱地址或其他敏感信息，可能会随着你要解决的问题一起被发送出去。",
      "手动检查几百行文本是一件繁琐的事情。而为了给敏感文本脱敏，先把它上传到另一个在线服务，似乎也不太合理。",
      "这就是我们开发 Sensitive Text Redactor 的原因。它帮助你直接在浏览器中识别和遮盖敏感信息，让你在将文本分享给 AI 工具、技术社区或其他人之前，有机会重新检查这些内容。",
      "分享你的问题，而不是你的秘密。"
    ]
  },
  "name": "敏感文本脱敏",
  "description": "在本地检测并脱敏文本中的敏感信息，分享前可审阅命中、保留误报并手动添加脱敏范围。",
  "seoTitle": "敏感文本脱敏：浏览器本地处理 | Webify",
  "seoDescription": "在浏览器本地脱敏邮箱、电话、IPv4、通过 Luhn 校验的卡号及常见凭据。支持人工复核、手动选区和复制真实结果。",
  "keywords": "敏感文本 脱敏 邮箱 电话 IP 信用卡 API 密钥 令牌 隐私",
  "detail": "本地文本脱敏",
  "badge": "",
  "facts": {
    "input": "纯文本，支持 Unicode、空格和换行。",
    "output": "使用 [REDACTED]、按类型区分的部分掩码或自定义文本替换；明确保留的命中仍会显示。",
    "how": "输入文本，选择规则和替换方式，审阅命中或添加手动选区，再复制结果。",
    "limitations": "最多 200 万 UTF-16 码元、1 万命中。仅支持 IPv4。检测可能遗漏信息，请检查全文；部分掩码会有意保留部分字符。"
  },
  "content": {
    "aboutTitle": "什么是敏感文本脱敏？",
    "aboutBody": "文本脱敏是在分享消息、工单、日志或文档前，移除或遮蔽隐私信息。本工具在浏览器中检测候选项，将检测与人工决定分开处理。",
    "howTitle": "如何对敏感信息脱敏",
    "steps": {
      "0": "输入文本并选择检测类型，短暂停顿后会自动更新结果。",
      "1": "查看掩码预览和位置，保留误报；也可在输入区选择文本并手动添加脱敏。",
      "2": "选择替换方式，检查完整输出后复制。保留的命中会单独计数。"
    },
    "dataTitle": "可以检测哪些数据？",
    "dataBody": "支持常见邮箱、国际及北美电话、中国大陆手机号、IPv4、通过 Luhn 校验的 13–19 位卡号，以及 Bearer/Basic 凭据、JWT、部分明确前缀的 API 密钥和 password/secret/token 字段。暂不覆盖 IPv6 或所有服务商的密钥格式。",
    "privacyTitle": "文本会离开当前标签页吗？",
    "privacyBody": "输入、命中和结果只保留在当前标签页内存中，不会上传、记录日志或保存到浏览器存储。这两个工具路由已禁用应用中的 Google Analytics 追踪；托管层统计由独立配置管理。“全部清空”会移除文本并重置设置。加载应用资源仍需要网络。",
    "faqTitle": "常见问题",
    "faq": {
      "0": {
        "question": "自动检测能找出所有隐私信息吗？",
        "answer": "不能。姓名、特殊格式、依赖上下文及规则以外的信息可能遗漏。分享前请始终核对完整结果。"
      },
      "1": {
        "question": "保留命中有什么作用？",
        "answer": "保留会让该候选项继续出现在输出中，审阅区会显示尚未脱敏的数量。重复出现的内容可分别决定，重叠范围会合并。"
      },
      "2": {
        "question": "部分掩码会保留什么？",
        "answer": "卡号保留后四位，电话保留后两位，IPv4 保留前两个分段。邮箱信息被隐藏，凭据和手动选区采用完整替换标签。部分掩码仍会透露部分信息。"
      },
      "3": {
        "question": "可以离线使用吗？",
        "answer": "联网时点击“准备离线使用”，可缓存当前语言页面的应用资源。随后可在此浏览器离线运行核心处理。缓存仅包含代码和空白公共页面，不包含输入或结果。"
      }
    }
  }
},
file: {
  "story": {
    "paragraphs": [
      "有时候，为了解决一个问题，我们需要分享整个文件。可能是发送给技术支持的服务器日志、与其他开发者共享的配置文件，也可能是同事需要的一份导出数据。",
      "但这些文件往往包含了比接收者实际需要更多的信息。邮箱地址、API Key、Access Token 和其他敏感信息，可能隐藏在成百上千行内容中。逐行检查不仅耗费时间，也很容易出现遗漏。",
      "我们希望有一种方式，可以在不将原始文件发送到其他服务器的情况下，完成文件共享前的脱敏处理。毕竟，为了移除敏感信息而先上传敏感文件，本身就有些不合理。",
      "这就是我们开发 Sensitive File Redactor 的原因。它帮助你直接在浏览器本地识别和遮盖敏感信息，让你在分享文件之前，有机会检查处理后的内容。",
      "分享必要的信息，保护其余的隐私。"
    ]
  },
  "name": "敏感文件脱敏",
  "description": "在本地脱敏文本、数据、Word 和 Excel 文件。审阅真实命中后下载经过验证的输出；Office 重建需要明确确认。",
  "seoTitle": "敏感文件脱敏：本地扫描与验证导出 | Webify",
  "seoDescription": "本地扫描并脱敏 TXT、MD、LOG、JSON、CSV、DOC/DOCX 和 XLS/XLSX。人工复核并确认 Office 兼容性变化后下载验证过的文件。",
  "keywords": "敏感文件 脱敏 文档 Word Excel CSV JSON 日志 隐私",
  "detail": "本地文件脱敏",
  "badge": "",
  "facts": {
    "input": "单个 TXT、MD、LOG、JSON、CSV、DOC、DOCX、XLS 或 XLSX 文件，按真实内容校验格式。",
    "output": "文本和数据保留原格式；DOCX 重建文档，XLS/XLSX 仅数据导出。旧版 DOC 经确认后转换为新 DOCX。",
    "how": "选择文件并本地扫描，审阅保留或脱敏决定及兼容性提示，确认重建后应用、验证并下载。",
    "limitations": "输入最大 10 MiB；200 万 UTF-16 码元，结构化片段最多 50 万；1 万命中、10 万单元格、64 张工作表。ZIP 解压后总计 64 MiB、单项 12 MiB、压缩比 200。任务 30 秒超时。Office 排版和不支持的对象可能丢失，不识别图片内文字。"
  },
  "content": {
    "aboutTitle": "什么是敏感文件脱敏？",
    "aboutBody": "文件脱敏是在分享前移除或遮蔽文件中的隐私信息。本工具与文本脱敏共享检测规则，通过各格式的读取器、位置映射、安全写入和输出校验完成处理。",
    "howTitle": "如何移除文件中的敏感信息",
    "steps": {
      "0": "选择单个文件并本地扫描，查看掩码值、置信度，以及实际行号、JSON 路径、单元格或文档段落。",
      "1": "保留误报或选择全部脱敏。阅读兼容性提示，按要求确认 Office 重建、DOC 转 DOCX 或 JSON 基本值类型变化。",
      "2": "应用脱敏，工具会重新解析并验证输出后开放下载。分享前仍请自行检查完整文件。"
    },
    "dataTitle": "支持哪些文件格式？",
    "dataBody": "TXT、MD、LOG 保留支持的 UTF-8/UTF-16 编码、BOM 和换行。JSON 保留未修改的排版、重复键和数字写法。CSV 保留单元格并防范公式前缀。DOCX 重建基础段落、表格和粗体/斜体/下划线，页眉、页脚、脚注和尾注追加到正文。DOC 提取正文并转为新 DOCX。XLSX 和 BIFF8 XLS 重建包括隐藏工作表的单元格数据，移除公式与附加对象。",
    "privacyTitle": "文件会被上传吗？",
    "privacyBody": "不会。解析、检测、审阅与导出均在当前浏览器完成，文件内容和名称不会进入 API、analytics、日志或存储。只有主动下载才会写出文件。离线准备仅缓存应用资源和空白页面，不缓存文档。",
    "faqTitle": "常见问题",
    "faq": {
      "0": {
        "question": "复杂 Office 文件还可能遗漏隐私吗？",
        "answer": "可能。自动检测可能遗漏已审阅文本中的信息，图片和不支持的对象也不会被提取或进行 OCR。重建输出会移除未审阅的对象、属性、关系和历史，而不是复制原始容器，但不代表能够识别所有隐私细节。"
      },
      "1": {
        "question": "输出外观会与原文件完全一致吗？",
        "answer": "不会。DOCX 保留基础段落、表格和简单文字格式，页眉与注释区域移至正文。电子表格保留单元格位置及支持的基本类型，公式转为缓存值，移除图表、批注、链接、名称等附加内容。必须确认这些变化。"
      },
      "2": {
        "question": "如何保证 JSON 和 CSV 有效？",
        "answer": "JSON 使用 AST 偏移和字符串转义。未修改的数字、布尔值保持原类型，脱敏非字符串值需要先确认转为文本。CSV 使用解析器、正确引号转义和公式前缀防护。下载前会重新解析输出。"
      },
      "3": {
        "question": "加密、损坏或过大的文件会怎样？",
        "answer": "签名、解析、编码、解压或资源检查不通过时会拒绝处理，不会把原文件冒充为脱敏结果下载。你可以取消或选择其他文件。"
      }
    }
  }
},
ui: { ...redactionRuntime["zh-cn"], ...{
  "noUpload": "无需上传",
  "options": "脱敏选项",
  "detectionTypes": "检测类型",
  "types": {
    "email": "邮箱地址",
    "phone": "电话号码",
    "ip": "IPv4 地址",
    "card": "信用卡号",
    "token": "API 密钥 / 令牌"
  },
  "style": "脱敏方式",
  "styles": {
    "replace": "替换为 [REDACTED]",
    "partial": "部分掩码",
    "custom": "自定义替换"
  },
  "replacementLabel": "自定义替换文本",
  "replacementPlaceholder": "例如：[隐私信息]",
  "chooseType": "请至少选择一种检测类型。",
  "textWorkspace": "敏感文本脱敏工作区",
  "inputText": "输入文本",
  "outputText": "脱敏文本",
  "textPlaceholder": "邮箱：hello@example.com\n电话：+1 415-555-0123\nIP 地址：192.168.1.100\nAPI 密钥：sk-example-not-real",
  "characters": "字符数：{count}",
  "copy": "复制",
  "copyResult": "复制结果",
  "matchesPending": "命中数：—",
  "readOnly": "只读",
  "redactText": "脱敏文本",
  "clearAll": "全部清空",
  "workflow": "文件脱敏流程",
  "steps": {
    "upload": "选择文件",
    "configure": "配置",
    "review": "审阅",
    "export": "导出"
  },
  "fileWorkspace": "敏感文件脱敏工作区",
  "dropFile": "将文件拖放到这里",
  "browseFiles": "浏览文件",
  "supportedFormats": "支持格式：{formats}",
  "replaceFile": "替换文件",
  "removeFile": "移除",
  "unsupported": "不支持的文件类型。请选择 TXT、MD、LOG、JSON、CSV、DOC、DOCX、XLS 或 XLSX 文件。",
  "emptyFile": "文件为空，请选择包含数据的文件。",
  "selectionError": "文件选择失败，请重新选择。",
  "oneFile": "一次请选择一个文件。",
  "scan": "扫描敏感信息",
  "reviewTitle": "审阅命中",
  "notScanned": "尚未扫描",
  "scanning": "正在扫描敏感信息…",
  "reviewStates": {
    "empty": "选择文件以开始。"
  },
  "redactMatch": "脱敏",
  "keepMatch": "保留",
  "apply": "应用脱敏",
  "exportTitle": "导出",
  "originalName": "原始文件名",
  "outputName": "输出文件名",
  "noFile": "未选择文件",
  "download": "下载脱敏文件",
  "anotherFile": "处理其他文件",
  "related": "相关隐私工具"
} }
},
"zh-tw": {
text: {
  "story": {
    "paragraphs": [
      "AI 已經成為我們日常開發工作的一部分。程式出問題時，把錯誤訊息、設定檔或幾行執行紀錄貼進 AI 對話裡，是很快就能得到協助的方式之一。",
      "但當你一心想修好程式，很容易忽略貼上的文字裡還有什麼。API 金鑰、存取權杖、電子郵件地址或其他敏感資訊，都可能跟著問題描述一起傳出去。",
      "逐行檢查幾百行文字相當費力。為了遮蔽敏感資訊，卻得先把原文上傳到另一個線上服務，也說不太通。",
      "這就是我們開發 Sensitive Text Redactor 的原因。它可以直接在瀏覽器中幫你找出並遮蔽敏感資訊，讓你在把文字分享給 AI 工具、技術社群或其他人之前，先檢查一遍。",
      "分享你的問題，把秘密留給自己。"
    ]
  },
  "name": "敏感文字遮蔽",
  "description": "在本機偵測並遮蔽文字中的敏感資訊，分享前可檢閱命中、保留誤判並手動加入遮蔽範圍。",
  "seoTitle": "敏感文字遮蔽：瀏覽器本機處理 | Webify",
  "seoDescription": "在瀏覽器本機遮蔽電子郵件、電話、IPv4、通過 Luhn 驗證的卡號與常見憑證。支援人工檢閱、手動選取與複製實際結果。",
  "keywords": "敏感文字 遮蔽 電子郵件 電話 IP 信用卡 API 金鑰 權杖 隱私",
  "detail": "本機文字遮蔽",
  "badge": "",
  "facts": {
    "input": "純文字，支援 Unicode、空格與換行。",
    "output": "使用 [REDACTED]、依類型區分的部分遮蔽或自訂文字取代；明確保留的命中仍會顯示。",
    "how": "輸入文字，選擇規則與取代方式，檢閱命中或加入手動選取範圍，再複製結果。",
    "limitations": "最多 200 萬 UTF-16 碼元、1 萬命中。僅支援 IPv4。偵測可能遺漏資訊，請檢查全文；部分遮蔽會刻意保留部分字元。"
  },
  "content": {
    "aboutTitle": "什麼是敏感文字遮蔽？",
    "aboutBody": "文字遮蔽是在分享訊息、客服單、記錄檔或文件前，移除或遮蔽私人資訊。本工具在瀏覽器內偵測候選項目，將偵測與人工決定分開處理。",
    "howTitle": "如何遮蔽敏感資訊",
    "steps": {
      "0": "輸入文字並選擇偵測類型，短暫停頓後會自動更新結果。",
      "1": "查看遮蔽預覽與位置，保留誤判；也可在輸入區選取文字並手動加入遮蔽。",
      "2": "選擇取代方式，檢查完整輸出後複製。保留的命中會單獨計數。"
    },
    "dataTitle": "可以偵測哪些資料？",
    "dataBody": "支援常見電子郵件、國際與北美電話、中國大陸手機號碼、IPv4、通過 Luhn 驗證的 13–19 位卡號，以及 Bearer/Basic 憑證、JWT、部分明確前綴的 API 金鑰與 password/secret/token 欄位。尚未涵蓋 IPv6 或所有服務商的金鑰格式。",
    "privacyTitle": "文字會離開目前分頁嗎？",
    "privacyBody": "輸入、命中與結果僅保留在目前分頁的記憶體中，不會上傳、寫入記錄或存入瀏覽器儲存空間。這兩個工具路由已停用應用程式的 Google Analytics 追蹤；託管層統計由獨立設定管理。「全部清除」會移除文字並重設選項。載入應用程式資源仍需要網路。",
    "faqTitle": "常見問題",
    "faq": {
      "0": {
        "question": "自動偵測能找出所有私人資訊嗎？",
        "answer": "不能。姓名、特殊格式、依賴上下文及規則之外的資訊可能遺漏。分享前請一律檢查完整結果。"
      },
      "1": {
        "question": "保留命中有什麼作用？",
        "answer": "保留會讓該候選項目繼續出現在輸出中，檢閱區會顯示尚未遮蔽的數量。重複出現的內容可分別決定，重疊範圍會合併。"
      },
      "2": {
        "question": "部分遮蔽會保留什麼？",
        "answer": "卡號保留末四碼，電話保留末兩碼，IPv4 保留前兩段。電子郵件資訊會隱藏，憑證與手動選取範圍使用完整取代標籤。部分遮蔽仍會透露部分資訊。"
      },
      "3": {
        "question": "可以離線使用嗎？",
        "answer": "連線時按下「準備離線使用」，可快取目前語言頁面的應用程式資源，之後便能在此瀏覽器離線執行核心處理。快取只包含程式碼與空白公共頁面，不包含輸入或結果。"
      }
    }
  }
},
file: {
  "story": {
    "paragraphs": [
      "有時候，為了解決問題，得把整份檔案交給別人。可能是技術支援人員需要的伺服器紀錄、要和另一位開發者一起查看的設定檔，或是同事工作上需要的一份匯出資料。",
      "這些檔案裡的資訊往往比對方需要的多。電子郵件地址、API 金鑰、存取權杖或其他敏感資訊，可能散落在數百甚至數千行資料中。逐行檢查很花時間，也容易看漏。",
      "我們希望在分享前就把檔案準備好，整個過程都能讓原始內容留在自己的裝置上。畢竟，為了遮蔽敏感資訊，卻得先把檔案上傳到另一台伺服器，總覺得不太合理。",
      "這就是我們開發 Sensitive File Redactor 的原因。它能直接在瀏覽器中幫你找出並遮蔽敏感資訊，讓你在分享檔案之前，先檢查處理後的內容。",
      "分享必要的資訊，其餘的留給自己。"
    ]
  },
  "name": "敏感檔案遮蔽",
  "description": "在本機遮蔽文字、資料、Word 與 Excel 檔案。檢閱實際命中後下載通過驗證的輸出；Office 重建須明確確認。",
  "seoTitle": "敏感檔案遮蔽：本機掃描與驗證匯出 | Webify",
  "seoDescription": "本機掃描並遮蔽 TXT、MD、LOG、JSON、CSV、DOC/DOCX 與 XLS/XLSX。檢閱並確認 Office 相容性變更後下載通過驗證的檔案。",
  "keywords": "敏感檔案 遮蔽 文件 Word Excel CSV JSON 記錄檔 隱私",
  "detail": "本機檔案遮蔽",
  "badge": "",
  "facts": {
    "input": "單一 TXT、MD、LOG、JSON、CSV、DOC、DOCX、XLS 或 XLSX 檔案，依實際內容驗證格式。",
    "output": "文字與資料保留原格式；DOCX 重建文件，XLS/XLSX 僅資料匯出。舊版 DOC 經確認後轉成新 DOCX。",
    "how": "選擇檔案並在本機掃描，檢閱保留或遮蔽的決定及相容性提示，確認重建後套用、驗證並下載。",
    "limitations": "輸入最大 10 MiB；200 萬 UTF-16 碼元，結構化片段最多 50 萬；1 萬命中、10 萬儲存格、64 張工作表。ZIP 展開後總計 64 MiB、單項 12 MiB、壓縮比 200。工作 30 秒逾時。Office 版面配置與非支援物件可能遺失，不辨識圖片內文字。"
  },
  "content": {
    "aboutTitle": "什麼是敏感檔案遮蔽？",
    "aboutBody": "檔案遮蔽是在分享前移除或遮蔽檔案中的私人資訊。本工具與文字遮蔽共用偵測規則，透過各格式的讀取器、位置對應、安全寫入與輸出驗證完成處理。",
    "howTitle": "如何移除檔案中的敏感資訊",
    "steps": {
      "0": "選取單一檔案並在本機掃描，查看遮蔽值、信心度與實際行號、JSON 路徑、儲存格或文件段落。",
      "1": "保留誤判或全部選取遮蔽。閱讀相容性提示，依要求確認 Office 重建、DOC 轉 DOCX 或 JSON 基本值類型變更。",
      "2": "套用遮蔽後，工具會重新解析並驗證輸出，再開放下載。分享前仍請自行檢查完整檔案。"
    },
    "dataTitle": "支援哪些檔案格式？",
    "dataBody": "TXT、MD、LOG 保留支援的 UTF-8/UTF-16 編碼、BOM 與換行。JSON 保留未修改的版面、重複鍵與數字寫法。CSV 保留儲存格並防範公式前綴。DOCX 重建基本段落、表格及粗體/斜體/底線，頁首、頁尾、註腳與章節附註會附加至本文。DOC 擷取本文並轉為新 DOCX。XLSX 與 BIFF8 XLS 重建含隱藏工作表的儲存格資料，移除公式與附加物件。",
    "privacyTitle": "檔案會被上傳嗎？",
    "privacyBody": "不會。解析、偵測、檢閱與匯出都在目前瀏覽器內進行。檔案內容與名稱不會傳至 API、analytics、記錄或儲存空間。只有主動下載才會寫出檔案。離線準備僅快取應用程式資源與空白頁面，不快取文件。",
    "faqTitle": "常見問題",
    "faq": {
      "0": {
        "question": "複雜 Office 檔案仍可能遺漏私人資訊嗎？",
        "answer": "可能。自動偵測可能遺漏已檢閱文字中的資訊，圖片與非支援物件也不會被擷取或進行 OCR。重建輸出會移除未檢閱的物件、屬性、關聯與歷程，而不是複製原始容器，但不代表能辨識所有私人細節。"
      },
      "1": {
        "question": "輸出外觀會與原檔完全一致嗎？",
        "answer": "不會。DOCX 保留基本段落、表格與簡單文字格式，頁首及附註區域移至本文。試算表保留儲存格位置和支援的基本類型，公式轉為快取值，移除圖表、註解、連結、名稱等附加內容。必須確認這些變更。"
      },
      "2": {
        "question": "如何確保 JSON 與 CSV 有效？",
        "answer": "JSON 使用 AST 位移與字串跳脫。未修改的數字、布林值保留原類型，遮蔽非字串值須先確認轉成文字。CSV 使用解析器、正確引號跳脫與公式前綴防護。下載前會重新解析輸出。"
      },
      "3": {
        "question": "加密、損毀或過大的檔案會怎樣？",
        "answer": "未通過簽章、解析、編碼、解壓縮或資源檢查時會拒絕處理，不會將原檔冒充遮蔽結果下載。你可以取消或選取其他檔案。"
      }
    }
  }
},
ui: { ...redactionRuntime["zh-tw"], ...{
  "noUpload": "無須上傳",
  "options": "遮蔽選項",
  "detectionTypes": "偵測類型",
  "types": {
    "email": "電子郵件地址",
    "phone": "電話號碼",
    "ip": "IPv4 位址",
    "card": "信用卡號",
    "token": "API 金鑰 / 權杖"
  },
  "style": "遮蔽方式",
  "styles": {
    "replace": "取代為 [REDACTED]",
    "partial": "部分遮蔽",
    "custom": "自訂取代"
  },
  "replacementLabel": "自訂取代文字",
  "replacementPlaceholder": "例如：[私人資訊]",
  "chooseType": "請至少選擇一種偵測類型。",
  "textWorkspace": "敏感文字遮蔽工作區",
  "inputText": "輸入文字",
  "outputText": "遮蔽後的文字",
  "textPlaceholder": "電子郵件：hello@example.com\n電話：+1 415-555-0123\nIP 位址：192.168.1.100\nAPI 金鑰：sk-example-not-real",
  "characters": "字元數：{count}",
  "copy": "複製",
  "copyResult": "複製結果",
  "matchesPending": "命中數：—",
  "readOnly": "唯讀",
  "redactText": "遮蔽文字",
  "clearAll": "全部清除",
  "workflow": "檔案遮蔽流程",
  "steps": {
    "upload": "選擇檔案",
    "configure": "設定",
    "review": "檢閱",
    "export": "匯出"
  },
  "fileWorkspace": "敏感檔案遮蔽工作區",
  "dropFile": "將檔案拖放至此",
  "browseFiles": "瀏覽檔案",
  "supportedFormats": "支援格式：{formats}",
  "replaceFile": "更換檔案",
  "removeFile": "移除",
  "unsupported": "不支援的檔案類型。請選擇 TXT、MD、LOG、JSON、CSV、DOC、DOCX、XLS 或 XLSX 檔案。",
  "emptyFile": "檔案為空，請選擇包含資料的檔案。",
  "selectionError": "檔案選取失敗，請重新選擇。",
  "oneFile": "一次請選擇一個檔案。",
  "scan": "掃描敏感資訊",
  "reviewTitle": "檢閱命中",
  "notScanned": "尚未掃描",
  "scanning": "正在掃描敏感資訊…",
  "reviewStates": {
    "empty": "選擇檔案以開始。"
  },
  "redactMatch": "遮蔽",
  "keepMatch": "保留",
  "apply": "套用遮蔽",
  "exportTitle": "匯出",
  "originalName": "原始檔名",
  "outputName": "輸出檔名",
  "noFile": "未選取檔案",
  "download": "下載遮蔽後的檔案",
  "anotherFile": "處理其他檔案",
  "related": "相關隱私工具"
} }
},
"ja": {
text: {
  "story": {
    "paragraphs": [
      "AI は私たちの日々の開発にすっかり溶け込んでいます。プログラムがうまく動かないとき、エラーメッセージや設定ファイル、数行のログを AI チャットに貼り付ければ、すぐに相談できます。",
      "ただ、バグの修正に夢中になると、貼り付けたテキストの中身まで気が回らないものです。API キーやアクセストークン、メールアドレスなどの機密情報まで、困っていることと一緒に送ってしまうかもしれません。",
      "何百行ものテキストを一行ずつ確認するのは骨が折れます。かといって、機密情報を伏せるために、元のテキストを別のオンラインサービスにアップロードするのも妙な話です。",
      "そこで Sensitive Text Redactor を作りました。ブラウザー上で機密情報を見つけて伏せることができるので、AI ツールに入力したり、技術コミュニティや誰かに相談したりする前に、送る内容を自分で確認できます。",
      "困りごとは共有しても、秘密は手元に。"
    ]
  },
  "name": "機密テキストのマスキング",
  "description": "テキスト内の機密情報をブラウザー内で検出してマスキングします。一致項目を確認し、誤検出を保持したり手動で範囲を追加したりできます。",
  "seoTitle": "機密テキストをブラウザー内でマスキング | Webify",
  "seoDescription": "メール、電話、IPv4、Luhn 検証済みカード番号、一般的な認証情報をローカルでマスキング。一致項目の確認、手動選択、実際の結果のコピーに対応します。",
  "keywords": "機密 テキスト マスキング メール 電話 IP クレジットカード API キー トークン",
  "detail": "ローカルのテキスト処理",
  "badge": "",
  "facts": {
    "input": "Unicode、空白、改行を含むプレーンテキスト。",
    "output": "[REDACTED]、種類別の一部マスキング、任意の文字列による出力。明示的に保持した一致項目は残ります。",
    "how": "入力して検出対象と置換方法を選び、一致項目や手動範囲を確認して結果をコピーします。",
    "limitations": "UTF-16 コード単位で最大 200 万、一致項目 1 万件。IPv4 のみ。検出には見落としがあります。一部マスキングは一部の文字を残します。"
  },
  "content": {
    "aboutTitle": "機密テキストのマスキングとは？",
    "aboutBody": "メッセージ、問い合わせ、ログ、文書を共有する前に個人情報を削除したり隠したりすることです。このツールはブラウザー内で候補を検出し、検出と人による判断を分けて処理します。",
    "howTitle": "機密情報をマスキングする手順",
    "steps": {
      "0": "テキストを入力して検出対象を選びます。少し待つと結果が自動更新されます。",
      "1": "マスク済みの一致項目と位置を確認し、誤検出を保持します。入力内の文字を選んで手動のマスキング範囲も追加できます。",
      "2": "置換方法を選び、出力全体を確認してコピーします。保持した項目は別に集計されます。"
    },
    "dataTitle": "どのような情報を検出できますか？",
    "dataBody": "一般的なメール、国際・北米の電話、中国本土の携帯番号、IPv4、Luhn 検証を通過した 13–19 桁のカード候補、Bearer/Basic 認証情報、JWT、一部の接頭辞付き API キー、password/secret/token フィールドに対応します。IPv6 と全事業者のキー形式を網羅するものではありません。",
    "privacyTitle": "テキストはこのタブの外へ送信されますか？",
    "privacyBody": "入力、一致項目、出力はこのタブのメモリにのみ保持し、アップロード、ログ出力、ブラウザーストレージへの保存は行いません。これらのツールではアプリの Google Analytics 追跡を無効にしています。ホスティング側の計測は別途設定されます。「すべてクリア」で入力と設定をリセットできます。アプリ資源の読み込みには通信が発生します。",
    "faqTitle": "よくある質問",
    "faq": {
      "0": {
        "question": "自動検出で個人情報をすべて見つけられますか？",
        "answer": "いいえ。名前、特殊な形式、文脈に依存する情報、対応ルール外の情報は見落とすことがあります。共有前に出力全体を必ず確認してください。"
      },
      "1": {
        "question": "保持を選ぶとどうなりますか？",
        "answer": "その候補は出力に残ります。確認欄にはマスキングしていない一致項目の数が表示されます。同じ値の別の出現箇所は個別に選べますが、重なる範囲は統合されます。"
      },
      "2": {
        "question": "一部マスキングでは何が残りますか？",
        "answer": "カードは末尾 4 桁、電話は末尾 2 桁、IPv4 は先頭 2 オクテットを残します。メールの詳細は隠し、認証情報と手動範囲には完全なラベルを使います。一部マスキングは情報の一部を開示します。"
      },
      "3": {
        "question": "オフラインで利用できますか？",
        "answer": "オンラインで「オフライン利用を準備」を実行すると、現在の言語のページとアプリ資源をキャッシュできます。その後はこのブラウザーで主要な処理をオフライン実行できます。入力や出力はキャッシュしません。"
      }
    }
  }
},
file: {
  "story": {
    "paragraphs": [
      "問題を解決するために、ファイルを丸ごと共有することがあります。テクニカルサポートに送るサーバーログ、ほかの開発者と一緒に確認する設定ファイル、同僚に頼まれてエクスポートした業務データなどです。",
      "ところが、こうしたファイルには、相手が必要とする以上の情報が含まれがちです。数百行、時には数千行の中に、メールアドレスや API キー、アクセストークンなどの機密情報が紛れ込んでいることもあります。一行ずつ確認するには時間がかかり、見落としも起こります。",
      "元のファイルを別のサーバーに送らずに、共有の準備を済ませたいと考えました。機密情報を取り除くために、その情報が入ったファイルを先にアップロードするのは、どこか本末転倒です。",
      "そこで Sensitive File Redactor を作りました。ブラウザー内で機密情報を見つけて伏せる作業を手助けします。処理したファイルの内容は、相手に渡す前に自分で確認できます。",
      "共有するのは必要な情報だけ。あとは手元に。"
    ]
  },
  "name": "機密ファイルのマスキング",
  "description": "テキスト、データ、Word、Excel の機密情報をローカルでマスキングします。実際の一致項目を確認し、検証済みの出力を保存できます。Office の再構築には同意が必要です。",
  "seoTitle": "ファイルの機密情報をローカルでマスキング | Webify",
  "seoDescription": "TXT、MD、LOG、JSON、CSV、DOC/DOCX、XLS/XLSX をローカルでスキャン。一致項目と Office の互換性変更を確認し、検証済みのファイルをダウンロードできます。",
  "keywords": "機密 ファイル マスキング 文書 Word Excel CSV JSON ログ プライバシー",
  "detail": "ローカルのファイル処理",
  "badge": "",
  "facts": {
    "input": "TXT、MD、LOG、JSON、CSV、DOC、DOCX、XLS、XLSX のうち 1 ファイル。内容から形式を検証します。",
    "output": "テキスト・データは元の形式。DOCX は再構築、XLS/XLSX はデータのみ。旧 DOC は同意後に新しい DOCX に変換します。",
    "how": "ファイルを選んでスキャンし、保持・マスキングと互換性の注意を確認します。再構築に同意して適用・検証し、保存します。",
    "limitations": "入力 10 MiB、UTF-16 コード単位で 200 万、構造化セグメントごとに 50 万、一致 1 万、セル 10 万、シート 64 枚。ZIP 展開合計 64 MiB、各項目 12 MiB、圧縮比 200。処理は 30 秒でタイムアウトします。非対応オブジェクトやレイアウトは失われる場合があり、画像 OCR は行いません。"
  },
  "content": {
    "aboutTitle": "機密ファイルのマスキングとは？",
    "aboutBody": "共有前にファイル内の個人情報を削除したり隠したりする処理です。テキスト用と同じ検出ルールに、形式別の読み込み、位置対応、安全な書き出し、出力検証を組み合わせています。",
    "howTitle": "ファイルから機密情報を取り除く手順",
    "steps": {
      "0": "ファイルを 1 つ選んでローカルでスキャンします。マスク済み値、信頼度、実際の行、JSON パス、セル、段落を確認します。",
      "1": "誤検出を保持するか、すべてをマスキング対象にします。注意を読み、必要に応じて Office 再構築、DOC から DOCX への変換、JSON の型変更に同意します。",
      "2": "マスキングを適用します。出力を再解析・検証してからダウンロードを有効にします。共有前にファイル全体を確認してください。"
    },
    "dataTitle": "対応するファイル形式",
    "dataBody": "TXT、MD、LOG は対応する UTF-8/UTF-16、BOM、改行を保持します。JSON は未変更の書式、重複キー、数値表記を保持します。CSV はセルと引用符を扱い、数式の接頭辞を無害化します。DOCX は基本段落、表、太字・斜体・下線を再構築し、ヘッダー、フッター、脚注、文末脚注を本文に追加します。DOC は抽出した本文を新しい DOCX にします。XLSX と BIFF8 XLS は非表示シートを含むデータを再構築し、数式や追加オブジェクトを削除します。",
    "privacyTitle": "ファイルはアップロードされますか？",
    "privacyBody": "いいえ。解析、検出、確認、書き出しはこのブラウザー内で行います。内容や名前は API、analytics、ログ、ストレージへ送信しません。明示的にダウンロードしたときだけ出力を保存します。オフライン準備はアプリ資源と空のページのみをキャッシュします。",
    "faqTitle": "よくある質問",
    "faq": {
      "0": {
        "question": "複雑な Office ファイルでも見落としはありますか？",
        "answer": "あります。確認対象のテキストにも見落としがあり、画像や非対応のオブジェクトは抽出・OCR しません。再構築では元のパッケージをコピーせず、未確認のオブジェクト、属性、関連付け、履歴を削除します。すべての個人情報を特定できる保証はありません。"
      },
      "1": {
        "question": "元のファイルと見た目は同じですか？",
        "answer": "いいえ。DOCX は基本段落、表、簡単な文字書式を保持し、ヘッダーと注釈領域を本文へ移します。表計算はセル位置と対応する型を保持し、数式をキャッシュ値に変換します。グラフ、コメント、リンク、名前などを削除するため、同意が必要です。"
      },
      "2": {
        "question": "JSON と CSV の有効性はどう確認しますか？",
        "answer": "JSON は AST の位置と文字列のエスケープを使います。未変更の数値や真偽値は型を保持し、非文字列のマスキングは同意後に文字列化します。CSV はパーサー、引用符処理、数式接頭辞の保護を使います。出力は再解析します。"
      },
      "3": {
        "question": "暗号化、破損、大きすぎるファイルはどうなりますか？",
        "answer": "署名、解析、文字コード、展開、資源上限の検証に失敗した場合は拒否します。元のファイルをマスキング済みとして保存する処理はありません。取り消しや別ファイルの選択ができます。"
      }
    }
  }
},
ui: { ...redactionRuntime["ja"], ...{
  "noUpload": "アップロード不要",
  "options": "マスキング設定",
  "detectionTypes": "検出対象",
  "types": {
    "email": "メールアドレス",
    "phone": "電話番号",
    "ip": "IPv4 アドレス",
    "card": "クレジットカード番号",
    "token": "API キー / トークン"
  },
  "style": "置換方法",
  "styles": {
    "replace": "[REDACTED] に置換",
    "partial": "一部マスキング",
    "custom": "任意の文字列に置換"
  },
  "replacementLabel": "置換テキスト",
  "replacementPlaceholder": "例：[非公開]",
  "chooseType": "検出対象を 1 つ以上選んでください。",
  "textWorkspace": "機密テキストのマスキング作業領域",
  "inputText": "入力テキスト",
  "outputText": "マスキング後のテキスト",
  "textPlaceholder": "メール：hello@example.com\n電話：+1 415-555-0123\nIP アドレス：192.168.1.100\nAPI キー：sk-example-not-real",
  "characters": "文字数：{count}",
  "copy": "コピー",
  "copyResult": "結果をコピー",
  "matchesPending": "一致数：—",
  "readOnly": "読み取り専用",
  "redactText": "テキストをマスキング",
  "clearAll": "すべてクリア",
  "workflow": "ファイルのマスキング手順",
  "steps": {
    "upload": "選択",
    "configure": "設定",
    "review": "確認",
    "export": "書き出し"
  },
  "fileWorkspace": "機密ファイルのマスキング作業領域",
  "dropFile": "ここにファイルをドロップ",
  "browseFiles": "ファイルを選ぶ",
  "supportedFormats": "対応形式：{formats}",
  "replaceFile": "ファイルを変更",
  "removeFile": "削除",
  "unsupported": "非対応のファイル形式です。TXT、MD、LOG、JSON、CSV、DOC、DOCX、XLS、XLSX を選んでください。",
  "emptyFile": "空のファイルです。データを含むファイルを選んでください。",
  "selectionError": "ファイルを選択できませんでした。もう一度選んでください。",
  "oneFile": "ファイルは 1 つずつ選んでください。",
  "scan": "機密情報をスキャン",
  "reviewTitle": "一致項目の確認",
  "notScanned": "未スキャン",
  "scanning": "機密情報をスキャン中…",
  "reviewStates": {
    "empty": "ファイルを選んで開始します。"
  },
  "redactMatch": "マスキング",
  "keepMatch": "保持",
  "apply": "マスキングを適用",
  "exportTitle": "書き出し",
  "originalName": "元のファイル名",
  "outputName": "出力ファイル名",
  "noFile": "ファイル未選択",
  "download": "マスキング済みファイルをダウンロード",
  "anotherFile": "別のファイルを選ぶ",
  "related": "関連するプライバシーツール"
} }
},
"es": {
text: {
  "story": {
    "paragraphs": [
      "La IA forma parte de nuestro trabajo diario como desarrolladores. Cuando algo falla, una de las formas más rápidas de pedir ayuda es pegar un mensaje de error, un archivo de configuración o unas líneas de registro en un chat de IA.",
      "Cuando te concentras en corregir un fallo, es fácil pasar por alto lo que contiene ese texto. Junto con la descripción del problema puedes acabar compartiendo una clave de API, un token de acceso, una dirección de correo electrónico u otros datos sensibles.",
      "Revisar cientos de líneas a mano resulta tedioso. Y subir un texto con datos sensibles a otro servicio en línea solo para ocultarlos tampoco tiene mucho sentido.",
      "Por eso creamos Sensitive Text Redactor. Te ayuda a identificar y ocultar datos sensibles directamente en el navegador. Así puedes revisar el texto antes de compartirlo con una herramienta de IA, una comunidad técnica o cualquier otra persona.",
      "Comparte el problema, no tus secretos."
    ]
  },
  "name": "Ocultar datos sensibles en texto",
  "description": "Detecta y oculta información sensible localmente antes de compartir texto. Revisa coincidencias, conserva falsos positivos y añade tus propios rangos.",
  "seoTitle": "Ocultar datos sensibles en texto de forma local | Webify",
  "seoDescription": "Oculta correos, teléfonos, IPv4, tarjetas validadas con Luhn y credenciales comunes en el navegador. Revisa coincidencias, selecciona rangos y copia el resultado real.",
  "keywords": "texto datos sensibles ocultar correo teléfono IP tarjeta clave API token privacidad",
  "detail": "Ocultación local de texto",
  "badge": "",
  "facts": {
    "input": "Texto sin formato, incluidos Unicode, espacios y saltos de línea.",
    "output": "Texto con [REDACTED], una máscara según el tipo o una sustitución personalizada. Las coincidencias marcadas para conservar permanecen visibles.",
    "how": "Introduce texto, elige reglas y estilo, revisa coincidencias o añade una selección y copia el resultado.",
    "limitations": "Hasta 2 millones de unidades UTF-16 y 10.000 coincidencias. Solo IPv4. La detección puede omitir información: revisa toda la salida. Una máscara parcial conserva algunos caracteres."
  },
  "content": {
    "aboutTitle": "¿Qué es la ocultación de datos sensibles en texto?",
    "aboutBody": "Consiste en eliminar o enmascarar detalles privados antes de compartir mensajes, solicitudes de soporte, registros o documentos. El navegador detecta candidatos y mantiene separadas la detección y tus decisiones de revisión.",
    "howTitle": "Cómo ocultar información sensible",
    "steps": {
      "0": "Introduce texto y elige los tipos de datos. El resultado se actualiza tras una pausa breve.",
      "1": "Revisa coincidencias enmascaradas y sus ubicaciones. Conserva falsos positivos o selecciona texto de entrada para añadir una ocultación manual.",
      "2": "Elige el estilo, comprueba toda la salida y copia el resultado real. Las coincidencias conservadas se cuentan por separado."
    },
    "dataTitle": "¿Qué datos se pueden detectar?",
    "dataBody": "Correos comunes; teléfonos internacionales, norteamericanos y móviles de China continental; IPv4; candidatos de tarjeta de 13–19 dígitos con validación Luhn; credenciales Bearer/Basic, JWT, ciertos prefijos de clave API y campos password/secret/token. No se cubren IPv6 ni todos los formatos de proveedores.",
    "privacyTitle": "¿Sale el texto de esta pestaña?",
    "privacyBody": "La entrada, las coincidencias y la salida permanecen en la memoria de esta pestaña. No se suben, registran ni guardan en el almacenamiento del navegador. El seguimiento de Google Analytics de la aplicación está desactivado en estas rutas. La medición del alojamiento se configura por separado. Borrar todo elimina el texto y restablece las opciones. Cargar los recursos de la aplicación sigue usando la red.",
    "faqTitle": "Preguntas frecuentes",
    "faq": {
      "0": {
        "question": "¿La detección encontrará toda la información privada?",
        "answer": "No. Puede omitir nombres, formatos inusuales, datos que dependan del contexto e información ajena a las reglas disponibles. Revisa siempre todo el resultado antes de compartir."
      },
      "1": {
        "question": "¿Qué hace Conservar?",
        "answer": "Deja ese candidato en la salida. El panel muestra cuántas coincidencias no se han ocultado. Las apariciones repetidas son decisiones separadas, excepto cuando sus rangos se solapan."
      },
      "2": {
        "question": "¿Qué conserva la máscara parcial?",
        "answer": "Las tarjetas conservan los últimos cuatro dígitos, los teléfonos los últimos dos y las direcciones IPv4 los dos primeros octetos. Se ocultan los detalles del correo; las credenciales y selecciones manuales usan una etiqueta completa. Una máscara parcial sigue revelando información."
      },
      "3": {
        "question": "¿Funciona sin conexión?",
        "answer": "Pulsa Preparar uso sin conexión mientras tengas red para guardar los recursos y páginas del idioma actual. Después, el procesamiento principal funciona sin conexión en este navegador. La caché contiene código y páginas públicas vacías, nunca tus entradas ni resultados."
      }
    }
  }
},
file: {
  "story": {
    "paragraphs": [
      "A veces, para resolver un problema hay que compartir un archivo entero. Puede ser un registro del servidor que pide el equipo de soporte, un archivo de configuración para revisar con otro desarrollador o datos exportados que necesita una compañera de trabajo.",
      "Estos archivos suelen contener más información de la que necesita quien los recibe. Entre cientos o miles de líneas pueden pasar inadvertidos direcciones de correo electrónico, claves de API, tokens de acceso y otros datos sensibles. Revisar cada línea lleva tiempo y es fácil que algo se escape.",
      "Queríamos poder preparar un archivo para compartirlo sin enviar su contenido original a otro servidor. Al fin y al cabo, subir un archivo con datos sensibles solo para ocultarlos tiene poco sentido.",
      "Por eso creamos Sensitive File Redactor. Te ayuda a identificar y ocultar datos sensibles en el propio navegador, para que puedas revisar el archivo procesado antes de compartirlo.",
      "Comparte lo necesario. Mantén el resto en privado."
    ]
  },
  "name": "Ocultar datos sensibles en archivos",
  "description": "Oculta información sensible en archivos de texto, datos, Word y Excel de forma local. Revisa coincidencias reales y descarga una salida validada; la reconstrucción de Office requiere confirmación.",
  "seoTitle": "Ocultar datos sensibles en archivos de forma local | Webify",
  "seoDescription": "Analiza y oculta datos en TXT, MD, LOG, JSON, CSV, DOC/DOCX y XLS/XLSX localmente. Revisa coincidencias y cambios de compatibilidad de Office antes de descargar una salida validada.",
  "keywords": "archivo datos sensibles ocultar documento Word Excel CSV JSON registro privacidad",
  "detail": "Ocultación local de archivos",
  "badge": "",
  "facts": {
    "input": "Un archivo TXT, MD, LOG, JSON, CSV, DOC, DOCX, XLS o XLSX cuyo formato se comprueba por el contenido.",
    "output": "Texto y datos en el formato original; DOCX reconstruido o XLS/XLSX solo con datos. El DOC antiguo pasa a un DOCX nuevo con confirmación.",
    "how": "Selecciona, analiza localmente, revisa decisiones y avisos, confirma la reconstrucción, aplica los cambios, valida y descarga.",
    "limitations": "Entrada de 10 MiB; 2 millones de unidades UTF-16; 500.000 por segmento estructurado; 10.000 coincidencias; 100.000 celdas y 64 hojas. ZIP: 64 MiB expandidos, 12 MiB por entrada y relación 200. Límite de 30 segundos por tarea. Puede perderse diseño y objetos no admitidos. No hay OCR de imágenes."
  },
  "content": {
    "aboutTitle": "¿Qué es la ocultación de datos sensibles en archivos?",
    "aboutBody": "Elimina o enmascara información privada antes de compartir un archivo. Usa las mismas reglas que el editor de texto y añade lectores por formato, ubicaciones, escritura segura y validación de salida.",
    "howTitle": "Cómo eliminar información sensible de archivos",
    "steps": {
      "0": "Selecciona un archivo y analízalo localmente. Revisa valores enmascarados, confianza y la línea, ruta JSON, celda o párrafo real.",
      "1": "Conserva falsos positivos o selecciona todas las coincidencias. Lee los avisos y confirma la reconstrucción de Office, la conversión DOC a DOCX o los cambios de tipo JSON cuando se soliciten.",
      "2": "Aplica los cambios. La herramienta vuelve a abrir y comprobar la salida antes de habilitar la descarga. Revisa todo el archivo antes de compartir."
    },
    "dataTitle": "Formatos de archivo admitidos",
    "dataBody": "TXT, MD y LOG conservan UTF-8/UTF-16 admitidos, BOM y saltos de línea. JSON conserva formato, claves duplicadas y números no modificados. CSV conserva celdas y protege prefijos de fórmula. DOCX reconstruye párrafos, tablas y negrita/cursiva/subrayado básicos; encabezados, pies y notas se añaden al cuerpo. DOC extrae el cuerpo a un DOCX nuevo. XLSX y XLS BIFF8 reconstruyen datos, incluidas hojas ocultas, y eliminan fórmulas y objetos adicionales.",
    "privacyTitle": "¿Se sube mi archivo?",
    "privacyBody": "No. La lectura, detección, revisión y exportación se realizan en este navegador. El contenido y los nombres no se envían a API, analytics, registros ni almacenamiento. Solo una descarga explícita escribe la salida. La preparación sin conexión guarda recursos y páginas vacías, no documentos.",
    "faqTitle": "Preguntas frecuentes",
    "faq": {
      "0": {
        "question": "¿Puede quedar información privada en un Office complejo?",
        "answer": "La detección puede omitir datos del texto revisado. Las imágenes y los objetos no admitidos no se extraen ni pasan por OCR. La reconstrucción elimina objetos, propiedades, relaciones e historial no revisados en lugar de copiar el paquete original. Esto no garantiza que se identifique todo detalle privado."
      },
      "1": {
        "question": "¿Será idéntico al original?",
        "answer": "No. DOCX conserva párrafos, tablas y formato de caracteres básico; encabezados y notas pasan al cuerpo. Las hojas de cálculo conservan posiciones y tipos admitidos; las fórmulas se sustituyen por valores almacenados. Se eliminan gráficos, comentarios, enlaces, nombres y otros extras. Debes confirmar los cambios."
      },
      "2": {
        "question": "¿Cómo se mantiene válido el JSON y CSV?",
        "answer": "JSON usa offsets del AST y codificación segura de cadenas. Los números y booleanos no modificados conservan su tipo; ocultar un valor no textual lo convierte en texto solo tras confirmarlo. CSV usa un parser, comillas correctas y protección contra fórmulas. La salida se analiza de nuevo."
      },
      "3": {
        "question": "¿Qué ocurre con archivos cifrados, dañados o demasiado grandes?",
        "answer": "Se rechazan si no superan la comprobación de firma, lectura, codificación, descompresión o recursos. Nunca se descarga el original como si estuviera ocultado. Puedes cancelar o elegir otro archivo."
      }
    }
  }
},
ui: { ...redactionRuntime["es"], ...{
  "noUpload": "Sin subidas",
  "options": "Opciones de ocultación",
  "detectionTypes": "Tipos de detección",
  "types": {
    "email": "Correos electrónicos",
    "phone": "Números de teléfono",
    "ip": "Direcciones IPv4",
    "card": "Números de tarjeta",
    "token": "Claves / Tokens de API"
  },
  "style": "Estilo de sustitución",
  "styles": {
    "replace": "Sustituir por [REDACTED]",
    "partial": "Máscara parcial",
    "custom": "Sustitución personalizada"
  },
  "replacementLabel": "Texto de sustitución",
  "replacementPlaceholder": "p. ej., [PRIVADO]",
  "chooseType": "Selecciona al menos un tipo de detección.",
  "textWorkspace": "Área de ocultación de datos en texto",
  "inputText": "Texto de entrada",
  "outputText": "Texto con datos ocultos",
  "textPlaceholder": "Correo: hello@example.com\nTeléfono: +1 415-555-0123\nDirección IP: 192.168.1.100\nClave de API: sk-example-not-real",
  "characters": "Caracteres: {count}",
  "copy": "Copiar",
  "copyResult": "Copiar resultado",
  "matchesPending": "Coincidencias: —",
  "readOnly": "Solo lectura",
  "redactText": "Ocultar datos del texto",
  "clearAll": "Borrar todo",
  "workflow": "Flujo de ocultación en archivos",
  "steps": {
    "upload": "Seleccionar",
    "configure": "Configurar",
    "review": "Revisar",
    "export": "Exportar"
  },
  "fileWorkspace": "Área de ocultación de datos en archivos",
  "dropFile": "Arrastra y suelta un archivo aquí",
  "browseFiles": "Buscar archivos",
  "supportedFormats": "Formatos admitidos: {formats}",
  "replaceFile": "Cambiar archivo",
  "removeFile": "Quitar",
  "unsupported": "Tipo de archivo no admitido. Elige un TXT, MD, LOG, JSON, CSV, DOC, DOCX, XLS o XLSX.",
  "emptyFile": "El archivo está vacío. Elige uno que contenga datos.",
  "selectionError": "No se pudo seleccionar el archivo. Vuelve a elegirlo.",
  "oneFile": "Elige un archivo cada vez.",
  "scan": "Buscar datos sensibles",
  "reviewTitle": "Revisar coincidencias",
  "notScanned": "Sin analizar",
  "scanning": "Buscando datos sensibles…",
  "reviewStates": {
    "empty": "Selecciona un archivo para empezar."
  },
  "redactMatch": "Ocultar",
  "keepMatch": "Conservar",
  "apply": "Aplicar ocultación",
  "exportTitle": "Exportar",
  "originalName": "Nombre del archivo original",
  "outputName": "Nombre del archivo de salida",
  "noFile": "Ningún archivo seleccionado",
  "download": "Descargar archivo con datos ocultos",
  "anotherFile": "Procesar otro archivo",
  "related": "Herramientas de privacidad relacionadas"
} }
}
}
