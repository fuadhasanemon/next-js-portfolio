/*
 * Interactive, pointer-driven fluid background (used in the footer).
 *
 * The GPU engine is adapted from "WebGL Fluid Simulation" by Pavel Dobryakov
 * https://github.com/PavelDoGreat/WebGL-Fluid-Simulation
 *
 * MIT License
 *
 * Copyright (c) 2017 Pavel Dobryakov
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 *
 * Changes for this site:
 * - Two engines behind one interface: the WebGL solver above, and a small CPU
 *   solver on a 2D canvas for browsers that refuse WebGL (Chrome does this for
 *   blocklisted GPUs, or for a site after a GPU crash).
 * - Dye has two channels, one per theme colour (--accent-2 teal, --accent
 *   violet). The display only ever shows mixes between those two, so overlaps
 *   can't produce off-brand hues.
 * - Driven only by the visitor's pointer: no automatic motion. The loop
 *   sleeps once a trail has faded, and stays off offscreen, in hidden tabs
 *   and under prefers-reduced-motion.
 * - A readability mask caps the fluid behind text to keep WCAG contrast.
 */
import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";

const CONFIG = {
  SIM_RESOLUTION: 128,
  DYE_RESOLUTION: 768,
  DYE_RESOLUTION_COARSE: 512,
  CPU_RESOLUTION: 96, // cells along the short side for the CPU engine
  DENSITY_DISSIPATION: 0.95,
  // The coarse CPU grid smears dye as it moves (numerical diffusion), so it
  // fades on its own; it needs less explicit decay and a little more gain to
  // read like the GPU version.
  CPU_DENSITY_DISSIPATION: 0.3,
  CPU_GAIN: 1.6,
  VELOCITY_DISSIPATION: 0.3,
  PRESSURE: 0.8,
  PRESSURE_ITERATIONS: 20,
  CPU_PRESSURE_ITERATIONS: 10,
  CURL: 28,
  SPLAT_RADIUS: 0.22,
  SPLAT_FORCE: 6000,
  // Dye added per pointer move, and per click or tap.
  POINTER_STRENGTH: 0.18,
  TAP_STRENGTH: 0.8,
  // After this long without input the trail has faded out and the loop
  // sleeps (ms). The CPU grid uses less dissipation, so it fades later.
  IDLE_MS: 6000,
  CPU_IDLE_MS: 12000,
};

// How the dye sits on each background by default: the most opaque the fluid
// ever gets. A use can pass its own (`look` prop), e.g. a faint footer wash.
const LOOK = {
  dark: { intensity: 1, maxAlpha: 0.78 },
  light: { intensity: 1, maxAlpha: 0.42 },
};
// Default dye colours: CSS custom properties holding "r g b". Two or three.
const DEFAULT_COLORS = ["--accent-2", "--accent"];

// Opacity ceilings for the fluid behind text, from WCAG 2.1 SC 1.4.3 (4.5:1
// for normal text, 3:1 for large text). Worked out for any teal/violet mix of
// fluid over the page background and the aurora glow, then confirmed by
// measuring every text run on screen with the fluid stirred hard (desktop and
// 390px, both themes, GPU and CPU engines). On phones the aurora's peak sits
// right behind the copy, which is what sets the tight body-text values.
//   text     muted copy: paragraph, badge, stat labels
//   display  the ink headline
//   accent   the accent-gradient word ("intent")
//   card     ink and muted text on the frosted card
//   chrome   the header nav: on the brightest part of the aurora it measures
//            4.87:1 with no fluid at all, so no fluid behind it
// Elements opt in with data-fluid-protect="<level>".
const CAPS = {
  dark: { text: 0.02, display: 0.4, accent: 0.17, card: 0.27, chrome: 0 },
  light: { text: 0.06, display: 0.6, accent: 0, card: 0.37, chrome: 0 },
};
// Clear space around each protected box (px), the softness of the edge
// (gaussian sigma, px), and the mask's downscale factor.
const PROTECT = { pad: 10, sigma: 14, scale: 6 };

// Composition, not accessibility: the fluid is strongest on the right and
// stays quiet on the copy side. `calm` is the ceiling on the quiet side; it
// ramps to full strength between `from` and `to` (fractions of the width on
// wide screens, of the height from the top on narrow ones).
const STAGE = {
  calm: 0.3,
  wide: { from: 0.42, to: 0.78 },
  narrow: { from: 0.45, to: 0.95 },
};
// The fixed header sits over the hero, so it counts too. Protected as one
// full-width strip: per-link pockets read as dark blocks around the logo, a
// single band reads as a soft fade along the top edge.
const HEADER_SELECTOR = "header.site-header";

const readRgb = (name) => {
  const raw = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  const parts = raw.split(/\s+/).map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return [0.6, 0.5, 1];
  return parts.map((n) => n / 255);
};

/**
 * The dye colours (up to three, one per dye channel) and the opacity limits
 * for the current theme. With two colours the third channel is never fed.
 */
const readLook = (theme, colors, look = LOOK) => {
  const [a, b, c = b] = colors.map(readRgb);
  return {
    colorA: a,
    colorB: b,
    colorC: c,
    ...LOOK[theme === "light" ? "light" : "dark"],
    ...look[theme === "light" ? "light" : "dark"],
  };
};

// =========================================================== GPU engine ===

const BASE_VERT = `
  precision highp float;
  attribute vec2 aPosition;
  varying vec2 vUv;
  varying vec2 vL;
  varying vec2 vR;
  varying vec2 vT;
  varying vec2 vB;
  uniform vec2 texelSize;
  void main () {
    vUv = aPosition * 0.5 + 0.5;
    vL = vUv - vec2(texelSize.x, 0.0);
    vR = vUv + vec2(texelSize.x, 0.0);
    vT = vUv + vec2(0.0, texelSize.y);
    vB = vUv - vec2(0.0, texelSize.y);
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

const CLEAR_FRAG = `
  precision mediump float;
  precision mediump sampler2D;
  varying highp vec2 vUv;
  uniform sampler2D uTexture;
  uniform float value;
  void main () {
    gl_FragColor = value * texture2D(uTexture, vUv);
  }
`;

// r, g, b = amounts of theme colours A, B, C. The hue is always a weighted
// mix of those colours (never brighter, never a new hue); the total amount
// only sets how opaque it is. uMask holds, per pixel, the highest opacity the
// text above it can afford (WCAG), so the fluid thins out behind copy.
const DISPLAY_FRAG = `
  precision highp float;
  precision highp sampler2D;
  varying vec2 vUv;
  uniform sampler2D uTexture;
  uniform sampler2D uMask;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;
  uniform float uIntensity;
  uniform float uMaxAlpha;
  void main () {
    vec3 d = max(texture2D(uTexture, vUv).rgb, vec3(0.0));
    float total = d.x + d.y + d.z;
    float a = min(total * uIntensity, 1.0) * uMaxAlpha;
    a = min(a, texture2D(uMask, vUv).r);
    vec3 col = (uColorA * d.x + uColorB * d.y + uColorC * d.z) / max(total, 0.00001);
    gl_FragColor = vec4(col * a, a);
  }
`;

const SPLAT_FRAG = `
  precision highp float;
  precision highp sampler2D;
  varying vec2 vUv;
  uniform sampler2D uTarget;
  uniform float aspectRatio;
  uniform vec3 color;
  uniform vec2 point;
  uniform float radius;
  void main () {
    vec2 p = vUv - point.xy;
    p.x *= aspectRatio;
    vec3 splat = exp(-dot(p, p) / radius) * color;
    vec3 base = texture2D(uTarget, vUv).xyz;
    gl_FragColor = vec4(base + splat, 1.0);
  }
`;

const ADVECTION_FRAG = `
  precision highp float;
  precision highp sampler2D;
  varying vec2 vUv;
  uniform sampler2D uVelocity;
  uniform sampler2D uSource;
  uniform vec2 texelSize;
  uniform vec2 dyeTexelSize;
  uniform float dt;
  uniform float dissipation;

  vec4 bilerp (sampler2D sam, vec2 uv, vec2 tsize) {
    vec2 st = uv / tsize - 0.5;
    vec2 iuv = floor(st);
    vec2 fuv = fract(st);
    vec4 a = texture2D(sam, (iuv + vec2(0.5, 0.5)) * tsize);
    vec4 b = texture2D(sam, (iuv + vec2(1.5, 0.5)) * tsize);
    vec4 c = texture2D(sam, (iuv + vec2(0.5, 1.5)) * tsize);
    vec4 d = texture2D(sam, (iuv + vec2(1.5, 1.5)) * tsize);
    return mix(mix(a, b, fuv.x), mix(c, d, fuv.x), fuv.y);
  }

  void main () {
  #ifdef MANUAL_FILTERING
    vec2 coord = vUv - dt * bilerp(uVelocity, vUv, texelSize).xy * texelSize;
    vec4 result = bilerp(uSource, coord, dyeTexelSize);
  #else
    vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * texelSize;
    vec4 result = texture2D(uSource, coord);
  #endif
    float decay = 1.0 + dissipation * dt;
    gl_FragColor = result / decay;
  }
`;

const DIVERGENCE_FRAG = `
  precision mediump float;
  precision mediump sampler2D;
  varying highp vec2 vUv;
  varying highp vec2 vL;
  varying highp vec2 vR;
  varying highp vec2 vT;
  varying highp vec2 vB;
  uniform sampler2D uVelocity;
  void main () {
    float L = texture2D(uVelocity, vL).x;
    float R = texture2D(uVelocity, vR).x;
    float T = texture2D(uVelocity, vT).y;
    float B = texture2D(uVelocity, vB).y;
    vec2 C = texture2D(uVelocity, vUv).xy;
    if (vL.x < 0.0) { L = -C.x; }
    if (vR.x > 1.0) { R = -C.x; }
    if (vT.y > 1.0) { T = -C.y; }
    if (vB.y < 0.0) { B = -C.y; }
    float div = 0.5 * (R - L + T - B);
    gl_FragColor = vec4(div, 0.0, 0.0, 1.0);
  }
`;

const CURL_FRAG = `
  precision mediump float;
  precision mediump sampler2D;
  varying highp vec2 vUv;
  varying highp vec2 vL;
  varying highp vec2 vR;
  varying highp vec2 vT;
  varying highp vec2 vB;
  uniform sampler2D uVelocity;
  void main () {
    float L = texture2D(uVelocity, vL).y;
    float R = texture2D(uVelocity, vR).y;
    float T = texture2D(uVelocity, vT).x;
    float B = texture2D(uVelocity, vB).x;
    float vorticity = R - L - T + B;
    gl_FragColor = vec4(0.5 * vorticity, 0.0, 0.0, 1.0);
  }
`;

const VORTICITY_FRAG = `
  precision highp float;
  precision highp sampler2D;
  varying vec2 vUv;
  varying vec2 vL;
  varying vec2 vR;
  varying vec2 vT;
  varying vec2 vB;
  uniform sampler2D uVelocity;
  uniform sampler2D uCurl;
  uniform float curl;
  uniform float dt;
  void main () {
    float L = texture2D(uCurl, vL).x;
    float R = texture2D(uCurl, vR).x;
    float T = texture2D(uCurl, vT).x;
    float B = texture2D(uCurl, vB).x;
    float C = texture2D(uCurl, vUv).x;
    vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
    force /= length(force) + 0.0001;
    force *= curl * C;
    force.y *= -1.0;
    vec2 velocity = texture2D(uVelocity, vUv).xy;
    velocity += force * dt;
    velocity = min(max(velocity, -1000.0), 1000.0);
    gl_FragColor = vec4(velocity, 0.0, 1.0);
  }
`;

const PRESSURE_FRAG = `
  precision mediump float;
  precision mediump sampler2D;
  varying highp vec2 vUv;
  varying highp vec2 vL;
  varying highp vec2 vR;
  varying highp vec2 vT;
  varying highp vec2 vB;
  uniform sampler2D uPressure;
  uniform sampler2D uDivergence;
  void main () {
    float L = texture2D(uPressure, vL).x;
    float R = texture2D(uPressure, vR).x;
    float T = texture2D(uPressure, vT).x;
    float B = texture2D(uPressure, vB).x;
    float divergence = texture2D(uDivergence, vUv).x;
    float pressure = (L + R + B + T - divergence) * 0.25;
    gl_FragColor = vec4(pressure, 0.0, 0.0, 1.0);
  }
`;

const GRADIENT_SUBTRACT_FRAG = `
  precision mediump float;
  precision mediump sampler2D;
  varying highp vec2 vUv;
  varying highp vec2 vL;
  varying highp vec2 vR;
  varying highp vec2 vT;
  varying highp vec2 vB;
  uniform sampler2D uPressure;
  uniform sampler2D uVelocity;
  void main () {
    float L = texture2D(uPressure, vL).x;
    float R = texture2D(uPressure, vR).x;
    float T = texture2D(uPressure, vT).x;
    float B = texture2D(uPressure, vB).x;
    vec2 velocity = texture2D(uVelocity, vUv).xy;
    velocity.xy -= vec2(R - L, T - B);
    gl_FragColor = vec4(velocity, 0.0, 1.0);
  }
`;

function getContext(canvas) {
  const params = {
    alpha: true,
    depth: false,
    stencil: false,
    antialias: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: false,
    // Let the browser decline instead of falling back to a slow path.
    failIfMajorPerformanceCaveat: true,
  };
  let gl = canvas.getContext("webgl2", params);
  const isWebGL2 = !!gl;
  if (!gl) gl = canvas.getContext("webgl", params);
  if (!gl) return { reason: "the browser did not give us a WebGL context" };
  if (gl.isContextLost()) return { reason: "the WebGL context was lost" };

  let halfFloat;
  let supportLinear;
  if (isWebGL2) {
    gl.getExtension("EXT_color_buffer_float");
    supportLinear = !!gl.getExtension("OES_texture_float_linear");
    halfFloat = gl.HALF_FLOAT;
  } else {
    const ext = gl.getExtension("OES_texture_half_float");
    if (!ext) return { reason: "half-float textures are not supported" };
    supportLinear = !!gl.getExtension("OES_texture_half_float_linear");
    halfFloat = ext.HALF_FLOAT_OES;
  }

  const internal = isWebGL2 ? gl.RGBA16F : gl.RGBA;
  // Can we actually render into a half-float texture here?
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, internal, 4, 4, 0, gl.RGBA, halfFloat, null);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(
    gl.FRAMEBUFFER,
    gl.COLOR_ATTACHMENT0,
    gl.TEXTURE_2D,
    tex,
    0,
  );
  const ok =
    gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(fbo);
  gl.deleteTexture(tex);
  if (!ok) return { reason: "this GPU cannot render into half-float textures" };

  return { gl, halfFloat, internal, supportLinear, isWebGL2 };
}

/** @returns {{engine: object} | {reason: string}} */
function createGpuEngine(canvas, coarse) {
  const context = getContext(canvas);
  if (context.reason) return context;
  const { gl, halfFloat, internal, supportLinear, isWebGL2 } = context;

  // --- programs ------------------------------------------------------------
  const shaders = [];
  const compile = (type, source, defines = "") => {
    const shader = gl.createShader(type);
    shaders.push(shader);
    gl.shaderSource(shader, defines + source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(`a shader failed to compile: ${gl.getShaderInfoLog(shader)}`);
    }
    return shader;
  };

  let programs;
  try {
    const baseVert = compile(gl.VERTEX_SHADER, BASE_VERT);
    const makeProgram = (frag, defines) => {
      const program = gl.createProgram();
      gl.attachShader(program, baseVert);
      gl.attachShader(program, compile(gl.FRAGMENT_SHADER, frag, defines));
      gl.bindAttribLocation(program, 0, "aPosition");
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(`a shader failed to link: ${gl.getProgramInfoLog(program)}`);
      }
      const uniforms = {};
      const n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) {
        const { name } = gl.getActiveUniform(program, i);
        uniforms[name] = gl.getUniformLocation(program, name);
      }
      return { program, uniforms, bind: () => gl.useProgram(program) };
    };
    programs = [
      CLEAR_FRAG,
      DISPLAY_FRAG,
      SPLAT_FRAG,
      ADVECTION_FRAG,
      DIVERGENCE_FRAG,
      CURL_FRAG,
      VORTICITY_FRAG,
      PRESSURE_FRAG,
      GRADIENT_SUBTRACT_FRAG,
    ].map((frag) =>
      makeProgram(
        frag,
        frag === ADVECTION_FRAG && !supportLinear
          ? "#define MANUAL_FILTERING\n"
          : "",
      ),
    );
  } catch (error) {
    shaders.forEach((s) => gl.deleteShader(s));
    return { reason: error.message };
  }
  const [
    clearProg,
    displayProg,
    splatProg,
    advectionProg,
    divergenceProg,
    curlProg,
    vorticityProg,
    pressureProg,
    gradientProg,
  ] = programs;

  // --- full-screen quad ----------------------------------------------------
  const buffers = [gl.createBuffer(), gl.createBuffer()];
  gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]),
    gl.STATIC_DRAW,
  );
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers[1]);
  gl.bufferData(
    gl.ELEMENT_ARRAY_BUFFER,
    new Uint16Array([0, 1, 2, 0, 2, 3]),
    gl.STATIC_DRAW,
  );
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(0);

  const blit = (target) => {
    if (target) {
      gl.viewport(0, 0, target.width, target.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    } else {
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  };

  // --- framebuffers --------------------------------------------------------
  const createFBO = (w, h, filter) => {
    gl.activeTexture(gl.TEXTURE0);
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, gl.RGBA, halfFloat, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      texture,
      0,
    );
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return {
      fbo,
      width: w,
      height: h,
      texelSizeX: 1 / w,
      texelSizeY: 1 / h,
      attach(id) {
        gl.activeTexture(gl.TEXTURE0 + id);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        return id;
      },
      dispose() {
        gl.deleteFramebuffer(fbo);
        gl.deleteTexture(texture);
      },
    };
  };
  const createDoubleFBO = (w, h, filter) => {
    const pair = {
      read: createFBO(w, h, filter),
      write: createFBO(w, h, filter),
      texelSizeX: 1 / w,
      texelSizeY: 1 / h,
      swap() {
        [pair.read, pair.write] = [pair.write, pair.read];
      },
      dispose() {
        pair.read.dispose();
        pair.write.dispose();
      },
    };
    return pair;
  };

  // Short side at `resolution` cells, long side by aspect, but never more
  // than 2.5x the short side: a wide, short strip (a footer) would otherwise
  // ask for a huge texture. Over that, both sides shrink and cells stay square.
  const getResolution = (resolution) => {
    let aspect = gl.drawingBufferWidth / gl.drawingBufferHeight;
    if (aspect < 1) aspect = 1 / aspect;
    const longest = resolution * 2.5;
    const scale = Math.min(1, longest / (resolution * aspect));
    const min = Math.max(16, Math.round(resolution * scale));
    const max = Math.max(16, Math.round(resolution * aspect * scale));
    return gl.drawingBufferWidth > gl.drawingBufferHeight
      ? { width: max, height: min }
      : { width: min, height: max };
  };

  let dye;
  let velocity;
  let divergence;
  let curl;
  let pressure;
  const disposeFramebuffers = () => {
    [dye, velocity, divergence, curl, pressure].forEach((f) => f?.dispose());
    dye = velocity = divergence = curl = pressure = undefined;
  };
  const initFramebuffers = () => {
    disposeFramebuffers();
    const sim = getResolution(CONFIG.SIM_RESOLUTION);
    const dyeRes = getResolution(
      coarse ? CONFIG.DYE_RESOLUTION_COARSE : CONFIG.DYE_RESOLUTION,
    );
    const filter = supportLinear ? gl.LINEAR : gl.NEAREST;
    gl.disable(gl.BLEND);
    dye = createDoubleFBO(dyeRes.width, dyeRes.height, filter);
    velocity = createDoubleFBO(sim.width, sim.height, filter);
    divergence = createFBO(sim.width, sim.height, gl.NEAREST);
    curl = createFBO(sim.width, sim.height, gl.NEAREST);
    pressure = createDoubleFBO(sim.width, sim.height, gl.NEAREST);
  };

  let look = null;
  const aspect = () => canvas.width / canvas.height;

  // Readability mask: 8-bit, filterable everywhere. Starts as "no limit".
  const maskTexture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, maskTexture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([255, 255, 255, 255]),
  );

  const engine = {
    label: `${isWebGL2 ? "WebGL2" : "WebGL1"}, ${supportLinear ? "hardware" : "manual"} filtering`,
    aspect,

    resize(cssWidth, cssHeight, dpr) {
      const w = Math.max(1, Math.floor(cssWidth * dpr));
      const h = Math.max(1, Math.floor(cssHeight * dpr));
      if (canvas.width === w && canvas.height === h && dye) return;
      canvas.width = w;
      canvas.height = h;
      initFramebuffers();
    },

    setLook(next) {
      look = next;
    },

    // Empty the field: no dye, no motion.
    clear() {
      gl.clearColor(0, 0, 0, 0);
      [dye, velocity, pressure].forEach((pair) => {
        [pair.read, pair.write].forEach((target) => {
          gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
          gl.clear(gl.COLOR_BUFFER_BIT);
        });
      });
    },

    // `mask` is a 2D canvas; its red channel is the opacity ceiling.
    setMask(mask) {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, maskTexture);
      // Canvas rows run top-down, texture rows bottom-up.
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    },

    // `amounts`: dye added to each colour channel [A, B, C].
    splat(x, y, dx, dy, amounts, radius) {
      const r = (radius / 100) * (aspect() > 1 ? aspect() : 1);
      splatProg.bind();
      gl.uniform1i(splatProg.uniforms.uTarget, velocity.read.attach(0));
      gl.uniform1f(splatProg.uniforms.aspectRatio, aspect());
      gl.uniform2f(splatProg.uniforms.point, x, y);
      gl.uniform3f(splatProg.uniforms.color, dx, dy, 0);
      gl.uniform1f(splatProg.uniforms.radius, r);
      blit(velocity.write);
      velocity.swap();

      gl.uniform1i(splatProg.uniforms.uTarget, dye.read.attach(0));
      gl.uniform3f(splatProg.uniforms.color, amounts[0], amounts[1], amounts[2]);
      blit(dye.write);
      dye.swap();
    },

    step(dt) {
      gl.disable(gl.BLEND);
      const tx = velocity.texelSizeX;
      const ty = velocity.texelSizeY;

      curlProg.bind();
      gl.uniform2f(curlProg.uniforms.texelSize, tx, ty);
      gl.uniform1i(curlProg.uniforms.uVelocity, velocity.read.attach(0));
      blit(curl);

      vorticityProg.bind();
      gl.uniform2f(vorticityProg.uniforms.texelSize, tx, ty);
      gl.uniform1i(vorticityProg.uniforms.uVelocity, velocity.read.attach(0));
      gl.uniform1i(vorticityProg.uniforms.uCurl, curl.attach(1));
      gl.uniform1f(vorticityProg.uniforms.curl, CONFIG.CURL);
      gl.uniform1f(vorticityProg.uniforms.dt, dt);
      blit(velocity.write);
      velocity.swap();

      divergenceProg.bind();
      gl.uniform2f(divergenceProg.uniforms.texelSize, tx, ty);
      gl.uniform1i(divergenceProg.uniforms.uVelocity, velocity.read.attach(0));
      blit(divergence);

      clearProg.bind();
      gl.uniform1i(clearProg.uniforms.uTexture, pressure.read.attach(0));
      gl.uniform1f(clearProg.uniforms.value, CONFIG.PRESSURE);
      blit(pressure.write);
      pressure.swap();

      pressureProg.bind();
      gl.uniform2f(pressureProg.uniforms.texelSize, tx, ty);
      gl.uniform1i(pressureProg.uniforms.uDivergence, divergence.attach(0));
      for (let i = 0; i < CONFIG.PRESSURE_ITERATIONS; i++) {
        gl.uniform1i(pressureProg.uniforms.uPressure, pressure.read.attach(1));
        blit(pressure.write);
        pressure.swap();
      }

      gradientProg.bind();
      gl.uniform2f(gradientProg.uniforms.texelSize, tx, ty);
      gl.uniform1i(gradientProg.uniforms.uPressure, pressure.read.attach(0));
      gl.uniform1i(gradientProg.uniforms.uVelocity, velocity.read.attach(1));
      blit(velocity.write);
      velocity.swap();

      advectionProg.bind();
      gl.uniform2f(advectionProg.uniforms.texelSize, tx, ty);
      if (!supportLinear) {
        gl.uniform2f(advectionProg.uniforms.dyeTexelSize, tx, ty);
      }
      const velocityId = velocity.read.attach(0);
      gl.uniform1i(advectionProg.uniforms.uVelocity, velocityId);
      gl.uniform1i(advectionProg.uniforms.uSource, velocityId);
      gl.uniform1f(advectionProg.uniforms.dt, dt);
      gl.uniform1f(advectionProg.uniforms.dissipation, CONFIG.VELOCITY_DISSIPATION);
      blit(velocity.write);
      velocity.swap();

      if (!supportLinear) {
        gl.uniform2f(advectionProg.uniforms.dyeTexelSize, dye.texelSizeX, dye.texelSizeY);
      }
      gl.uniform1i(advectionProg.uniforms.uVelocity, velocity.read.attach(0));
      gl.uniform1i(advectionProg.uniforms.uSource, dye.read.attach(1));
      gl.uniform1f(advectionProg.uniforms.dissipation, CONFIG.DENSITY_DISSIPATION);
      blit(dye.write);
      dye.swap();
    },

    render() {
      gl.disable(gl.BLEND);
      displayProg.bind();
      gl.uniform1i(displayProg.uniforms.uTexture, dye.read.attach(0));
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, maskTexture);
      gl.uniform1i(displayProg.uniforms.uMask, 1);
      gl.uniform3f(displayProg.uniforms.uColorA, ...look.colorA);
      gl.uniform3f(displayProg.uniforms.uColorB, ...look.colorB);
      gl.uniform3f(displayProg.uniforms.uColorC, ...look.colorC);
      gl.uniform1f(displayProg.uniforms.uIntensity, look.intensity);
      gl.uniform1f(displayProg.uniforms.uMaxAlpha, look.maxAlpha);
      blit(null);
    },

    // Free GPU memory but keep the context alive: React re-runs effects in
    // development (StrictMode), and a forcibly lost context can't come back.
    dispose() {
      disposeFramebuffers();
      gl.deleteTexture(maskTexture);
      programs.forEach((p) => gl.deleteProgram(p.program));
      shaders.forEach((s) => gl.deleteShader(s));
      buffers.forEach((b) => gl.deleteBuffer(b));
    },
  };

  return { engine };
}

// =========================================================== CPU engine ===
//
// The same scheme on a small grid in plain JavaScript: vorticity, pressure
// projection, semi-Lagrangian advection. Velocities are in cells per second,
// like the GPU solver, so splats feel the same. The grid is drawn 1:1 into a
// small canvas and CSS stretches it; bilinear upscaling gives the soft edges.

function createCpuEngine(canvas) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return { reason: "no 2D canvas either" };

  let W = 0;
  let H = 0;
  let stride = 0;
  let u;
  let v;
  let u2;
  let v2;
  let dA;
  let dB;
  let dC;
  let dA2;
  let dB2;
  let dC2;
  let p;
  let div;
  let crl;
  let image;
  let look = null;
  // Opacity ceiling per cell (row 0 = top), from the readability mask.
  let cap = null;
  let lastMask = null;
  const scratch = document.createElement("canvas");
  const scratchCtx = scratch.getContext("2d", { willReadFrequently: true });

  const readMask = () => {
    if (!lastMask || !W) return;
    scratch.width = W;
    scratch.height = H;
    scratchCtx.imageSmoothingEnabled = true;
    scratchCtx.drawImage(lastMask, 0, 0, W, H);
    const { data } = scratchCtx.getImageData(0, 0, W, H);
    cap = new Float32Array(W * H);
    for (let i = 0; i < cap.length; i++) cap[i] = data[i * 4] / 255;
  };

  const alloc = (w, h) => {
    W = w;
    H = h;
    stride = W + 2;
    const n = (W + 2) * (H + 2);
    [u, v, u2, v2, dA, dB, dC, dA2, dB2, dC2, p, div, crl] = Array.from(
      { length: 13 },
      () => new Float32Array(n),
    );
    canvas.width = W;
    canvas.height = H;
    image = ctx.createImageData(W, H);
    readMask();
  };

  const IX = (i, j) => i + stride * j;

  // Solid walls: no flow through the edges.
  const walls = () => {
    for (let i = 0; i <= W + 1; i++) {
      u[IX(i, 0)] = v[IX(i, 0)] = 0;
      u[IX(i, H + 1)] = v[IX(i, H + 1)] = 0;
    }
    for (let j = 0; j <= H + 1; j++) {
      u[IX(0, j)] = v[IX(0, j)] = 0;
      u[IX(W + 1, j)] = v[IX(W + 1, j)] = 0;
    }
  };

  const sample = (f, x, y) => {
    x = Math.min(Math.max(x, 0.5), W + 0.5);
    y = Math.min(Math.max(y, 0.5), H + 0.5);
    const i0 = Math.floor(x);
    const j0 = Math.floor(y);
    const s = x - i0;
    const t = y - j0;
    const a = IX(i0, j0);
    return (
      (1 - s) * ((1 - t) * f[a] + t * f[a + stride]) +
      s * ((1 - t) * f[a + 1] + t * f[a + 1 + stride])
    );
  };

  const aspect = () => W / H;

  return {
    engine: {
      label: "CPU fallback, 30 updates/s",
      interval: 1 / 30,
      aspect,

      resize(cssWidth, cssHeight) {
        const ratio = cssWidth / Math.max(1, cssHeight);
        // Same rule as the GPU engine: the long side is at most 2.5x the
        // short one, so a wide footer strip doesn't cost 5x a hero.
        const long = Math.max(ratio, 1 / ratio);
        const short = CONFIG.CPU_RESOLUTION * Math.min(1, 2.5 / long);
        const w = Math.max(8, Math.round(ratio >= 1 ? short * ratio : short));
        const h = Math.max(8, Math.round(ratio >= 1 ? short : short / ratio));
        if (w !== W || h !== H) alloc(w, h);
      },

      setLook(next) {
        look = next;
      },

      clear() {
        [u, v, u2, v2, dA, dB, dC, dA2, dB2, dC2, p].forEach((field) =>
          field?.fill(0),
        );
      },

      setMask(mask) {
        lastMask = mask;
        readMask();
      },

      splat(x, y, dx, dy, amounts, radius) {
        const [amountA, amountB, amountC] = amounts;
        const a = aspect();
        const r = (radius / 100) * (a > 1 ? a : 1);
        // Only touch cells where the gaussian still matters.
        const reach = Math.sqrt(r * 9);
        const i0 = Math.max(1, Math.floor((x - reach / a) * W));
        const i1 = Math.min(W, Math.ceil((x + reach / a) * W) + 1);
        const j0 = Math.max(1, Math.floor((y - reach) * H));
        const j1 = Math.min(H, Math.ceil((y + reach) * H) + 1);
        for (let j = j0; j <= j1; j++) {
          const py = (j - 0.5) / H - y;
          for (let i = i0; i <= i1; i++) {
            const px = ((i - 0.5) / W - x) * a;
            const g = Math.exp(-(px * px + py * py) / r);
            if (g < 0.002) continue;
            const k = IX(i, j);
            u[k] += dx * g;
            v[k] += dy * g;
            dA[k] += amountA * g;
            dB[k] += amountB * g;
            dC[k] += amountC * g;
          }
        }
      },

      step(dt) {
        if (dt <= 0) return;

        // Vorticity confinement keeps the swirls alive.
        for (let j = 1; j <= H; j++) {
          for (let i = 1; i <= W; i++) {
            const k = IX(i, j);
            crl[k] = 0.5 * (v[k + 1] - v[k - 1] - (u[k + stride] - u[k - stride]));
          }
        }
        for (let j = 2; j < H; j++) {
          for (let i = 2; i < W; i++) {
            const k = IX(i, j);
            let fx = 0.5 * (Math.abs(crl[k + stride]) - Math.abs(crl[k - stride]));
            let fy = 0.5 * (Math.abs(crl[k + 1]) - Math.abs(crl[k - 1]));
            const len = Math.hypot(fx, fy) + 0.0001;
            const c = (CONFIG.CURL * crl[k]) / len;
            fx *= c;
            fy *= -c;
            u[k] += fx * dt;
            v[k] += fy * dt;
          }
        }
        walls();

        // Pressure projection: make the flow divergence free.
        for (let j = 1; j <= H; j++) {
          for (let i = 1; i <= W; i++) {
            const k = IX(i, j);
            div[k] = 0.5 * (u[k + 1] - u[k - 1] + v[k + stride] - v[k - stride]);
            p[k] *= CONFIG.PRESSURE;
          }
        }
        for (let iter = 0; iter < CONFIG.CPU_PRESSURE_ITERATIONS; iter++) {
          for (let j = 1; j <= H; j++) {
            for (let i = 1; i <= W; i++) {
              const k = IX(i, j);
              p[k] = (p[k - 1] + p[k + 1] + p[k - stride] + p[k + stride] - div[k]) * 0.25;
            }
          }
          for (let i = 1; i <= W; i++) {
            p[IX(i, 0)] = p[IX(i, 1)];
            p[IX(i, H + 1)] = p[IX(i, H)];
          }
          for (let j = 1; j <= H; j++) {
            p[IX(0, j)] = p[IX(1, j)];
            p[IX(W + 1, j)] = p[IX(W, j)];
          }
        }
        for (let j = 1; j <= H; j++) {
          for (let i = 1; i <= W; i++) {
            const k = IX(i, j);
            u[k] -= p[k + 1] - p[k - 1];
            v[k] -= p[k + stride] - p[k - stride];
          }
        }
        walls();

        // Advect velocity and the dye channels back along the flow.
        const vDecay = 1 / (1 + CONFIG.VELOCITY_DISSIPATION * dt);
        const dDecay = 1 / (1 + CONFIG.CPU_DENSITY_DISSIPATION * dt);
        for (let j = 1; j <= H; j++) {
          for (let i = 1; i <= W; i++) {
            const k = IX(i, j);
            const x = i - dt * u[k];
            const y = j - dt * v[k];
            u2[k] = sample(u, x, y) * vDecay;
            v2[k] = sample(v, x, y) * vDecay;
            dA2[k] = sample(dA, x, y) * dDecay;
            dB2[k] = sample(dB, x, y) * dDecay;
            dC2[k] = sample(dC, x, y) * dDecay;
          }
        }
        [u, u2] = [u2, u];
        [v, v2] = [v2, v];
        [dA, dA2] = [dA2, dA];
        [dB, dB2] = [dB2, dB];
        [dC, dC2] = [dC2, dC];
        walls();
      },

      render() {
        const { data } = image;
        const [ar, ag, ab] = look.colorA;
        const [br, bg, bb] = look.colorB;
        const [cr, cg, cb] = look.colorC;
        const { maxAlpha } = look;
        const intensity = look.intensity * CONFIG.CPU_GAIN;
        for (let j = 1; j <= H; j++) {
          // Grid rows run bottom-up; image rows run top-down.
          let o = (H - j) * W * 4;
          for (let i = 1; i <= W; i++) {
            const k = IX(i, j);
            const a = Math.max(dA[k], 0);
            const b = Math.max(dB[k], 0);
            const c = Math.max(dC[k], 0);
            const total = a + b + c;
            // Weighted mix of the theme colours: never a new hue.
            const inv = total > 0.00001 ? 255 / total : 0;
            data[o] = (ar * a + br * b + cr * c) * inv;
            data[o + 1] = (ag * a + bg * b + cg * c) * inv;
            data[o + 2] = (ab * a + bb * b + cb * c) * inv;
            let alpha = Math.min(total * intensity, 1) * maxAlpha;
            if (cap) alpha = Math.min(alpha, cap[o >> 2]);
            data[o + 3] = alpha * 255;
            o += 4;
          }
        }
        ctx.putImageData(image, 0, 0);
      },

      dispose() {
        u = v = u2 = v2 = dA = dB = dC = dA2 = dB2 = dC2 = p = div = crl = undefined;
        W = H = 0;
      },
    },
  };
}

// ============================================================= component ===

// Bottom edge fades for a hero (dissolves into the next section); top edge
// for a footer (no hard line where the footer begins).
const FADES = {
  bottom: "linear-gradient(to bottom, #000 72%, transparent)",
  top: "linear-gradient(to bottom, transparent, #000 45%)",
  none: undefined,
};

/**
 * Pointer-driven fluid. Fill a positioned parent with it (`absolute inset-0`)
 * and mark that parent's text with data-fluid-protect="<level>" to keep WCAG
 * contrast. Settings are read once, at mount.
 *
 * @param {boolean}  paused     Ignore input (the trail on screen still fades).
 * @param {string[]} colors     2 or 3 CSS custom properties holding "r g b".
 * @param {object}   look       Per-theme { intensity, maxAlpha } overrides.
 * @param {number}   strength   Multiplier for how much dye a movement adds.
 * @param {boolean}  focusRight Quiet on the left, full strength on the right.
 * @param {boolean}  protectHeader  Keep the fluid out from behind the fixed
 *                              header (when it overlaps this area).
 * @param {"bottom"|"top"|"none"} fade  Which edge dissolves.
 */
const FluidBackground = ({
  className = "",
  paused = false,
  colors = DEFAULT_COLORS,
  look = LOOK,
  strength = 1,
  focusRight = false,
  protectHeader = false,
  fade = "bottom",
}) => {
  const canvasRef = useRef(null);
  const themeRef = useRef(null);
  const pausedRef = useRef(paused);
  const controlRef = useRef(null);
  const optionsRef = useRef({ colors, look, strength, focusRight, protectHeader });
  // "gpu" first; drops to "cpu" when WebGL is refused or lost. Each mode gets
  // a fresh <canvas>, since a canvas can't switch context types.
  const [mode, setMode] = useState("gpu");
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    themeRef.current?.(resolvedTheme);
  }, [resolvedTheme]);

  useEffect(() => {
    pausedRef.current = paused;
    controlRef.current?.setPaused(paused);
  }, [paused]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      console.info(
        "[fluid] off: the system asks for reduced motion. Showing the static glow instead.",
      );
      return undefined;
    }

    // `?fluid=cpu` forces the fallback, to see what WebGL-less browsers get.
    if (mode === "gpu" && new URLSearchParams(window.location.search).get("fluid") === "cpu") {
      setMode("cpu");
      return undefined;
    }

    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const built =
      mode === "gpu" ? createGpuEngine(canvas, coarse) : createCpuEngine(canvas);
    if (built.reason) {
      if (mode === "gpu") {
        console.info(`[fluid] WebGL unavailable (${built.reason}). Using the CPU fallback.`);
        setMode("cpu");
      } else {
        console.info(`[fluid] off: ${built.reason}. Showing the static glow instead.`);
      }
      return undefined;
    }
    const { engine } = built;
    const options = optionsRef.current;
    const colorCount = Math.min(3, Math.max(2, options.colors.length));
    if (process.env.NODE_ENV !== "production") {
      console.info(`[fluid] running (${engine.label}). Move the pointer over it to stir it.`);
    }

    // --- sizing ------------------------------------------------------------
    const dpr = Math.min(window.devicePixelRatio || 1, coarse ? 1.25 : 1.5);
    const resize = () => engine.resize(canvas.clientWidth, canvas.clientHeight, dpr);

    // --- readability mask --------------------------------------------------
    // A small greyscale image of the area: white = no limit, grey = the WCAG
    // ceiling for the text there. Boxes are measured from the live layout, so
    // it follows reveals, wrapping, resizes and the theme.
    let theme = document.documentElement.classList.contains("dark")
      ? "dark"
      : "light";
    const mask = document.createElement("canvas");
    const maskCtx = mask.getContext("2d");
    const host = canvas.parentElement;
    let maskKey = "";

    const updateMask = () => {
      const area = canvas.getBoundingClientRect();
      if (!area.width || !area.height) return false;
      const caps = CAPS[theme === "light" ? "light" : "dark"];
      const items = [];
      host.querySelectorAll("[data-fluid-protect]").forEach((el) => {
        items.push([el, caps[el.dataset.fluidProtect] ?? caps.text]);
      });
      if (options.protectHeader) {
        document.querySelectorAll(HEADER_SELECTOR).forEach((el) => {
          // A long, soft falloff: this strip spans the full width, and a tight
          // edge reads as a hard horizontal line across the area.
          items.push([el, caps.chrome, PROTECT.sigma * 4]);
        });
      }

      const boxes = [];
      for (const [el, ceiling, sigma = PROTECT.sigma] of items) {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const x = r.left - area.left;
        const y = r.top - area.top;
        if (x > area.width || y > area.height || x + r.width < 0 || y + r.height < 0) {
          continue;
        }
        // Snap to 4px so sub-pixel motion doesn't rebuild the mask.
        const q = (n) => Math.round(n / 4) * 4;
        boxes.push([q(x), q(y), q(r.width), q(r.height), ceiling, sigma]);
      }

      const key = `${theme}|${Math.round(area.width)}x${Math.round(area.height)}|${boxes.join(";")}`;
      if (key === maskKey) return false;
      maskKey = key;

      const s = 1 / PROTECT.scale;
      mask.width = Math.max(1, Math.ceil(area.width * s));
      mask.height = Math.max(1, Math.ceil(area.height * s));
      maskCtx.globalCompositeOperation = "source-over";
      maskCtx.filter = "none";
      // Base layer: no limit, or (focusRight) quiet on the copy side and full
      // strength on the right.
      if (options.focusRight) {
        const wide = area.width / area.height > 1.05;
        const stage = wide ? STAGE.wide : STAGE.narrow;
        const ramp = wide
          ? maskCtx.createLinearGradient(0, 0, mask.width, 0)
          : maskCtx.createLinearGradient(0, 0, 0, mask.height);
        const calm = Math.round(STAGE.calm * 255);
        ramp.addColorStop(0, `rgb(${calm}, ${calm}, ${calm})`);
        ramp.addColorStop(stage.from, `rgb(${calm}, ${calm}, ${calm})`);
        ramp.addColorStop(stage.to, "#fff");
        maskCtx.fillStyle = ramp;
      } else {
        maskCtx.fillStyle = "#fff";
      }
      maskCtx.fillRect(0, 0, mask.width, mask.height);
      // "darken" keeps the lowest ceiling where boxes overlap. Each box grows
      // by pad + 3 sigma, so after the blur the text and its padding still
      // sit under >99.8% of the ceiling.
      maskCtx.globalCompositeOperation = "darken";
      for (const [x, y, w, h, ceiling, sigma] of boxes) {
        maskCtx.filter = `blur(${sigma * s}px)`;
        const grow = PROTECT.pad + sigma * 3;
        const v = Math.round(ceiling * 255);
        maskCtx.fillStyle = `rgb(${v}, ${v}, ${v})`;
        maskCtx.beginPath();
        const args = [(x - grow) * s, (y - grow) * s, (w + grow * 2) * s, (h + grow * 2) * s];
        if (maskCtx.roundRect) maskCtx.roundRect(...args, grow * s);
        else maskCtx.rect(...args);
        maskCtx.fill();
      }
      engine.setMask(mask);
      return true;
    };

    // --- theme -------------------------------------------------------------
    let paused = pausedRef.current;
    // A trail on screen picks the new colours up on its next frame; asleep,
    // the canvas is empty, so there is nothing to redraw.
    const applyTheme = (next) => {
      theme = next === "light" ? "light" : "dark";
      engine.setLook(readLook(theme, options.colors, options.look));
      maskKey = "";
    };
    themeRef.current = (next) => requestAnimationFrame(() => applyTheme(next));
    engine.setLook(readLook(theme, options.colors, options.look));

    // --- splats ------------------------------------------------------------
    // Cycle through the theme colours; each splat carries one of them.
    const colorSplat = (x, y, dx, dy, which, amount, radius) => {
      const amounts = [0, 0, 0];
      amounts[which % colorCount] = amount * options.strength;
      engine.splat(x, y, dx, dy, amounts, radius);
    };

    // --- input -------------------------------------------------------------
    // The fluid only ever moves because the visitor moved: no automatic
    // puffs. The loop wakes on input and sleeps once the trail has faded.
    // The canvas sits under the copy with pointer-events off, so listen on
    // the window and map into the canvas rect.
    const pointer = {
      x: 0,
      y: 0,
      dx: 0,
      dy: 0,
      moved: false,
      tracking: false,
      color: 0,
      colorAt: 0,
    };
    let lastInput = 0;

    const toCanvas = (e) => {
      const rect = canvas.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width;
      const y = 1 - (e.clientY - rect.top) / rect.height;
      return { x, y, inside: x >= 0 && x <= 1 && y >= 0 && y <= 1 };
    };

    const onMove = (e) => {
      if (paused) return;
      const { x, y, inside } = toCanvas(e);
      if (!inside) {
        pointer.tracking = false;
        return;
      }
      if (!pointer.tracking) {
        // First contact: start a trail without a jump from the last position.
        pointer.tracking = true;
        pointer.x = x;
        pointer.y = y;
        return;
      }
      let dx = x - pointer.x;
      let dy = y - pointer.y;
      const a = engine.aspect();
      if (a < 1) dx *= a;
      if (a > 1) dy /= a;
      pointer.x = x;
      pointer.y = y;
      pointer.dx = dx;
      pointer.dy = dy;
      pointer.moved = dx !== 0 || dy !== 0;
      if (pointer.moved) {
        lastInput = performance.now();
        start();
      }
    };

    const onDown = (e) => {
      if (paused) return;
      const { x, y, inside } = toCanvas(e);
      if (!inside) return;
      // A tap or click drops a fuller puff of colour.
      pointer.color = (pointer.color + 1) % colorCount;
      colorSplat(
        x,
        y,
        600 * (Math.random() - 0.5),
        600 * (Math.random() - 0.5),
        pointer.color,
        CONFIG.TAP_STRENGTH,
        CONFIG.SPLAT_RADIUS * 1.6,
      );
      pointer.x = x;
      pointer.y = y;
      pointer.tracking = true;
      lastInput = performance.now();
      start();
    };

    const onLeave = () => {
      pointer.tracking = false;
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onDown, { passive: true });
    document.addEventListener("pointerleave", onLeave);

    // Chrome can pull WebGL mid-session (GPU reset, blocklist); carry on on
    // the CPU rather than freeze.
    const onContextLost = (e) => {
      e.preventDefault();
      console.info("[fluid] WebGL context lost. Switching to the CPU fallback.");
      setMode("cpu");
    };
    if (mode === "gpu") canvas.addEventListener("webglcontextlost", onContextLost);

    // --- loop --------------------------------------------------------------
    let raf = 0;
    let last = performance.now();
    let visible = true;
    let pending = 0;
    let frameCount = 0;
    // The CPU engine updates at 30 per second to halve its cost; the GPU one
    // runs every frame.
    const interval = engine.interval || 0;
    const maxStep = interval || 1 / 60;
    // How long after the last input the trail is gone and the loop can
    // sleep. The CPU grid fades more slowly (lower dissipation).
    const idleAfter = mode === "cpu" ? CONFIG.CPU_IDLE_MS : CONFIG.IDLE_MS;

    const frame = (now) => {
      raf = 0;
      if (!visible || document.hidden) return;
      raf = requestAnimationFrame(frame);

      // rAF's timestamp can trail performance.now() on the first frame.
      pending += Math.max(0, (now - last) / 1000);
      last = now;
      if (pending < interval) return;
      const dt = Math.min(pending, maxStep);
      pending = 0;
      resize();
      // Text moves (reveals, wrapping, the header on scroll): re-measure a
      // few times a second; the mask only rebuilds when a box really moved.
      if (frameCount++ % 6 === 0) updateMask();

      if (pointer.moved) {
        pointer.moved = false;
        if (now - pointer.colorAt > 900) {
          pointer.colorAt = now;
          pointer.color = (pointer.color + 1) % colorCount;
        }
        colorSplat(
          pointer.x,
          pointer.y,
          pointer.dx * CONFIG.SPLAT_FORCE,
          pointer.dy * CONFIG.SPLAT_FORCE,
          pointer.color,
          CONFIG.POINTER_STRENGTH,
          CONFIG.SPLAT_RADIUS,
        );
      }

      engine.step(dt);

      // Trail faded: wipe what's left (invisible by now), draw the empty
      // frame and sleep until the next input. Zero cost while idle.
      if (now - lastInput > idleAfter) {
        engine.clear();
        engine.render();
        stop();
        return;
      }
      engine.render();
    };

    function start() {
      if (raf || !visible || document.hidden) return;
      if (performance.now() - lastInput > idleAfter) return; // nothing to show
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }
    function stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    // Paused: input is ignored; a trail already on screen fades as usual.
    controlRef.current = {
      setPaused(next) {
        paused = next;
        pointer.tracking = false;
        pointer.moved = false;
      },
    };

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) start();
      else stop();
    });
    io.observe(canvas);

    const onVisibility = () => (document.hidden ? stop() : start());
    document.addEventListener("visibilitychange", onVisibility);

    // Starts empty and asleep: the first pointer move over the area wakes it.
    resize();
    updateMask();
    canvas.style.opacity = "1";

    return () => {
      stop();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      controlRef.current = null;
      themeRef.current = null;
      canvas.style.opacity = "0";
      engine.dispose();
    };
  }, [mode]);

  return (
    <canvas
      key={mode}
      ref={canvasRef}
      aria-hidden="true"
      className={className}
      style={{
        opacity: 0,
        transition: "opacity 1.4s cubic-bezier(0.16, 1, 0.3, 1)",
        // The CPU grid is stretched ~10x; a light blur hides the cell edges.
        filter: mode === "cpu" ? "blur(6px)" : undefined,
        // Dissolve one edge into the neighbouring section, no hard line.
        maskImage: FADES[fade],
        WebkitMaskImage: FADES[fade],
      }}
    />
  );
};

export default FluidBackground;
