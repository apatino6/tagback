// connects to mysql using the settings in .env
require("dotenv").config({ quiet: true });
const mysql = require("mysql2");

const db = mysql.createPool({
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "tagback",
  password: process.env.DB_PASSWORD || "",
  database: process.env.DB_NAME || "tagback",
  // mysql 8 needs this to log in locally without ssl
  allowPublicKeyRetrieval: true,
  connectionLimit: 5,
});

module.exports = db;
