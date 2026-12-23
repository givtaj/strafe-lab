import { buildScene, stencilAtlas } from './scene.js'
import { solids } from './course.js'
import { EYE } from './movement.js'

const vertex = `#version 300 es
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec3 color;
layout(location = 3) in float kind;
layout(location = 4) in vec2 uv;
uniform vec3 eye;
uniform vec3 forward;
uniform vec3 right;
uniform vec2 scale;
uniform bool baking;
out vec3 world, n, tint, shadow;
out vec2 tex;
flat out int surface;

void main() {
  world = position;
  n = normal;
  tint = color;
  tex = uv;
  surface = int(kind);
  // Project along the sun onto the deck. Depth in this view is negative elevation.
  vec3 p = position + (baking ? vec3(0.) : .038 * normal);
  shadow = vec3((p.x + .78*p.y) / 22., (p.z - .54*p.y + 12.) / 35., -p.y / 35.);
  if (baking) {
    gl_Position = vec4(shadow, 1.);
    return;
  }
  vec3 delta = position - eye;
  vec3 up = cross(right, forward);
  vec2 xy = vec2(dot(delta, right), dot(delta, up));
  float d = dot(delta, forward);
  const float near = .045, far = 240.;
  gl_Position = vec4(xy * scale, ((far+near)*d - 2.*far*near)/(far-near), d);
}`

const fragment = `#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 world, n, tint, shadow;
in vec2 tex;
flat in int surface;
uniform vec3 eye;
uniform int progress;
uniform sampler2D stencil, contact;
uniform sampler2DShadow depths;
out vec4 pixel;

float hash(vec2 p) {
  vec3 v = fract(p.xyx * .1031);
  v += dot(v, v.yzx + 33.33);
  return fract((v.x + v.y) * v.z);
}

float visibility() {
  vec3 coord = shadow * .5 + .5;
  if (max(abs(shadow.x), abs(shadow.y)) > .999) return 1.;
  coord.z -= .00065;
  return texture(depths, coord);
}

vec3 sky(vec3 ray) {
  vec3 base = mix(vec3(1.,.865,.69), vec3(.245,.652,.824), smoothstep(-.05,.46,ray.y));
  return mix(base,vec3(.07,.31,.59),smoothstep(.38,1.,ray.y));
}

void main() {
  vec3 ray = world - eye;
  float distanceToEye = length(ray);
  vec3 haze = sky(normalize(ray));
  if (surface == 9) {
    pixel = vec4(haze,1.);
    return;
  }
  if (surface == 10 && progress == 0) discard;
  float alpha = 1.;
  if (surface == 8) {
    alpha = smoothstep(.19, .81, texture(stencil,tex).a);
    if (alpha == 0.) discard;
  }
  if (surface == 4 || (surface >= 5 && surface <= 7)) {
    vec3 glow = surface == 4 ? tint :
      surface-5 == progress ? vec3(.89,1.,.18) :
      surface-5 < progress ? vec3(.16,.96,.78) : vec3(.78,.89,.93);
    pixel = vec4(glow,1.);
    return;
  }

  vec3 base = tint;
  if (surface >= 1 && surface <= 3) {
    // Metre-scale modular panels, with derivative-based line widths.
    vec2 p = abs(n.y) > .5 ? world.xz : vec2(abs(n.z) > .5 ? world.x : world.z, world.y);
    vec2 cell = p / (surface == 2 ? vec2(2.,3.) : vec2(2.5,1.55));
    vec2 width = max(fwidth(cell), vec2(.0001));
    vec2 edge = abs(fract(cell+.5)-.5);
    vec2 joint = 1. - smoothstep(vec2(.001), .002+width, edge);
    base *= .98 + .056*hash(floor(cell));
    base *= 1. - .32 * max(joint.x,joint.y) * (1.-smoothstep(.01,.08,max(width.x,width.y)));
    if (surface != 3) {
      vec2 bolt = abs(edge-.042) * vec2(1.6,1.);
      base *= .68 + .32*smoothstep(.005,.012+width.x,length(bolt));
      base += .028*(hash(floor(55.*p))-.5);
    }
    if (surface == 2) base *= texture(contact, (p+vec2(12.,39.))/vec2(24.,55.)).r;
  }
  vec3 sun = normalize(vec3(-.78,1.,.54));
  float direct = max(0.,dot(n,sun)) * visibility();
  vec3 ambient = vec3(.49,.57,.67) * (.9+.12*n.y);
  float occlusion = abs(n.y) > .5 ? 1. : .64+.36*smoothstep(0.,.9,world.y);
  vec3 lit = base * (ambient + vec3(.76,.64,.47)*direct) * occlusion;
  float fog = 1. - exp(-.00023*distanceToEye*distanceToEye);
  pixel = vec4(mix(lit, haze, fog),alpha);
}`

function makeProgram(gl, source) {
  const program = gl.createProgram()
  for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, source]]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, text)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  return program
}

// One offline depth pass for the static sun. Linear depth comparisons soften edges.
function bakeSun(gl, count) {
  const program = makeProgram(gl, '#version 300 es\nvoid main() {}')
  gl.useProgram(program)
  gl.uniform1i(gl.getUniformLocation(program, 'baking'), 1)
  const map = gl.createTexture()
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D, map)
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, 2048, 2048)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE)
  const target = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, target)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, map, 0)
  gl.drawBuffers([gl.NONE])
  gl.readBuffer(gl.NONE)
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
    throw Error('Could not allocate the sun depth buffer.')
  }
  gl.viewport(0, 0, 2048, 2048)
  gl.clear(gl.DEPTH_BUFFER_BIT)
  gl.drawArrays(gl.TRIANGLES, 0, count)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.deleteFramebuffer(target)
  gl.deleteProgram(program)
}

// A soft contact shadow around each solid's footprint anchors it to the floor.
function bakeContact(gl) {
  const size = 512
  const pixels = new Uint8Array(size*size).fill(255)
  for (const {min, max} of solids) {
    if (min[1] !== 0) continue
    for (let j=0; j<size; j++) {
      const z = (j+.5)*55/size-39
      const dz = Math.max(0, min[2]-z, z-max[2])
      if (dz > 1.5) continue
      for (let i=0; i<size; i++) {
        const x = (i+.5)*24/size-12
        const dx = Math.max(0, min[0]-x, x-max[0])
        if (dx > 1.5) continue
        const distance = Math.sqrt(dx*dx+dz*dz)
        const shade = 255 - 105 * Math.exp(-4 * distance)
        pixels[j*size+i] = Math.min(shade, pixels[j*size+i])
      }
    }
  }
  gl.activeTexture(gl.TEXTURE2)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, size, size, 0, gl.RED, gl.UNSIGNED_BYTE, pixels)
  gl.generateMipmap(gl.TEXTURE_2D)
}

export function renderer(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true })
  if (!gl) throw Error('WebGL 2 is unavailable. Try a browser with hardware acceleration enabled.')
  const mesh = buildScene()
  const count = mesh.length / 12
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW)
  for (const [index, size, offset] of [[0,3,0],[1,3,3],[2,3,6],[3,1,9],[4,2,10]]) {
    gl.vertexAttribPointer(index, size, gl.FLOAT, false, 48, offset*4)
    gl.enableVertexAttribArray(index)
  }
  gl.enable(gl.DEPTH_TEST)
  bakeSun(gl, count)
  bakeContact(gl)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
  const program = makeProgram(gl, fragment)
  gl.useProgram(program)
  const uniforms = {}
  for (const name of ['eye','forward','right','scale','progress','depths','stencil','contact']) {
    uniforms[name] = gl.getUniformLocation(program, name)
  }
  gl.activeTexture(gl.TEXTURE0)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, stencilAtlas())
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.uniform1i(uniforms.stencil, 0)
  gl.uniform1i(uniforms.depths, 1)
  gl.uniform1i(uniforms.contact, 2)

  // A stationary runner still has a timer. Reuse the last composited image.
  let last = {}
  return function draw({x,y,z}, {yaw,pitch}, passed) {
    const ratio = Math.min(window.devicePixelRatio, 1.5, 1920 / canvas.clientWidth)
    const w = Math.round(canvas.clientWidth * ratio), h = Math.round(canvas.clientHeight * ratio)
    if (last.x === x && last.y === y && last.z === z && last.yaw === yaw &&
        last.pitch === pitch && last.passed === passed && last.w === w && last.h === h) return
    last = { x, y, z, yaw, pitch, passed, w, h }
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }
    gl.viewport(0,0,w,h)
    const f = 1 / Math.tan(36 * Math.PI / 180)
    gl.uniform2f(uniforms.scale, f*h/w, f)
    gl.uniform3f(uniforms.eye, x, y+EYE, z)
    gl.uniform3f(uniforms.right, Math.cos(yaw), 0, Math.sin(yaw))
    gl.uniform3f(uniforms.forward, Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch),
      -Math.cos(yaw)*Math.cos(pitch))
    gl.uniform1i(uniforms.progress, passed)
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLES, 0, count)
  }
}
