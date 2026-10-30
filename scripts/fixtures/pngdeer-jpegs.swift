import Foundation
import CoreGraphics
import ImageIO
import UniformTypeIdentifiers
let folder = CommandLine.arguments[1]
let w = 192, h = 128
for mode in ["rgb", "progressive", "gray", "cmyk"] {
  let components = mode == "cmyk" ? 4 : mode == "gray" ? 1 : 3
  let space = mode == "cmyk" ? CGColorSpaceCreateDeviceCMYK() : mode == "gray" ? CGColorSpaceCreateDeviceGray() : CGColorSpaceCreateDeviceRGB()
  var data = [UInt8](repeating: 0, count: w*h*components)
  for y in 0..<h { for x in 0..<w { for c in 0..<components { data[(y*w+x)*components+c] = UInt8((x*3+y*5+c*61) % 256) } } }
  let provider = CGDataProvider(data: Data(data) as CFData)!
  let image = CGImage(width:w, height:h, bitsPerComponent:8, bitsPerPixel:8*components, bytesPerRow:w*components, space:space, bitmapInfo:CGBitmapInfo(rawValue:CGImageAlphaInfo.none.rawValue), provider:provider, decode:nil, shouldInterpolate:false, intent:.defaultIntent)!
  let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath:folder+"/"+mode+".jpg") as CFURL, UTType.jpeg.identifier as CFString, 1, nil)!
  var properties: [CFString: Any] = [kCGImageDestinationLossyCompressionQuality:1.0]
  if mode == "progressive" { properties[kCGImagePropertyJFIFDictionary] = [kCGImagePropertyJFIFIsProgressive:true] }
  CGImageDestinationAddImage(dest,image,properties as CFDictionary)
  precondition(CGImageDestinationFinalize(dest))
}
