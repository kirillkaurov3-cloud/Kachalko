export function drawWeight(canvas, points, dateLabel, {dates = points.map(({date}) => date), color = '#e2986e', trend = [], connected = true, whole = false} = {}) {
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
  const values = [...points, ...trend].map(({value}) => value);
  const padding = Math.max(0.5, (Math.max(...values) - Math.min(...values)) * 0.18);
  const low = Math.max(0, Math.floor(Math.min(...values) - padding));
  const high = Math.ceil(Math.max(...values) + padding);
  const first = Date.parse(dates[0]);
  const last = Date.parse(dates.at(-1));
  const x = (date) => first === last ? (left + right) / 2 :
    left + (Date.parse(date) - first) / (last - first) * (right - left);
  const y = (value) => bottom - (value - low) / (high - low) * (bottom - top);
  ctx.font = '12px Golos Text, system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const step = whole ? Math.max(1, Math.ceil((high - low) / 4)) : (high - low) / 4;
  for (let tick = 0; tick <= 4; tick++) {
    const value = low + step * tick;
    if (value > high) break;
    const line = y(value);
    ctx.strokeStyle = '#3e3936';
    ctx.beginPath();
    ctx.moveTo(left, line);
    ctx.lineTo(right, line);
    ctx.stroke();
    ctx.fillStyle = '#c9beb6';
    ctx.fillText(value.toLocaleString('ru-RU', {maximumFractionDigits: 1}), left - 8, line);
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#c9beb6';
  const tickCount = Math.min(dates.length, width < 360 ? 4 : 6);
  for (let tick = 0; tick < tickCount; tick++) {
    const date = dates[tickCount === 1 ? 0 : Math.round(tick * (dates.length - 1) / (tickCount - 1))];
    ctx.fillText(dateLabel(date), Math.max(26, Math.min(width - 26, x(date))), bottom + 20);
  }
  ctx.beginPath();
  if (connected) points.forEach((point, index) => index ? ctx.lineTo(x(point.date), y(point.value)) : ctx.moveTo(x(point.date), y(point.value)));
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.stroke();
  if (trend.length) {
    ctx.beginPath();
    trend.forEach((point, index) => index ? ctx.lineTo(x(point.date), y(point.value)) : ctx.moveTo(x(point.date), y(point.value)));
    ctx.strokeStyle = '#c7b9ac';
    ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    if (trend.length === 1) {
      ctx.strokeRect(x(trend[0].date) - 5, y(trend[0].value) - 5, 10, 10);
    }
  }
  for (const point of points) {
    ctx.beginPath();
    ctx.arc(x(point.date), y(point.value), 4, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  return points.map((point) => [x(point.date), y(point.value)]);
}
