// Build football/index.html: one self-contained page (styles + bundled app inline).
// Run from football/:  npm run build
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const css = readFileSync('src/base.css', 'utf8') + readFileSync('src/football.css', 'utf8');
const pre = await build({ entryPoints: ['src/main.jsx'], bundle: true, write: false, minify: true, format: 'iife', target: ['es2019', 'safari13'],
  jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"', __BUILD__: '"dev"' }, legalComments: 'none' });
const hash = createHash('sha1').update(pre.outputFiles[0].text + css).digest('hex').slice(0, 6);
const d = new Date(); const day = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
const BUILD = `${day}.${hash}`;
const out = await build({ entryPoints: ['src/main.jsx'], bundle: true, write: false, minify: true, format: 'iife', target: ['es2019', 'safari13'],
  jsx: 'automatic', define: { 'process.env.NODE_ENV': '"production"', __BUILD__: JSON.stringify(BUILD) }, legalComments: 'none' });
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Diamond Football</title>
<meta name="description" content="NFL stats, advanced analytics and Hall of Fame cases, made readable.">
<meta name="build" content="${BUILD}">
<meta name="theme-color" content="#0B1710">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Football">
<link rel="apple-touch-icon" href="icon-180.png">
<link rel="icon" href="icon-192.png">
<link rel="manifest" href="manifest.webmanifest">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Oswald:wght@400;500;600&family=Inter:wght@400;500;600&family=Roboto+Mono:wght@400;500;700&display=swap">
<style>
html,body{margin:0;padding:0;background:#0B1710;overscroll-behavior:none;}
body{padding-top:env(safe-area-inset-top);}
#boot{display:flex;flex-direction:column;align-items:center;gap:16px;padding:120px 0;font:11px ui-monospace,monospace;letter-spacing:.16em;text-transform:uppercase;color:#7E9587;}
#boot .bd{font-size:9px;color:#3E5849;}
${css}
</style>
</head>
<body>
<div id="root"><div id="boot"><span>Starting Diamond Football</span><span class="bd">BUILD ${BUILD}</span></div></div>
<script>${js}</script>
</body>
</html>
`;
writeFileSync('index.html', html);
console.log('BUILD', BUILD, Math.round(html.length / 1024) + ' KB');
