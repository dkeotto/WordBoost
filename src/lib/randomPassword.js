const crypto = require("crypto");

function randomTempPassword() {
  return crypto.randomBytes(9).toString("base64url");
}

module.exports = { randomTempPassword };
