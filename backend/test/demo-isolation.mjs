import assert from 'node:assert/strict';

const origin = new URL(process.env.PIZZA_TEST_ORIGIN || 'http://127.0.0.1:13002');
assert.ok(['127.0.0.1', 'localhost'].includes(origin.hostname), 'Use a loopback test stand');

async function request(method, route, {token, body, status = 200} = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(new URL(route, origin), {
    method, headers, body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.text();
  assert.equal(response.status, status, `${method} ${route}`);
  if (route.startsWith('/demo/') && status < 400) {
    assert.match(response.headers.get('cache-control') ?? '', /no-store/);
  }
  return data ? JSON.parse(data) : undefined;
}

await request('GET', '/demo/orders', {status: 401});
await request('GET', '/demo/addresses', {status: 401});
const [[dough], [size], [sauce], [ingredient], [extra]] = await Promise.all(
  ['/dough', '/sizes', '/sauces', '/ingredients', '/misc'].map(route => request('GET', route)),
);
const [{token: first}, {token: second}] = await Promise.all([
  request('POST', '/demo/session'), request('POST', '/demo/session'),
]);
const a = await request('GET', '/demo/session', {token: first});
const b = await request('GET', '/demo/session', {token: second});
assert.notEqual(a.id, b.id);
const sample = {name: 'Тест', street: 'Вымышленная', building: '1'};
const addressA = await request('POST', '/demo/addresses', {token: first, body: sample});
const addressB = await request('POST', '/demo/addresses', {token: second, body: sample});
assert.deepEqual((await request('GET', '/demo/addresses', {token: first})).map(item => item.id), [addressA.id]);
assert.deepEqual((await request('GET', '/demo/addresses', {token: second})).map(item => item.id), [addressB.id]);
await request('GET', `/demo/addresses/${addressA.id}`, {token: first});
await request('PUT', `/demo/addresses/${addressA.id}`, {token: first, body: {...sample, name: 'Обновлено'}, status: 204});
assert.equal((await request('GET', `/demo/addresses/${addressA.id}`, {token: first})).name, 'Обновлено');
for (const method of ['GET', 'PUT', 'DELETE']) {
  await request(method, `/demo/addresses/${addressA.id}`, {token: second, body: method === 'PUT' ? sample : undefined, status: 404});
}
await request('POST', '/demo/addresses', {token: second, body: {...sample, userId: a.id}, status: 422});

const payload = {
  address: {id: addressA.id},
  pizzas: [{
    name: 'Тестовая пицца', doughId: dough.id, sizeId: size.id, sauceId: sauce.id, quantity: 1,
    ingredients: [{ingredientId: ingredient.id, quantity: 1}],
  }],
  misc: [{miscId: extra.id, quantity: 1}],
};
await request('POST', '/demo/orders', {token: second, body: payload, status: 404});
await request('POST', '/demo/orders', {token: second, body: {...payload, userId: a.id}, status: 422});
await request('POST', '/demo/orders', {
  token: first, status: 422,
  body: {...payload, pizzas: [{...payload.pizzas[0], ingredients: [{ingredientId: 999, quantity: 1}]}]},
});
assert.deepEqual(await request('GET', '/demo/orders', {token: first}), []);
const [orderA, orderB] = await Promise.all([
  request('POST', '/demo/orders', {token: first, body: payload}),
  request('POST', '/demo/orders', {token: second, body: {...payload, address: null}}),
]);
const [recordA] = await request('GET', '/demo/orders', {token: first});
assert.equal(recordA.id, orderA.id);
assert.equal(recordA.orderAddress.id, addressA.id);
assert.equal(recordA.orderPizzas[0].ingredients[0].ingredientId, ingredient.id);
assert.equal(recordA.orderMisc[0].miscId, extra.id);
assert.equal((await request('GET', '/demo/orders', {token: second}))[0].id, orderB.id);
await request('GET', `/demo/orders/${orderA.id}`, {token: second, status: 404});
await request('PATCH', `/demo/orders/${orderA.id}`, {token: second, body: {}, status: 404});
await request('DELETE', `/demo/orders/${orderA.id}`, {token: second, status: 404});
await request('DELETE', `/demo/addresses/${addressA.id}`, {token: first, status: 409});
for (const url of [
  '/orders', '/addresses', '/pizza', '/users', '/explorer/', '/openapi.json',
  `/users/${a.id}/orders`, `/orders/${orderA.id}/pizzas`, `/pizzas/${recordA.orderPizzas[0].id}/ingredients`,
]) await request('GET', url, {token: first, status: 404});

if (process.env.PIZZA_TEST_RESTART_MARKER) {
  const { stat, writeFile } = await import('node:fs/promises');
  const marker = process.env.PIZZA_TEST_RESTART_MARKER;
  await writeFile(marker, 'ready', {flag: 'wx'});
  for (let attempt = 0; attempt < 60; attempt++) {
    if (await stat(`${marker}.done`).catch(() => false)) break;
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  await stat(`${marker}.done`);
  assert.equal((await request('GET', `/demo/orders/${orderA.id}`, {token: first})).id, orderA.id);
  assert.equal((await request('GET', `/demo/addresses/${addressA.id}`, {token: first})).id, addressA.id);
  console.log('PASS orders, addresses and catalog survive backend restart');
}

await request('DELETE', `/demo/orders/${orderA.id}`, {token: first, status: 204});
await request('DELETE', `/demo/addresses/${addressA.id}`, {token: first, status: 204});
await request('DELETE', '/demo/session', {token: first, status: 204});
await request('DELETE', '/demo/session', {token: second, status: 204});
await request('GET', '/demo/orders', {token: first, status: 401});
console.log('PASS two sessions: ownership, related data, transaction rollback, foreign IDs, logout and disabled routes');
