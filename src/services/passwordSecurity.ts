
import { pbkdf2Async } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils';
import { getRandomBytesAsync } from 'expo-crypto';

export const HASH_ALGORITHM = 'pbkdf2-sha256-120000';
const ITERATIONS = 120000;
const KEY_LENGTH = 32;

export async function hashPassword(password: string) {
  const salt = bytesToHex(await getRandomBytesAsync(16));
  const hash = await pbkdf2Async(
    sha256,
    password,
    hexToBytes(salt),
    { c: ITERATIONS, dkLen: KEY_LENGTH }
  );
  return {
    passwordHash: bytesToHex(hash),
    passwordSalt: salt,
    hashAlgorithm: HASH_ALGORITHM
  };
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
  passwordSalt: string,
  algorithm: string
): Promise<boolean> {
  if (algorithm !== HASH_ALGORITHM) return false;
  if (!/^[a-f0-9]{64}$/i.test(passwordHash)) return false;
  if (!/^[a-f0-9]{32}$/i.test(passwordSalt)) return false;

  const derived = await pbkdf2Async(
    sha256,
    password,
    hexToBytes(passwordSalt),
    { c: ITERATIONS, dkLen: KEY_LENGTH }
  );
  const stored = hexToBytes(passwordHash);
  let difference = 0;
  for (let i = 0; i < KEY_LENGTH; i++) {
    difference |= derived[i] ^ stored[i];
  }
  return difference === 0;
}
