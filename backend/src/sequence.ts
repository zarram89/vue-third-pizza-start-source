import {MiddlewareSequence, RequestContext} from '@loopback/rest';
import {hosted} from './hosting';
import {demoRateLimiter} from './demo-rate-limiter';

const catalogs = new Set(['/dough', '/ingredients', '/misc', '/sauces', '/sizes']);
const demoRoutes = [
  {path: /^\/demo\/session$/, methods: ['GET', 'POST', 'DELETE']},
  {path: /^\/demo\/(addresses|orders)$/, methods: ['GET', 'POST']},
  {path: /^\/demo\/addresses\/\d+$/, methods: ['GET', 'PUT', 'DELETE']},
  {path: /^\/demo\/orders\/\d+$/, methods: ['GET', 'DELETE']},
];

export class MySequence extends MiddlewareSequence {
  async handle(context: RequestContext): Promise<void> {
    const {path, method} = context.request;
    const catalog = (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') &&
      (catalogs.has(path) || path.startsWith('/public/'));
    const demo = process.env.PIZZA_DEMO_ENABLED === 'true' && demoRoutes.some(
      route => route.path.test(path) && (route.methods.includes(method) || method === 'OPTIONS'),
    );
    if (hosted ? (!catalog && !demo) : /^\/demo(?:\/|$)/i.test(path)) {
      context.response.status(404).json({error: {message: 'Not found'}});
      return;
    }
    if (demo) {
      context.response.setHeader('Cache-Control', 'private, no-store');
      const {headers} = context.request;
      if ((headers['content-encoding'] && headers['content-encoding'] !== 'identity') ||
          ((Number(headers['content-length'] ?? 0) > 0 || headers['transfer-encoding']) &&
           !/^application\/json(?:\s*;|$)/i.test(headers['content-type'] ?? ''))) {
        context.response.status(415).json({error: {statusCode: 415, message: 'Use uncompressed JSON'}});
        return;
      }
      if (Number(headers['content-length'] ?? 0) > 65536 || headers['transfer-encoding']) {
        context.response.status(413).json({error: {statusCode: 413, message: 'Request body limit is 64 KiB'}});
        return;
      }
      if (method !== 'OPTIONS') {
        const scope = method === 'POST' && path === '/demo/session' ? 'session' : 'request';
        // Forwarded headers do not define a bucket, even behind a shared ingress peer.
        const retry = demoRateLimiter.take(scope, context.request.socket.remoteAddress ?? 'unknown');
        if (retry) {
          context.response.setHeader('Retry-After', String(retry));
          context.response.status(429).json({error: {statusCode: 429, message: 'Try again later'}});
          return;
        }
      }
    }
    await super.handle(context);
  }
}
