import { defineStore } from "pinia";
import resources from "@/services/resources";
import jwtService from "@/services/jwt/jwt.service";
import { useProfileStore } from "@/stores/profile";
import { useCartStore } from "@/stores/cart";
import { demoMode } from "@/services/demo";

let expiration;
let revision = 0;

export const useAuthStore = defineStore("auth", {
  state: () => ({ user: null }),
  getters: {
    isAuthenticated() {
      return !!this.user;
    },
  },
  actions: {
    setUser(user) {
      this.user = user;
    },

    discardDemo(removeToken = true) {
      revision++;
      clearTimeout(expiration);
      if (removeToken) jwtService.destroyToken();
      resources.auth.setAuthHeader("");
      this.user = null;
      useProfileStore().$reset();
      const cart = useCartStore();
      if (cart.address?.id) {
        cart.address = { street: "", building: "", flat: "", comment: "" };
      }
    },

    async login(credentials) {
      const res = await resources.auth.login(credentials);
      if (res.__state === "success") {
        jwtService.saveToken(res.data.token);
        return "success";
      }
      return res.data.message;
    },

    async startDemo() {
      this.discardDemo();
      const pending = revision;
      const res = await resources.auth.startDemo();
      if (res.__state !== "success" || revision !== pending) return false;
      jwtService.saveToken(res.data.token);
      await this.whoami();
      return this.isAuthenticated;
    },

    async logout() {
      if (demoMode) {
        const pending = resources.auth.logout();
        this.discardDemo();
        await pending;
        return;
      }
      await resources.auth.logout();
      jwtService.destroyToken();
      resources.auth.setAuthHeader("");
      this.user = null;
    },

    async whoami() {
      const token = jwtService.getToken();
      resources.auth.setAuthHeader(token);
      const profile = useProfileStore();
      if (demoMode) {
        const pending = revision;
        const [user, addresses, orders] = await Promise.all([
          resources.auth.whoami(), resources.address.getAddresses(), resources.order.getOrders(),
        ]);
        if (revision !== pending || jwtService.getToken() !== token) return;
        if ([user, addresses, orders].some(result => result.__state !== "success")) return;

        let deadline;
        try {
          const payload = token.split(".")[1].replaceAll("-", "+").replaceAll("_", "/");
          deadline = JSON.parse(atob(payload)).exp * 1000;
        } catch {
          this.discardDemo();
          return;
        }
        if (!Number.isFinite(deadline) || deadline <= Date.now()) {
          this.discardDemo();
          return;
        }
        clearTimeout(expiration);
        expiration = setTimeout(() => {
          if (jwtService.getToken() === token) this.discardDemo();
        }, deadline - Date.now());
        this.setUser(user.data);
        profile.setAddresses(addresses.data);
        profile.setOrders(orders.data);
        return;
      }

      const user = await resources.auth.whoami();
      if (user.__state !== "success") return this.logout();
      this.setUser(user.data);
      const addresses = await resources.address.getAddresses();
      if (addresses.__state !== "success") return this.logout();
      profile.setAddresses(addresses.data);
      const orders = await resources.order.getOrders();
      if (orders.__state !== "success") return this.logout();
      profile.setOrders(orders.data);
    },
  },
});
