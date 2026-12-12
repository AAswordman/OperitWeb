const fragment = `
precision highp float;
uniform sampler2D field;
uniform float seconds;
uniform float flight;
uniform vec3 planet;
uniform vec2 viewport;
uniform vec2 sunDirection;
varying vec2 point;
float noise(vec2 coord) {
  return texture2D(field, (coord + .5) / 256.).r;
}
void main() {
  vec2 pixel = point * viewport;
  vec2 offset = (pixel - planet.xy) * 1080. / planet.z;
  float depth = 1080. - length(offset);
  float angle = sunDirection.x + .042 * sin(seconds * .17);
  float distanceToSun = length(offset - vec2(sin(angle),-cos(angle)) * 1080.);
  float sun = 1. / (1. + distanceToSun * distanceToSun / 6200.);
  float rim = exp(-abs(depth) / 6.);
  float haze = exp(-abs(depth) / (depth < 0. ? 31. : 86.)) * (.38 + sun);
  float dusk = sunDirection.y;
  vec3 color = vec3(2.,5.,11.) + mix(vec3(12.,90.,242.),vec3(255.,82.,38.),dusk) * haze;
  if (depth > 0.) {
    vec2 normal = offset / 1080.;
    float front = sqrt(max(0.,1. - dot(normal,normal)));
    vec2 map = vec2(atan(normal.x,front) * 970. + seconds * 8. + flight * 720., asin(normal.y) * 1070.);
    map += vec2(70. * noise(map / vec2(180.,170.)),84. * noise(map.yx / vec2(130.,185.)));
    float land = noise(map / vec2(176.,138.)) * .55 + noise(map.yx / vec2(57.,49.)) * .3 + noise(map / vec2(19.,17.)) * .15;
    float detail = noise(map.yx / vec2(8.,9.)) * .55 + noise(map / 3.) * .3 + noise(map) * .15;
    vec2 wind = map + vec2(seconds * 4. + flight * 60.,seconds * .8);
    float clouds = max(0., noise(wind / vec2(98.,38.)) * .45 + noise(wind / vec2(31.,15.)) * .25 + detail * .65 - .63);
    float surface = (.15 + clouds * clouds * 6. + detail * (.28 + step(.49,land) * .5)) * (haze + sun * .62 + .085 + .25 * exp(-abs(flight - 3.)*3.));
    float density = max(0.,1. - abs(land - .55) * 9.) * max(0.,detail - .48);
    float lights = density * (pow(noise(map * .66), 8.) * 29. + .38) * min(1.,depth / 130.);
    color += surface * mix(vec3(106.,143.,199.),vec3(184.,114.,146.),dusk) + lights * vec3(264.,175.,95.);
  } else {
    vec2 sky = pixel + vec2(80.,24.) * flight + seconds * vec2(.9,.4);
    vec2 star = floor(sky / 3.);
    float shine = noise(star) * noise(star.yx + 16.);
    color += step(.87,shine) * max(0.,1. - length(mod(sky,3.) - 1.5)) * (78. + 55. * sin(seconds + star.x));
  }
  color += mix(vec3(78.,113.,168.),vec3(255.,115.,42.),dusk) * sun + 400. / (1. + distanceToSun * distanceToSun / 450.) + 165. * rim * (.33 + sun);
  gl_FragColor = vec4(color / 255.,1.);
}`;

export function orbitRenderer(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
  if (!gl) return;
  const program = gl.createProgram()!;
  const vertex = `attribute vec2 corner; varying vec2 point;
    void main() {
      gl_Position = vec4(corner,0.,1.);
      point = (corner * vec2(1.,-1.) + 1.) * .5;
    }`;
  for (const [kind, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return;
  }
  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  let seed = 1924;
  const noise = Uint8Array.from({ length: 65536 }, () => (seed = seed * 16807 % 2147483647) % 256);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 256, 256, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, noise);
  const seconds = gl.getUniformLocation(program, 'seconds');
  const flight = gl.getUniformLocation(program, 'flight');
  const planet = gl.getUniformLocation(program, 'planet');
  const viewport = gl.getUniformLocation(program, 'viewport');
  const light = gl.getUniformLocation(program, 'sunDirection');
  return {
    draw(time: number, progress: number, width: number, height: number, camera: number[]) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2f(viewport, width, height);
      gl.uniform3f(planet, camera[0], camera[1], camera[2]);
      gl.uniform2f(light, camera[3], camera[4]);
      gl.uniform1f(seconds, time);
      gl.uniform1f(flight, progress);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteTexture(texture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
