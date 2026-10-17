import type { ToolCategorySlug } from '~/data/tool-categories'
import type { HomeCategory } from '~/data/home-categories'
import type { ToolId } from '~/data/tools'
import type { DeepString } from './translate'

const plural = (one: string, other: string) => ({ one, other })

export const en = {
  common: {
    home: 'Home',
    breadcrumb: 'Breadcrumb',
    cancel: 'Cancel',
    download: 'Download',
    replace: 'Replace',
    replaceImage: 'Replace image',
    replaceVideo: 'Replace video',
    clear: 'Clear',
    clearFilters: 'Clear filters',
    preview: 'Preview',
    close: 'Close',
    processing: 'Processing…',
    processingImage: 'Processing image…',
    readingImage: 'Reading image…',
    readingVideo: 'Reading video…',
    readingMetadata: 'Reading metadata…',
    readingPdf: 'Reading PDF…',
    soon: 'Soon',
    comingSoon: 'Coming soon',
    processedLocally: 'Processed locally',
    done: 'Done',
    back: 'Back',
    tryAgain: 'Try again',
    loading: 'Loading…',
    popularity: 'Tool opens: {value}',
    popularityNew: 'New',
    toolCount: plural('{count} tool', '{count} tools'),
    availableToolCount: plural('{count} available tool', '{count} available tools'),
    comingToolCount: plural('{count} coming soon', '{count} coming soon'),
    fileCount: plural('{count} file', '{count} files'),
    pageCount: plural('{count} page', '{count} pages'),
    pdfCount: plural('{count} PDF', '{count} PDFs'),
    pdfFileCount: plural('{count} PDF file', '{count} PDF files'),
    fieldCount: plural('{count} field', '{count} fields'),
    frameCount: plural('{count} frame', '{count} frames'),
    regionCount: plural('{count} redaction region', '{count} redaction regions'),
    originalPreview: 'Original preview of {name}',
    previewOriginalNamed: 'Preview original image: {name}',
    previewProcessed: 'Preview processed image',
    processedImage: 'Processed image',
    jpegPngWebp: 'JPEG, PNG, and WebP',
    outputFormat: 'Output format',
    formatsJpgPngWebp: 'JPG · PNG · WebP',
  },
  nav: {
    language: 'Language',
    languageCurrent: 'Language: {name}',
    tools: 'Tools',
    allTools: 'All Tools',
    terms: 'Terms',
    privacy: 'Privacy',
    privacyPolicy: 'Privacy Policy',
    about: 'About',
    faq: 'FAQ',
    aboutUs: 'About Us',
    homeAria: 'Webify.tools home',
    mainNav: 'Main navigation',
    mobileNav: 'Mobile navigation',
    footerTagline: 'Fast browser utilities. Built for fast, private browser-based workflows.',
    footerPrivacy: 'Files processed locally in your browser',
  },
  home: {
    seoTitle: 'Free Online Image, PDF & Video Tools | Webify',
    seoDescription: 'Free online tools to compress images, convert formats, merge PDFs, and more. Simple, fast browser-based utilities for everyday tasks.',
    localBadge: 'Local file processing · No file uploads',
    titleBefore: 'Free Online Image, PDF & Video Tools. ',
    titleAccent: 'All in Webify.',
    subtitle: 'Compress images, convert formats, extract video frames, redact screenshots, and merge or split PDFs — all in your browser.',
    filterTools: 'Filter tools',
    all: 'All',
    emptyTitle: 'No matching tools found',
    emptyBody: 'Try searching for image, video, or frames.',
    featuredDescription: 'A selection of useful tools for everyday file tasks.',
    comingSoonDescription: 'These tools are in development and cannot process files yet.',
    privacyKicker: 'Privacy First',
    privacyTitle: 'Your files stay yours.',
    privacyBody: 'Current file tools run on your device. The website still uses the network to load pages and resources.',
    noAccount: 'No Account Required',
    noAccountBody: 'Use available tools without signing in or creating an account.',
    learnPrivacy: 'Learn about our privacy',
    localProcessing: 'Local Processing',
    localProcessingBody: 'Selected images, videos, and PDFs are processed in this browser tab without uploading their contents.',
    fastByDesign: 'No Upload Queue',
    fastByDesignBody: 'Processing runs on your device. Speed depends on your browser and file size.',
    upcomingTitle: 'Explore more utilities',
    upcomingBody: 'Upcoming and experimental client-side tools built for everyday productivity.',
    comingNext: 'Coming next',
    wip: 'Wip',
    feedbackTitle: 'Have a tool idea?',
    feedbackBody: 'Tell us what you need. Your suggestions help shape what we build next.',
    suggestCta: 'Suggest a tool',
    sponsor: 'Sponsor',
    sponsorBody: 'Support free, private web tools',
    sponsorGithub: 'Sponsor on GitHub',
    sponsoredPlacement: 'Sponsored Placement',
    adReserved: 'Ad space reserved',
    upcoming: {
      json: 'JSON Formatter',
      base64: 'Base64 Encoder',
      palette: 'Palette Extractor',
      qr: 'QR Generator',
      markdown: 'Markdown to HTML',
      favicon: 'Favicon Generator',
      css: 'CSS Minifier',
      uuid: 'UUID Generator',
    },
  },
  faq: {
    seoTitle: 'FAQ | Webify.tools',
    seoDescription: 'Answers to common questions about Webify.tools, local file processing, privacy, browser support, and file compatibility.',
    title: 'Frequently Asked Questions',
    breadcrumb: 'FAQ',
    lead: 'Quick answers about Webify, local file processing, privacy, browser support, and common tool behavior.',
    links: {
      privacy: 'Learn more in our Privacy Policy',
      exifViewer: 'EXIF Viewer',
      removeMetadata: 'Remove Metadata',
      screenshotRedactor: 'Open Screenshot Redactor',
      email: 'Email me',
    },
    general: {
      title: 'General',
      whatIsWebify: {
        question: 'What is Webify.tools?',
        answer: 'Webify.tools is a collection of focused browser utilities for working with images, videos, documents, privacy, metadata, and other everyday web tasks. The goal is to keep each tool fast, simple, and focused, with browser-based processing where practical.',
      },
      account: {
        question: 'Do I need an account to use Webify?',
        answer: 'The current public tools can be used without signing in or creating an account. Open a tool and start working with your files.',
      },
    },
    filesPrivacy: {
      title: 'Files & Privacy',
      uploads: {
        question: 'Do my files get uploaded?',
        answer: 'Current local file tools process selected files directly in your browser instead of uploading their contents to Webify servers. Loading pages and resources still makes normal network requests, so local file processing does not mean the website receives no data.',
      },
      storage: {
        question: 'Are my files stored by Webify?',
        answer: `Current local file tools do not intentionally store your input files or generated outputs on Webify servers. Results held in memory are discarded when you leave the tool; downloads remain where you save them.

The browser remembers your language and recent-tool paths. Infrastructure logs and any enabled account or analytics services are separate from file contents.`,
      },
      metadata: {
        question: 'What happens to file metadata?',
        answer: `Behavior depends on the tool. EXIF Viewer reads metadata locally; Remove Metadata removes nonessential metadata and may retain a color profile or display orientation.

Image conversion, resizing, HEIC to JPG, JPEG/WebP compression, and Screenshot Redactor re-encode pixels without copying the original EXIF, GPS, XMP, or IPTC. Lossless PNG optimization may retain metadata, and PDF merge/split are not metadata-removal tools.

Keep the original file if metadata matters to you.`,
      },
    },
    compatibility: {
      title: 'Compatibility',
      browsers: {
        question: 'Which browsers are supported?',
        answer: 'Webify is designed for modern browsers. Some tools depend on Web Workers, Canvas or OffscreenCanvas, WebAssembly, and modern file APIs. Support varies by browser and version, and a particular tool or format may be unavailable.',
      },
      largeFiles: {
        question: 'Why can a large file fail to process?',
        answer: 'Local processing uses your own device and browser. Very large images, videos, PDFs, or documents can exceed available memory, Canvas dimensions, or other browser limits. Try a smaller file or a device with more memory.',
      },
      mobile: {
        question: 'Does Webify work on mobile?',
        answer: 'Webify has responsive layouts for modern mobile browsers. Tool and format support still depend on the browser and device; large or compute-heavy files may work better on desktop hardware.',
      },
      offline: {
        question: 'Does Webify work offline?',
        answer: 'Full offline use is not currently supported. Some local processing may continue in an already-loaded tool, but opening the site or loading uncached scripts, codecs, and other resources can require a network connection.',
      },
    },
    toolBehavior: {
      title: 'Tool Behavior',
      redactor: {
        question: 'Is Screenshot Redactor safe for sensitive information?',
        answer: `For sensitive information, use Solid redaction: it replaces the selected area with an opaque color. Blur and Pixelate visually obscure details and may leave information readable, so they should not be treated as equally strong protection.

Redactions are rasterized into the exported image. Cover all sensitive areas and inspect the exported file before sharing it; Webify does not guarantee that every redaction is complete or sufficient for your purpose.`,
      },
      formats: {
        question: 'Why are some file formats not supported?',
        answer: 'Webify prioritizes formats that can be processed reliably and locally in a browser. Some formats need unavailable browser features, complex codecs, proprietary or legacy support, or server-side processing. Check each tool for its accepted input and output formats.',
      },
    },
    feedback: {
      title: 'Feedback',
      requestTool: {
        question: 'How can I request a new tool?',
        answer: 'Send me an email and tell me what you would like Webify to build next. Describe the task, the file formats involved, and what would make the tool useful to you.',
      },
    },
  },
  about: {
    seoTitle: 'About Webify.tools',
    seoDescription: 'Learn why Webify.tools exists, how its browser-based tools are built, and follow the independent development of Webify on X.',
    title: 'About Webify.tools',
    lead: 'Small tools. Useful immediately.',
    intro: 'Webify.tools is a collection of fast, focused browser utilities for everyday tasks — working with images, videos, documents, privacy, metadata, and more.',
    idea: 'The idea is simple: a tool should do one job well, open quickly, and stay out of your way.',
    local: 'Webify\'s current file tools process files directly in your browser, so you can complete simple tasks without sending your files somewhere else first.',
    whyTitle: 'Why Webify',
    whyBody: 'A lot of online utility sites have gradually become heavier: more accounts, more popups, more redirects, more waiting, and more reasons to upload your files. Webify is being built in the opposite direction.',
    stripLocalTitle: 'Local-first',
    stripLocalBody: 'Browser-based processing',
    stripFocusedTitle: 'Focused',
    stripFocusedBody: 'One tool, one clear job',
    stripIndependentTitle: 'Independent',
    stripIndependentBody: 'Built without unnecessary complexity',
    principleFastTitle: 'Fast',
    principleFastBody: 'Open quickly and get straight to the task.',
    principleSimpleTitle: 'Simple',
    principleSimpleBody: 'Clear interfaces with fewer unnecessary steps.',
    principleLocalTitle: 'Local-first',
    principleLocalBody: 'Keep processing in the browser when practical.',
    principleFocusedTitle: 'Focused',
    principleFocusedBody: 'Each tool should do one job well.',
    philosophy: 'Not every tool needs a backend.\nNot every workflow needs AI.\n\nSometimes the best tool is just a small piece of software that does exactly what you asked.',
    independentTitle: 'Built independently',
    independentLead: 'Webify.tools is an independent project built and maintained by {name}, a solo developer.',
    independentPersonal: 'I build tools around problems I actually encounter, then improve them based on real usage and feedback.',
    independentGoal: 'Webify will keep growing, but the goal is not to become an enormous all-in-one application. The goal is to build a useful collection of focused tools that remain simple to use.',
    makerRole: 'Solo developer',
    makerLocation: 'Xi\'an, China',
    makerNote: 'Building Webify.tools and other independent products.',
    followTitle: 'Follow the build',
    followCta: 'Follow {name} on X',
    moreFromWalter: 'More from Walter',
    followPending: 'The public X profile link is not published yet.',
    suggestTitle: 'Have an idea for Webify?',
    suggestBody: 'Send me an email and tell me what you\'d like to see next.',
    suggestCta: 'Email me',
    suggestPending: 'A public email address is not published yet.',
  },
  categories: {
    'popular-tools': {
      name: 'Featured Tools',
      description: 'A selection of useful browser tools chosen by Webify for everyday file tasks.',
      short: 'Featured',
      hint: 'Quick edits',
    },
    'image-tools': {
      name: 'Image Tools',
      description: 'Compress, resize, and convert images directly in your browser.',
      short: 'Image',
      hint: 'Process PNG, JPG, WebP, and HEIC',
    },
    'document-tools': {
      name: 'Document Tools',
      description: 'Merge and split PDFs directly in your browser.',
      short: 'Document',
      hint: 'Merge and split PDFs',
    },
    'text-tools': {
      name: 'Text Tools',
      description: 'Count words, characters, and reading time in text directly in your browser.',
      short: 'Text',
      hint: 'Words and characters',
    },
    'video-tools': {
      name: 'Video Tools',
      description: 'Extract JPEG frames from videos directly in your browser.',
      short: 'Video',
      hint: 'Browser-supported video formats',
    },
    'privacy-tools': {
      name: 'Privacy Tools',
      description: 'Hide sensitive information and clean private data before you share your files.',
      short: 'Privacy',
      hint: 'Redact and clean files',
    },
    'metadata-tools': {
      name: 'Metadata Tools',
      description: 'Inspect EXIF, GPS, and other image metadata in your browser.',
      short: 'Metadata',
      hint: 'EXIF and GPS',
    },
  },
  // Homepage taxonomy copy. Display names for `homeCategories` ids, independent
  // from the URL category copy above.
  homeCategories: {
    image: {
      name: 'Image Tools',
      description: 'Compress, resize, and convert images directly in your browser.',
      short: 'Image',
      hint: 'Process PNG, JPG, WebP, and HEIC',
    },
    document: {
      name: 'Document Tools',
      description: 'Merge and split PDFs directly in your browser.',
      short: 'Document',
      hint: 'Merge and split PDFs',
    },
    privacy: {
      name: 'Privacy Tools',
      description: 'Redact sensitive areas and clean private data before you share your files.',
      short: 'Privacy',
      hint: 'Redact and clean files',
    },
    others: {
      name: 'Other Tools',
      description: 'More utilities for video, metadata, and everyday file tasks.',
      short: 'Others',
      hint: 'Video, metadata, and more',
    },
  },
  toolFacts: {
    title: '{name}: formats and usage',
    input: 'Input formats',
    output: 'Output',
    how: 'How to use',
    privacy: 'File privacy',
    limitations: 'Limitations',
    localProcessing: 'Selected files are read and processed in this browser tab. Their contents are not uploaded. Current tools need no account. An internet connection is needed to load pages and any processing resources not already cached.',
  },
  tools: {
    'exif-viewer': {
      facts: {
        input: 'JPEG, PNG, and WebP.',
        output: 'An on-page preview and available metadata fields; no converted file.',
        how: 'Choose one image, review the grouped fields, and expand All metadata for more detail.',
        limitations: 'Only metadata present in the file can be shown. WebP inspection reads EXIF, not XMP or IPTC. This viewer does not edit or remove metadata.',
      },
      name: 'EXIF Viewer',
      description: 'View EXIF and image metadata directly in your browser.',
      keywords: 'exif viewer metadata viewer image metadata photo metadata view exif exif data',
      detail: 'Local processing · JPG · PNG · WebP',
      badge: '',
      seoTitle: 'EXIF Viewer — View Image Metadata Online | Webify',
      seoDescription: 'View EXIF, GPS, and camera metadata in JPG, PNG, and WebP images right in your browser. Files are never uploaded.',
    },
    'video-frame-extractor': {
      facts: {
        input: 'Video files that your browser can decode; support depends on the container and codec.',
        output: 'Full-resolution JPEG frames, downloadable individually or together as a ZIP.',
        how: 'Choose a video, set an interval or frame count, extract frames, and download the results.',
        limitations: 'Up to 100 frames per extraction. Unsupported codecs cannot be decoded. Large videos and frame sets depend on device memory; seeking is not guaranteed to be frame-accurate.',
      },
      name: 'Video Frame Extractor',
      description: 'Extract still frames from a video directly in your browser.',
      keywords: 'extract frames from video video to jpeg save frames interval frame count',
      detail: 'Local processing · JPEG frames',
      badge: 'Video',
      seoTitle: 'Extract Frames From Video Online (JPG) | Webify',
      seoDescription: 'Extract still JPEG frames from a video in your browser. Set an interval or frame count and download the frames as a ZIP.',
    },
    'screenshot-redactor': {
      facts: {
        input: 'Static JPEG, PNG, and WebP screenshots.',
        output: 'A redacted image in the input format, encoded from pixels without copying source EXIF, GPS, XMP, or IPTC.',
        how: 'Choose an image, draw regions, select a solid cover, blur, or pixelation, then export and inspect the result.',
        limitations: 'APNG and animated WebP are unsupported. Blur and pixelation can leave information recognizable; use solid cover for sensitive details and check the export. Large images can exceed browser limits.',
      },
      name: 'Screenshot Redactor',
      description: 'Blur, pixelate, or cover sensitive areas in screenshots directly in your browser.',
      keywords: 'screenshot redactor redact screenshot blur screenshot pixelate screenshot hide sensitive information image redaction privacy',
      detail: 'Local processing · JPG · PNG · WebP',
      badge: 'Privacy',
      seoTitle: 'Redact Screenshots Online — Blur or Cover Text | Webify',
      seoDescription: 'Blur, pixelate, or cover sensitive parts of a screenshot in your browser. Redaction happens on your device.',
    },
    'compress-image': {
      facts: {
        input: 'Static JPEG, PNG, and WebP images.',
        output: 'An image in the input format; the original is offered if compression does not reduce its size.',
        how: 'Choose one image, set JPEG or WebP quality or use lossless PNG optimization, then compress and download.',
        limitations: 'APNG and animated WebP are unsupported. JPEG and WebP compression can reduce visual quality. PNG optimization can retain metadata; file-size reduction is not guaranteed.',
      },
      name: 'Compress Image',
      description: 'Compress JPEG, WebP, and PNG images directly in your browser.',
      keywords: 'image compressor compress image jpeg compressor jpg compressor webp compressor png compressor',
      detail: 'Local processing · JPG · PNG · WebP',
      badge: 'Image',
      seoTitle: 'Compress Images Online for Free | Webify',
      seoDescription: 'Compress JPEG, PNG, and WebP images in your browser. Reduce photo file size without uploading your files.',
    },
    'remove-metadata': {
      facts: {
        input: 'Static JPEG, PNG, and WebP images.',
        output: 'An image in the input format with nonessential metadata removed, without re-encoding its pixels.',
        how: 'Choose one image, remove metadata, then download and inspect the cleaned file.',
        limitations: 'Color profiles and orientation needed for correct display can be retained. APNG and animated WebP are unsupported. This is not a guarantee that every hidden payload is removed.',
      },
      name: 'Remove Metadata',
      description: 'Remove metadata from images directly in your browser.',
      keywords: 'remove image metadata exif gps privacy strip metadata',
      detail: 'Removes GPS & EXIF',
      badge: 'Privacy',
      seoTitle: 'Remove EXIF & GPS Metadata From Photos | Webify',
      seoDescription: 'Strip EXIF, GPS, and other hidden metadata from images in your browser before you share them. No uploads, no account.',
    },
    'resize-image': {
      facts: {
        input: 'Static JPEG, PNG, and WebP images.',
        output: 'An image in the input format at the requested width and height.',
        how: 'Choose one image, enter dimensions, optionally lock the aspect ratio, then resize and download.',
        limitations: 'APNG and animated WebP are unsupported. Resizing re-encodes pixels and does not copy source EXIF, GPS, XMP, or IPTC. Large dimensions can exceed browser limits.',
      },
      name: 'Resize Image',
      description: 'Resize image dimensions directly in your browser.',
      keywords: 'resize image width height aspect ratio',
      detail: 'Custom dimensions',
      badge: '',
      seoTitle: 'Resize Images Online — Change Width & Height | Webify',
      seoDescription: 'Resize JPG, PNG, and WebP images to exact pixel dimensions in your browser. Lock the aspect ratio and download the result.',
    },
    'convert-image': {
      facts: {
        input: 'Static JPEG, PNG, and WebP images.',
        output: 'A JPEG, PNG, or WebP image in the selected output format.',
        how: 'Choose one image, select an output format, convert, and download.',
        limitations: 'APNG and animated WebP are unsupported. JPEG replaces transparency with white. Conversion re-encodes pixels and does not copy source metadata; output format support depends on the browser.',
      },
      name: 'Image Converter',
      description: 'Convert images between common formats directly in your browser.',
      keywords: 'convert image image converter jpg png webp',
      detail: 'JPG · PNG · WebP',
      badge: '',
      seoTitle: 'Free Online Image Converter (JPG, PNG, WebP) | Webify',
      seoDescription: 'Convert images between JPG, PNG, and WebP in your browser. Pick an output format and download the converted file, with no upload.',
    },
    'crop-image': {
      name: 'Crop Image',
      description: 'Planned tool: Crop images to custom bounds, social ratios such as 16:9, 1:1, and 4:5, or exact coordinates.',
      keywords: 'crop image aspect ratio social crop',
      detail: 'Standard & freeform ratios',
      badge: '',
      seoTitle: 'Crop Image | Webify',
      seoDescription: 'Coming soon: Crop images to a ratio or exact bounds in your browser.',
    },
    'heic-to-jpg': {
      facts: {
        input: 'HEIC and HEIF image files.',
        output: 'A JPEG image.',
        how: 'Choose one HEIC or HEIF image, wait for its preview, convert to JPG, and download.',
        limitations: 'Requires browser Worker support and sufficient memory. The output is a still image, not an image sequence, and does not copy source EXIF, GPS, XMP, or IPTC. Some HEIF encodings may not decode.',
      },
      name: 'HEIC to JPG',
      description: 'Convert HEIC images to JPG directly in your browser.',
      keywords: 'heic to jpg heif convert apple photo',
      detail: 'HEIC · HEIF → JPG',
      badge: '',
      seoTitle: 'HEIC to JPG Converter — Convert iPhone Photos | Webify',
      seoDescription: 'Convert HEIC and HEIF photos from iPhone to JPG in your browser. Free, private, and no files are uploaded.',
    },
    'png-optimizer': {
      facts: {
        input: 'Static PNG images.',
        output: 'A losslessly optimized PNG, or the original when optimization does not make it smaller.',
        how: 'Choose one PNG, run optimization, and download the result.',
        limitations: 'APNG is unsupported. PNG metadata may remain; use Remove Metadata when needed. Loading the optimizer requires a connection unless its resources are cached. File-size reduction is not guaranteed.',
      },
      name: 'PNG Optimizer',
      description: 'Optimize PNG images without losing image quality.',
      keywords: 'png optimizer optimize png lossless static png',
      detail: 'Lossless · Static PNG',
      badge: '',
      seoTitle: 'PNG Optimizer — Losslessly Compress PNG Files | Webify',
      seoDescription: 'Optimize static PNG images without losing quality. Lossless PNG compression runs in your browser, so files stay on your device.',
    },
    'svg-optimizer': {
      name: 'SVG Optimizer',
      description: 'Planned tool: Minify SVG files, clean vector paths, and reduce vector file size.',
      keywords: 'svg optimizer minify svg clean vector',
      detail: 'Lossless vector shrink',
      badge: '',
      seoTitle: 'SVG Optimizer | Webify',
      seoDescription: 'Coming soon: Minify SVG markup in your browser.',
    },
    'merge-pdf': {
      facts: {
        input: 'Two or more unencrypted PDF files.',
        output: 'One PDF containing the source pages in the selected file order.',
        how: 'Choose PDFs, reorder them, merge, and download the combined document.',
        limitations: 'Password-protected or unreadable PDFs are unsupported. Large documents depend on device memory. Merge copies pages; it does not remove metadata or guarantee preservation of document-level features such as forms, bookmarks, or signatures.',
      },
      name: 'Merge PDF',
      description: 'Combine multiple PDF files into one.',
      keywords: 'merge pdf combine pdf join pdf pdf merger',
      detail: 'Local processing',
      badge: '',
      seoTitle: 'Merge PDF Files Online for Free | Webify',
      seoDescription: 'Combine multiple PDF files into one document in your browser. Reorder the files, merge them, and download the result without uploading.',
    },
    'split-pdf': {
      facts: {
        input: 'One unencrypted PDF file.',
        output: 'Separate PDFs for every page or each custom range.',
        how: 'Choose a PDF, select Every page or enter comma-separated ranges such as 1-3, 4-7, split, and download each result.',
        limitations: 'Password-protected or unreadable PDFs are unsupported. Custom ranges cannot overlap; unlisted pages are omitted. Large documents depend on device memory. Splitting is not metadata removal and may not preserve document-level features.',
      },
      name: 'Split PDF',
      description: 'Split a PDF by page or custom ranges.',
      keywords: 'split pdf separate pdf pdf splitter split pdf pages',
      detail: 'Local processing',
      badge: '',
      seoTitle: 'Split PDF Online — Separate Pages & Ranges | Webify',
      seoDescription: 'Split a PDF into separate files by every page or by custom ranges such as 1-3, 4-7. Runs in your browser with no upload.',
    },
    'document-viewer': {
      facts: {
        input: 'One PDF, DOC, DOCX, TXT or Markdown file, up to 50 MB.',
        output: 'An in-browser document preview; the source file is not edited.',
        how: 'Choose a file, read the preview or scroll through PDF pages, then close it or open another file.',
        limitations: 'Password-protected files and mismatched formats are unsupported. Legacy DOC shows body text only. TXT previews are limited to 200,000 characters. Layout may differ from the original; scripts, macros and remote images are not loaded.',
      },
      name: 'Document Viewer',
      description: 'Open PDF, DOC, DOCX, TXT and Markdown files in your browser and read them without uploading anything.',
      keywords: 'document viewer file viewer open document online pdf viewer word viewer docx viewer txt viewer markdown viewer no upload',
      detail: 'PDF · DOC · DOCX · TXT · Markdown',
      badge: '',
      seoTitle: 'Document Viewer: Open PDF, Word & Text Files Privately | Webify',
      seoDescription: 'Open and preview PDF, DOC, DOCX, TXT and Markdown files directly in your browser. Files are read on your device and never uploaded, and scripts, macros and remote images are blocked.',
    },
    'word-counter': {
      facts: {
        input: 'Text typed or pasted into the editor.',
        output: 'Word and character counts, sentences, paragraphs, lines and estimated reading time.',
        how: 'Type or paste text and read the automatically updated statistics. Copy returns the original text; Clear resets the editor.',
        limitations: 'Total Words adds Han characters, Latin-script words and numeric tokens. It is not word segmentation for every language. Reading time uses 200 English words or 300 Chinese characters per minute; large inputs update with a short delay.',
      },
      name: 'Free Online Word Counter',
      description: 'Count words, characters, sentences, paragraphs, and reading time instantly. Free, private, and processed entirely in your browser.',
      keywords: 'word counter character counter count words count characters word count online chinese character count reading time sentence count paragraph count',
      detail: 'Words · Characters · Reading time',
      badge: '',
      seoTitle: 'Free Online Word Counter – Count Words & Characters | Webify',
      seoDescription: 'Count words, characters, sentences, paragraphs, and reading time instantly. Free, private, and processed entirely in your browser.',
    },
    'file-text-count': {
      facts: {
        input: 'One PDF, DOC, DOCX, TXT or Markdown file, up to 50 MB.',
        output: 'Text statistics using the shared counter; PDFs also report their page count.',
        how: 'Choose or drop a file, wait for text extraction and read the statistics. Choose another file or reset to start over.',
        limitations: 'No OCR: scanned or image-only PDFs have no countable text. Password-protected files are unsupported. DOC extracts body text only. The word total counts Han characters, Latin-script words and numbers, not words in every language.',
      },
      name: 'File Word Counter',
      description: 'Count words and characters in PDF, DOC, DOCX, TXT, and Markdown files directly in your browser. Free, private, and no upload required.',
      keywords: 'file word counter count words in a file document word counter pdf word counter doc word counter docx word counter txt word counter markdown word counter',
      detail: 'PDF · DOC · DOCX · TXT · MD',
      badge: '',
      seoTitle: 'File Word Counter — Count Words in PDF, DOC & DOCX | Webify',
      seoDescription: 'Count words and characters in PDF, DOC, DOCX, TXT, and Markdown files directly in your browser. Free, private, and no upload required.',
    },
    'video-thumbnail': {
      name: 'Video Thumbnail',
      description: 'Planned tool: Pick a frame from a local video and save it as a PNG or JPG.',
      keywords: 'video thumbnail grab frame png jpg',
      detail: 'Millisecond precision',
      badge: '',
      seoTitle: 'Video Thumbnail | Webify',
      seoDescription: 'Coming soon: Save a single video frame as PNG or JPG in your browser.',
    },
    'video-contact-sheet': {
      name: 'Video Contact Sheet',
      description: 'Planned tool: Build a grid of frames that summarizes a video, with timestamps.',
      keywords: 'video contact sheet storyboard thumbnails',
      detail: 'Configurable grids',
      badge: '',
      seoTitle: 'Video Contact Sheet | Webify',
      seoDescription: 'Coming soon: Create a contact sheet of video frames in your browser.',
    },
    'video-mute': {
      name: 'Video Mute & Audio Strip',
      description: 'Planned tool: Remove audio tracks from MP4 or WebM files without re-encoding the video.',
      keywords: 'mute video remove audio strip audio mp4 webm',
      detail: 'Fast demux',
      badge: '',
      seoTitle: 'Video Mute & Audio Strip | Webify',
      seoDescription: 'Coming soon: Remove audio from a video in your browser.',
    },
  },
  dock: {
    recent: 'Recent and quick tools',
    launcher: 'Tool launcher',
    command: 'Command search',
    searchLabel: 'Search tools',
    searchPlaceholder: 'Search tools...',
    clearSearch: 'Clear search',
    closePanel: 'Close {panel}',
    categories: 'Tool categories',
    emptyTitle: 'No matching tools',
    emptyBody: 'Try another search or category.',
    navigate: 'Navigate',
    open: 'Open',
    close: 'Close',
    explore: 'Click to explore All tools',
    exploreHint: '⌘ / Ctrl + K to explore tools',
    shortcutKey: '⌘ / Ctrl K',
    comingNamed: '{name}: coming',
    shortcuts: {
      compress: { label: 'Compress', hint: 'Fast batch' },
      resize: { label: 'Resize', hint: 'Smart ratio' },
      frames: { label: 'Frames', hint: 'Extract stills' },
      heic: { label: 'HEIC', hint: 'Apple photos' },
      redactor: { label: 'Redactor', hint: 'Pixel privacy' },
      exif: { label: 'EXIF', hint: 'Scrub metadata' },
    },
  },
  components: {
    filePicker: {
      dropToOpen: 'Drop to open',
      dropFile: 'Drop your file here',
      dropFiles: 'Drop your files here',
      chooseFile: 'Choose a file from your device',
      chooseFiles: 'Choose files from your device',
      orChoose: 'or choose from your device',
      ready: 'Ready',
      readyNamed: '{name}. Ready',
      filesSelected: plural('{count} file selected', '{count} files selected'),
      filesSelectedReady: plural('{count} file selected. Ready', '{count} files selected. Ready'),
      staysOnDevice: 'Stays on your device',
      unsupportedType: 'Unsupported file type',
      tooLarge: 'This file is too large',
      tooMany: 'Too many files',
    },
    imageLoader: {
      unable: 'Unable to load image',
      unableNamed: 'Unable to load image: {alt}',
      preparing: 'Preparing image…',
    },
    preview: {
      title: 'Image preview',
      close: 'Close preview',
      previous: 'Previous image',
      next: 'Next image',
    },
    video: {
      selected: 'Selected video preview',
      unsupported: 'Your browser does not support video playback.',
    },
  },
  errors: {
    unableReadImage: 'Unable to read this image.',
    unableReadImageMetadata: 'Unable to read this image metadata.',
    unableReadMetadata: 'Unable to read image metadata.',
    unableExportImage: 'Unable to export this image.',
    unableProcessImage: 'Unable to process this image.',
    unableDownloadImage: 'Unable to download this image. Try again.',
    unableCompressImage: 'Unable to compress this image.',
    unableCompressPng: 'Unable to compress this PNG.',
    pngUnsupported: 'PNG compression isn’t supported by this browser.',
    animatedImages: 'Animated images aren’t supported yet.',
    animatedPng: 'Animated PNG isn’t supported yet.',
    animatedWebp: 'Animated WebP isn’t supported yet.',
    unsupportedImage: 'Unsupported image format.',
    unsupportedJpegWebpPng: 'Unsupported image format. Choose a JPEG, WebP, or static PNG.',
    unsupportedJpegPngWebp: 'Unsupported image format. Choose a JPEG, PNG, or WebP.',
    unsupportedPng: 'Unsupported image format. Choose a PNG.',
    unsupportedHeic: 'Unsupported image format. Choose a HEIC or HEIF image.',
    chooseOneImage: 'Choose one image at a time.',
    chooseStaticPng: 'Choose a static PNG.',
    imageEmpty: 'This image is empty. Choose another image.',
    imageTooLarge: 'This image is too large for your browser to process.',
    imageTooLargeDimensions: 'This image is too large for your browser to process. Choose smaller dimensions.',
    encodeFailed: 'Unable to encode this image. Try smaller dimensions.',
    encodeUnsupported: 'The selected output format is not supported by this browser.',
    encodeTimeout: 'Image encoding timed out.',
    positiveIntegers: 'Width and height must be positive integers.',
    positiveWholeNumbers: 'Width and height must be positive whole numbers.',
    positiveWidth: 'Width must be a positive whole number.',
    positiveHeight: 'Height must be a positive whole number.',
    heicWorker: 'HEIC conversion requires browser Worker support.',
    heicPreview: 'Unable to prepare a preview of this HEIC image.',
    heicDecode: 'Unable to decode this HEIC image.',
    processingCancelled: 'Processing cancelled',
    processingCancelledReady: 'Processing cancelled. Your original image is ready.',
    processingImage: 'Processing image…',
    alreadyOptimizedOriginal: 'Already optimized. Download keeps the original image.',
    downloadReady: 'Done. Your download is ready.',
    preparingImage: 'Preparing image…',
    compressingImage: 'Compressing image…',
    readingPng: 'Reading PNG…',
    preparingPng: 'Preparing PNG optimizer…',
    optimizingPng: 'Optimizing PNG…',
    done: 'Done',
    pdfPassword: 'This PDF is password-protected and isn’t supported yet.',
    unableReadPdf: 'Unable to read this PDF.',
    addAnotherPdf: 'Add at least one more PDF.',
    unableMerge: 'Unable to merge these PDFs.',
    unableSplit: 'Unable to split this PDF.',
    rangesOverlap: 'Page ranges overlap.',
    enterRange: 'Enter a page range.',
    enterValidRange: 'Enter a valid page range.',
    pageOutside: 'Page {page} is outside this {total}-page PDF.',
    rangeInvalid: 'Page range {start}-{end} is invalid.',
    pdfUnsupported: 'PDF processing isn’t supported by this browser.',
    canvasUnavailable: 'OffscreenCanvas export is unavailable.',
    videoDuration: 'Unable to read the video duration. Try another video.',
    videoDurationDimensions: 'Unable to read the video duration or dimensions. Try another video.',
    videoEmpty: 'This video is empty. Choose another video.',
    intervalMinimum: 'Choose an interval of at least 0.1 seconds.',
    tooManyFrames: 'This setting would create more than 100 frames. Choose a larger interval.',
    frameCountRange: 'Choose a whole number of frames from 1 to 100.',
    unableSaveFrame: 'Unable to save this frame.',
    unablePrepareFrame: 'Unable to prepare this frame.',
    unableZip: 'Unable to prepare the ZIP. Try again.',
    extractingFrame: 'Extracting frame {current} of {total}',
    readingPdf: 'Reading PDF…',
    readingPdfs: 'Reading PDFs…',
    combiningPages: 'Combining pages…',
    savingPdf: 'Saving PDF…',
    creatingFiles: 'Creating files…',
    savingPdfs: 'Saving PDFs…',
    rectangle: 'Enter a rectangle inside the image.',
    generic: 'Something went wrong. Try again.',
    compressionCancelledReady: 'Compression cancelled. Your original image is ready.',
    unableReadPng: 'Unable to read this PNG.',
    checkSettings: 'Check your settings.',
    unableExtractFrames: 'Unable to extract frames from this video. Try again or choose another video.',
    preparingVideo: 'Preparing video…',
    applyingRedactions: 'Applying redactions…',
    encodingImage: 'Encoding image…',
    unsupportedFileType: 'Unsupported file type. Choose a PDF, DOC, DOCX, TXT, or Markdown file.',
    fileTooLarge: 'This file is too large to read in your browser.',
    fileEmpty: 'This file is empty.',
    fileReadFailed: 'Unable to read this file.',
    pdfNoText: 'No extractable text found. This PDF may be scanned or image-based.',
    documentNoText: 'No extractable text found in this document.',
    docUnreadable: 'Unable to read this DOC file. It may be damaged.',
    docxUnreadable: 'Unable to read this DOCX file. It may be damaged.',
    docPassword: 'This DOC file is password-protected and isn’t supported yet.',
    docxPassword: 'This DOCX file is password-protected and isn’t supported yet.',
    viewerTypeMismatch: 'The file contents do not match its extension, so the preview was blocked.',
    viewerUnsafe: 'We couldn’t safely preview this file.',
    viewerNoContent: 'This document has no previewable content.',
  },
  exif: {
    groups: {
      file: 'File',
      image: 'Image',
      camera: 'Camera',
      capture: 'Capture',
      location: 'Location',
      technical: 'Technical',
      other: 'Other metadata',
    },
    fields: {
      FileName: 'Name',
      FileType: 'Type',
      FileSize: 'Size',
      Dimensions: 'Dimensions',
      ImageWidth: 'Width',
      ImageHeight: 'Height',
      Orientation: 'Orientation',
      ColorSpace: 'Color space',
      BitDepth: 'Bit depth',
      BitsPerSample: 'Bits per sample',
      ColorType: 'Color type',
      Resolution: 'Resolution',
      Make: 'Camera make',
      Model: 'Camera model',
      LensMake: 'Lens make',
      LensModel: 'Lens',
      Software: 'Software',
      DateTimeOriginal: 'Date taken',
      CreateDate: 'Digitized',
      ModifyDate: 'Date modified',
      ExposureTime: 'Exposure time',
      FNumber: 'Aperture',
      ISO: 'ISO',
      FocalLength: 'Focal length',
      ExposureCompensation: 'Exposure bias',
      Flash: 'Flash',
      MeteringMode: 'Metering mode',
      WhiteBalance: 'White balance',
      latitude: 'Latitude',
      longitude: 'Longitude',
      GPSAltitude: 'Altitude',
      GPSImgDirection: 'Direction',
      Artist: 'Artist',
      Copyright: 'Copyright',
      ImageDescription: 'Description',
      UserComment: 'Comment',
    },
    trueNorth: ' (true north)',
    magneticNorth: ' (magnetic north)',
    inspection: 'EXIF inspection',
    originalImage: 'Original image',
    imageMetadata: 'Image metadata',
    previewNamed: 'Preview image: {name}',
    previewOf: 'Preview of {name}',
    locationNote: 'This image contains location metadata.',
    removeLink: 'Remove metadata →',
    emptyTitle: 'No readable EXIF metadata found.',
    emptyBody: 'This image may have had its metadata removed.',
    allMetadata: 'All metadata',
    drop: 'Drop your image here',
  },
  pages: {
    compress: {
      drop: 'Drop your image here',
      formats: 'JPEG, WebP, and static PNG',
      placeholder: 'Compressed image will appear here',
      waiting: 'Waiting to compress',
      original: 'Original',
      compressed: 'Compressed',
      workspace: 'Image compression workspace',
      settings: 'Compression settings',
      metadataNote: 'Metadata may be removed during compression.',
      lossless: 'Lossless optimization',
      pixelPerfect: 'Pixel-perfect · Transparency preserved',
      quality: 'Quality',
      smaller: 'Smaller',
      balanced: 'Balanced',
      higher: 'Higher quality',
      qualityValue: '{quality}, {label}',
      compressing: 'Compressing…',
      recompress: 'Recompress',
      compressPng: 'Compress PNG',
      compressImage: 'Compress image',
      downloadOriginal: 'Download original',
      alreadyTitle: 'Already optimized',
      alreadyBody: 'This image is already well optimized.',
      settingsChanged: 'Settings changed. Recompress to update your result.',
      complete: 'Compression complete. {savings}. Download is ready.',
      alreadyDownload: 'Already optimized. You can download the original image.',
      saved: 'Saved {bytes}',
      underTenth: '<0.1% smaller',
      percentSmaller: '{percent}% smaller',
      qualityMode: 'Quality {value}',
      losslessPng: 'Lossless PNG',
      previewOriginal: 'Preview original image: {name}',
      previewCompressed: 'Preview compressed image: {name}',
      altOriginal: 'Original preview of {name}',
      altCompressed: 'Compressed preview of {name}',
      reading: 'Reading image…',
      compressingImage: 'Compressing image…',
    },
    resize: {
      drop: 'Drop your image here',
      placeholder: 'Resized image will appear here',
      waiting: 'Waiting to resize',
      workspace: 'Image resize workspace',
      settings: 'Resize settings',
      dimensions: 'Resize dimensions',
      width: 'Width',
      height: 'Height',
      lock: 'Lock aspect ratio',
      locked: 'Height and width stay in proportion.',
      unlocked: 'Width and height can be edited separately.',
      action: 'Resize image',
      formats: 'JPEG, PNG, and WebP',
      output: 'Resized',
    },
    convert: {
      drop: 'Drop your image here',
      placeholder: 'Converted image will appear here',
      waiting: 'Waiting to convert',
      workspace: 'Image conversion workspace',
      settings: 'Conversion settings',
      legend: 'Output format',
      action: 'Convert image',
      formats: 'JPEG, PNG, and WebP',
      output: 'Converted',
    },
    heic: {
      drop: 'Drop your HEIC image here',
      preparing: 'Preparing HEIC preview…',
      placeholder: 'JPG image will appear here',
      waiting: 'Waiting to convert',
      workspace: 'HEIC to JPG workspace',
      settings: 'HEIC conversion settings',
      legend: 'Output format',
      title: 'Convert to JPG',
      output: 'Output · JPG',
      action: 'Convert to JPG',
      formats: 'HEIC and HEIF',
    },
    png: {
      drop: 'Drop your PNG here',
      placeholder: 'Optimized PNG will appear here',
      waiting: 'Waiting to optimize',
      workspace: 'PNG optimization workspace',
      settings: 'PNG optimization settings',
      legend: 'Lossless optimization',
      title: 'Lossless optimization',
      pixelPerfect: 'Pixel-perfect · Transparency preserved',
      staticPng: 'Static PNG',
      action: 'Optimize PNG',
      format: 'PNG',
      output: 'Optimized',
    },
    metadata: {
      drop: 'Drop your image here',
      placeholder: 'Clean image will appear here',
      waiting: 'Waiting to clean',
      workspace: 'Metadata removal workspace',
      settings: 'Metadata removal settings',
      legend: 'Metadata removal',
      title: 'Remove image metadata',
      body: 'Removes nonessential metadata while keeping the image itself.',
      profiles: 'Preserves color profiles and image orientation.',
      action: 'Remove metadata',
      formats: 'JPEG, PNG, and WebP',
      output: 'Cleaned',
    },
    redactor: {
      drop: 'Drop your screenshot here',
      workspace: 'Screenshot editor',
      editor: 'Screenshot redaction editor',
      redaction: 'Redaction',
      modes: 'Modes',
      mode: 'Redaction mode',
      solid: 'Solid',
      blur: 'Blur',
      pixelate: 'Pixelate',
      solidGuidance: 'For sensitive information, Solid provides the strongest redaction.',
      blurGuidance: 'Visually obscures details.',
      pixelateGuidance: 'Obscures details with large pixels.',
      drag: 'Drag over an area to redact it.',
      history: 'History',
      undo: 'Undo',
      redo: 'Redo',
      selection: 'Selection',
      delete: 'Delete',
      deleteRegion: 'Delete selected region',
      clearAll: 'Clear all',
      clearAllAria: 'Clear all redactions',
      export: 'Export',
      ready: 'Redacted image ready',
      metadataRemoved: 'Metadata removed on export.',
      exportAgain: 'Export again',
      exportImage: 'Export image',
      exporting: 'Exporting…',
      download: 'Download redacted image',
      alt: 'Redacted preview of {name}',
      cancelled: 'Export cancelled. Your screenshot is unchanged.',
      zoom: 'Zoom',
      fit: 'Fit',
      pan: 'Pan',
      panHint: 'Use Pan or scroll to move around. For keyboard editing, add a region using coordinates below.',
      selectedRegion: 'Selected region',
      noneSelected: 'None selected',
      noRegion: 'No region selected.',
      addCoordinates: 'Add by coordinates',
      newRegion: 'New region · {mode}',
      x: 'X (px)',
      y: 'Y (px)',
      width: 'Width (px)',
      height: 'Height (px)',
      coordinateHint: 'Coordinates start at the image’s top-left corner. Add the region to apply it.',
      addRegion: 'Add region',
      cancelRegion: 'Cancel region',
      regionLabel: '{index}. {mode} · X {x}, Y {y}, {width} × {height} px',
      regionLabelShort: '{index}. {mode}',
      preparing: 'Preparing image…',
    },
    frames: {
      drop: 'Drop your video here',
      hint: 'Choose a video supported by your browser. Save up to 100 frames as full-resolution JPEGs.',
      workspace: 'Video workspace',
      extraction: 'Extraction',
      mode: 'Extraction mode',
      interval: 'Interval',
      frameCount: 'Frame count',
      every: 'Every',
      seconds: 'seconds',
      frames: 'Frames',
      jpegOriginal: 'JPEG · Original resolution',
      extracting: 'Extracting frames…',
      extract: 'Extract frames',
      extractingProgress: 'Extracting frames',
      cancelled: 'Extraction cancelled. You can change the settings and try again.',
      results: 'Extracted frames',
      clear: 'Clear results',
      preparingZip: 'Preparing ZIP…',
      downloadAll: 'Download all',
      ready: '{count} frames ready to download.',
      preview: 'Preview frame {index} at {time}',
      alt: 'Frame {index} at {time}',
      download: 'Download frame at {time}',
    },
    merge: {
      drop: 'Drop your PDFs here',
      workspace: 'PDFs to merge',
      reorder: 'Drag to reorder',
      moveUp: 'Move {name} up',
      moveDown: 'Move {name} down',
      remove: 'Remove {name}',
      add: 'Add PDFs',
      merging: 'Merging…',
      merge: 'Merge PDFs',
      needAnother: 'Add at least one more PDF.',
      ready: 'Merged PDF ready',
      download: 'Download merged PDF',
      summary: '{files} · {pages} · {size}',
      summaryShort: '{files} · {size}',
    },
    split: {
      drop: 'Drop your PDF here',
      mode: 'Split mode',
      options: 'Split options',
      every: 'Every page',
      ranges: 'Custom ranges',
      pageRanges: 'Page ranges',
      placeholder: '1-3, 4-7, 8-10',
      help: 'Each range becomes a separate PDF. Pages not listed are not included.',
      splitting: 'Splitting…',
      split: 'Split PDF',
      results: 'Split PDF files',
      completeTitle: 'Split complete',
      complete: 'Split complete. {count}.',
      willCreate: 'This will create {count}.',
      willCreateRanges: '{count} will be created.',
      source: 'PDF · {pages} · {size}',
      resultMeta: '{label} · {pages} · {size}',
      download: 'Download {name}',
    },
    viewer: {
      soon: 'Coming soon',
      message: 'Document preview is coming soon.',
      planned: 'Planned support',
    },
  },
  legal: {
    privacyDescription: 'How Webify.tools handles files in your browser, what a page request reveals, and how the site uses a language cookie and local storage.',
    termsDescription: 'Rules for using Webify.tools browser utilities, including local file processing, your files, acceptable use, and the limits of the service.',
    refundDescription: 'Webify.tools refund policy. This policy has not been published yet.',
    privacyTitle: 'Privacy Policy',
    privacyHeading: 'Privacy Policy',
    termsTitle: 'Terms of Use',
    termsHeading: 'Terms of Use',
    refundTitle: 'Refund policy',
    refundHeading: 'Refund policy',
    unpublished: 'This policy has not been published yet.',
    updated: 'Last updated: {date}',
    languageNotice: 'Translations of this page are provided for convenience. If a translated version conflicts with the English version, the English version controls to the extent permitted by applicable law.',
    newTab: '(opens in a new tab)',
    relatedLabel: 'Privacy and terms',
    contactUnavailable: 'No support email has been published.',
    contactByEmail: 'Contact me by email',
    operatorUnavailable: 'No legal entity name has been published for the operator of Webify.tools.',
    operatorNamed: 'The site operator is {name}.',
    addressUnavailable: 'No business address has been published.',
    governingUnavailable: 'No governing law or court has been published.',
    privacy: {
      overviewTitle: '1. Overview',
      overviewBody: `Webify.tools is a website of browser-based utilities for everyday work with images, video, documents, and metadata. The public tools do not require an account. The pages do not ask for your name, email address, or a password.

The operator has not published a legal entity name or business address. A contact email is published in the Contact section below. This policy describes the product as it is built and configured in the current codebase. It does not describe a different service.

Selected files are processed in your browser. They are not uploaded to Webify servers, and Webify does not store their contents. Loading the website still creates ordinary network requests. Those requests are separate from file processing and are described below.

The tool search box filters the list in your browser. The text you type there is not sent to Webify or to a search provider.`,
      filesTitle: '2. Local File Processing',
      filesBody: `The tools that are available now process selected files on your device. That includes:

- Image compression, conversion, resizing, HEIC to JPG, and PNG optimization
- The EXIF viewer and metadata removal
- Screenshot Redactor
- Merging and splitting PDFs
- Extracting frames from a video

Processing uses browser capabilities, including canvas, workers, and libraries that ship with the page. File bytes, previews, and outputs remain in that browser session unless you download them or save them yourself. Leaving the page discards results that are only held in memory. Webify does not keep a copy of the input or the output.

Pages marked as coming soon do not accept files. If a future tool sends files to a server, that behavior will be described on its own before the tool is offered. This policy does not promise that every future tool will stay on the device.

Whether a file can be processed depends on the browser, the device, and the file. The [Terms of Use](terms) describe those limits.`,
      metadataTitle: '3. Metadata',
      metadataBody: `Some tools read metadata locally so they can show it or remove it. The EXIF viewer accepts JPEG, PNG, and WebP and displays the file name and readable metadata that is present. Supported JPEG fields include EXIF, GPS, XMP, and IPTC; WebP inspection reads EXIF only, not XMP or IPTC. Those values are displayed in the page. They are not sent to Webify or written into analytics.

Metadata removal for JPEG, PNG, and WebP runs in the browser. It removes nonessential metadata and can keep a color profile and the orientation value needed to display the photo. It is not a claim that every possible hidden payload is gone.

Compression of JPEG and WebP, conversion, resizing, and HEIC to JPG encode a new image from pixels. That new image does not include the original EXIF, GPS, XMP, or IPTC segments. PNG optimization is different: it uses a lossless optimizer and is not a metadata-removal tool, so a PNG can still contain metadata after optimization. If the optimizer cannot make the file smaller, the original file is left unchanged.

Screenshot Redactor exports a new image from pixels. The export does not copy EXIF, GPS, XMP, or IPTC. You should still inspect the file before you share it. PDF merge and split copy page content locally. They are not metadata-removal tools.

Webify does not intentionally collect metadata values, GPS coordinates, or file names.`,
      collectTitle: '4. Information We Collect',
      collectBody: `The public site does not collect an account profile, an email address, or payment details. There is no feedback form and no support form. The suggestion button on the homepage and the email button on the About page open your email app addressed to the published contact address. Webify does not receive that message unless you send it. There is no form behind them.

What the site does receive is the information a browser sends when it loads a page or an asset:

- IP address
- Date and time of the request
- The URL path that was requested
- Ordinary request headers, such as user agent and language
- A referrer, when your browser sends one

Webify's tool code does not add file contents, metadata values, or file names to those requests. The application does not write your IP address into its database as part of using a tool. The host still sees the request, as described under infrastructure.

Google Analytics 4 is enabled to measure page use. The software also contains optional account and payment code. There is no sign-in page, and payments are disabled in the committed configuration. Accounts and payments are not required to use the tools. See Authentication and Analytics below.`,
      useTitle: '5. How We Use Information',
      useBody: `Request information is used to:

- Return the pages and files you ask for
- Remember the language you chose
- Protect and operate the service
- Diagnose failures in server APIs that the file tools do not call

Webify does not use file contents or metadata for these purposes. Webify does not sell personal information.`,
      storageTitle: '6. Cookies and Browser Storage',
      storageBody: `Webify's language and recent-tool features use one first-party cookie and one localStorage entry. They are not the same thing, and they do not hold your files.

The cookie is named webify-locale. It stores the language code you are using, such as en or ja. It is set when you open a localized page or choose a language, with path /, SameSite=Lax, and a lifetime of up to one year. It does not store files, names, or account data.

localStorage uses the key webify:recent-tools. It remembers up to six tool paths you opened, so the dock on this browser can show them again. The values are site paths only. They are not file names, file contents, or metadata. If storage is blocked, the dock still works for the current visit and nothing is written.

The public site does not use sessionStorage or IndexedDB.

You can delete the cookie and the saved list in your browser. The tools still run. The dock may forget recent tools, and the site may use a default language until you choose one again.

Google Analytics 4 also runs on public pages and can set analytics cookies, as described below. Webify does not load an advertising script.`,
      analyticsTitle: '7. Analytics',
      analyticsBody: `The application loads Google Analytics 4 (gtag.js) to measure page use. The deployed website also loads a Cloudflare measurement beacon from static.cloudflareinsights.com. Its configuration is managed outside this repository. Disabling Google Analytics does not disable those hosting-level measurements.

The code sends a page view on the first visit and after navigation, including the page path, document title, page location, and referrer. Page and referrer addresses exclude query parameters and fragments. The application does not add file contents, file names, or metadata to analytics. The code does not turn on a cookieless mode. Google's script can set analytics cookies and process the visit under [Google's privacy policy](https://policies.google.com/privacy). Google Signals and advertising personalization are disabled in the application configuration.

This policy is not a consent dialog. Public pages do not provide an analytics or advertising consent dialog. The application code installs no other analytics product or third-party error-monitoring SDK. Cloudflare measurements are described under infrastructure.`,
      advertisingTitle: '8. Advertising',
      advertisingBody: 'Webify.tools does not currently show third-party advertisements. It does not load Google AdSense or any other advertising script. No page requests an ad network.',
      authenticationTitle: '9. Authentication and Payments',
      authenticationBody: `The tools do not require an account. Public pages do not include sign-up, sign-in, or account settings, and they do not ask for a password or an email address. Webify does not store a password for you.

Optional Clerk authentication is compiled in only when a publishable key and a secret key are both present at build time. Those keys are not part of the committed site configuration, so a build from that configuration does not load Clerk on the public pages. The project's deployment check expects those keys before a production deploy. Providing them enables the Clerk module for that build even though no sign-in form is shown. If the public site is built that way, Clerk is an active provider and this section has to be read that way.

If Clerk is enabled, Clerk provides authentication and may process account data under [Clerk's privacy policy](https://clerk.com/legal/privacy). Webify does not store the password. When an authenticated API is called, Webify's server can save a local profile in its database, including an email address, name, username, avatar URL, and timestamps. The tool pages do not call those APIs, and they do not send your files to Clerk.

Optional payments use Creem. The committed configuration turns payments off, and there is no public checkout page. Webify does not currently collect payment card numbers or billing addresses. If payments are enabled later, [Creem's privacy notice](https://www.creem.io/privacy) applies, and this policy has to be updated before that is offered as part of the product.`,
      infrastructureTitle: '10. Infrastructure and Service Providers',
      infrastructureBody: `The site is built to run on Cloudflare Workers. Cloudflare is the hosting, CDN, and security infrastructure. When your browser requests a page, that infrastructure can process standard request data: IP address, headers, the URL, and the time of the request. Cloudflare may keep operational and security logs under [Cloudflare's privacy policy](https://www.cloudflare.com/privacypolicy/).

The committed configuration also turns on Cloudflare Workers traces and samples about 1% of them for operations. Webify has not published a separate retention period for those logs or traces.

A Cloudflare D1 database is bound for the optional account and billing code. Using a tool does not write the selected file, its name, or its metadata into that database.

Local file processing does not mean the site receives no server-side data. Page requests still exist. File contents are separate, and they are not part of those requests.

The providers named in this policy are the ones the software actually uses or can optionally enable. This is not a speculative vendor list.

The deployed site loads Cloudflare’s measurement beacon and can send website measurements to Cloudflare. Response headers also enable Network Error Logging for failed website requests in supporting browsers. These services concern website requests and performance, not the contents of files selected in the tools. Their exact fields, settings, and retention must be checked in the hosting configuration and [Cloudflare’s privacy policy](https://www.cloudflare.com/privacypolicy/).`,
      retentionTitle: '11. Data Retention',
      retentionBody: `Files you process with the current tools are not uploaded and are not retained on Webify servers. Outputs stay on your device unless you save them. Results held only in memory are discarded when you leave the page. You can delete files you have downloaded.

The language cookie lasts up to one year, or until you delete it. The recent-tool list stays in localStorage until you clear it or it is replaced. At most six paths are kept.

Webify has not defined a fixed retention period for hosting logs, sampled traces, or the optional account and billing records. Those records are not created by the file tools. If account or payment features are enabled later, their retention has to be stated here before you are asked to rely on it.`,
      choicesTitle: '12. Your Choices',
      choicesBody: `You can use the published tools without creating an account.

You can refuse or delete the language cookie and clear site data for this host in your browser. That removes the saved language and the recent-tool list. It does not delete files you have already downloaded.

The committed site does not run advertising cookies, so it does not offer an advertising-settings page. Browser controls remain available if a later version loads third-party cookies. That version should say so in this policy first.

There is no in-product account-deletion flow, because the public tools do not create an account. This policy does not promise a deletion workflow the product does not have.`,
      securityTitle: '13. Security',
      securityBody: `Webify uses reasonable measures appropriate to this kind of utility. Current file tools run in the browser, so a file does not have to be sent to Webify for processing. The production site is intended to be served over HTTPS.

Local processing is an architectural choice. It reduces the need to transmit file contents. It is not a guarantee. It does not make loss, misuse, or a compromised browser impossible. No method of transmission or storage is completely secure.`,
      childrenTitle: '14. Children\'s Privacy',
      childrenBody: 'Webify.tools is a general-purpose utility for a broad audience. It is not directed at children. The public tools do not knowingly collect personal information from children, and they do not ask children to create an account or to send an email address.',
      internationalTitle: '15. International Use',
      internationalBody: 'The site can be opened from many countries. Cloudflare, and any optional provider that a deployment later enables, may process request or account data in countries other than yours. This policy does not state a specific legal transfer mechanism. Those providers describe their own practices in the policies linked above.',
      changesTitle: '16. Changes to This Policy',
      changesBody: 'We may update this policy when the product\'s data practices change. The date at the top changes for a material revision. It does not change on every deployment. Please review that date when you return to this page.',
      contactTitle: '17. Contact',
      contactBody: 'Privacy questions can be directed to the operator using the details below. There is no in-site contact form.',
    },
    terms: {
      acceptanceTitle: '1. Acceptance of These Terms',
      acceptanceBody: 'By using Webify.tools, you agree to these Terms of Use. The [Privacy Policy](privacy) explains how the site handles information and applies to that use. If you do not agree, do not use the site.',
      aboutTitle: '2. About Webify.tools',
      aboutBody: `Webify.tools provides browser-based utilities for working with files and other everyday web tasks. Examples include images, video frames, documents, privacy tools, and metadata. A listed tool may be incomplete. Pages marked as coming soon do not process files yet.

Tools can be added, changed, or removed. We do not promise that every current or listed feature will remain available.`,
      localTitle: '3. Browser-Based and Local Processing',
      localBody: `The currently available file tools process files in your browser rather than on a Webify server. A result can depend on your browser and the formats it supports, device memory, device performance, file size, and file format. A large video, an unusual PDF, or an unsupported image can fail, or it can be too large for the browser to decode.

Local processing is not a promise that every file will work, or that the output will match another application. The [Privacy Policy](privacy) explains what stays on your device and what an ordinary page request still sends.

An internet connection is needed to open pages and load processing resources that are not already cached. Local file processing does not guarantee that pages or every tool can be used offline.`,
      filesTitle: '4. Your Files and Content',
      filesBody: `You keep ownership of the files and other content you process. Webify does not gain ownership of a file because it was processed locally, and the current tools do not receive a copy of that file.

You are responsible for the files you choose, including having the rights or permission to use them. You are also responsible for reviewing the output before you rely on it or share it, and for keeping backups of important originals. This matters in particular for metadata removal, image conversion and compression, PDF merge and split, and redaction.`,
      acceptableTitle: '5. Acceptable Use',
      acceptableBody: `Do not use Webify.tools to:

- Violate a law that applies to you
- Infringe intellectual property, privacy, or other rights of another person
- Distribute malware or other harmful code
- Interfere with, overload, probe, or attack the site or its infrastructure
- Abuse automated access to the site or its hosting

This is a utility site. These rules address misuse of the service. They are not a content-moderation code for files that remain on your device.`,
      outputTitle: '6. Tool Output and Your Responsibility',
      outputBody: `Processing can fail. It can also drop or change metadata, change encoding, reduce visual quality, flatten transparency, or produce a file that some software cannot open. Webify does not guarantee a lossless result or perfect fidelity. Keep the original when the file matters.

Extracted video frames are newly encoded JPEG images. They are not the original video, and the timing follows what your browser can decode.

Screenshot Redactor can cover a region with a solid color, blur it, or pixelate it. For sensitive information, an opaque solid cover is generally safer than blur or pixelation. Blur and pixelation only obscure detail. They are not appropriate for every sensitive use, and the result can sometimes still be readable. The export is a new image encoded from pixels, so it does not copy EXIF, GPS, XMP, or IPTC. That does not make the picture itself safe to share. Check the exported file before you share it. Webify does not promise that a redaction is complete or sufficient for your purpose.`,
      thirdPartiesTitle: '7. Third-Party Services',
      thirdPartiesBody: 'Hosting depends on Cloudflare. The software also contains optional integrations for Google Analytics 4, Clerk, and Creem payments. In the committed configuration, Google Analytics 4 is enabled and payments are off. Clerk is included only when its keys are supplied at build time. The [Privacy Policy](privacy) states which of these apply to the public site. When a third party is actually used, its terms and privacy policy also apply to that part of the service. Webify does not control those independent practices.',
      intellectualPropertyTitle: '8. Intellectual Property',
      intellectualPropertyBody: `Except for the files you provide, the site, the Webify name and branding, the interface, and the software written for Webify are subject to the rights and licenses that apply to them. Using a tool does not transfer those rights to you. It also does not give you a right to copy the site, apart from rights you already have under applicable law.

Some components shipped with the software are open source and remain under their own licenses. They include libraries used for PDFs, image metadata, HEIC decoding, and PNG optimization. This repository does not include a license that makes the website as a whole open source.`,
      availabilityTitle: '9. Availability and Changes',
      availabilityBody: 'Webify may change, add, remove, or suspend pages, tools, and other features. We do not promise continuous availability, permanent compatibility with a browser or file format, or that a particular tool will remain online.',
      disclaimerTitle: '10. Disclaimer',
      disclaimerBody: `Webify.tools is provided as available and as a general utility. We do not warrant that every output will be error-free, suitable for a particular purpose, or compatible with every file and program.

The tools are not legal, financial, medical, or other professional advice. Do not use an output as a substitute for your own review, or for professional advice where you need it.`,
      liabilityTitle: '11. Limitation of Liability',
      liabilityBody: 'To the extent permitted by applicable law, the operator of Webify.tools is not liable for indirect, incidental, special, or consequential damages, or for loss of data, profits, goodwill, or business, arising out of your use of the site or a file you process with it. Where a direct claim is allowed, liability is limited to the extent the applicable law permits. These terms do not set a monetary cap and do not choose a court. No legal entity or jurisdiction has been published, so a country-specific cap is not stated. A limit that a given law does not allow is not applied there. Nothing in these terms excludes liability that cannot legally be excluded.',
      suspensionTitle: '12. Suspension of Access',
      suspensionBody: 'We may limit or block access to the site when we reasonably believe the use abuses the service, attacks the infrastructure, or breaks these terms. The public product does not create user accounts, so these terms do not describe suspending or deleting an account.',
      governingTitle: '13. Governing Law',
      governingBody: 'These terms do not select a governing law or a court. Any law or venue that is later verified will be stated below, and the date at the top will change. Until then, do not read these terms as choosing a country or a forum.',
      changesTitle: '14. Changes to These Terms',
      changesBody: 'We may update these terms. The date at the top changes when the terms materially change. It does not change merely because the site was deployed again. Use of the site after the updated terms are posted is subject to those terms.',
      contactTitle: '15. Contact',
      contactBody: 'Questions about these terms can be sent to the operator using the details below.',
    },
  },
}

export type Messages = DeepString<typeof en>

export interface ToolCopy {
  facts?: { input: string, output: string, how: string, limitations: string }
  name: string
  description: string
  keywords: string
  detail: string
  badge: string
  seoTitle: string
  seoDescription: string
}

export interface CategoryCopy {
  name: string
  description: string
  short: string
  hint: string
}

export type HomeCategoryCopy = CategoryCopy

const _toolMessages: Record<ToolId, ToolCopy> = en.tools
const _categoryMessages: Record<ToolCategorySlug, CategoryCopy> = en.categories
const _homeCategoryMessages: Record<HomeCategory, HomeCategoryCopy> = en.homeCategories
void _toolMessages
void _categoryMessages
void _homeCategoryMessages
