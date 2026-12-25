require("dotenv").config();

/** @type {import('drizzle-kit').Config} */
module.exports = {
  dialect: "mssql",
  schema: "./db/schema.js",
  out: "./drizzle",
  dbCredentials: {
    server: process.env.DB_SERVER,
    database: process.env.DB_DATABASE,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    port: parseInt(process.env.DB_PORT || "1433", 10),
    options: {
      encrypt: process.env.DB_ENCRYPT === "true",
      trustServerCertificate:
        process.env.DB_TRUST_SERVER_CERTIFICATE === "true",
    },
  },
};
