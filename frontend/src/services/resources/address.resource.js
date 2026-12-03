import { CrudService } from "@/services/api/crud.service";
import { demoMode } from "@/services/demo";

export class AddressResource extends CrudService {
  constructor() {
    super(demoMode ? "/api/demo/addresses" : "/api/addresses");
  }

  getAddresses() {
    return this.get();
  }

  addAddress(address) {
    if (!demoMode) return this.post(address);
    const { name, street, building, flat, comment } = address;
    return this.post({ name, street, building, flat, comment });
  }

  updateAddress(address) {
    if (!demoMode) return this.put(address);
    const { id, name, street, building, flat, comment } = address;
    return this.put({ id, name, street, building, flat, comment });
  }

  removeAddress(addressId) {
    return this.delete(addressId);
  }
}
