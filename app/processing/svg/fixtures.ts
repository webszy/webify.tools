// Synthetic XML used by both the sanitizer tests and the isolated MCP browser lab.
const SVG_NS = 'http://www.w3.org/2000/svg'

export const icon = `<svg xmlns="${SVG_NS}" viewBox="0 0 24 24">
  <!-- generator -->
  <!--! Copyright -->
  <metadata>CC-BY</metadata>
  <rect x="0" y="0" width="10.123456" height="10" fill="red"/>
  <path d="M0 0 L1.123456789 2.987654321"/>
</svg>`

export const hostile = `<svg xmlns="${SVG_NS}" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 24 24" onload="alert(1)">
  <script>alert(1)</script>
  <foreignObject width="10" height="10"><div xmlns="http://www.w3.org/1999/xhtml" onclick="alert(1)">x</div></foreignObject>
  <set attributeName="onload" to="alert(1)"/>
  <image href="https://evil.test/a.png" width="10" height="10"/>
  <image xlink:href="https://evil.test/b.png" width="10" height="10"/>
  <image href="data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+PC9zdmc+" width="1" height="1"/>
  <use href="https://evil.test/x.svg#a"/>
  <use href="#icon"/>
  <a href="javascript:alert(1)"><text>bad</text></a>
  <a href="https://example.com/about"><text>about</text></a>
  <rect width="10" height="10" fill="url(#g)" style="fill:url(https://evil.test/p)"/>
  <style>@import url(https://evil.test/x.css); .a{fill:url(#g)}</style>
  <defs>
    <linearGradient id="g"><stop offset="0" stop-color="#f00"/></linearGradient>
    <symbol id="icon"><rect width="1" height="1"/></symbol>
  </defs>
</svg>`
