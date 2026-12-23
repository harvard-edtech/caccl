/**
 * Tests for CACCL's default session store. Run with `npm test` after
 *   `npm run build` (tests use the compiled server code).
 *
 * Starts a throwaway MongoDB (with auth) and checks that sessions survive a
 *   full server restart when MongoDB connection info is in the environment,
 *   and that CACCL falls back to (and warns about) the memory store otherwise.
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { spawn } = require('child_process');
const { MongoMemoryServer } = require('mongodb-memory-server-core');
const { MongoClient } = require('mongodb');

const { getMongoInfoFromEnv } = require('../server/helpers/genMongoSessionStore');

// Root password with characters that must be url-encoded
const ROOT_USER = 'root';
const ROOT_PASS = 'p@ss:w/rd?#%&!';

const SERVER_PATH = path.join(__dirname, 'fixtures', 'sessionServer.js');

let mongo;
let mongoHost;
let adminURI;
let nextPort = 18900 + Math.floor(Math.random() * 500);

/*------------------------------------------------------------------------*/
/*                                 Helpers                                */
/*------------------------------------------------------------------------*/

/**
 * Environment with no database or session settings (so the developer's own
 *   environment doesn't leak into tests)
 */
const cleanEnv = () => {
  const env = { ...process.env };
  [
    'DB_URL', 'MONGO_URL', 'DB_USER', 'MONGO_USER', 'DB_PASS', 'MONGO_PASS',
    'DB_HOST', 'MONGO_HOST', 'DB_OPTIONS', 'MONGO_OPTIONS', 'DB_NAME',
    'SESSION_SECRET', 'COOKIE_NAME', 'CACCL_SESSION_STORE', 'NODE_ENV',
  ].forEach((key) => {
    delete env[key];
  });
  return env;
};

/**
 * Environment like an AWS deploy: separate MongoDB user/pass/host/options
 */
const awsStyleEnv = () => {
  return {
    ...cleanEnv(),
    MONGO_USER: ROOT_USER,
    MONGO_PASS: ROOT_PASS,
    MONGO_HOST: mongoHost,
    MONGO_OPTIONS: 'authSource=admin&retryWrites=False',
    SESSION_SECRET: 'test-session-secret',
    COOKIE_NAME: 'CACCLTestSession',
  };
};

/**
 * Start the test server in a new process
 * @param env environment for the server
 * @returns server handle with request function, logs, and stop function
 */
const startServer = (env) => {
  const port = nextPort;
  nextPort += 1;
  const child = spawn(
    process.execPath,
    [SERVER_PATH],
    { env: { ...env, PORT: String(port) } },
  );
  let logs = '';
  child.stdout.on('data', (data) => { logs += data; });
  child.stderr.on('data', (data) => { logs += data; });

  // Wait until the server answers
  const ready = (async () => {
    for (let i = 0; i < 100; i += 1) {
      try {
        await fetch(`http://localhost:${port}/get`);
        return;
      } catch (err) {
        await new Promise((r) => { setTimeout(r, 100); });
      }
    }
    throw new Error(`Test server did not start. Logs:\n${logs}`);
  })();

  return {
    ready,
    getLogs: () => { return logs; },
    request: async (urlPath, cookie) => {
      const res = await fetch(
        `http://localhost:${port}${urlPath}`,
        { headers: (cookie ? { cookie } : {}) },
      );
      const setCookie = res.headers.get('set-cookie');
      return {
        status: res.status,
        text: await res.text(),
        cookie: (setCookie ? setCookie.split(';')[0] : cookie),
      };
    },
    stop: async () => {
      child.kill();
      await new Promise((r) => { child.once('exit', r); });
    },
  };
};

/**
 * Set a session value, restart the server as a new process, and read it back
 * @param env environment for both server processes
 * @returns value and session id before and after the restart, and logs
 */
const setRestartGet = async (env) => {
  const value = `value-${Math.random()}`;

  const first = startServer(env);
  await first.ready;
  const set = await first.request(`/set?v=${encodeURIComponent(value)}`);
  assert.strictEqual(set.text, 'ok');
  const before = JSON.parse((await first.request('/get', set.cookie)).text);
  await first.stop();

  const second = startServer(env);
  await second.ready;
  const after = JSON.parse((await second.request('/get', set.cookie)).text);

  return {
    value,
    before,
    after,
    cookie: set.cookie,
    server: second,
    logs: first.getLogs() + second.getLogs(),
  };
};

/*------------------------------------------------------------------------*/
/*                                  Setup                                 */
/*------------------------------------------------------------------------*/

before(async () => {
  mongo = await MongoMemoryServer.create({
    binary: { version: '7.0.14' },
    auth: {
      enable: true,
      customRootName: ROOT_USER,
      customRootPwd: ROOT_PASS,
    },
  });
  mongoHost = mongo.getUri().replace(/^mongodb:\/\//, '').replace(/\/.*$/, '');
  adminURI = `mongodb://${ROOT_USER}:${encodeURIComponent(ROOT_PASS)}@${mongoHost}/?authSource=admin`;
});

after(async () => {
  await mongo?.stop();
});

/*------------------------------------------------------------------------*/
/*                                  Tests                                 */
/*------------------------------------------------------------------------*/

test('getMongoInfoFromEnv reads dce-mango environment variables', () => {
  const original = { ...process.env };
  try {
    Object.keys(process.env).forEach((key) => { delete process.env[key]; });
    Object.assign(process.env, cleanEnv());

    assert.strictEqual(getMongoInfoFromEnv(), undefined);

    process.env.MONGO_URL = 'mongodb+srv://u:p@cluster.example.net/my-db?retryWrites=true';
    assert.deepStrictEqual(getMongoInfoFromEnv(), {
      url: process.env.MONGO_URL,
      dbNameFromURL: 'my-db',
    });

    process.env.MONGO_URL = 'mongodb+srv://u:p@cluster.example.net/?retryWrites=true';
    assert.strictEqual(getMongoInfoFromEnv().dbNameFromURL, undefined);

    delete process.env.MONGO_URL;
    process.env.MONGO_USER = 'root';
    process.env.MONGO_PASS = ROOT_PASS;
    process.env.MONGO_HOST = 'db.example.com:27017';
    process.env.MONGO_OPTIONS = 'tls=true';
    assert.deepStrictEqual(getMongoInfoFromEnv(), {
      url: 'mongodb://root:p%40ss%3Aw%2Frd%3F%23%25%26!@db.example.com:27017/?tls=true',
    });

    // Missing host means no usable connection info
    delete process.env.MONGO_HOST;
    assert.strictEqual(getMongoInfoFromEnv(), undefined);
  } finally {
    Object.keys(process.env).forEach((key) => { delete process.env[key]; });
    Object.assign(process.env, original);
  }
});

test('sessions survive a server restart with AWS-style MongoDB env vars', async () => {
  const result = await setRestartGet(awsStyleEnv());
  try {
    assert.strictEqual(result.before.testValue, result.value);
    assert.strictEqual(result.after.testValue, result.value);
    assert.strictEqual(result.after.sessionID, result.before.sessionID);
    assert.doesNotMatch(result.logs, /CACCL WARNING/);

    // Logging out removes the session
    await result.server.request('/destroy', result.cookie);
    const afterDestroy = JSON.parse((await result.server.request('/get', result.cookie)).text);
    assert.strictEqual(afterDestroy.testValue, null);
  } finally {
    await result.server.stop();
  }

  // Sessions are in caccl-sessions.sessions with a TTL index
  const client = await MongoClient.connect(adminURI);
  try {
    const collection = client.db('caccl-sessions').collection('sessions');
    const indexes = await collection.indexes();
    assert.ok(indexes.some((index) => {
      return (index.key.expires === 1 && index.expireAfterSeconds === 0);
    }));
  } finally {
    await client.close();
  }
});

test('sessions survive a server restart with MONGO_URL, in the database named in the url', async () => {
  const env = {
    ...cleanEnv(),
    MONGO_URL: `mongodb://${ROOT_USER}:${encodeURIComponent(ROOT_PASS)}@${mongoHost}/url-db?authSource=admin`,
    SESSION_SECRET: 'test-session-secret',
    COOKIE_NAME: 'CACCLTestSession',
  };
  const result = await setRestartGet(env);
  await result.server.stop();
  assert.strictEqual(result.after.testValue, result.value);

  const client = await MongoClient.connect(adminURI);
  try {
    const count = await client.db('url-db').collection('sessions').countDocuments();
    assert.ok(count >= 1);
  } finally {
    await client.close();
  }
});

test('CACCL_SESSION_STORE=memory forces the memory store', async () => {
  const result = await setRestartGet({
    ...awsStyleEnv(),
    CACCL_SESSION_STORE: 'memory',
  });
  await result.server.stop();
  assert.strictEqual(result.before.testValue, result.value);
  assert.strictEqual(result.after.testValue, null);
  assert.match(result.logs, /CACCL WARNING: sessions are stored in memory/);
});

test('without MongoDB info, uses the memory store and warns about random secret and cookie name', async () => {
  const server = startServer(cleanEnv());
  await server.ready;
  await server.stop();
  const logs = server.getLogs();
  assert.match(logs, /CACCL WARNING: SESSION_SECRET is not set/);
  assert.match(logs, /CACCL WARNING: COOKIE_NAME is not set/);
  assert.match(logs, /CACCL WARNING: sessions are stored in memory/);
});
