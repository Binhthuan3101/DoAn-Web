const mssql = require('mssql');
const { drizzle } = require('drizzle-orm/node-mssql');
const schema = require('../db/schema');
require('dotenv').config();

const config = {
  server: process.env.DB_SERVER,
  database: process.env.DB_DATABASE,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  port: parseInt(process.env.DB_PORT || '1433', 10),
  options: {
    encrypt: process.env.DB_ENCRYPT === 'true',
    trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE === 'true',
  },
  pool: {
    max: 10,
    min: 0,
    idleTimeoutMillis: 30000,
  },
};

let pool = null;
let db = null;

async function getPool() {
  if (pool && pool.connected) return pool;
  if (pool && !pool.connected) {
    try {
      await pool.close();
    } catch {
      // ignore close errors on dead pool
    }
    pool = null;
    db = null;
  }
  try {
    pool = await mssql.connect(config);
    pool.on('error', (err) => {
      console.error('❌ Lỗi pool SQL Server:', err.message);
      pool = null;
      db = null;
    });
    console.log('✅ Đã kết nối SQL Server (Drizzle ORM) thành công');
    return pool;
  } catch (err) {
    pool = null;
    db = null;
    console.error('❌ Lỗi kết nối database:', err.message);
    throw err;
  }
}

async function getDb() {
  const activePool = await getPool();
  if (!db) {
    db = drizzle({ client: activePool });
  }
  return db;
}

module.exports = { sql: mssql, getPool, getDb, schema };
