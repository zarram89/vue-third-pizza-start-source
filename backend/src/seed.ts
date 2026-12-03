import {Application} from './application';
import factory from './factory';
import {hosted} from './hosting';

async function seed() {
  if (!hosted) throw new Error('Standalone seed requires hosted configuration');
  const app = new Application();
  try {
    await app.boot();
    await factory(app);
  } finally {
    await app.stop();
  }
}

seed().catch(() => {
  console.error('Catalog seed failed');
  process.exitCode = 1;
});
