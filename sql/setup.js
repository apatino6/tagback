// makes the database and tables. run it with: npm run db:setup
require("dotenv").config({ quiet: true });
const mysql = require("mysql2");
const fs = require("fs");
const path = require("path");

const db = mysql.createConnection({
  host: process.env.DB_HOST || "127.0.0.1",
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || "tagback",
  password: process.env.DB_PASSWORD || "",
  allowPublicKeyRetrieval: true,
  multipleStatements: true,
});
const name = process.env.DB_NAME || "tagback";

function fail(err) {
  console.error("setup failed:", err.message);
  db.destroy();
  process.exitCode = 1;
}

db.query("CREATE DATABASE IF NOT EXISTS ??", [name], function (err) {
  if (err) return fail(err);
  db.changeUser({ database: name }, function (err) {
    if (err) return fail(err);
    const schema = fs.readFileSync(path.join(__dirname, "schema.sql"), "utf8");
    db.query(schema, function (err) {
      if (err) return fail(err);
      // older databases don't have the photo column yet, so add it
      db.query("ALTER TABLE items ADD COLUMN photo VARCHAR(100) NULL", function (err) {
        if (err && err.code !== "ER_DUP_FIELDNAME") return fail(err);
        console.log("tables are ready in " + name);
        db.end();
      });
    });
  });
});
