import {inject} from '@loopback/core';
import {DefaultTransactionalRepository} from '@loopback/repository';
import {DatabaseDataSource} from '../datasources';
import {DemoSession} from '../models/demo-session.model';

export class DemoSessionRepository extends DefaultTransactionalRepository<DemoSession, string> {
  constructor(@inject('datasources.database') datasource: DatabaseDataSource) {
    super(DemoSession, datasource);
  }
}
