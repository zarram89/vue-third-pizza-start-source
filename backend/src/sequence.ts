import {MiddlewareSequence, RequestContext} from '@loopback/rest';
import {hosted} from './hosting';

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
    if (demo) context.response.setHeader('Cache-Control', 'private, no-store');
    await super.handle(context);
  }
}
