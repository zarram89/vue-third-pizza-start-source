FROM node:22-slim

WORKDIR /frontend

COPY package.json package-lock.json ./

RUN npm ci

COPY . /frontend

CMD ["npm", "run", "dev"]
