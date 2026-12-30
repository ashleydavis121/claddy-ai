// Private links with no server: the whole project is packed inside the link itself. With a password it is also encrypted.
import { deflateSync, inflateSync } from '../vendor/fflate.js';
import { Buffer } from '../vendor/buffer.js';
const url64 = (u) => Buffer.from(u).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), un64 = (s) => new Uint8Array(Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64'));
const keyFrom = async (pw, salt) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 310000 }, await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
export async function pack(data, password) {
  const body = deflateSync(new TextEncoder().encode(JSON.stringify(data)), { level: 9 }); if (!password) return 'o.' + url64(body);
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), enc = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(password, salt), body));
  return 'p.' + url64(Buffer.concat([salt, iv, enc].map((x) => Buffer.from(x))));
}
export const locked = (s) => s.startsWith('p.');
export async function unpack(s, password) {
  let b = un64(s.slice(2)); if (locked(s)) b = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(16, 28) }, await keyFrom(password, b.slice(0, 16)), b.slice(28)));
  return JSON.parse(new TextDecoder().decode(inflateSync(b)));
}
