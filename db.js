const path = require('path');
const oracledb = require('oracledb');
require('dotenv').config();

let poolInitialized = false;

function initOracleClientIfConfigured() {
  const libDir = process.env.DB_ORACLE_CLIENT_PATH;
  if (!libDir) {
    return;
  }

  try {
    oracledb.initOracleClient({ libDir: path.resolve(libDir) });
    console.log('Oracle thick client initialized.');
  } catch (err) {
    // Keep app usable in thin mode when thick client path is invalid.
    console.warn('Oracle thick client initialization failed, continuing in thin mode.');
    console.warn(err.message);
  }
}

async function initPool() {
  if (poolInitialized) {
    return;
  }

  initOracleClientIfConfigured();

  await oracledb.createPool({
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    connectString: process.env.DB_CONNECTION_STRING,
    poolMin: Number(process.env.DB_POOL_MIN || 1),
    poolMax: Number(process.env.DB_POOL_MAX || 4),
    poolIncrement: Number(process.env.DB_POOL_INCREMENT || 1),
    poolTimeout: Number(process.env.DB_POOL_TIMEOUT || 60),
    stmtCacheSize: 30
  });

  poolInitialized = true;
}

async function ensurePool() {
  if (!poolInitialized) {
    await initPool();
  }
}

async function execute(sql, binds = {}, options = {}) {
  await ensurePool();

  let connection;
  try {
    connection = await oracledb.getConnection();
    return await connection.execute(sql, binds, {
      outFormat: oracledb.OUT_FORMAT_OBJECT,
      ...options
    });
  } finally {
    if (connection) {
      await connection.close();
    }
  }
}

async function closePool() {
  if (!poolInitialized) {
    return;
  }

  await oracledb.getPool().close(5);
  poolInitialized = false;
}

module.exports = {
  execute,
  initPool,
  closePool
};
