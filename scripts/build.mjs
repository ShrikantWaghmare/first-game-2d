import { build } from 'esbuild';
await build({ entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', target: 'chrome100', outfile: 'www/bundle.js' });
console.log('Built www/bundle.js');
