export interface CompressionResult {
  file: File;
  originalBytes: number;
  compressedBytes: number;
  width: number;
  height: number;
  didCompress: boolean;
}

export interface CompressionOptions {
  maxWidth?: number;
  maxHeight?: number;
  quality?: number;
  skipBelowBytes?: number;
}

/**
 * Compresses camera / gallery photos client-side before Firebase Storage upload.
 * Keeps receipts and fabric weave crisp while shrinking 4–12 MB mobile photos
 * down to ~150–350 KB JPEGs for fast Karachi mobile data uploads.
 */
export async function compressImageForUpload(
  inputFile: File,
  options: CompressionOptions = {},
): Promise<CompressionResult> {
  const maxWidth = options.maxWidth ?? 1280;
  const maxHeight = options.maxHeight ?? 1280;
  const quality = options.quality ?? 0.78;
  const skipBelowBytes = options.skipBelowBytes ?? 140 * 1024;

  const originalBytes = inputFile.size;

  // Non-image files or already tiny images bypass canvas compression
  if (!inputFile.type.startsWith('image/') || inputFile.type === 'image/svg+xml' || originalBytes <= skipBelowBytes) {
    return {
      file: inputFile,
      originalBytes,
      compressedBytes: originalBytes,
      width: 0,
      height: 0,
      didCompress: false,
    };
  }

  let bitmap: ImageBitmap | null = null;
  let imgEl: HTMLImageElement | null = null;
  let srcWidth = 0;
  let srcHeight = 0;

  try {
    if (typeof createImageBitmap === 'function') {
      bitmap = await createImageBitmap(inputFile, { imageOrientation: 'from-image' });
      srcWidth = bitmap.width;
      srcHeight = bitmap.height;
    } else {
      throw new Error('createImageBitmap unavailable');
    }
  } catch {
    imgEl = await loadImageElement(inputFile);
    srcWidth = imgEl.naturalWidth;
    srcHeight = imgEl.naturalHeight;
  }

  const ratio = Math.min(1, maxWidth / Math.max(1, srcWidth), maxHeight / Math.max(1, srcHeight));
  const targetWidth = Math.max(1, Math.round(srcWidth * ratio));
  const targetHeight = Math.max(1, Math.round(srcHeight * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    if (bitmap) bitmap.close();
    return {
      file: inputFile,
      originalBytes,
      compressedBytes: originalBytes,
      width: srcWidth,
      height: srcHeight,
      didCompress: false,
    };
  }

  // Paint clean white backing in case source PNG had transparency
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetWidth, targetHeight);

  if (bitmap) {
    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    bitmap.close();
  } else if (imgEl) {
    ctx.drawImage(imgEl, 0, 0, targetWidth, targetHeight);
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/jpeg', quality),
  );

  if (!blob || blob.size >= originalBytes) {
    return {
      file: inputFile,
      originalBytes,
      compressedBytes: originalBytes,
      width: targetWidth,
      height: targetHeight,
      didCompress: false,
    };
  }

  const baseName = inputFile.name.replace(/\.[^.]+$/, '') || 'photo';
  const compressedFile = new File([blob], `${baseName}.jpg`, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  });

  return {
    file: compressedFile,
    originalBytes,
    compressedBytes: compressedFile.size,
    width: targetWidth,
    height: targetHeight,
    didCompress: true,
  };
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Unable to read image file. Please try another photo.'));
    };
    img.src = url;
  });
}

export function formatBytesCompact(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}
