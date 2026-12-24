#!/usr/bin/env node
/**
 * One-time helper to generate an scrypt password hash for ADMIN_PASSWORD_HASH.
 * Usage:
 *   node scripts/hash-admin-password.mjs "YourStrongPasswordHere"
 * Or via stdin (recommended so it doesn't stay in shell history):
 *   read -s PW && printf '%s' "$PW" | node scripts/hash-admin-password.mjs
 */
import crypto from "node:crypto";

const N = 16384;
const r = 8;
const p = 1;
const KEYLEN = 64;

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, KEYLEN, { N, r, p });
  return `scrypt:${N}:${r}:${p}:${salt.toString("base64url")}:${derived.toString("base64url")}`;
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8").replace(/\r?\n$/, "");
}

const password = process.argv[2] ?? (await readStdin());
if (!password || password.length < 8) {
  console.error("Usage: node scripts/hash-admin-password.mjs <password (min 8 chars)>");
  process.exit(1);
}

console.log(hashPassword(password));
