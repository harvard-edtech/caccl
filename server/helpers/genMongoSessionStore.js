"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getMongoInfoFromEnv = void 0;
// Default name of the database that holds sessions
var DEFAULT_SESSION_DB_NAME = 'caccl-sessions';
/**
 * Get MongoDB connection info from the environment, using the same environment
 *   variables that dce-mango reads (DB_* takes precedence over MONGO_*)
 * @author Yuen Ler Chow
 * @returns connection url and the database named in it (if any), or
 *   undefined if the environment has no MongoDB connection info
 */
var getMongoInfoFromEnv = function () {
    var _a = process.env, DB_URL = _a.DB_URL, MONGO_URL = _a.MONGO_URL, DB_USER = _a.DB_USER, MONGO_USER = _a.MONGO_USER, DB_PASS = _a.DB_PASS, MONGO_PASS = _a.MONGO_PASS, DB_HOST = _a.DB_HOST, MONGO_HOST = _a.MONGO_HOST, DB_OPTIONS = _a.DB_OPTIONS, MONGO_OPTIONS = _a.MONGO_OPTIONS;
    // Use a full url if one was provided
    var url = (DB_URL || MONGO_URL);
    if (url) {
        // Get the database name from the url path, if there is one
        // (e.g. mongodb+srv://user:pass@host/my-db?retryWrites=true => my-db)
        var pathMatch = url.match(/^mongodb(?:\+srv)?:\/\/[^/]*\/([^?]+)/);
        var dbNameFromURL = (pathMatch
            ? decodeURIComponent(pathMatch[1])
            : undefined);
        return {
            url: url,
            dbNameFromURL: dbNameFromURL,
        };
    }
    // Otherwise, build the url from its parts (e.g. DocumentDB on AWS)
    var user = (DB_USER || MONGO_USER);
    var pass = (DB_PASS || MONGO_PASS);
    var host = (DB_HOST || MONGO_HOST);
    var options = (DB_OPTIONS || MONGO_OPTIONS);
    if (!user || !pass || !host) {
        return undefined;
    }
    return {
        url: "mongodb://".concat(encodeURIComponent(user), ":").concat(encodeURIComponent(pass), "@").concat(host, "/").concat(options ? "?".concat(options) : ''),
    };
};
exports.getMongoInfoFromEnv = getMongoInfoFromEnv;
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
var genMongoSessionStore = function (opts) {
    var _a, _b, _c, _d, _e;
    var mongoInfo = (0, exports.getMongoInfoFromEnv)();
    if (!mongoInfo) {
        return undefined;
    }
    // Load connect-mongo only when it's needed, so apps without MongoDB never
    //   load the MongoDB driver
    var MongoStore;
    try {
        // eslint-disable-next-line global-require
        MongoStore = require('connect-mongo');
        MongoStore = ((_a = MongoStore.default) !== null && _a !== void 0 ? _a : MongoStore);
    }
    catch (err) {
        console.log('CACCL: Found MongoDB connection info but could not load connect-mongo, so sessions will be stored in memory. Error:', err);
        return undefined;
    }
    // Choose the database
    var dbName = (opts.dbName
        || process.env.DB_NAME
        || mongoInfo.dbNameFromURL
        || DEFAULT_SESSION_DB_NAME);
    // Create the store
    var store = MongoStore.create({
        mongoUrl: mongoInfo.url,
        dbName: dbName,
        collectionName: 'sessions',
        // Fallback expiry for sessions without a cookie expiry (seconds)
        ttl: Math.round(opts.sessionMins * 60),
        // Let MongoDB remove expired sessions using a TTL index
        autoRemove: 'native',
    });
    // Log connection errors instead of crashing with an unhandled rejection
    //   (requests that need a session will still fail until MongoDB is reachable)
    (_c = (_b = store.clientP) === null || _b === void 0 ? void 0 : _b.catch) === null || _c === void 0 ? void 0 : _c.call(_b, function (err) {
        console.log('CACCL: Could not connect to MongoDB to store sessions. Error:', err);
    });
    (_e = (_d = store.collectionP) === null || _d === void 0 ? void 0 : _d.catch) === null || _e === void 0 ? void 0 : _e.call(_d, function () {
        // Already logged above
    });
    return store;
};
exports.default = genMongoSessionStore;
//# sourceMappingURL=genMongoSessionStore.js.map