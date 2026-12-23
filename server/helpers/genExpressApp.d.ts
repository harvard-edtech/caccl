import express from 'express';
import { Store as SessionStoreType } from 'express-session';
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
declare const genExpressApp: (opts: {
    express?: {
        app?: express.Application;
        port?: number;
        sessionSecret?: string;
        cookieName?: string;
        sessionMins?: number;
        sessionStore?: SessionStoreType;
        sessionDbName?: string;
        preprocessor?: (app: express.Application) => void;
        maxRequestBodySize?: string;
    };
}) => express.Application;
export default genExpressApp;
