import { CrudService } from "@/services/api/crud.service";
import { demoMode } from "@/services/demo";

export class OrderResource extends CrudService {
  constructor() {
    super(demoMode ? "/api/demo/orders" : "/api/orders");
  }

  getOrders() {
    return this.get();
  }

  createOrder(order) {
    if (!demoMode) return this.post(order);
    const { address, pizzas, misc } = order;
    return this.post({ address, pizzas, misc });
  }

  removeOrder(id) {
    return this.delete(id);
  }
}
