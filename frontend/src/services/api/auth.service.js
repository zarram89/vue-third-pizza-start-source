import axios from "axios";
import { demoMode } from "@/services/demo";
import { ApiService } from "@/services/api/api.service";

export class AuthService extends ApiService {
  constructor(path) {
    super();
    this.path = path;
  }

  setAuthHeader(token) {
    axios.defaults.headers.common["Authorization"] = token
      ? `Bearer ${token}`
      : "";
  }

  login(params) {
    return this.$post(`${this.path}/login`, params);
  }

  startDemo() {
    return this.$post(`${this.path}/demo/session`);
  }

  logout() {
    if (demoMode) return this.$delete(`${this.path}/demo/session`);
    return this.$delete(`${this.path}/logout`);
  }

  whoami() {
    if (demoMode) return this.$get(`${this.path}/demo/session`);
    return this.$get(`${this.path}/whoAmI`);
  }
}
