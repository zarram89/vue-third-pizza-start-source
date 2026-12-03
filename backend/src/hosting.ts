export const hosted = process.env.PIZZA_MODE === 'hosted';

if (process.env.NODE_ENV === 'production' && !hosted) {
  throw new Error('PIZZA_MODE=hosted is required in production');
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(name + ' is required');
  return value;
}

export function hostingConfig() {
  const databaseUrl = required('DATABASE_URL');
  let connection: URL;
  try {
    connection = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL URL');
  }
  if (!['postgresql:', 'postgres:'].includes(connection.protocol) ||
      !connection.hostname || !connection.username || !connection.password ||
      connection.pathname.length < 2) {
    throw new Error('DATABASE_URL must identify a PostgreSQL database and role');
  }

  const corsOrigin = required('CORS_ORIGIN');
  let origin: URL;
  try {
    origin = new URL(corsOrigin);
  } catch {
    throw new Error('CORS_ORIGIN must be a valid HTTPS origin');
  }
  if (origin.protocol !== 'https:' || origin.origin !== process.env.CORS_ORIGIN) {
    throw new Error('CORS_ORIGIN must be a single HTTPS origin');
  }

  const jwt = required('JWT_SECRET');
  const refresh = required('JWT_REFRESH_SECRET');
  if (jwt.length < 32 || refresh.length < 32 || jwt === refresh) {
    throw new Error('Provide separate JWT secrets of at least 32 characters');
  }

  return {
    origin: origin.origin,
    jwt,
    refresh,
    datasource: {
      name: 'database',
      connector: 'postgresql',
      host: connection.hostname,
      port: connection.port ? Number(connection.port) : 5432,
      user: decodeURIComponent(connection.username),
      password: decodeURIComponent(connection.password),
      database: decodeURIComponent(connection.pathname.slice(1)),
      ssl: {rejectUnauthorized: true},
      max: 5,
    },
  };
}
