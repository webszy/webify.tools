export interface Tool {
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
  /** Add a completed, indexable tool page to sitemap.xml. */
  indexable?: boolean
}

export const tools: Tool[] = [
  {
    "name": "Extract Video Frames",
    "url": "/video-tools/extract-video-frames",
    "category": "video-tools",
    "description": "Extract crisp high-res stills from any video by timestamp, interval, or frame count.",
    "keywords": "Extract images from a video by interval or number of frames",
    "icon": "i-lucide-film",
    "detail": "MP4 · WebM · MOV",
    "section": "popular",
    "badge": "Popular",
    "tone": "indigo"
  },
  {
    "name": "Screenshot Redactor",
    "url": "/privacy-tools/screenshot-redactor",
    "category": "privacy-tools",
    "description": "Blur, pixelate or block out tokens, passwords, and sensitive areas on screenshots.",
    "keywords": "Blur pixelate or permanently hide sensitive information before sharing screenshots",
    "icon": "i-lucide-eye-off",
    "detail": "Local processing",
    "section": "popular",
    "badge": "Privacy",
    "tone": "emerald"
  },
  {
    "name": "Compress Image",
    "url": "/image-tools/compress-image",
    "category": "image-tools",
    "description": "Reduce image file weight by up to 85% with an immediate side-by-side visual preview.",
    "keywords": "Reduce image file size directly in your browser with instant quality preview",
    "icon": "i-lucide-minimize-2",
    "detail": "JPG · PNG · WebP",
    "section": "popular",
    "badge": "Popular",
    "tone": "blue"
  },
  {
    "name": "Remove Metadata",
    "url": "/metadata-tools/remove-metadata",
    "category": "metadata-tools",
    "description": "Scrub EXIF tags, GPS geolocations, device serials, and timestamps prior to posting.",
    "keywords": "Remove EXIF GPS coordinates and personal tags from images",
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
    "description": "Resize images by pixels, percentage or preset device dimensions with an aspect ratio lock.",
    "keywords": "Resize images by pixels percentage or preset dimensions with aspect ratio lock",
    "icon": "i-lucide-ratio",
    "detail": "Custom dimensions",
    "section": "image",
    "badge": "",
    "tone": "neutral"
  },
  {
    "name": "Convert Image",
    "url": "/image-tools/convert-image",
    "category": "image-tools",
    "description": "Convert effortlessly between JPG, PNG, modern WebP, and AVIF formats.",
    "keywords": "Convert effortlessly between JPG PNG WebP and AVIF formats",
    "icon": "i-lucide-arrow-right-left",
    "detail": "Batch format swap",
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
    "description": "Batch convert Apple iPhone photos directly to universal JPG or PNG files without quality loss.",
    "keywords": "Batch convert Apple iPhone HEIC HEIF photos to universal JPG files",
    "icon": "i-lucide-smartphone",
    "detail": "iPhone photo converter",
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
