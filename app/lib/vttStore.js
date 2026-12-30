import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export const VTT_ROOT_DIR = path.resolve(process.cwd(), '.data', 'vtt');
export const VTT_KEY_REGEX = /^[a-f0-9]{16}$/;
export const VTT_FILE_REGEX = /^(thumbnails\.vtt|sprite_\d{3,5}\.jpg)$/;

export function getVttKey(filePath) {
  const normalized = path.resolve(String(filePath || '')).toLowerCase();
  return crypto.createHash('sha256').update(`gs-vtt:${normalized}`).digest('hex').slice(0, 16);
}

export function getVttDir(key) {
  if (!VTT_KEY_REGEX.test(String(key || ''))) return null;
  return path.join(VTT_ROOT_DIR, key);
}

export function getVttMetaByKey(key) {
  const dir = getVttDir(key);
  if (!dir) return null;
  const metaPath = path.join(dir, 'meta.json');
  const vttPath = path.join(dir, 'thumbnails.vtt');
  if (!fs.existsSync(metaPath) || !fs.existsSync(vttPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  } catch {
    return null;
  }
}

export function getVttMetaForPath(filePath) {
  if (!filePath) return null;
  const key = getVttKey(filePath);
  const meta = getVttMetaByKey(key);
  return meta ? { key, meta } : null;
}

export function deleteVttByKey(key) {
  const dir = getVttDir(key);
  if (!dir || !fs.existsSync(dir)) return false;
  fs.rmSync(dir, { recursive: true, force: true });
  return true;
}
