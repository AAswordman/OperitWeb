type Brush = CanvasRenderingContext2D;
type Paint = string | CanvasGradient;

const random = (index: number) => Math.abs(Math.sin(index * 71.21 + 30) * 36517.1) % 1;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const smooth = (value: number) => clamp(value) ** 2 * (3 - 2 * clamp(value));
const blend = (from: number, to: number, ratio: number) => from + (to - from) * ratio;

function gradient(brush: Brush, top: number, bottom: number, ...colors: string[]) {
  const fill = brush.createLinearGradient(0, top, 0, bottom);
  colors.forEach((color, index) => fill.addColorStop(index / (colors.length - 1), color));
  return fill;
}

function shape(brush: Brush, paint: Paint, ...points: number[]) {
  brush.beginPath();
  for (let index = 0; index < points.length; index += 2) brush.lineTo(points[index], points[index + 1]);
  brush.fillStyle = paint;
  brush.fill();
}

function bloom(brush: Brush, left: number, top: number, size: number, color: string) {
  const glow = brush.createRadialGradient(left, top, 0, left, top, size);
  glow.addColorStop(0, color);
  glow.addColorStop(1, 'transparent');
  brush.fillStyle = glow;
  brush.fillRect(left - size, top - size, size * 2, size * 2);
}

function water(brush: Brush, width: number, sun: number, time: number, tint: string) {
  brush.fillStyle = gradient(brush, 552, 900, tint, '#264365', '#06142b');
  brush.fillRect(0, 552, width, 355);
  for (let index = 0; index < 1500; index++) {
    const depth = random(index) ** 2;
    const phase = time * 1.5 + index;
    const left = index % 3 ? random(index + 43) * width : sun + (random(index + 645) - .5) * (80 + depth * 380);
    const gleam = Math.abs(left - sun) < (22 + depth * 135) * random(index + 903);
    brush.fillStyle = gleam ? `rgba(255,241,194,${.52 + .38 * Math.sin(phase)})` : index % 2 ? '#d9f2ff30' : '#00113530';
    brush.fillRect(left + 5 * Math.sin(phase), 552 + depth * 340, (4 + depth * 44) * random(index + 98), .65 + depth * 1.6);
  }
}

function ridge(brush: Brush, width: number, offset: number, base: number, height: number, color: Paint, foregroundBottom?: number) {
  const bottom = foregroundBottom ?? 906;
  brush.fillStyle = color;
  brush.beginPath();
  brush.moveTo(-2, bottom);
  for (let left = -2; left < width + 4; left += 2) {
    const world = left + offset;
    const wave = Math.sin(world * .007) * .52 + Math.sin(world * .019) * .19 + Math.sin(world * .044) * .07 + Math.sin(world * .149) * .025;
    const top = base + height * wave - random(left) * (foregroundBottom ? 19 : 3);
    brush.lineTo(left, top);
  }
  brush.lineTo(width + 4, bottom);
  brush.fill();
}

function train(brush: Brush, width: number, anchor: number, travel: number) {
  brush.save();
  brush.translate(anchor, 536);
  brush.rotate(-.045);
  const ink = '#0b1d32';
  const span = 232;
  const shift = travel % span;
  for (let left = -Math.ceil(width / span + 2) * span - shift; left < width + span; left += span) {
    brush.save();
    brush.translate(left, 32);
    brush.rotate(.045);
    shape(brush, ink, -31,-2,31,-2,31,5,10,23,13,450,-13,450,-10,23,-31,5);
    shape(brush, '#294159', 31,-2,31,5,10,23,13,450,9,450,6,21,27,4,27,-2);
    brush.restore();
    brush.fillStyle = ink;
    brush.fillRect(left, -54, 2, 88);
    brush.fillRect(left - 7, -49, 22, 1.5);
  }
  brush.fillRect(-width * 2, -52, width * 4, 1.2);
  brush.fillRect(-width * 2, 20, width * 4, 14);
  brush.fillStyle = '#bcd6dc'; brush.fillRect(-width * 2, 19, width * 4, 1.8);
  for (let left = -136; left > -width - 300; left -= 141) {
    brush.fillStyle = gradient(brush, -13, 17, '#ffe9c4', '#c5d1d8', '#375178');
    brush.fillRect(left, -13, 140, 29);
    brush.fillStyle = '#1b3754'; brush.fillRect(left, -7, 140, 12);
    brush.fillStyle = '#ffdb9f';
    for (let pane = 0; pane < 11; pane++) brush.fillRect(left + 6 + pane * 12, -5, 8, 7);
    brush.fillStyle = '#e78f60'; brush.fillRect(left, 8, 140, 2);
  }
  brush.fillStyle = gradient(brush, -13, 16, '#fff4d7', '#c6d6dd', '#425979');
  brush.beginPath(); brush.moveTo(4,-13); brush.bezierCurveTo(32,-13,42,4,63,9); brush.quadraticCurveTo(76,16,43,16); brush.lineTo(4,16); brush.fill();
  shape(brush, '#102943', 4,-7,26,-7,48,5,4,5);
  brush.fillStyle = '#fffbd2'; brush.fillRect(51, 8, 11, 2);
  bloom(brush, 60, 9, 26, '#ffe499');
  brush.restore();
}

function city(brush: Brush, anchor: number, width: number, travel: number, time: number) {
  const tower = (left: number, top: number, size: number, far: boolean) => {
    const side = size * .32;
    const base = far ? 580 : 670;
    const face = gradient(brush, top, base, far ? '#6089ab' : '#123864', far ? '#d6e2e4' : '#608bac', '#284566');
    shape(brush, face, left,top,left+size,top+13,left+size,base,left,base);
    shape(brush, gradient(brush,top,base,'#e0f5ff','#6296bd','#16355a'), left,top,left-side,top+12,left-side,base,left,base);
    if (far) return;
    for (let row = top + 15; row < base; row += 7) {
      shape(brush, '#071e3a55', left,row,left+size,row+12,left+size,row+14,left,row+2);
      if (random(row) > .66) brush.fillStyle = '#d6f1ff55'; else brush.fillStyle = '#0a224233';
      brush.fillRect(left + size * random(row + 60) * .75, row + 3, size * .21, 3);
    }
    for (let column = 0; column < size; column += 6) {
      brush.fillStyle = '#bce6ff49'; brush.fillRect(left + column, top + 13, 1, base - top);
    }
  };
  for (let layer = 0; layer < 2; layer++) {
    const gap = layer ? 68 : 34;
    const move = travel * (layer ? .47 : .22);
    for (let index = Math.floor(move / gap) - 2; index < (width + move) / gap + 2; index++) {
      const left = index * gap - move;
      const top = (layer ? 494 : 446) - random(index + layer * 83) * (layer ? 160 : 118);
      tower(left, top, gap * (.43 + random(index + 200) * .58), !layer);
    }
  }
  tower(anchor - 142, 308, 82, false);
  tower(anchor + 151, 337, 68, false);
  shape(brush, '#23517a', anchor-56,665,anchor-29,263,anchor+12,217,anchor+50,665);
  shape(brush, gradient(brush,217,664,'#d7faff','#6ba2c2','#315e87'), anchor+12,217,anchor+44,263,anchor+79,665,anchor+22,665);
  for (let row = 268; row < 665; row += 5) {
    const spread = (row - 268) * .07;
    shape(brush, '#bdeaff75', anchor-29-spread,row,anchor+13+spread*.3,row-23,anchor+13+spread*.3,row-22,anchor-29-spread,row+1);
  }
  brush.fillStyle = '#ecfcff'; brush.fillRect(anchor + 12, 198, 1.5, 42);
  brush.fillStyle = gradient(brush, 472, 820, '#75b1e000', '#28476af5', '#071832');
  brush.fillRect(0, 472, width, 435);
  for (let index = 0; index < 44; index++) {
    const left = index * 138 - (travel + time * 5) % 138 - 160;
    if (left > width) break;
    tower(left, 560 + random(index) * 101, 99, false);
  }
}

function daytime(brush: Brush, span: number, bottom: number, position: number, time: number, locomotive: number, tower: number, evening: number) {
  const day = smooth((position - 2.07) / .8);
  const travel = (position - 2) * span;
  const tint = (dawn: number[], noon: number[]) => `rgb(${dawn.map((value, index) => blend(value, noon[index], day)).join(',')})`;
  const sun = span * blend(.49, .19, day);
  const altitude = 372 + day * 56;
  const horizon = tint([255,213,162],[255,142,105]);
  brush.fillStyle = gradient(brush, -120, 555, '#041027', tint([46,79,121],[31,53,110]), tint([209,158,150],[170,118,161]), horizon);
  brush.fillRect(0, -600, span, 1500);
  bloom(brush, sun, altitude, 399, '#fff6d5a8');
  bloom(brush, sun, altitude, 134, '#ffe097bd');
  brush.beginPath(); brush.arc(sun, altitude, 38, 0, Math.PI * 2); brush.fillStyle = '#fff7d7'; brush.fill();
  for (let index = 0; index < 46; index++) {
    const cloud = (random(index) * (span + 680) + time * (2 + index % 4) - travel * .13 + span + 680) % (span + 680) - 340;
    const top = 80 + random(index + 70) * 389;
    brush.save(); brush.translate(cloud, top); brush.scale(1,.025 + random(index + 80) * .09);
    bloom(brush, 0, 0, 65 + random(index + 158) * 220, '#ffefd739'); brush.restore();
  }
  ridge(brush, span, travel * .12, 491, 81, tint([168,141,150],[114,160,194]));
  ridge(brush, span, travel * .22 + 793, 549, 94, tint([100,107,132],[87,140,186]));
  if (day < 1) water(brush, span, sun, time, horizon);
  if (day > 0) {
    brush.save();
    brush.translate(0, (1 - day) * 735);
    city(brush, tower, span, travel, time); brush.restore();
  }
  if (evening > 0) {
    brush.fillStyle = `rgba(2,14,53,${evening * .47})`;
    brush.fillRect(0, -600, span, 1500);
    brush.fillStyle = `rgba(255,211,143,${evening * .88})`;
    for (let index = 0; index < 70; index++) {
      const row = index % 24;
      const left = tower + (Math.floor(index / 24) - 1) * 13;
      if (random(index) > .45) brush.fillRect(left, 291 + row * 10, 8, 2);
    }
  }
  if (day < 1 || evening > 0) {
    brush.save();
    brush.translate(0, 530 * day - 479 * evening);
    train(brush, span, locomotive, travel + time * 63); brush.restore();
  }
  ridge(brush, span, travel * .8 + time * 3, 724, 109, '#0a1a30', bottom);
  ridge(brush, span, travel * 1.25 + time * 5 + 240, 822, 132, '#040c1b', bottom);
  for (let index = 0; index < 6; index++) {
    const left = (span * .42 + index * 31 + time * 12 + travel * .18) % (span + 300) - 150;
    const top = 304 + random(index) * 77 + 9 * Math.sin(index + time * .68);
    const wing = Math.sin(time * 2.1 + index) * 4;
    shape(brush, '#152645', left-10,top-wing,left,top,left+9,top-wing,left,top+2);
  }
}

export function paintLandscape(brush: Brush, width: number, height: number, position: number, time: number, narrow: boolean) {
  const scale = height * (narrow ? .67 : 1) / 900;
  const span = width / scale;
  const day = smooth((position - 2.07) / .8);
  const evening = smooth((position - 3.12) / .65);
  const descent = smooth((2 - position) / .74);
  const night = smooth(position - 4);
  const locomotive = span * blend((narrow ? .66 : .71) - (position - 2) * .35, narrow ? .72 : .82, evening) + Math.sin(time * .25) * 18;
  const tower = span * (blend(narrow ? .41 : .28, narrow ? .24 : .55, evening) + Math.max(0, 3 - position) * .35);
  const windowX = tower + 12;
  const windowY = 365;
  const zoom = 1 + .42 * Math.sin(Math.PI * evening) + night * .6;
  brush.save();
  brush.fillStyle = '#040c1b'; brush.fillRect(0, 0, width, height);
  brush.scale(scale, scale);
  brush.translate(windowX, windowY + 390 * descent);
  brush.scale(zoom, zoom);
  brush.translate(-windowX, -windowY);
  daytime(brush, span, height / scale + 6, position, time, locomotive, tower, evening);
  brush.restore();
  if (night > 0) {
    brush.save(); brush.globalAlpha = night;
    brush.fillStyle = gradient(brush, 0, height, '#020610', '#051124f7', '#04122bc4', '#02061388', '#03060d');
    brush.fillRect(0, 0, width, height); brush.restore();
  }
  const handoff = day - evening;
  const phoneX = windowX + (locomotive - windowX) * zoom;
  return [scale * blend(phoneX, windowX, handoff), scale * (blend(533 + 51 * evening, windowY, handoff) + descent * 390), scale * windowX, scale * windowY, evening];
}
