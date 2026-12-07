const release = 'release3';
const script = new URL('../sw.js?v=' + release, import.meta.url);
const worker = navigator.serviceWorker;

async function activateShell() {
  if (!worker || worker.controller?.scriptURL === script.href) return;
  let timeout;
  let changed;
  const active = new Promise((resolve) => {
    changed = () => { if (worker.controller?.scriptURL === script.href) resolve(); };
    worker.addEventListener('controllerchange', changed);
    timeout = setTimeout(resolve, 6000);
  });
  try {
    await Promise.race([
      worker.register(script, {updateViaCache: 'none'}).then(async () => { changed(); await active; }),
      active,
    ]);
  } catch {
    // The local journal still works in browsers where service workers are disabled.
  } finally {
    worker.removeEventListener('controllerchange', changed);
    clearTimeout(timeout);
  }
}

await activateShell();
const stylesheet = document.createElement('link');
stylesheet.rel = 'stylesheet';
stylesheet.href = new URL('../public/styles.css?v=' + release, import.meta.url);
document.head.append(stylesheet);
await import('./app.js?v=release3');
