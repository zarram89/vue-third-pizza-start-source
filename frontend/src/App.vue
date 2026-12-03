<template>
  <app-layout>
    <p v-if="demoMode && catalogPending" role="status">Загружаем меню…</p>
    <button v-if="demoMode && catalogFailed" type="button" @click="loadCatalog">
      Демо пока недоступно. Повторить
    </button>
    <router-view v-slot="{ Component }">
      <transition name="slide" mode="out-in">
        <component :is="Component" />
      </transition>
    </router-view>
  </app-layout>
</template>

<script setup>
import AppLayout from "@/layouts/AppLayout.vue";
import { onMounted, onUnmounted, ref, watch } from "vue";
import { useDataStore } from "@/stores/data";
import { useAuthStore } from "@/stores/auth";
import JwtService from "@/services/jwt/jwt.service";
import { demoMode } from "@/services/demo";
import { router } from "@/router";
import { useRoute } from "vue-router";

const dataStore = useDataStore();
const route = useRoute();
const isLoaded = ref(false);
const authStore = useAuthStore();
const catalogPending = ref(false);
const catalogFailed = ref(false);
const expire = () => authStore.discardDemo();
const syncSession = (event) => {
  if (event.key === "token" || event.key === null) {
    authStore.discardDemo(false);
    if (JwtService.getToken()) checkLoggedIn();
  }
};

const loadCatalog = async () => {
  catalogPending.value = true;
  catalogFailed.value = false;
  try {
    for (const delay of [0, 1500, 3500]) {
      if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
      await dataStore.loadData();
      if (dataStore.isDataLoaded) {
        if (JwtService.getToken() && !authStore.isAuthenticated) await checkLoggedIn();
        if (!JwtService.getToken() || authStore.isAuthenticated) return;
      }
    }
    catalogFailed.value = true;
  } finally {
    catalogPending.value = false;
  }
};

const checkLoggedIn = async () => {
  const token = JwtService.getToken();
  if (!token) {
    isLoaded.value = true;
    return;
  }

  try {
    await authStore.whoami();
    const { redirect } = route.query;
    if (!demoMode) {
      await router.push(redirect ? redirect : { name: "home" });
    } else if (
      authStore.isAuthenticated &&
      typeof redirect === "string" &&
      /^\/(cart|user\/(orders|profile))$/.test(redirect)
    ) {
      await router.replace(redirect);
    }
  } catch (e) {
    JwtService.destroyToken();
    console.error(e);
  } finally {
    isLoaded.value = true;
  }
};

onMounted(() => {
  if (demoMode) {
    window.addEventListener("pizza-demo-expired", expire);
    window.addEventListener("storage", syncSession);
    loadCatalog();
  } else {
    checkLoggedIn();
    dataStore.loadData();
  }
});

onUnmounted(() => {
  window.removeEventListener("pizza-demo-expired", expire);
  window.removeEventListener("storage", syncSession);
});

watch(() => authStore.isAuthenticated, (active) => {
  if (demoMode && !active && route.path.startsWith("/user/")) {
    router.replace({ name: "login", query: { redirect: route.fullPath } });
  }
});
</script>

<style lang="scss">
@import "@/assets/scss/app.scss";
</style>
