// Waves from seven points that interfere; a line is drawn wherever their
// sum crosses zero. Ink #222 on the page colour #f0eee6.
//
// Drawn on the GPU: a fragment shader works out every pixel at once, so each
// frame is one draw call and the main thread does nothing but bump the time.
// Lines get soft edges from fwidth, so they stay smooth at any pixel density.
//
// The pattern lives on a 550 × 550 field, centred in the canvas and drawn at
// SCALE screen pixels per field unit; a canvas of any shape shows the middle
// of it, cropped.

const FIELD = 550;
const SCALE = 0.75; // screen px per field unit: a 20-unit wave is 15 px
const SPEED = 0.9; // wave periods per second

const VERTEX = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform vec2 res;    // canvas size, device px
uniform float unit;  // field units per device px
uniform float time;  // wave periods
out vec4 color;

const float FIELD = ${FIELD.toFixed(1)};
const float WAVELENGTH = 20.0;
const float THRESHOLD = 0.1;
const float TAU = 6.28318530718;
const vec3 INK = vec3(34.0, 34.0, 34.0) / 255.0;
const vec3 PAPER = vec3(240.0, 238.0, 230.0) / 255.0;

float wave(vec2 f, vec2 s, float i) {
  return sin((distance(f, s) / WAVELENGTH - time) * TAU + i * TAU / 6.0);
}

void main() {
  // device px → field units, centred, y down like the original canvas
  vec2 px = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y);
  vec2 f = (px - res * 0.5) * unit + FIELD * 0.5;

  float a = wave(f, vec2(0.5, 0.5) * FIELD, 0.0)
          + wave(f, vec2(0.25, 0.25) * FIELD, 1.0)
          + wave(f, vec2(0.75, 0.25) * FIELD, 2.0)
          + wave(f, vec2(0.25, 0.75) * FIELD, 3.0)
          + wave(f, vec2(0.75, 0.75) * FIELD, 4.0)
          + wave(f, vec2(0.5, 0.2) * FIELD, 5.0)
          + wave(f, vec2(0.5, 0.8) * FIELD, 6.0);

  float v = abs(a / 7.0);
  float aa = fwidth(v);
  float ink = 1.0 - smoothstep(THRESHOLD - aa, THRESHOLD + aa, v);
  color = vec4(mix(PAPER, INK, ink), 1.0);
}`;

export function waves(canvas) {
  if (!canvas) return;
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false });
  if (!gl) return; // no WebGL 2: the box just shows the page colour

  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const program = gl.createProgram();
  gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, shader(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);

  // one triangle that covers the whole canvas
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);

  const uRes = gl.getUniformLocation(program, "res");
  const uUnit = gl.getUniformLocation(program, "unit");
  const uTime = gl.getUniformLocation(program, "time");

  let time = 0;
  const draw = () => {
    gl.uniform1f(uTime, time);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const resize = () => {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uUnit, 1 / (SCALE * dpr));
    draw();
  };
  resize();
  new ResizeObserver(resize).observe(canvas);

  // Still for people who ask for less motion; otherwise it moves only while on screen.
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  // Time comes from the clock, not the frame count, so the speed is the same at 60 Hz and 120 Hz.
  let frame = null;
  let last = 0;
  const loop = (now) => {
    if (last) time += ((now - last) / 1000) * SPEED;
    last = now;
    draw();
    frame = requestAnimationFrame(loop);
  };
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && frame === null) {
      last = 0;
      frame = requestAnimationFrame(loop);
    }
    if (!entry.isIntersecting && frame !== null) {
      cancelAnimationFrame(frame);
      frame = null;
    }
  }).observe(canvas);
}
