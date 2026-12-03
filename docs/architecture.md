# Архитектура VuePizza

[Оглавление](README.md) · [Запуск](getting-started.md)

```mermaid
flowchart LR
  User[Браузер] --> UI[Vue и Vue Router]
  UI <--> Store[Pinia]
  Store --> HTTP[Axios и ресурсы API]
  HTTP --> Proxy[Vite proxy /api]
  Proxy --> API[LoopBack 4]
  API --> DB[(PostgreSQL)]
```

- [main.js](../frontend/src/main.js) подключает Pinia и маршрутизатор. [App.vue](../frontend/src/App.vue) и [AppLayout](../frontend/src/layouts/AppLayout.vue) связывают маршрут, общий каркас и представления. [Маршруты](../frontend/src/router/routes.js) содержат вложенные страницы кабинета и middleware входа.
- [HomeView](../frontend/src/views/HomeView.vue) связывает конструктор и выбор опций с [pizza](../frontend/src/stores/pizza.js). [data](../frontend/src/stores/data.js) загружает справочники. [Формула стоимости](../frontend/src/common/helpers/pizza-price.js) складывает компоненты, учитывает количество ингредиентов и множитель размера. [cart](../frontend/src/stores/cart.js) хранит позиции и формирует запрос заказа.
- [Ресурсы](../frontend/src/services/resources/index.js) оборачивают Axios и используют относительный `/api`. [auth](../frontend/src/stores/auth.js) и [JWT-сервис](../frontend/src/services/jwt/jwt.service.js) поддерживают авторизацию с токеном в localStorage. [profile](../frontend/src/stores/profile.js) связывает кабинет с API заказов и адресов.
- [Точка входа LoopBack](../backend/src/index.ts) загружает приложение, применяет схему и вызывает [фабрику](../backend/src/factory/index.ts) со справочниками и учебной учётной записью. [Datasource](../backend/src/datasources/database.datasource.ts) связывает репозитории с PostgreSQL.
- Для сетевых отказов есть отдельный риск. [Обёртка Axios](../frontend/src/services/api/api.service.js) обращается к `e.response.data`, хотя при отсутствии HTTP-ответа `response` может отсутствовать. Условия публичной работы с данными приведены в [плане развёртывания](deployment.md).
