const crypto = require("crypto");

// turns a password into a hash. each user gets their own random salt
// so two people with the same password still get different hashes
function hashpassword(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 100000, 64, "sha512").toString("hex");
}

function makepassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return { salt: salt, hash: hashpassword(password, salt) };
}

function checkpassword(password, salt, hash) {
  return hashpassword(password, salt) === hash;
}

module.exports = { makepassword, checkpassword };
