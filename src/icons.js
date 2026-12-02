// Fixed interface symbols, drawn on a common 24×24 grid.
const shapes = {
  chart: '<path d="M4 19V5m0 14h16m-12-3v-4m5 4V8m5 8v-6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2m-8 3h2"/>',
  train: '<path d="m6 6 12 12M4 8l4-4M2 6l4-4m14 14-4 4m6-2-4 4M8 10l2-2m4 8 2-2"/>',
  rest: '<path d="M20.8 15.1A8.8 8.8 0 0 1 8.9 3.2 9 9 0 1 0 20.8 15Z"/>',
  scale: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 10a6 6 0 0 1 8 0m-4 2 2-3"/>',
  food: '<path d="M4 3v5a3 3 0 0 0 6 0V3M7 3v18m13 0V3c-3 0-5 4-5 7v3h5"/>',
  prev: '<path d="m14 6-6 6 6 6"/>',
  next: '<path d="m10 6 6 6-6 6"/>',
};

export function icon(name) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes[name] ?? ''}</svg>`;
}
