export interface Tool {
  /** Optional anchor for tools previewed on a category page. */
  id?: string
  name: string
  url: string
  category: string
  description?: string
  keywords?: string
  icon?: string
  detail?: string
  section?: string
  badge?: string
  tone?: string
  popularity?: number
  /** This tool processes selected files entirely on the user's device. */
  localOnly?: boolean
  /** Add a completed, indexable tool page to sitemap.xml. */
  indexable?: boolean
}

export const tools: Tool[] = [
  {
    "name": "EXIF Viewer",
    "url": "/metadata-tools/exif-viewer",
    "category": "metadata-tools",
    "description": "View EXIF and image metadata directly in your browser.",
    "keywords": "exif viewer metadata viewer image metadata photo metadata view exif exif data",
    "icon": "i-lucide-file-search",
    "detail": "Local processing · JPG · PNG · WebP",
    "localOnly": true,
    "indexable": true,
    "section": "metadata",
    "tone": "neutral"
  },
  {
    "name": "Video Frame Extractor",
    "url": "/video-tools/video-frame-extractor",
    "indexable": true,
    "category": "video-tools",
    "description": "Extract still frames from a video directly in your browser.",
    "keywords": "Extract images from a video by interval or number of frames",
    "icon": "i-lucide-film",
    "detail": "Local processing · JPEG frames",
    "section": "popular",
    "badge": "Video",
    "tone": "indigo"
  },
  {
    "name": "Screenshot Redactor",
    "url": "/privacy-tools/screenshot-redactor",
    "category": "privacy-tools",
    "description": "Blur, pixelate, or cover sensitive areas in screenshots directly in your browser.",
    "keywords": "screenshot redactor redact screenshot blur screenshot pixelate screenshot hide sensitive information image redaction privacy image tool",
    "icon": "i-lucide-eye-off",
    "detail": "Local processing · JPG · PNG · WebP",
    "localOnly": true,
    "indexable": true,
    "section": "popular",
    "badge": "Privacy",
    "tone": "emerald"
  },
  {
    "name": "Compress Image",
    "url": "/image-tools/compress-image",
    "indexable": true,
    "category": "image-tools",
    "description": "Compress JPEG, WebP, and PNG images directly in your browser.",
    "keywords": "image compressor compress image jpeg compressor jpg compressor webp compressor png compressor",
    "icon": "i-lucide-minimize-2",
    "detail": "Local processing · JPG · PNG · WebP",
    "localOnly": true,
    "section": "popular",
    "badge": "Image",
    "tone": "blue"
  },
  {
    "name": "Remove Metadata",
    "url": "/privacy-tools/remove-metadata",
    "category": "privacy-tools",
    "description": "Remove metadata from images directly in your browser.",
    "keywords": "remove image metadata exif gps privacy",
    "localOnly": true,
    "icon": "i-lucide-braces",
    "detail": "Removes GPS & EXIF",
    "section": "popular",
    "badge": "Privacy",
    "tone": "purple"
  },
  {
    "name": "Resize Image",
    "url": "/image-tools/resize-image",
    "category": "image-tools",
    "description": "Resize image dimensions directly in your browser.",
    "keywords": "resize image width height aspect ratio",
    "icon": "i-lucide-ratio",
    "detail": "Custom dimensions",
    "localOnly": true,
    "section": "image",
    "badge": "",
    "tone": "neutral"
  },
  {
    "name": "Image Converter",
    "url": "/image-tools/convert-image",
    "category": "image-tools",
    "description": "Convert images between common formats directly in your browser.",
    "keywords": "convert image image converter jpg png webp",
    "icon": "i-lucide-arrow-right-left",
    "detail": "JPG · PNG · WebP",
    "localOnly": true,
    "section": "image",
    "badge": "",
    "tone": "neutral"
  },
  {
    "name": "Crop Image",
    "url": "/image-tools/crop-image",
    "category": "image-tools",
    "description": "Quickly crop images to custom bounds, social media cards (16:9, 1:1, 4:5), or exact coordinates.",
    "keywords": "Quickly crop images to custom social media or preset aspect ratios",
    "icon": "i-lucide-crop",
    "detail": "Standard & freeform ratios",
    "section": "image",
    "badge": "",
    "tone": "neutral"
  },
  {
    "name": "HEIC to JPG",
    "url": "/image-tools/heic-to-jpg",
    "category": "image-tools",
    "description": "Convert HEIC images to JPG directly in your browser.",
    "keywords": "heic to jpg heif convert",
    "icon": "i-lucide-smartphone",
    "detail": "HEIC · HEIF → JPG",
    "localOnly": true,
    "section": "image",
    "badge": "",
    "tone": "neutral"
  },
  {
    "name": "PNG Optimizer",
    "url": "/image-tools/png-optimizer",
    "category": "image-tools",
    "description": "Optimize PNG images without losing image quality.",
    "keywords": "png optimizer optimize png lossless static png",
    "icon": "i-lucide-file-check",
    "detail": "Lossless · Static PNG",
    "localOnly": true,
    "section": "image",
    "badge": "",
    "tone": "neutral"
  },
  {
    "name": "SVG Optimizer",
    "url": "/image-tools/svg-optimizer",
    "category": "image-tools",
    "description": "Minify SVG files, clean vector paths, and shrink vector file size instantly.",
    "keywords": "Clean up vector code strip metadata and reduce SVG markup size",
    "icon": "i-lucide-code",
    "detail": "Lossless vector shrink",
    "section": "image",
    "badge": "",
    "tone": "neutral"
  },
  {
    "name": "Merge PDF",
    "url": "/pdf-tools/merge-pdf",
    "category": "pdf-tools",
    "description": "Combine multiple PDF files into one directly in your browser.",
    "keywords": "merge pdf combine pdf join pdf pdf merger",
    "icon": "i-lucide-files",
    "detail": "Local processing",
    "localOnly": true,
    "indexable": true,
    "section": "pdf",
    "tone": "indigo"
  },
  {
    "name": "Split PDF",
    "url": "/pdf-tools/split-pdf",
    "category": "pdf-tools",
    "description": "Split a PDF into separate files by page or custom ranges directly in your browser.",
    "keywords": "split pdf separate pdf pdf splitter split pdf pages",
    "icon": "i-lucide-scissors",
    "detail": "Local processing",
    "localOnly": true,
    "indexable": true,
    "section": "pdf",
    "tone": "indigo"
  },
  {
    "id": "pdf-to-images",
    "name": "PDF to Images",
    "url": "/pdf-tools#pdf-to-images",
    "category": "pdf-tools",
    "description": "Turn PDF pages into PNG or JPG images for sharing, previews, and everyday use.",
    "keywords": "PDF to images PNG JPG JPEG convert export pages",
    "icon": "i-lucide-images",
    "detail": "PDF → PNG · JPG",
    "section": "pdf",
    "badge": "Coming soon",
    "tone": "blue"
  },
  {
    "id": "images-to-pdf",
    "name": "Images to PDF",
    "url": "/pdf-tools#images-to-pdf",
    "category": "pdf-tools",
    "description": "Arrange photos or screenshots into a single PDF, with one image on each page.",
    "keywords": "images to PDF photos screenshots PNG JPG JPEG combine convert",
    "icon": "i-lucide-file-image",
    "detail": "Images → PDF",
    "section": "pdf",
    "badge": "Coming soon",
    "tone": "blue"
  },
  {
    "name": "Video Thumbnail",
    "url": "/video-tools/video-thumbnail",
    "category": "video-tools",
    "description": "Scrub any frame from a local video timeline and save it as an uncompressed, razor-sharp PNG or JPG.",
    "keywords": "Choose any frame from a video timeline and save as crisp PNG or JPG",
    "icon": "i-lucide-image",
    "detail": "Millisecond Precision",
    "section": "video",
    "badge": "",
    "tone": "neutral"
  },
  {
    "name": "Video Contact Sheet",
    "url": "/video-tools/video-contact-sheet",
    "category": "video-tools",
    "description": "Generate an organized, multi-cell storyboard grid summarizing an entire clip with timestamps.",
    "keywords": "Generate a structured grid of thumbnail frames across an entire video",
    "icon": "i-lucide-layout-grid",
    "detail": "Configurable Grids",
    "section": "video",
    "badge": "",
    "tone": "neutral"
  },
  {
    "name": "Video Mute & Audio Strip",
    "url": "/video-tools/video-mute",
    "category": "video-tools",
    "description": "Demux and detach audio tracks completely from MP4 or WebM files with zero re-encoding loss.",
    "keywords": "Quickly remove audio tracks from videos before web publishing",
    "icon": "i-lucide-volume-x",
    "detail": "Fast Demux Engine",
    "section": "video",
    "badge": "",
    "tone": "neutral"
  }
]
