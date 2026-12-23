// Import libs
import express from 'express';
import session from 'express-session';
import { Store as SessionStoreType } from 'express-session';
import MemoryStore from 'memorystore';

// Import helpers
import genMongoSessionStore from './genMongoSessionStore';

// Check if this is a dev environment
const thisIsDevEnvironment = (process.env.NODE_ENV === 'development');

/**
 * Generate a new express app
 * @author Gabe Abrams
 * @param opts.express object containing all configuration for the app
 * @param [opts.express.port=env.PORT || 8080] port to listen to
 * @param [opts.express.sessionSecret=env.SESSION_SECRET || randomly generated]
 *   session secret to use when encrypting sessions
 * @param [opts.express.cookieName=env.COOKIE_NAME || randomly generated] cookie
 *   name to use when identifying this app's session. Must not contain tabs or
 *   spaces
 * @param [opts.express.sessionMins=env.SESSION_MINS || 360] number of minutes
 *   the session should last for
 * @param [opts.express.sessionStore=MongoDB store if the environment has
 *   MongoDB connection info, otherwise memory store] express-session store.
 *   Set env.CACCL_SESSION_STORE to 'memory' to force the memory store
 * @param [opts.express.sessionDbName=env.DB_NAME || db in env url ||
 *   caccl-sessions] name of the MongoDB database to store sessions in when
 *   using the default MongoDB store
 * @param [opts.express.preprocessor] function to call after express app
 *   created but before any CACCL routes are added
 * @param [opts.express.maxRequestBodySize] maximum request body size for incoming requests.
 *   For example, '10mb'. Defaults to the express default.
 * @returns initialized express app
 */
const genExpressApp = (
  opts: {
    express?: {
      app?: express.Application,
      port?: number,
      sessionSecret?: string,
      cookieName?: string,
      sessionMins?: number,
      sessionStore?: SessionStoreType,
      sessionDbName?: string,
      preprocessor?: (app: express.Application) => void,
      maxRequestBodySize?: string,
    },
  },
): express.Application => {
  // Get opts
  const port = Number.parseInt(String(
    opts.express?.port
    || process.env.PORT
    || 8080
  ));
  const sessionSecret = String(
    opts.express?.sessionSecret
    || process.env.SESSION_SECRET
    || `session-${Date.now()}-${Math.random()}-${Math.random()}`
  );
  const cookieName = String(
    opts.express?.cookieName
    || process.env.COOKIE_NAME
    || `CACCL_Canvas_App_${Date.now()}${Math.round(Math.random() * 1000000)}${Math.round(Math.random() * 1000000)}`
  );
  const sessionMins = Number.parseFloat(String(
    opts.express?.sessionMins
    || process.env.SESSION_MINS
    || 360 // 6 hours
  ));
  let sessionStore = opts.express?.sessionStore;
  if (!sessionStore && process.env.CACCL_SESSION_STORE !== 'memory') {
    // Keep sessions in MongoDB when possible so they survive restarts
    sessionStore = genMongoSessionStore({
      sessionMins,
      dbName: opts.express?.sessionDbName,
    });
  }
  const usingMemoryStore = !sessionStore;
  if (!sessionStore) {
    sessionStore = new (MemoryStore(session))({
      checkPeriod: (sessionMins * 60000),
    });
  }

  // Warn about settings that log users out whenever the server restarts
  if (!thisIsDevEnvironment) {
    if (!opts.express?.sessionSecret && !process.env.SESSION_SECRET) {
      console.log('CACCL WARNING: SESSION_SECRET is not set, so a random secret is used and all users are logged out whenever the server restarts or is redeployed.');
    }
    if (!opts.express?.cookieName && !process.env.COOKIE_NAME) {
      console.log('CACCL WARNING: COOKIE_NAME is not set, so a random cookie name is used and all users are logged out whenever the server restarts or is redeployed.');
    }
    if (usingMemoryStore) {
      console.log('CACCL WARNING: sessions are stored in memory, so all users are logged out whenever the server restarts or is redeployed. To keep sessions, include MongoDB connection info in the environment (MONGO_URL, or MONGO_USER, MONGO_PASS, and MONGO_HOST) or pass a custom express.sessionStore.');
    }
  }

  // Initialize express
  const app = express();

  // Add body parsing
  app.use(express.json({ limit: opts.express?.maxRequestBodySize }));
  app.use(express.urlencoded({ extended: true, limit: opts.express?.maxRequestBodySize }));

  // Create cookie settings
  const cookie: { [k: string]: any } = {
    maxAge: (sessionMins * 60000),
  };

  // Add dev settings for cookie
  if (thisIsDevEnvironment) {
    cookie.sameSite = 'none';
    cookie.secure = true;
  }

  // Add express session
  app.use(session({
    cookie,
    store: sessionStore,
    resave: true,
    name: cookieName,
    saveUninitialized: false,
    secret: sessionSecret,
    rolling: true,
  }));

  // Serve the app
  if (thisIsDevEnvironment) {
    // Start a development server that uses HTTPS
    const serve = require('caccl-dev-server').default;
    serve({
      app,
      port,
    });
  } else {
    // Start a prod server
    app
      .listen(
        port,
        () => {
          console.log(`Listening on port: ${port}`)
        },
      )
      .on(
        'error',
        (err) => {
          console.log(`Could not listen on port: ${port}`);
          console.log(err);
          process.exit(1);
        },
      );
  }
  
  // Return the app
  return app;
};

export default genExpressApp;
