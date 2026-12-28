/** El planeta de la portada: un degradado con grano que se mueve despacio. Sin WebGL queda el de los estilos. */
const VERTEX = "attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }";
/** Los colores salen de los estilos: así el planeta cambia con la paleta. */
const color = (name: string) => {
  const hex = getComputedStyle(document.documentElement).getPropertyValue(`--${name}`).trim();
  return `vec3(${[1, 3, 5].map(i => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(", ")})`;
};
const fragment = () => `precision highp float;
uniform vec2 size; uniform float time; uniform vec3 planet; uniform vec2 mouse;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
void main() {
  vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  vec2 q = (at - planet.xy) / planet.z;
  float r = length(q), t = time * .06;
  vec2 flow = q + .35 * vec2(noise(q * 1.3 + t), noise(q * 1.3 - t + 7.)) - .17;
  vec2 light = normalize(vec2(.62, .78) + mouse * .35);
  vec3 violet = ${color("violeta")}, orange = ${color("naranja")}, pale = mix(${color("durazno")}, vec3(1.), .4), pink = ${color("rosa")};
  float lit = dot(flow, light);
  vec3 body = mix(vec3(.015, .012, .03), violet, smoothstep(-.62, .12, lit));
  body = mix(body, pink, smoothstep(.02, .42, lit) * .75);
  body = mix(body, orange, smoothstep(.26, .68, lit));
  body = mix(body, pale, smoothstep(.72, 1.02, lit) * .9);
  body += violet * .5 * pow(clamp(r, 0., 1.), 7.) * smoothstep(.2, -.7, lit);
  float side = dot(normalize(q + 1e-4), light);
  float away = max(r - 1., 0.);
  vec3 halo = orange * exp(-away * 4.2) * smoothstep(-.05, .95, side) * .62 + violet * exp(-away * 2.1) * smoothstep(-1., .7, side) * .34;
  vec2 low = (at - vec2(size.x * .02, size.y * 1.04)) / size.y;
  halo += violet * .34 * exp(-dot(low, low) * 5.5);
  vec3 color = mix(halo, body, smoothstep(1.006, .985, r));
  color += (hash(at + fract(time) * 61.) - .5) * (.05 + .1 * dot(color, vec3(.33)));
  gl_FragColor = vec4(color, 1.);
}`;

export function planet(canvas: HTMLCanvasElement): void {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
  if (!gl) return;
  const program = gl.createProgram()!;
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment()]] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const place = (name: string) => gl.getUniformLocation(program, name);
  const [size, time, where, mouse] = [place("size"), place("time"), place("planet"), place("mouse")];
  canvas.classList.add("vivo");

  let [aimX, aimY, x, y] = [0, 0, 0, 0];
  const draw = (now: number) => {
    x += (aimX - x) * 0.04;
    y += (aimY - y) * 0.04;
    gl.uniform1f(time, now / 1000);
    gl.uniform2f(mouse, x, y);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const spot = document.querySelector<HTMLElement>(".lugar")!;
  const fit = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    const scale = Math.min(devicePixelRatio, 1.5);
    [canvas.width, canvas.height] = [Math.round(w * scale), Math.round(h * scale)];
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(size, canvas.width, canvas.height);
    // Los estilos dicen dónde va el planeta y de qué tamaño.
    const box = spot.getBoundingClientRect(), own = canvas.getBoundingClientRect();
    gl.uniform3f(where, (box.left - own.left + box.width / 2) * scale, (box.top - own.top + box.height / 2) * scale, box.width / 2 * scale);
    draw(performance.now());
  };
  new ResizeObserver(fit).observe(canvas);

  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let seen = false;
  const loop = (now: number) => {
    if (!seen) return;
    draw(now);
    requestAnimationFrame(loop);
  };
  new IntersectionObserver(([{ isIntersecting }]) => {
    if (isIntersecting === seen) return;
    seen = isIntersecting;
    if (seen) requestAnimationFrame(loop);
  }).observe(canvas);
  addEventListener("pointermove", event => { [aimX, aimY] = [event.clientX / innerWidth - 0.5, event.clientY / innerHeight - 0.5]; }, { passive: true });
}
