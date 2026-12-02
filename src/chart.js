export function drawWeight(canvas, points, dateLabel) {
  const box = canvas.getBoundingClientRect();
  const width = Math.floor(box.width);
  const height = Math.floor(box.height);
  if (!width || !height || !points.length) return;
  const ratio = window.devicePixelRatio || 1;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(ratio, ratio);
  const left = 43;
  const right = width - 18;
  const top = 14;
  const bottom = height - 31;
  const values = points.map(({value}) => value);
  const padding = Math.max(0.5, (Math.max(...values) - Math.min(...values)) * 0.18);
  const low = Math.max(0, Math.floor(Math.min(...values) - padding));
  const high = Math.ceil(Math.max(...values) + padding);
  const first = Date.parse(points[0].date);
  const last = Date.parse(points.at(-1).date);
  const x = (point) => first === last ? (left + right) / 2 :
    left + (Date.parse(point.date) - first) / (last - first) * (right - left);
  const y = (value) => bottom - (value - low) / (high - low) * (bottom - top);
  ctx.font = '12px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let tick = 0; tick <= 4; tick++) {
    const value = low + (high - low) * tick / 4;
    const line = y(value);
    ctx.strokeStyle = '#313733';
    ctx.beginPath();
    ctx.moveTo(left, line);
    ctx.lineTo(right, line);
    ctx.stroke();
    ctx.fillStyle = '#adb9b0';
    ctx.fillText(value.toLocaleString('ru-RU', {maximumFractionDigits: 1}), left - 8, line);
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#adb9b0';
  const ticks = width < 400 && points.length > 4 ? points.filter((_, index) => index % 2 === 0 || index === points.length - 1) : points;
  ticks.forEach((point) => ctx.fillText(dateLabel(point.date), Math.max(26, Math.min(width - 26, x(point))), bottom + 20));
  ctx.beginPath();
  points.forEach((point, index) => index ? ctx.lineTo(x(point), y(point.value)) : ctx.moveTo(x(point), y(point.value)));
  ctx.strokeStyle = '#d7aff6';
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  for (const point of points) {
    ctx.beginPath();
    ctx.arc(x(point), y(point.value), 4, 0, Math.PI * 2);
    ctx.fillStyle = '#d7aff6';
    ctx.fill();
  }
}
