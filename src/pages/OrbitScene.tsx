import { useEffect, useRef, type RefObject } from 'react';
import { orbitRenderer } from './orbitRenderer';
import { paintLandscape } from './landscape';

const turn = Math.PI * 2;
const clamp = (value: number) => Math.max(0, Math.min(1, value));
const seed = (index: number) => Math.abs(Math.sin(index * 87.23 + 17) * 45813.42) % 1;
const nodes = Array.from({ length: 56 }, (_, index) => [seed(index) * turn, Math.sqrt(seed(index + 200)) * .987]);

function cameraAt(width: number, height: number, position: number, narrow: boolean) {
  const unit = Math.min(width, height);
  const shots = narrow ? [
    [.98, 1.85, 1.31, -.16, 0], [.5, .34, .41, .9, 0],
  ] : [
    [.944, 1.422, 1.2, -.424, 0], [.282, .525, .36, .84, 0],
  ];
  const phase = clamp(position);
  const mix = phase ** 2 * (3 - 2 * phase);
  const camera = shots[0].map((value, key) => value + (shots[1][key] - value) * mix);
  camera[0] *= width;
  camera[1] *= height;
  camera[2] = shots[0][2] * height * (1 - mix) + shots[1][2] * unit * mix;
  const dive = clamp((position - 1) * 2) ** 2;
  camera[2] *= 1 + 13 * dive;
  camera[0] += (width * .5 - camera[0]) * dive - (narrow ? -.14 : .08) * width * 13 * dive;
  camera[1] += (height * .52 - camera[1]) * dive;
  return camera;
}

function cloudBank() {
  const bank = document.createElement('canvas');
  bank.width = 512; bank.height = 512;
  const brush = bank.getContext('2d')!;
  const pixels = brush.createImageData(bank.width, bank.height);
  const noise = Float32Array.from({ length: 65536 }, (_, index) => seed(index));
  function sample(east: number, north: number) {
    const column = Math.floor(east), row = Math.floor(north);
    const across = east - column, down = north - row;
    const offset = (column + row * 256) & 65535;
    return (noise[offset] * (1 - across) + noise[(offset + 1) & 65535] * across) * (1 - down)
      + (noise[(offset + 256) & 65535] * (1 - across) + noise[(offset + 257) & 65535] * across) * down;
  }
  const layers = [96,48,24,12,6,3,1.5].map(size => ({ size, weight: (size / 96) ** .6 }));
  for (let row = 0; row < bank.height; row++) {
    for (let column = 0; column < bank.width; column++) {
      let vapor = 0;
      for (const { size, weight } of layers) vapor += sample(column / size, row / size) * weight;
      const edge = Math.abs(row / bank.height - .5) * 2;
      const brightness = 19 + vapor * 92 + column * .082 + edge * 20;
      const offset = (column + row * bank.width) * 4;
      pixels.data[offset] = brightness - 46;
      pixels.data[offset + 1] = brightness - 8;
      pixels.data[offset + 2] = brightness + 37;
      pixels.data[offset + 3] = 255 * clamp((1 - edge) * 5) * clamp((.6 - edge) * 6 + vapor * 1.5 - 1.3);
    }
  }
  brush.putImageData(pixels, 0, 0);
  return bank;
}

function flyThrough(context: CanvasRenderingContext2D, clouds: HTMLCanvasElement, dive: number, width: number, height: number, time: number) {
  const size = Math.max(width * 1.65, height * 2.95) * (.68 + dive * .64);
  const center = height * .5 + (height + size) * (.5 - dive);
  context.drawImage(clouds, (width - size) * .5 + Math.sin(time * .11) * size * .023, center - size * .5, size, size);
  context.save();
  context.globalCompositeOperation = 'lighter';
  const speed = Math.sin(dive * Math.PI);
  light(context, width * .51, height * .52, height * .34, `rgba(88,159,255,${speed * .82})`);
  context.translate(width * .51, height * .52);
  context.scale(width, height);
  for (let index = 0; index < 48; index++) {
    const angle = seed(index) * turn;
    const depth = (seed(index + 81) + dive * 1.8 + time * .09) % 1;
    const distance = .05 + depth ** 2 * .76;
    context.save(); context.rotate(angle);
    const streak = context.createLinearGradient(distance, 0, distance + .18, 0);
    streak.addColorStop(0, 'transparent'); streak.addColorStop(1, `rgba(230,249,255,${speed * depth * .68})`);
    context.fillStyle = streak;
    context.fillRect(distance, 0, .18, .0013); context.restore();
  }
  context.restore();
}

function light(context: CanvasRenderingContext2D, left: number, top: number, radius: number, color: string) {
  const glow = context.createRadialGradient(left, top, 0, left, top, radius);
  glow.addColorStop(0, color); glow.addColorStop(1, 'transparent');
  context.fillStyle = glow;
  context.fillRect(left - radius, top - radius, radius * 2, radius * 2);
}

function fallbackPlanet(context: CanvasRenderingContext2D, camera: number[], time: number) {
  const [left, top, radius, angle, dusk] = camera;
  const field = context.createRadialGradient(left, top, 0, left, top, radius * 1.09);
  field.addColorStop(0, '#030814'); field.addColorStop(.83, '#071935'); field.addColorStop(.9, '#124283');
  field.addColorStop(.917, dusk > .7 ? '#ffba87' : '#a8efff'); field.addColorStop(.921, '#347ddd'); field.addColorStop(1, 'transparent');
  context.fillStyle = field; context.fillRect(left - radius * 1.1, top - radius * 1.1, radius * 2.2, radius * 2.2);
  light(context, left + Math.sin(angle) * radius, top - Math.cos(angle) * radius, radius * .2, '#b6eaff');
  context.fillStyle = '#ffc985a8';
  for (const [longitude, depth] of nodes) {
    const east = left + Math.sin(longitude + time * .025) * depth * radius;
    const north = top + Math.cos(longitude + time * .025) * depth * radius;
    for (let index = 0; index < 36; index++) context.fillRect(east + (seed(index + longitude) - .5) * radius * .08, north + (seed(index - longitude) - .5) * radius * .05, 1.2, 1.2);
  }
}

function paintRoutes(context: CanvasRenderingContext2D, camera: number[], position: number, time: number) {
  const [centerX, centerY, radius] = camera;
  const points = nodes.map(([longitude, depth]) => {
    const angle = longitude + time * .025 + position * .52;
    return [centerX + Math.sin(angle) * depth * radius, centerY - Math.cos(angle) * depth * radius];
  });
  context.save();
  context.globalCompositeOperation = 'lighter';
  context.globalAlpha = clamp((1.52 - position) * 2.6);
  for (let index = 0; index < points.length; index++) {
    const [left, top] = points[index];
    const [endX, endY] = points[(index + 11) % points.length];
    const bend = Math.min(radius * .48, Math.hypot(endX - left, endY - top) * .52);
    const controlX = (left + endX) / 2 + (seed(index) - .5) * bend;
    const controlY = (top + endY) / 2 + (top > centerY ? bend : -bend);
    context.beginPath(); context.moveTo(left, top); context.quadraticCurveTo(controlX, controlY, endX, endY);
    context.lineWidth = .85; context.strokeStyle = `rgba(91,165,255,${.06 + seed(index) * .22})`; context.stroke();
    const phase = (time * (.08 + seed(index + 88) * .22) + seed(index) + position * .8) % 1;
    const inverse = 1 - phase;
    const east = inverse * inverse * left + 2 * inverse * phase * controlX + phase * phase * endX;
    const north = inverse * inverse * top + 2 * inverse * phase * controlY + phase * phase * endY;
    context.fillStyle = '#b4e3ff'; context.fillRect(east, north, 1.7, 1.7);
    if (index % 3 === 0) light(context, east, north, 9, '#4ba6ff');
    if (index % 4 === 0) light(context, left, top, 14, '#368aff90');
  }
  context.restore();
}

function paintSync(context: CanvasRenderingContext2D, phoneX: number, phoneY: number, officeX: number, officeY: number, time: number, alpha: number) {
  context.save();
  context.globalCompositeOperation = 'lighter';
  context.globalAlpha = alpha;
  const middleX = (officeX + phoneX) / 2;
  const middleY = (phoneY + officeY) / 2;
  for (const sign of [-1, 1]) {
    const controlX = middleX + (phoneY - officeY) * .36 * sign;
    const controlY = middleY - (phoneX - officeX) * .22 * sign;
    context.beginPath(); context.moveTo(officeX, officeY);
    context.quadraticCurveTo(controlX, controlY, phoneX, phoneY);
    context.lineWidth = 1.35;
    context.strokeStyle = sign > 0 ? '#81daffbf' : '#96aaffaa'; context.stroke();
    const progress = (time * .35) % 1;
    const phase = sign > 0 ? progress : 1 - progress;
    const inverse = 1 - phase;
    const left = inverse ** 2 * officeX + 2 * inverse * phase * controlX + phase ** 2 * phoneX;
    const top = inverse ** 2 * officeY + 2 * inverse * phase * controlY + phase ** 2 * phoneY;
    light(context, left, top, 13, '#55b6ff'); light(context, left, top, 4, '#fff');
  }
  light(context, officeX, officeY, 27, '#63aaff'); light(context, officeX, officeY, 7, '#fff');
  context.restore();
}

function paintSignal(context: CanvasRenderingContext2D, left: number, top: number, position: number, time: number, width: number, height: number) {
  context.save();
  context.globalCompositeOperation = 'lighter';
  context.globalAlpha = clamp((4.65 - position) * 2);
  const direction = Math.cos(position * Math.PI);
  const tail = left - width * (.72 * direction + .14);
  const trail = context.createLinearGradient(tail, top + height * .19, left, top);
  trail.addColorStop(0, 'transparent'); trail.addColorStop(.7, '#7adfffaa'); trail.addColorStop(1, '#fff');
  context.beginPath(); context.moveTo(tail, top + height * .19);
  context.bezierCurveTo(tail, top - height * .18, left - width * .26 * direction, top + height * .08, left, top);
  context.strokeStyle = trail; context.lineWidth = 1.6;
  context.shadowBlur = 6; context.shadowColor = '#008cff';
  context.save(); context.globalAlpha *= clamp((3.8 - position) * 3); context.stroke(); context.restore();
  context.shadowBlur = 0;
  light(context, left, top, 29, '#35baff'); light(context, left, top, 9, '#fff');
  context.beginPath(); context.arc(left, top, 3.4, 0, turn); context.fillStyle = 'white'; context.fill();
  const pulse = time * .48 % 1;
  context.strokeStyle = `rgba(222,246,255,${1 - pulse})`;
  context.beginPath(); context.arc(left, top, 7 + pulse * 23, 0, turn); context.stroke();
  context.restore();
}

export default function OrbitScene({ playhead, paused }: { playhead: RefObject<number>; paused: boolean }) {
  const planet = useRef<HTMLCanvasElement>(null);
  const network = useRef<HTMLCanvasElement>(null);
  const clock = useRef(0);
  const playback = useRef<((value: boolean) => void) | null>(null);
  useEffect(() => {
    const surface = planet.current!, overlay = network.current!;
    const stage = overlay.closest<HTMLElement>('.film-stage')!;
    const context = overlay.getContext('2d');
    if (!context) return;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let renderer = orbitRenderer(surface);
    let clouds: HTMLCanvasElement | undefined;
    let frame = 0, previous = 0, stopped = false, visible = true;
    function render(now: number) {
      frame = 0;
      if (!visible) return;
      if (!previous || now - previous >= 32) {
        if (previous && !stopped && !reduced.matches) clock.current += Math.min(80, now - previous) / 1000;
        previous = now;
        const width = overlay.clientWidth, height = overlay.clientHeight;
        const density = Math.min(1.6, Math.max(1.25, devicePixelRatio), 1920 / width);
        for (const canvas of [surface, overlay]) {
          if (canvas.width !== Math.round(width * density) || canvas.height !== Math.round(height * density)) {
            canvas.width = Math.round(width * density); canvas.height = Math.round(height * density);
          }
        }
        const narrow = width <= 760 || width / height <= .8;
        const position = playhead.current;
        context!.setTransform(density, 0, 0, density, 0, 0);
        context!.clearRect(0, 0, width, height);
        const descent = clamp((position - 1.15) / .7);
        if (position < 1.5) {
          const camera = cameraAt(width, height, position, narrow);
          if (renderer) renderer.draw(clock.current, position, width, height, camera);
          else fallbackPlanet(context!, camera, clock.current);
          paintRoutes(context!, camera, position, clock.current);
        }
        const zoom = clamp(position);
        let left = width * (narrow ? .65 - zoom * .29 : .81 - zoom * .45);
        let top = height * (narrow ? .72 - zoom * .35 : .65 - zoom * .16);
        if (descent > 0 && descent < 1) clouds ??= cloudBank();
        if (position >= 1.5) {
          const [targetX, targetY, officeX, officeY, evening] = paintLandscape(context!, width, height, position, clock.current, narrow);
          left = targetX; top = targetY;
          if (evening > 0) {
            stage.style.setProperty('--office-x', `${officeX}px`);
            stage.style.setProperty('--office-y', `${officeY}px`);
            paintSync(context!, left, top, officeX, officeY, clock.current, evening * clamp((4.65 - position) * 2));
          }
        }
        if (clouds && descent > 0 && descent < 1) {
          flyThrough(context!, clouds, descent, width, height, clock.current);
          const aim = Math.sin(descent * Math.PI) ** 2;
          left += (width * .51 - left) * aim;
          top += (height * .52 - top) * aim;
        }
        if (position >= 1.5) {
          stage.style.setProperty('--relay-x', `${left}px`);
          stage.style.setProperty('--relay-y', `${top}px`);
        }
        paintSignal(context!, left, top, position, clock.current, width, height);
      }
      if (!stopped && !reduced.matches) frame = requestAnimationFrame(render);
    }
    const refresh = () => { previous = 0; if (!frame) frame = requestAnimationFrame(render); };
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; refresh(); });
    observer.observe(overlay);
    const resize = new ResizeObserver(refresh);
    resize.observe(overlay);
    const lost = (event: Event) => { event.preventDefault(); renderer = undefined; surface.hidden = true; refresh(); };
    const restore = () => { renderer = orbitRenderer(surface); surface.hidden = !renderer; refresh(); };
    surface.hidden = !renderer;
    surface.addEventListener('webglcontextlost', lost);
    surface.addEventListener('webglcontextrestored', restore);
    playback.current = value => { stopped = value; refresh(); };
    reduced.addEventListener('change', refresh);
    const scrub = () => { if (stopped) refresh(); };
    window.addEventListener('scroll', scrub, { passive:true });
    refresh();
    return () => {
      cancelAnimationFrame(frame); observer.disconnect(); resize.disconnect(); renderer?.dispose();
      surface.removeEventListener('webglcontextlost', lost);
      surface.removeEventListener('webglcontextrestored', restore);
      reduced.removeEventListener('change', refresh);
      window.removeEventListener('scroll', scrub);
      playback.current = null;
    };
  }, [playhead]);
  useEffect(() => playback.current?.(paused), [paused]);
  return <div className="orbit-camera" aria-hidden="true"><canvas ref={planet} /><canvas ref={network} /></div>;
}
