const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

const configPath = path.resolve(__dirname, '../dist/ormconfig.js');
const databaseKeys = [
  'DB_HOST',
  'DB_PORT',
  'DB_USERNAME',
  'DB_PASSWORD',
  'DB_NAME',
];

function readOptions(t, files = {}, overrides = {}) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'monitor-docker-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  for (const [name, contents] of Object.entries(files)) {
    fs.writeFileSync(path.join(cwd, name), contents);
  }

  const env = { ...process.env, NODE_ENV: 'production' };
  for (const key of databaseKeys) delete env[key];
  Object.assign(env, overrides);

  const script = `
    const config = require(process.argv[1]).connectionParams;
    console.log(JSON.stringify({
      host: config.host, port: config.port, username: config.username,
      password: config.password, database: config.database,
      synchronize: config.synchronize,
    }));
  `;
  return JSON.parse(
    execFileSync(process.execPath, ['-e', script, configPath], {
      cwd,
      env,
      encoding: 'utf8',
    }),
  );
}

test('container database environment overrides both env files', (t) => {
  const options = readOptions(
    t,
    {
      '.env':
        'DB_HOST=file-host\nDB_PORT=3307\nDB_USERNAME=file-user\nDB_PASSWORD=file-password\nDB_NAME=file-db',
      '.env.production':
        'DB_HOST=production-host\nDB_PORT=3308\nDB_PASSWORD=production-password',
    },
    {
      DB_HOST: 'container-db',
      DB_PORT: '4406',
      DB_USERNAME: 'container-user',
      DB_PASSWORD: '',
      DB_NAME: 'container-db',
    },
  );

  assert.deepEqual(options, {
    host: 'container-db',
    port: 4406,
    username: 'container-user',
    password: '',
    database: 'container-db',
    synchronize: false,
  });
});

test('existing file precedence is preserved when environment is absent', (t) => {
  const options = readOptions(t, {
    '.env':
      'DB_HOST=file-host\nDB_PORT=3307\nDB_USERNAME=file-user\nDB_PASSWORD=file-password\nDB_NAME=file-db',
    '.env.production':
      'DB_HOST=production-host\nDB_PORT=3308\nDB_PASSWORD=production-password',
  });

  assert.deepEqual(options, {
    host: 'production-host',
    port: 3308,
    username: 'file-user',
    password: 'production-password',
    database: 'file-db',
    synchronize: false,
  });
});

test('database defaults are valid without any env files', (t) => {
  assert.deepEqual(readOptions(t), {
    host: 'localhost',
    port: 3306,
    username: 'root',
    password: '',
    database: 'test_db',
    synchronize: false,
  });
});
