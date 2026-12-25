// Makes the Shopify copies of Snake from the game itself:
//
//   node shopify-build/build.mjs
//
// The files it writes are never edited by hand. SHOPIFY_SETUP.md says how they
// get to the store.
import { readFileSync, writeFileSync } from 'node:fs';

// Of the uploaded files. A new number makes browsers drop their old copy.
const VERSION = '1797252295';
const cdn = (file) => `https://cdn.shopify.com/s/files/1/0726/1149/6130/files/${file}?v=${VERSION}`;

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

// Replaces text that must be there, so that a change to the game cannot
// silently break its copies.
function swap(text, from, to) {
  if (!text.includes(from)) throw new Error(`not in the game any more: ${from}`);
  return text.replaceAll(from, () => to);
}

const SPRITES = ['milk', 'peanut', 'white', 'crunch'];

// Every file of the Shopify copy, by name.
export function buildFiles() {
  let css = read('styles.css');
  css = swap(css, "url('assets/fonts/SS-GEO-HAKUNA-Regular.otf') format('opentype')", "url('snake-game-font.woff2') format('woff2')");

  let page = read('index.html');
  page = swap(page, '  <link rel="stylesheet" href="styles.css" />\n', [
    `  <link rel="preload" href="${cdn('snake-game-font.woff2')}" as="font" type="font/woff2" crossorigin />\n`,
    `  <link rel="stylesheet" href="${cdn('snake-game.css')}" />\n`,
  ].join(''));
  for (const name of SPRITES) page = swap(page, `assets/sprites/${name}.png`, cdn(`snake-game-${name}.png`));

  // The game's scripts, in the page's order, become one.
  const scripts = [...page.matchAll(/  <script src="js\/(\w+\.js)"><\/script>\n/g)];
  const js = scripts.map(([, file]) => {
    let code = read(`js/${file}`);
    if (file === 'game.js') {
      for (const name of SPRITES) {
        code = swap(code, `'assets/sprites/${name}.png'`, `(window.SNAKE_ASSETS && window.SNAKE_ASSETS.${name}) || 'assets/sprites/${name}.png'`);
      }
    }
    return `/* ---- ${file} ---- */\n${code}\n`;
  }).join('');
  page = swap(page, scripts.map(([tag]) => tag).join(''), [
    '  <script>\n',
    '    window.SNAKE_ASSETS = {\n',
    ...SPRITES.map((name) => `      ${name}: '${cdn(`snake-game-${name}.png`)}',\n`),
    '    };\n',
    '  </script>\n',
    `  <script src="${cdn('snake-game.js')}"></script>\n`,
  ].join(''));

  // Inside the store's page the game runs in a srcdoc iframe.
  const framed = swap(page, '</head>', '  <style>.canvas-wrapper,.dpad-section{touch-action:none;} html,body{overflow:hidden;}</style>\n</head>');
  const body = `<div class="snake-game-embed" style="width:100%;max-width:640px;margin:0 auto;">
<iframe id="snake-game-frame" title="Feastables შოკოლადის გველი" allow="autoplay; fullscreen" style="display:block;width:100%;height:900px;border:0;border-radius:16px;overflow:hidden;background:#c8e8f9;" srcdoc="${escapeHtml(framed)}"></iframe>
</div>
<script>
(function(){var f=document.getElementById('snake-game-frame');if(!f)return;
function fit(){try{var d=f.contentDocument;var s=d&&d.querySelector('.arcade-shell');if(!s)return;var h=Math.ceil(s.getBoundingClientRect().height)+28;if(h>300)f.style.height=h+'px';}catch(e){}}
f.addEventListener('load',function(){fit();setTimeout(fit,300);setTimeout(fit,1200);try{if(window.ResizeObserver){new ResizeObserver(fit).observe(f.contentDocument.querySelector('.arcade-shell'));}}catch(e){}});
window.addEventListener('resize',fit);})();
</script>`;

  return {
    'snake-game.css': css,
    'snake-game.js': js,
    'snake-game.html': page,
    'page-body.html': body,
    'embed-test.html': `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>embed test</title></head><body style="margin:0;padding:24px;font-family:sans-serif;background:#fff"><h1>Store page test</h1>${body}<p>footer</p></body></html>`,
    'snake-game-embed.js': read('shopify-build/embed-template.js').replace('PAGE_HTML', () => JSON.stringify(framed)),
  };
}

const escapeHtml = (text) => text
  .replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

if (process.argv[1] === import.meta.filename) {
  for (const [name, text] of Object.entries(buildFiles())) {
    writeFileSync(new URL(name, import.meta.url), text);
  }
}
