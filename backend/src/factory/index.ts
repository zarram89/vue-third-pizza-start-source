import users from './users.json'
import pizza from './pizza.json'
import misc from './misc.json'
import { genSalt, hash } from 'bcryptjs'
import { Application } from '../application'
import _ from 'lodash'
import {hosted} from '../hosting'
import {
  DoughRepository,
  IngredientRepository,
  MiscRepository,
  SauceRepository,
  SizeRepository,
  UserRepository,
} from '../repositories'

const populateUsers = async (
  user: { name: string, email: string, password: string, avatar: string, phone: string },
  userRepository: UserRepository
) => {
  const password = await hash(user.password, await genSalt());
  const newUser = await userRepository.create(_.omit(user, 'password'));
  return userRepository.customUserCredentials(newUser.id).create({password});
}

const populateDough = async (
    dough: { name: string, image: string, description: string },
    doughRepository: DoughRepository
) => {
  return hosted
    ? (await doughRepository.findOne({where: {name: dough.name}})) ?? doughRepository.create(dough)
    : doughRepository.create(dough);
};

const populateIngredients = async (
    ingredient: { name: string, image: string },
    ingredientRepository: IngredientRepository
) => {
  return hosted
    ? (await ingredientRepository.findOne({where: {name: ingredient.name}})) ?? ingredientRepository.create(ingredient)
    : ingredientRepository.create(ingredient);
};

const populateSauces = async (
    sauce: { name: string },
    sauceRepository: SauceRepository
) => {
  return hosted
    ? (await sauceRepository.findOne({where: {name: sauce.name}})) ?? sauceRepository.create(sauce)
    : sauceRepository.create(sauce);
};

const populateSizes = async (
    size: { name: string, image: string, multiplier: number },
    sizeRepository: SizeRepository
) => {
  return hosted
    ? (await sizeRepository.findOne({where: {name: size.name}})) ?? sizeRepository.create(size)
    : sizeRepository.create(size);
};

const populateMisc = async (
    misc: { name: string, image: string, price: number },
    miscRepository: MiscRepository
) => {
  return hosted
    ? (await miscRepository.findOne({where: {name: misc.name}})) ?? miscRepository.create(misc)
    : miscRepository.create(misc);
};

export default async function load(app: Application) {
  if (hosted) {
    // The starter frontend maps catalog IDs to visual variants. Seed each table in fixture order.
    const doughs = await app.getRepository(DoughRepository);
    const ingredients = await app.getRepository(IngredientRepository);
    const sauces = await app.getRepository(SauceRepository);
    const sizes = await app.getRepository(SizeRepository);
    const extras = await app.getRepository(MiscRepository);
    for (const dough of pizza.dough) await populateDough(dough, doughs);
    for (const ingredient of pizza.ingredients) await populateIngredients(ingredient, ingredients);
    for (const sauce of pizza.sauces) await populateSauces(sauce, sauces);
    for (const size of pizza.sizes) await populateSizes(size, sizes);
    for (const extra of misc) await populateMisc(extra, extras);
    console.log('Catalog seed complete');
    return;
  }

  const usersPromises = users.map(async user => populateUsers(user, await app.getRepository(UserRepository)))
  await Promise.all(usersPromises);

  const doughPromises = pizza.dough.map(async dough => populateDough(dough, await app.getRepository(DoughRepository)))
  await Promise.all(doughPromises);

  const ingredientsPromises = pizza.ingredients.map(async ing => populateIngredients(ing, await app.getRepository(IngredientRepository)))
  await Promise.all(ingredientsPromises);

  const saucesPromises = pizza.sauces.map(async sauce => populateSauces(sauce, await app.getRepository(SauceRepository)))
  await Promise.all(saucesPromises);

  const sizesPromises = pizza.sizes.map(async size => populateSizes(size, await app.getRepository(SizeRepository)))
  await Promise.all(sizesPromises);

  const miscPromises = misc.map(async m => populateMisc(m, await app.getRepository(MiscRepository)))
  await Promise.all(miscPromises);

  console.log('Dummy data is populated')
}
