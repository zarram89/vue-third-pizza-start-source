import {writeFile} from 'node:fs/promises';

const url = new URL(process.env.PIZZA_API_ORIGIN);
if (url.protocol !== 'https:' || url.origin !== process.env.PIZZA_API_ORIGIN) {
  throw new Error('PIZZA_API_ORIGIN must be an HTTPS origin without a path');
}

await writeFile(
  new URL('../dist/_redirects', import.meta.url),
  ['/api/* ' + url.origin + '/:splat 200', '/* /index.html 200', ''].join('\n'),
);
