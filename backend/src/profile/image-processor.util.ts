import { BadRequestException, PayloadTooLargeException, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

const logger = new Logger('ImageProcessorUtil');

export const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB strict limit
export const AVATAR_DIMENSION = 256; // 256x256 square WebP output

export type DetectedImageFormat = 'jpeg' | 'png' | 'webp';

/**
 * Inspects the raw magic bytes (file signature) of a Buffer to verify
 * that the uploaded file is genuinely a JPEG, PNG, or WebP image.
 * Never trusts client-supplied MIME headers or file extensions.
 */
export function detectImageMagicBytes(buffer: Buffer): DetectedImageFormat | null {
  if (!buffer || buffer.length < 12) {
    return null;
  }

  // 1. JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpeg';
  }

  // 2. PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }

  // 3. WebP: "RIFF" (bytes 0..3) + file size (bytes 4..7) + "WEBP" (bytes 8..11)
  if (
    buffer[0] === 0x52 && // R
    buffer[1] === 0x49 && // I
    buffer[2] === 0x46 && // F
    buffer[3] === 0x46 && // F
    buffer[8] === 0x57 && // W
    buffer[9] === 0x45 && // E
    buffer[10] === 0x42 && // B
    buffer[11] === 0x50 // P
  ) {
    return 'webp';
  }

  return null;
}

/**
 * Dynamically resolves `sharp` from backend/node_modules or workspace node_modules
 */
function loadSharp(): any {
  const candidates = [
    'sharp',
    path.resolve(process.cwd(), 'node_modules', 'sharp'),
    path.resolve(process.cwd(), '..', 'frontend', 'node_modules', 'sharp'),
  ];

  for (const modPath of candidates) {
    try {
      return require(modPath);
    } catch {
      // Try next candidate
    }
  }
  return null;
}

/**
 * Validates magic bytes & size, re-encodes the image to a clean 256x256 WebP
 * (stripping all EXIF/metadata and any embedded payloads), saves with a random
 * filename in `uploads/avatars/`, and deletes any previous local avatar file.
 */
export async function processAndStoreAvatar(
  rawBuffer: Buffer,
  previousAvatarUrl?: string | null,
): Promise<{ filename: string; publicUrl: string; byteLength: number }> {
  if (!rawBuffer || rawBuffer.length === 0) {
    throw new BadRequestException({
      code: 'INVALID_FILE_TYPE',
      message: 'សូមជ្រើសរើសរូបភាព (JPG, PNG, ឬ WebP) / Please provide a valid image file (JPG, PNG, or WebP).',
    });
  }

  if (rawBuffer.length > MAX_AVATAR_BYTES) {
    throw new PayloadTooLargeException({
      code: 'FILE_TOO_LARGE',
      message: 'ទំហំរូបភាពធំពេក! អនុញ្ញាតត្រឹមតែ 2 MB ប៉ុណ្ណោះ / File size exceeds the 2 MB maximum limit.',
    });
  }

  const detectedFormat = detectImageMagicBytes(rawBuffer);
  if (!detectedFormat) {
    throw new BadRequestException({
      code: 'INVALID_FILE_TYPE',
      message:
        'ប្រភេទឯកសារមិនត្រឹមត្រូវ! អនុញ្ញាតតែ JPG, PNG, និង WebP ប៉ុណ្ណោះ / Invalid file signature. Only genuine JPG, PNG, and WebP images are allowed.',
    });
  }

  // Re-encode to 256x256 WebP and strip all EXIF metadata
  let processedBuffer: Buffer;
  const sharpLib = loadSharp();

  if (sharpLib) {
    try {
      processedBuffer = await sharpLib(rawBuffer, {
        failOn: 'error',
        limitInputPixels: 4096 * 4096, // Guard against decompression bombs
      })
        .rotate() // Auto-orient before stripping EXIF
        .resize(AVATAR_DIMENSION, AVATAR_DIMENSION, {
          fit: 'cover',
          position: 'centre',
        })
        .webp({
          quality: 88,
          effort: 4,
        })
        .toBuffer();
    } catch (err: any) {
      logger.warn(`Failed to decode/re-encode uploaded image: ${err.message}`);
      throw new BadRequestException({
        code: 'INVALID_FILE_TYPE',
        message:
          'រូបភាពខូច ឬមិនអាចអានបាន សូមជ្រើសរើសរូបភាពផ្សេង / Corrupted or unreadable image file.',
      });
    }
  } else {
    throw new BadRequestException({
      code: 'IMAGE_PROCESSOR_UNAVAILABLE',
      message: 'Image processing engine is unavailable on the server.',
    });
  }

  // Ensure uploads/avatars directory exists
  const avatarsDir = path.resolve(process.cwd(), 'uploads', 'avatars');
  if (!fs.existsSync(avatarsDir)) {
    fs.mkdirSync(avatarsDir, { recursive: true });
  }

  // Generate a cryptographically random filename (never use user's original filename)
  const randomHex = crypto.randomBytes(16).toString('hex');
  const filename = `avatar_${randomHex}.webp`;
  const targetPath = path.join(avatarsDir, filename);

  await fs.promises.writeFile(targetPath, processedBuffer, { mode: 0o644 });

  // Delete old avatar file if it was stored locally
  await deleteLocalAvatarIfExists(previousAvatarUrl);

  const version = Date.now();
  const publicUrl = `/api/v1/avatar/profile/${filename}?v=${version}`;

  return {
    filename,
    publicUrl,
    byteLength: processedBuffer.length,
  };
}

/**
 * Safely deletes a previously uploaded local avatar file from `uploads/avatars/`
 */
export async function deleteLocalAvatarIfExists(avatarUrl?: string | null): Promise<void> {
  if (!avatarUrl) return;

  try {
    // Strip query string (?v=...) and extract basename safely
    const cleanPath = avatarUrl.split('?')[0];
    if (
      !cleanPath.includes('/avatar/profile/') &&
      !cleanPath.includes('/uploads/avatars/')
    ) {
      return;
    }

    const base = path.basename(cleanPath);
    // Strict whitelist check on filename pattern
    if (!/^avatar_[a-f0-9]{16,64}\.(webp|png|jpg|jpeg)$/i.test(base)) {
      return;
    }

    const avatarsDir = path.resolve(process.cwd(), 'uploads', 'avatars');
    const fullPath = path.join(avatarsDir, base);

    if (fs.existsSync(fullPath)) {
      await fs.promises.unlink(fullPath);
    }
  } catch (err: any) {
    logger.warn(`Could not delete previous avatar file (${avatarUrl}): ${err.message}`);
  }
}
