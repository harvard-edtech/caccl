import { Store as SessionStoreType } from 'express-session';
/**
 * Get MongoDB connection info from the environment, using the same environment
 *   variables that dce-mango reads (DB_* takes precedence over MONGO_*)
 * @author Yuen Ler Chow
 * @returns connection url and the database named in it (if any), or
 *   undefined if the environment has no MongoDB connection info
 */
export declare const getMongoInfoFromEnv: () => ({
    url: string;
    dbNameFromURL?: string;
} | undefined);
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
declare const genMongoSessionStore: (opts: {
    sessionMins: number;
    dbName?: string;
}) => SessionStoreType | undefined;
export default genMongoSessionStore;
