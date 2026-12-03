# Локальный запуск VuePizza

[Оглавление](README.md) · [Учебная инструкция](original-readme.md)

Требуются Docker Desktop с Linux Engine x64 и Docker Compose. Образы frontend и backend используют `node:20-slim`. Прямая зависимость `@rollup/rollup-linux-x64-gnu` требует Linux x64 с glibc для неизменённого lockfile.

Для чистого стенда применяйте отдельное имя Compose-проекта и локальный override. Он отключает публикацию порта БД и связывает UI и API только с loopback хоста. PostgreSQL закрепляется на 16-й версии для воспроизводимости окружения.

```yaml
services:
  db:
    image: postgres:16
    ports: !reset []
  backend:
    ports: !override
      - '127.0.0.1:13000:3000'
  frontend:
    ports: !override
      - '127.0.0.1:18080:8080'
```

Сохраните override вне дерева приложения и передайте путь вторым аргументом `-f`.

```sh
docker compose -p portfolio-pizza-audit -f docker-compose.yml -f ../pizza-review/compose.local.yml config --quiet
docker compose -p portfolio-pizza-audit -f docker-compose.yml -f ../pizza-review/compose.local.yml up -d --build
docker compose -p portfolio-pizza-audit -f docker-compose.yml -f ../pizza-review/compose.local.yml ps
```

UI доступен по `http://localhost:18080`, API через `/api` и локально на порту 13000. Сначала проверьте `/api/dough`, затем откройте конструктор в Chrome. Учебные параметры входа описаны в оригинальном README. Команды `make start_project`, `make run_server` и `make rebuild_backend` вызывают `down -v`; для остановки с сохранением данных используйте `stop` с теми же параметрами Compose.

## Проверки

Внутри frontend-контейнера запускаются `npm run build`, `npm run test:unit -- --run` и `./node_modules/.bin/eslint . --ext .vue,.js,.jsx,.cjs,.mjs --ignore-path .gitignore`. Для backend используйте `npm run build` и `npm run lint`. В backend есть два исходных acceptance-файла, а сценарий `npm test` в package.json отсутствует.


## Результат локального запуска

Compose v2.40.3-desktop.1, Engine 29.0.1 linux/amd64, Node.js 20.20.2, npm 10.8.2 и PostgreSQL 16.16. В Chrome 158 проверены справочники, конструктор, изменение корзины, гостевой заказ, вход, заказ после входа, история после перезагрузки и создание, редактирование и удаление адреса. Переполнение при ширине 390 px даёт ширину документа 961 px. При недоступном справочнике конструктор восстанавливается после перезагрузки страницы и возвращения API.

Сборка frontend и backend прошла. Vitest подтвердил 5 тестов в 4 файлах. Acceptance-тесты backend запускаются через `node_modules/.bin/lb-mocha dist/__tests__/acceptance/*.js` после сборки и с доступом к тестовой БД. Из трёх тестов прошёл API Explorer. Главная backend и `/ping` вернули 404.
