import {authenticate, TokenService} from '@loopback/authentication';
import {TokenServiceBindings} from '@loopback/authentication-jwt';
import {inject} from '@loopback/core';
import {IsolationLevel, Options, repository} from '@loopback/repository';
import {del, get, HttpErrors, param, post, put, requestBody} from '@loopback/rest';
import {SecurityBindings, securityId, UserProfile} from '@loopback/security';
import {randomUUID} from 'crypto';
import {DemoSessionRepository} from '../repositories/demo-session.repository';
import {
  AddressRepository, DoughRepository, IngredientRepository, MiscOrderRepository, MiscRepository,
  OrderRepository, PizzaIngredientRepository, PizzaRepository, SauceRepository, SizeRepository,
  UserRepository,
} from '../repositories';
import {Address} from '../models';

const content = {content: {'application/json': {schema: {type: 'object' as const}}}};
const sessionMs = 30 * 60 * 1000;
const limitPerSession = 10;
function includeOrder(userId: string) {
  return [
    {relation: 'orderPizzas', scope: {include: [{relation: 'ingredients'}]}},
    {relation: 'orderMisc'},
    {relation: 'orderAddress', scope: {where: {userId}}},
  ];
}

type Payload = Record<string, unknown>;

function fields(value: unknown, allowed: string[]): Payload {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => !allowed.includes(key))) {
    throw new HttpErrors.UnprocessableEntity('Invalid fields');
  }
  return value as Payload;
}

function label(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 100) {
    throw new HttpErrors.UnprocessableEntity('Invalid text');
  }
  return value.trim();
}

function numberInRange(value: unknown, max: number): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1 || value > max) {
    throw new HttpErrors.UnprocessableEntity('Invalid quantity or identifier');
  }
  return value;
}

function items(value: unknown, max: number): unknown[] {
  if (!Array.isArray(value) || value.length > max) {
    throw new HttpErrors.UnprocessableEntity('Invalid item count');
  }
  return value;
}

function addressFields(value: unknown, id?: number): Partial<Address> {
  const address = fields(value, ['id', 'name', 'street', 'building', 'flat', 'comment']);
  if (address.id !== undefined && address.id !== id) {
    throw new HttpErrors.UnprocessableEntity('Invalid address identifier');
  }
  return {
    street: label(address.street),
    building: label(address.building),
    name: label(address.name ?? address.street),
    flat: address.flat ? label(address.flat) : '',
    comment: address.comment ? label(address.comment) : '',
  };
}

export class DemoController {
  constructor(
    @repository(DemoSessionRepository) private sessions: DemoSessionRepository,
    @repository(UserRepository) private users: UserRepository,
    @repository(AddressRepository) private addresses: AddressRepository,
    @repository(OrderRepository) private orders: OrderRepository,
    @repository(PizzaRepository) private pizzas: PizzaRepository,
    @repository(PizzaIngredientRepository) private toppings: PizzaIngredientRepository,
    @repository(MiscOrderRepository) private extras: MiscOrderRepository,
    @repository(DoughRepository) private doughs: DoughRepository,
    @repository(SauceRepository) private sauces: SauceRepository,
    @repository(SizeRepository) private sizes: SizeRepository,
    @repository(IngredientRepository) private ingredients: IngredientRepository,
    @repository(MiscRepository) private misc: MiscRepository,
    @inject(TokenServiceBindings.TOKEN_SERVICE) private tokens: TokenService,
    @inject(SecurityBindings.USER, {optional: true}) private profile?: UserProfile,
  ) {}

  private async transaction<T>(task: (options: Options) => Promise<T>): Promise<T> {
    const transaction = await this.sessions.beginTransaction({isolationLevel: IsolationLevel.READ_COMMITTED});
    try {
      const options = {transaction};
      // Serialize demo mutations across running instances, including quota checks and cleanup.
      await this.sessions.execute('SELECT pg_advisory_xact_lock(724931)', [], options);
      const result = await task(options);
      await transaction.commit();
      return result;
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  private async owner(options?: Options): Promise<string> {
    const id = this.profile?.[securityId];
    const session = id && await this.sessions.findOne({where: {id, expiresAt: {gt: new Date()}}}, options);
    if (!session) throw new HttpErrors.Unauthorized('Demo session expired');
    return session.id;
  }

  private async removeOrder(id: number, userId: string, options: Options): Promise<void> {
    const order = await this.orders.findOne({where: {id, userId}}, options);
    if (!order) throw new HttpErrors.NotFound();
    const pizzas = await this.pizzas.find({where: {orderId: id}}, options);
    for (const pizza of pizzas) await this.toppings.deleteAll({pizzaId: pizza.id}, options);
    await this.pizzas.deleteAll({orderId: id}, options);
    await this.extras.deleteAll({orderId: id}, options);
    await this.orders.deleteById(id, options);
  }

  private async removeSession(userId: string, options: Options): Promise<void> {
    const orders = await this.orders.find({where: {userId}}, options);
    for (const order of orders) await this.removeOrder(order.id!, userId, options);
    await this.addresses.deleteAll({userId}, options);
    await this.sessions.deleteById(userId, options);
    await this.users.deleteById(userId, options);
  }

  @post('/demo/session')
  async start() {
    return this.transaction(async options => {
      const expired = await this.sessions.find({where: {expiresAt: {lte: new Date()}}, limit: 10}, options);
      for (const session of expired) await this.removeSession(session.id, options);
      if ((await this.sessions.count({}, options)).count >= 150) {
        throw new HttpErrors.ServiceUnavailable('Demo capacity reached');
      }
      const id = randomUUID();
      const user = await this.users.create({
        id, name: 'Демо-гость', email: id + '@example.invalid', phone: '—',
        avatar: '/public/img/users/user.jpg',
      }, options);
      await this.sessions.create({id, expiresAt: new Date(Date.now() + sessionMs)}, options);
      return {token: await this.tokens.generateToken({[securityId]: id, id, name: user.name})};
    });
  }

  @authenticate('jwt')
  @get('/demo/session')
  async session() {
    const user = await this.users.findById(await this.owner());
    return {id: user.id, name: user.name, avatar: user.avatar, phone: user.phone};
  }

  @authenticate('jwt')
  @del('/demo/session')
  async end() {
    await this.transaction(async options => this.removeSession(await this.owner(options), options));
  }

  @authenticate('jwt')
  @get('/demo/addresses')
  async listAddresses() {
    return this.addresses.find({where: {userId: await this.owner()}});
  }

  @authenticate('jwt')
  @get('/demo/addresses/{id}')
  async getAddress(@param.path.number('id') id: number) {
    const record = await this.addresses.findOne({where: {id, userId: await this.owner()}});
    if (!record) throw new HttpErrors.NotFound();
    return record;
  }

  private async createAddress(userId: string, payload: unknown, options: Options) {
    if ((await this.addresses.count({userId}, options)).count >= limitPerSession) {
      throw new HttpErrors.Conflict('Address limit reached');
    }
    return this.addresses.create({...addressFields(payload), userId}, options);
  }

  @authenticate('jwt')
  @post('/demo/addresses')
  async addAddress(@requestBody(content) payload: object) {
    return this.transaction(async options => this.createAddress(await this.owner(options), payload, options));
  }

  @authenticate('jwt')
  @put('/demo/addresses/{id}')
  async updateAddress(@param.path.number('id') id: number, @requestBody(content) payload: object) {
    await this.transaction(async options => {
      const userId = await this.owner(options);
      const {count} = await this.addresses.updateAll(addressFields(payload, id), {id, userId}, options);
      if (!count) throw new HttpErrors.NotFound();
    });
  }

  @authenticate('jwt')
  @del('/demo/addresses/{id}')
  async deleteAddress(@param.path.number('id') id: number) {
    await this.transaction(async options => {
      const userId = await this.owner(options);
      if ((await this.orders.count({addressId: id, userId}, options)).count) {
        throw new HttpErrors.Conflict('Remove the related order first');
      }
      const {count} = await this.addresses.deleteAll({id, userId}, options);
      if (!count) throw new HttpErrors.NotFound();
    });
  }

  @authenticate('jwt')
  @get('/demo/orders')
  async listOrders() {
    const userId = await this.owner();
    return this.orders.find({where: {userId}, include: includeOrder(userId)});
  }

  @authenticate('jwt')
  @get('/demo/orders/{id}')
  async getOrder(@param.path.number('id') id: number) {
    const userId = await this.owner();
    const record = await this.orders.findOne({where: {id, userId}, include: includeOrder(userId)});
    if (!record) throw new HttpErrors.NotFound();
    return record;
  }

  @authenticate('jwt')
  @post('/demo/orders')
  async addOrder(@requestBody(content) input: object) {
    const order = fields(input, ['address', 'pizzas', 'misc']);
    const pizzas = items(order.pizzas, 5);
    const misc = items(order.misc, 5);
    if (!pizzas.length) throw new HttpErrors.UnprocessableEntity('An order needs a pizza');
    return this.transaction(async options => {
      const userId = await this.owner(options);
      if ((await this.orders.count({userId}, options)).count >= limitPerSession) {
        throw new HttpErrors.Conflict('Order limit reached');
      }

      let addressId: number | undefined;
      if (order.address) {
        const address = fields(order.address, ['id', 'name', 'street', 'building', 'flat', 'comment']);
        if (address.id !== undefined) {
          addressId = numberInRange(address.id, Number.MAX_SAFE_INTEGER);
          if (!(await this.addresses.findOne({where: {id: addressId, userId}}, options))) {
            throw new HttpErrors.NotFound();
          }
        } else {
          addressId = (await this.createAddress(userId, address, options)).id;
        }
      }

      const saved = await this.orders.create({userId, addressId}, options);
      for (const inputPizza of pizzas) {
        const pizza = fields(inputPizza, ['name', 'sizeId', 'doughId', 'sauceId', 'quantity', 'ingredients']);
        const sizeId = numberInRange(pizza.sizeId, 1000);
        const doughId = numberInRange(pizza.doughId, 1000);
        const sauceId = numberInRange(pizza.sauceId, 1000);
        const [size, dough, sauce] = await Promise.all([
          this.sizes.exists(sizeId, options), this.doughs.exists(doughId, options), this.sauces.exists(sauceId, options),
        ]);
        if (!size || !dough || !sauce) throw new HttpErrors.UnprocessableEntity('Unknown catalog item');
        const line = await this.pizzas.create({
          name: label(pizza.name), sizeId, doughId, sauceId,
          quantity: numberInRange(pizza.quantity, 10), orderId: saved.id,
        }, options);
        const usedIngredients = new Set<number>();
        for (const inputIngredient of items(pizza.ingredients, 20)) {
          const ingredient = fields(inputIngredient, ['ingredientId', 'quantity']);
          const ingredientId = numberInRange(ingredient.ingredientId, 1000);
          if (usedIngredients.has(ingredientId) || !await this.ingredients.exists(ingredientId, options)) {
            throw new HttpErrors.UnprocessableEntity('Invalid ingredient');
          }
          usedIngredients.add(ingredientId);
          await this.toppings.create({
            pizzaId: line.id, ingredientId, quantity: numberInRange(ingredient.quantity, 3),
          }, options);
        }
      }
      const usedExtras = new Set<number>();
      for (const inputMisc of misc) {
        const item = fields(inputMisc, ['miscId', 'quantity']);
        const miscId = numberInRange(item.miscId, 1000);
        if (usedExtras.has(miscId) || !await this.misc.exists(miscId, options)) {
          throw new HttpErrors.UnprocessableEntity('Invalid extra');
        }
        usedExtras.add(miscId);
        await this.extras.create({orderId: saved.id, miscId, quantity: numberInRange(item.quantity, 10)}, options);
      }
      return saved;
    });
  }

  @authenticate('jwt')
  @del('/demo/orders/{id}')
  async deleteOrder(@param.path.number('id') id: number) {
    await this.transaction(async options => this.removeOrder(id, await this.owner(options), options));
  }
}
