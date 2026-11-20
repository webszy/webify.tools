const vertexSource = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = vec2(p.x, 1.0 - p.y);
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`

const fragmentSource = `#version 300 es
precision highp float;
uniform sampler2D colorTexture;
uniform sampler2D normalTexture;
uniform vec2 aspect;
uniform vec2 lightPosition;
uniform float intensity;
uniform float ySign;
in vec2 uv;
out vec4 pixel;

vec3 linearize(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), greaterThan(c, vec3(0.04045)));
}

vec3 encodeSrgb(vec3 c) {
  return mix(12.92 * c, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, greaterThan(c, vec3(0.0031308)));
}

void main() {
  vec4 color = texture(colorTexture, uv);
  vec3 normal = (texture(normalTexture, uv).rgb * 255.0 - 128.0) / 127.0;
  normal.y *= ySign;
  // PNG coordinates increase downward. OpenGL normals point up along +Y.
  vec2 offset = (lightPosition - uv) * aspect * vec2(1.0, -1.0);
  vec3 light = normalize(vec3(offset, 0.55));
  float diffuse = max(dot(normalize(normal), light), 0.0);
  vec3 lit = clamp(linearize(color.rgb) * (0.28 + intensity * diffuse), 0.0, 1.0);
  pixel = vec4(encodeSrgb(lit), color.a);
}
`

function attachShader(gl: WebGL2RenderingContext, program: WebGLProgram, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('Shader allocation failed')
  try {
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('Shader compilation failed')
    gl.attachShader(program, shader)
  }
  finally {
    gl.deleteShader(shader)
  }
}

export function openSpriteLighting(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: false, antialias: false, depth: false })
  if (!context) return null
  const gl = context

  const program = gl.createProgram()
  const color = gl.createTexture()
  const normal = gl.createTexture()
  function dispose() {
    gl.deleteTexture(color)
    gl.deleteTexture(normal)
    gl.deleteProgram(program)
    if (!gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext()
  }

  try {
    if (!program || !color || !normal) throw new Error('WebGL resource allocation failed')
    attachShader(gl, program, gl.VERTEX_SHADER, vertexSource)
    attachShader(gl, program, gl.FRAGMENT_SHADER, fragmentSource)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Shader linking failed')
    gl.useProgram(program)
    gl.uniform1i(gl.getUniformLocation(program, 'colorTexture'), 0)
    gl.uniform1i(gl.getUniformLocation(program, 'normalTexture'), 1)
    const longest = Math.max(canvas.width, canvas.height)
    gl.uniform2f(gl.getUniformLocation(program, 'aspect'), canvas.width / longest, canvas.height / longest)
    const position = gl.getUniformLocation(program, 'lightPosition')
    const intensity = gl.getUniformLocation(program, 'intensity')
    const ySign = gl.getUniformLocation(program, 'ySign')

    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    const maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
    return {
      upload(kind: 'color' | 'normal', bitmap: ImageBitmap) {
        if (bitmap.width > maxTextureSize || bitmap.height > maxTextureSize
          || bitmap.width !== canvas.width || bitmap.height !== canvas.height) {
          throw new Error('Texture size is unsupported')
        }
        gl.activeTexture(kind === 'color' ? gl.TEXTURE0 : gl.TEXTURE1)
        gl.bindTexture(gl.TEXTURE_2D, kind === 'color' ? color : normal)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
        // RGBA8 leaves normal channels as data. The shader linearizes only sprite colors.
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bitmap)
        if (gl.getError() !== gl.NO_ERROR) throw new Error('Texture upload failed')
      },
      draw(x: number, y: number, amount: number, directx: boolean) {
        gl.viewport(0, 0, canvas.width, canvas.height)
        gl.uniform2f(position, x, y)
        gl.uniform1f(intensity, amount)
        gl.uniform1f(ySign, directx ? -1 : 1)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      },
      dispose,
    }
  }
  catch (cause) {
    dispose()
    throw cause
  }
}
