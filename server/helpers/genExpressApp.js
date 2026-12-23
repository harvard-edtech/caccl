"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
// Import libs
var express_1 = __importDefault(require("express"));
var express_session_1 = __importDefault(require("express-session"));
var memorystore_1 = __importDefault(require("memorystore"));
// Import helpers
var genMongoSessionStore_1 = __importDefault(require("./genMongoSessionStore"));
// Check if this is a dev environment
var thisIsDevEnvironment = (process.env.NODE_ENV === 'development');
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
var genExpressApp = function (opts) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k;
    // Get opts
    var port = Number.parseInt(String(((_a = opts.express) === null || _a === void 0 ? void 0 : _a.port)
        || process.env.PORT
        || 8080));
    var sessionSecret = String(((_b = opts.express) === null || _b === void 0 ? void 0 : _b.sessionSecret)
        || process.env.SESSION_SECRET
        || "session-".concat(Date.now(), "-").concat(Math.random(), "-").concat(Math.random()));
    var cookieName = String(((_c = opts.express) === null || _c === void 0 ? void 0 : _c.cookieName)
        || process.env.COOKIE_NAME
        || "CACCL_Canvas_App_".concat(Date.now()).concat(Math.round(Math.random() * 1000000)).concat(Math.round(Math.random() * 1000000)));
    var sessionMins = Number.parseFloat(String(((_d = opts.express) === null || _d === void 0 ? void 0 : _d.sessionMins)
        || process.env.SESSION_MINS
        || 360 // 6 hours
    ));
    var sessionStore = (_e = opts.express) === null || _e === void 0 ? void 0 : _e.sessionStore;
    if (!sessionStore && process.env.CACCL_SESSION_STORE !== 'memory') {
        // Keep sessions in MongoDB when possible so they survive restarts
        sessionStore = (0, genMongoSessionStore_1.default)({
            sessionMins: sessionMins,
            dbName: (_f = opts.express) === null || _f === void 0 ? void 0 : _f.sessionDbName,
        });
    }
    var usingMemoryStore = !sessionStore;
    if (!sessionStore) {
        sessionStore = new ((0, memorystore_1.default)(express_session_1.default))({
            checkPeriod: (sessionMins * 60000),
        });
    }
    // Warn about settings that log users out whenever the server restarts
    if (!thisIsDevEnvironment) {
        if (!((_g = opts.express) === null || _g === void 0 ? void 0 : _g.sessionSecret) && !process.env.SESSION_SECRET) {
            console.log('CACCL WARNING: SESSION_SECRET is not set, so a random secret is used and all users are logged out whenever the server restarts or is redeployed.');
        }
        if (!((_h = opts.express) === null || _h === void 0 ? void 0 : _h.cookieName) && !process.env.COOKIE_NAME) {
            console.log('CACCL WARNING: COOKIE_NAME is not set, so a random cookie name is used and all users are logged out whenever the server restarts or is redeployed.');
        }
        if (usingMemoryStore) {
            console.log('CACCL WARNING: sessions are stored in memory, so all users are logged out whenever the server restarts or is redeployed. To keep sessions, include MongoDB connection info in the environment (MONGO_URL, or MONGO_USER, MONGO_PASS, and MONGO_HOST) or pass a custom express.sessionStore.');
        }
    }
    // Initialize express
    var app = (0, express_1.default)();
    // Add body parsing
    app.use(express_1.default.json({ limit: (_j = opts.express) === null || _j === void 0 ? void 0 : _j.maxRequestBodySize }));
    app.use(express_1.default.urlencoded({ extended: true, limit: (_k = opts.express) === null || _k === void 0 ? void 0 : _k.maxRequestBodySize }));
    // Create cookie settings
    var cookie = {
        maxAge: (sessionMins * 60000),
    };
    // Add dev settings for cookie
    if (thisIsDevEnvironment) {
        cookie.sameSite = 'none';
        cookie.secure = true;
    }
    // Add express session
    app.use((0, express_session_1.default)({
        cookie: cookie,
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
        var serve = require('caccl-dev-server').default;
        serve({
            app: app,
            port: port,
        });
    }
    else {
        // Start a prod server
        app
            .listen(port, function () {
            console.log("Listening on port: ".concat(port));
        })
            .on('error', function (err) {
            console.log("Could not listen on port: ".concat(port));
            console.log(err);
            process.exit(1);
        });
    }
    // Return the app
    return app;
};
exports.default = genExpressApp;
//# sourceMappingURL=genExpressApp.js.map