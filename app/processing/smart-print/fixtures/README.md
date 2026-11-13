# Smart Print color regression fixtures

These small, test-owned fixtures exercise browser-to-PDF color consistency.

- `cmyk.jpg`: 96 × 64 pixels, four solid quadrants. Generated with Pillow from
  RGB `(225,45,45)`, `(35,170,75)`, `(40,95,225)`, `(240,190,30)`, converted to
  CMYK and saved at quality 100, with no subsampling or ICC profile.
- `linear-rgb.icc`: an lcms-generated sRGB matrix profile with each parametric
  transfer curve replaced by type 0, gamma 1. The primaries and white point stay
  unchanged. This is synthetic test data, not an operating-system color profile.

The Chrome PDF regression script attaches the profile to generated JPEG and
transparent PNG images, and creates a PNG with a linear gAMA chunk. It compares
the browser preview with rendered PDF pixels and checks full source dimensions,
transparency and temporary Canvas cleanup.
