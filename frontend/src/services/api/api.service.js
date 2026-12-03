import axios, { AxiosError } from "axios";
import { demoMode } from "@/services/demo";
import jwtService from "@/services/jwt/jwt.service";

class ApiError extends Error {
  constructor(message, response) {
    super(message);
    this.response = response;
  }
}

export class ApiService {
  async _request(method, url, payload) {
    const scoped = demoMode && url.startsWith("/api/demo/");
    const token = scoped ? jwtService.getToken() : null;
    try {
      const response = await axios.request({
        method,
        url,
        data: payload,
        ...(scoped ? { headers: { Authorization: token ? "Bearer " + token : "" } } : {}),
        ...(demoMode ? { timeout: 65_000 } : {}),
      });
      if (scoped && token !== jwtService.getToken()) {
        throw new ApiError("Session changed");
      }
      if (
        demoMode && response.status !== 204 &&
        !response.headers["content-type"]?.includes("application/json")
      ) {
        throw new ApiError("Demo API is starting", response);
      }
      return { __state: "success", ...response };
    } catch (error) {
      if (
        scoped && token && token === jwtService.getToken() &&
        error.response?.status === 401
      ) {
        window.dispatchEvent(new Event("pizza-demo-expired"));
      }
      const response = error.response;
      const message = error instanceof AxiosError
        ? response?.data?.error?.message ?? error.message
        : error.message;
      return { __state: "error", data: new ApiError(message, response) };
    }
  }

  $get(url) {
    return this._request("get", url);
  }

  $post(url, payload) {
    return this._request("post", url, payload);
  }

  $put(url, payload) {
    return this._request("put", url, payload);
  }

  $delete(url) {
    return this._request("delete", url);
  }
}
