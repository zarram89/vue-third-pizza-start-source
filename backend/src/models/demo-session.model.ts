import {Entity, model, property} from '@loopback/repository';

@model()
export class DemoSession extends Entity {
  @property({type: 'string', id: true})
  id: string;

  @property({type: 'date', required: true})
  expiresAt: Date;
}
