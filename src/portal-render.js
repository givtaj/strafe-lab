import { cells } from './course.js'
import { makeProgram, uploadMesh, viewport } from './render.js'
import { camera, visibility } from './visibility.js'
import { buildSwitchback, signs } from './switchback.js'

// The lighting is static in room space. An analytic skylight pattern means
// that dropping a neighbouring draw never removes a light or a shadow.
const fragment = `#version 300 es
precision highp float;
in vec3 world, n, tint;
in vec2 tex;
flat in int surface;
uniform vec3 eye;
uniform vec4 bounds;
uniform float height;
uniform sampler2D stencil;
out vec4 pixel;

float grain(vec2 p) {
  vec3 v = fract(p.xyx * .107);
  v += dot(v, v.yzx + 31.);
  return fract((v.x+v.z)*v.y);
}

float seam(float x, float halfWidth) {
  float aa = max(.0001, fwidth(x));
  return 1. - smoothstep(halfWidth, halfWidth + aa, abs(fract(x+.5)-.5));
}

void main() {
  vec2 p = world.xz - .5*(bounds.xy + bounds.zw);
  vec2 gap = .5*(bounds.zw - bounds.xy) - abs(p);
  vec2 uv = abs(n.y) > .5 ? world.xz : vec2(abs(n.z) > .5 ? world.x : world.z, world.y);
  vec3 base = tint;
  float alpha = 1.;
  if (surface == 8) {
    alpha = smoothstep(.08,.84,texture(stencil,tex).a);
    if (alpha == 0.) discard;
  }
  if (surface == 4) {
    pixel = vec4(tint,1.);
    return;
  }
  if (surface == 9) {
    pixel = vec4(mix(vec3(.58,.8,.93),vec3(1.,.98,.86),smoothstep(-5.,5.,p.x+p.y)),1.);
    return;
  }
  if (surface == 1 || surface == 2) {
    vec2 cell = uv / (surface == 2 ? vec2(1.5) : vec2(2.,1.5));
    float joints = max(seam(cell.x,.002),seam(cell.y,.002));
    base *= .985 + .05*grain(floor(cell+.5)) - .3*joints;
    float scale = length(fwidth(uv));
    base += (grain(floor(uv*100.))-.5)*.045*(1.-smoothstep(.01,.05,scale));
    if (surface == 1) {
      vec2 inset = abs(fract(cell+.5)-.5);
      base *= 1. - .32*(1.-smoothstep(.005,.009+scale*.25,length(inset-.045)));
    }
  }

  vec3 view = normalize(eye-world);
  vec3 light;
  if (height > 4.) {
    // Project the skylight and its crossbars down the walls and over the floor.
    vec3 sun = vec3(.48,1.,.64);
    vec2 roof = p + (height-world.y)*sun.xz;
    float aperture = 1.-smoothstep(4.93,5.04,max(abs(roof.x),abs(roof.y)));
    float bars = max(seam((roof.x+5.)/2.,.044),seam((roof.y+5.)/2.5,.022));
    float diffuse = max(dot(n,normalize(sun)),0.) * aperture * (1.-.94*bars);
    float sky = .65 + .13*n.y + .05*n.z;
    light = sky*vec3(.86,.95,1.04) + diffuse*vec3(.84,.72,.56);
    if (n.y > .9) {
      // A soft reflection in the sealed floor.
      vec2 spec = p - height*view.xz/max(view.y,.02);
      light += vec3(.17,.21,.23)*exp(-.027*dot(spec,spec));
    }
  } else {
    float edge = min(gap.x,gap.y);
    light = vec3(.62,.85,.96)*(.84+.16*n.y) + vec3(.14,.28,.3)*exp(-edge*2.);
  }
  float contact = n.y > .9 ? min(gap.x,gap.y) : min(world.y,height-world.y);
  light *= .65+.35*smoothstep(0.,.68,contact);
  float fog = smoothstep(5.,40.,length(eye-world))*.32;
  pixel = vec4(mix(base*light,vec3(.58,.75,.81),fog),alpha);
}`

export function portalRenderer(canvas) {
  const { mesh, ranges } = buildSwitchback()
  const gl = uploadMesh(canvas, mesh)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
  const program = makeProgram(gl, fragment)
  gl.useProgram(program)
  const u = {}
  for (const id of ['eye', 'right', 'forward', 'scale', 'bounds', 'height']) {
    u[id] = gl.getUniformLocation(program, id)
  }
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, signs())
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.uniform1i(gl.getUniformLocation(program, 'stencil'), 0)

  function submit(mask) {
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT)
    let triangles = 0
    for (const [i, { first, count }] of ranges.entries()) {
      if (!mask[i]) continue
      const { x0, x1, z0, z1, height } = cells[i]
      gl.uniform4f(u.bounds, x0, z0, x1, z1)
      gl.uniform1f(u.height, height)
      gl.drawArrays(gl.TRIANGLES, first, count)
      triangles += count / 3
    }
    return triangles
  }

  function pixels(w, h) {
    const buffer = new Uint8Array(w*h*4)
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buffer)
    return new Uint32Array(buffer.buffer)
  }

  const all = cells.map(() => true)
  const total = mesh.length / 36
  return function render(position, orientation, culling, compare = false) {
    const { w, h } = viewport(canvas)
    const cam = camera(position, orientation, w/h)
    const result = visibility(cam)
    const drawn = culling ? result.view : all
    gl.viewport(0, 0, w, h)
    for (const key of ['eye', 'right', 'forward']) gl.uniform3fv(u[key], cam[key])
    gl.uniform2fv(u.scale, cam.scale)

    // Readbacks are synchronous and only run on explicit request. Draw the
    // selected mode last so that comparing never changes what the player sees.
    let before, difference
    if (compare) {
      submit(culling ? all : result.view)
      before = pixels(w, h)
    }
    const triangles = submit(drawn)
    if (compare) {
      const after = pixels(w, h)
      difference = 0
      for (let i = 0; i < before.length; i++) {
        if (before[i] !== after[i]) difference++
      }
    }
    return { ...result, cam, drawn, triangles, total, difference }
  }
}
