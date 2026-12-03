import {BootMixin} from '@loopback/boot';
import {ApplicationConfig} from '@loopback/core';
import {RestExplorerBindings, RestExplorerComponent} from '@loopback/rest-explorer';
import {RepositoryMixin} from '@loopback/repository';
import {RestApplication} from '@loopback/rest';
import {ServiceMixin} from '@loopback/service-proxy';
import path from 'path';
import {MySequence} from './sequence';
import {
  JWTAuthenticationComponent,
  UserServiceBindings,
  TokenServiceBindings,
  RefreshTokenServiceBindings,
} from '@loopback/authentication-jwt';
import {DatabaseDataSource} from './datasources';
import {CustomUserService} from './services';
import {UserRepository} from './repositories';
import {UserCredentialsRepository} from './repositories';
import {AuthenticationComponent} from '@loopback/authentication';
import {hosted, hostingConfig} from './hosting';

export {ApplicationConfig};

export class Application extends BootMixin(ServiceMixin(RepositoryMixin(RestApplication))) {
  constructor(options: ApplicationConfig = {}) {
    const hosting = hosted ? hostingConfig() : undefined;
    super(hosting ? {
      ...options,
      rest: {
        ...options.rest,
        cors: {
          origin: hosting.origin,
          credentials: false,
          allowedHeaders: ['Authorization', 'Content-Type'],
          methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        },
      },
    } : options);

    // Set up the custom sequence
    this.sequence(MySequence);

    // Set up default home page
    this.static('/public', path.join(__dirname, '../public'));

    // Customize @loopback/rest-explorer configuration here
    this.configure(RestExplorerBindings.COMPONENT).to({
      path: '/explorer',
    });
    this.component(RestExplorerComponent);

    this.projectRoot = __dirname;
    // Customize @loopback/boot Booter Conventions here
    this.bootOptions = {
      controllers: {
        // Customize ControllerBooter Conventions here
        dirs: ['controllers'],
        extensions: ['.controller.js'],
        nested: true,
      },
    };

    this.component(AuthenticationComponent);
    this.component(JWTAuthenticationComponent);
    if (hosting) {
      this.bind(TokenServiceBindings.TOKEN_SECRET).to(hosting.jwt);
      this.bind(TokenServiceBindings.TOKEN_EXPIRES_IN).to('1800');
      this.bind(RefreshTokenServiceBindings.REFRESH_SECRET).to(hosting.refresh);
    }
    this.dataSource(DatabaseDataSource, UserServiceBindings.DATASOURCE_NAME);
    this.dataSource(DatabaseDataSource, RefreshTokenServiceBindings.DATASOURCE_NAME);
    this.bind(UserServiceBindings.USER_SERVICE).toClass(CustomUserService);
    this.bind(UserServiceBindings.USER_REPOSITORY).toClass(UserRepository);
    this.bind(UserServiceBindings.USER_CREDENTIALS_REPOSITORY).toClass(UserCredentialsRepository);
  }
}
