// Import libs
import { Store as SessionStoreType } from 'express-session';

// Default name of the database that holds sessions
const DEFAULT_SESSION_DB_NAME = 'caccl-sessions';

/**
 * Get MongoDB connection info from the environment, using the same environment
 *   variables that dce-mango reads (DB_* takes precedence over MONGO_*)
 * @author Yuen Ler Chow
 * @returns connection url and the database named in it (if any), or
 *   undefined if the environment has no MongoDB connection info
 */
export const getMongoInfoFromEnv = (): (
  | {
    url: string,
    dbNameFromURL?: string,
  }
  | undefined
) => {
  const {
    DB_URL,
    MONGO_URL,
    DB_USER,
    MONGO_USER,
    DB_PASS,
    MONGO_PASS,
    DB_HOST,
    MONGO_HOST,
    DB_OPTIONS,
    MONGO_OPTIONS,
  } = process.env;

  // Use a full url if one was provided
  const url = (DB_URL || MONGO_URL);
  if (url) {
    // Get the database name from the url path, if there is one
    // (e.g. mongodb+srv://user:pass@host/my-db?retryWrites=true => my-db)
    const pathMatch = url.match(/^mongodb(?:\+srv)?:\/\/[^/]*\/([^?]+)/);
    const dbNameFromURL = (
      pathMatch
        ? decodeURIComponent(pathMatch[1])
        : undefined
    );
    return {
      url,
      dbNameFromURL,
    };
  }

  // Otherwise, build the url from its parts (e.g. DocumentDB on AWS)
  const user = (DB_USER || MONGO_USER);
  const pass = (DB_PASS || MONGO_PASS);
  const host = (DB_HOST || MONGO_HOST);
  const options = (DB_OPTIONS || MONGO_OPTIONS);
  if (!user || !pass || !host) {
    return undefined;
  }
  return {
    url: `mongodb://${encodeURIComponent(user)}:${encodeURIComponent(pass)}@${host}/${options ? `?${options}` : ''}`,
  };
};

/**
 * Create an express-session store that keeps sessions in MongoDB, so sessions
 *   survive restarts and deploys and are shared by all server instances
 * @author Yuen Ler Chow
 * @param opts object containing all arguments
 * @param opts.sessionMins number of minutes sessions last for
 * @param [opts.dbName=env.DB_NAME || db in url || caccl-sessions] name of the
 *   database to store sessions in
 * @returns session store, or undefined if the environment has no MongoDB
 *   connection info or connect-mongo could not be loaded
 */
const genMongoSessionStore = (
  opts: {
    sessionMins: number,
    dbName?: string,
  },
): SessionStoreType | undefined => {
  const mongoInfo = getMongoInfoFromEnv();
  if (!mongoInfo) {
    return undefined;
  }

  // Load connect-mongo only when it's needed, so apps without MongoDB never
  //   load the MongoDB driver
  let MongoStore: any;
  try {
    // eslint-disable-next-line global-require
    MongoStore = require('connect-mongo');
    MongoStore = (MongoStore.default ?? MongoStore);
  } catch (err) {
    console.log('CACCL: Found MongoDB connection info but could not load connect-mongo, so sessions will be stored in memory. Error:', err);
    return undefined;
  }

  // Choose the database
  const dbName = (
    opts.dbName
    || process.env.DB_NAME
    || mongoInfo.dbNameFromURL
    || DEFAULT_SESSION_DB_NAME
  );

  // Create the store
  const store: SessionStoreType = MongoStore.create({
    mongoUrl: mongoInfo.url,
    dbName,
    collectionName: 'sessions',
    // Fallback expiry for sessions without a cookie expiry (seconds)
    ttl: Math.round(opts.sessionMins * 60),
    // Let MongoDB remove expired sessions using a TTL index
    autoRemove: 'native',
  });

  // Log connection errors instead of crashing with an unhandled rejection
  //   (requests that need a session will still fail until MongoDB is reachable)
  (store as any).clientP?.catch?.((err: Error) => {
    console.log('CACCL: Could not connect to MongoDB to store sessions. Error:', err);
  });
  (store as any).collectionP?.catch?.(() => {
    // Already logged above
  });

  return store;
};

export default genMongoSessionStore;
