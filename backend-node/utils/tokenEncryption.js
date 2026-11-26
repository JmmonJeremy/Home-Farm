const crypto = require("crypto");

const getEncryptionKey = () => {
  const encodedKey = process.env.GOOGLE_TOKEN_ENCRYPTION_KEY;

  if (!encodedKey) {
    throw new Error(
      "GOOGLE_TOKEN_ENCRYPTION_KEY is not configured."
    );
  }

  const key = Buffer.from(encodedKey, "base64");

  if (key.length !== 32) {
    throw new Error(
      "Google token encryption key must be 32 bytes."
    );
  }

  return key;
};

const encryptToken = (token) => {
  const key = getEncryptionKey();

  const iv = crypto.randomBytes(12);

  const cipher = crypto.createCipheriv(
    "aes-256-gcm",
    key,
    iv
  );

  const encrypted = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final()
  ]);

  const authTag = cipher.getAuthTag();

  return {
    encrypted: encrypted.toString("base64"),
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64")
  };
};

const decryptToken = (encrypted, iv, authTag) => {
  const key = getEncryptionKey();

  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    key,
    Buffer.from(iv, "base64")
  );

  decipher.setAuthTag(
    Buffer.from(authTag, "base64")
  );

  const decrypted = Buffer.concat([
    decipher.update(
      Buffer.from(encrypted, "base64")
    ),
    decipher.final()
  ]);

  return decrypted.toString("utf8");
};

module.exports = {
  encryptToken,
  decryptToken
};