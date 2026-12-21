/** Legacy's thumbnail size (ImageHelper.GenerateThumbnailImage: 130 x 170), saved as JPEG as legacy did. */
export const THUMB_WIDTH = 130;
export const THUMB_HEIGHT = 170;

/** Picture files a browser can read; the result is always a JPEG thumbnail. */
export const IMAGE_ACCEPT = 'image/jpeg,image/png,image/gif,image/bmp,image/webp';

/** Largest file read (the thumbnail sent is a few KB). */
const FILE_MAX_BYTES = 10 * 1024 * 1024;

export interface SetupThumbnail {
  /** Base64 JPEG for the API (no data: prefix). */
  base64: string;
  /** Data URL to preview. */
  dataUrl: string;
}

/**
 * Shrinks a chosen picture to legacy's 130 x 170 thumbnail. Legacy stretched the picture to that size; here it is
 * scaled to cover the frame and centred, so it keeps its proportions. Rejects with the message to show.
 */
export function makeThumbnail(file: File): Promise<SetupThumbnail> {
  if (!file.type.startsWith('image/')) {
    return Promise.reject('Choose a picture file (JPEG, PNG, GIF or BMP).');
  }
  if (file.size > FILE_MAX_BYTES) {
    return Promise.reject('The picture is larger than 10 MB. Choose a smaller one.');
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      canvas.width = THUMB_WIDTH;
      canvas.height = THUMB_HEIGHT;
      const ctx = canvas.getContext('2d');
      if (!ctx || !img.naturalWidth || !img.naturalHeight) {
        reject("The picture couldn't be read. Choose another one.");
        return;
      }
      const scale = Math.max(THUMB_WIDTH / img.naturalWidth, THUMB_HEIGHT / img.naturalHeight);
      const w = img.naturalWidth * scale;
      const h = img.naturalHeight * scale;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, THUMB_WIDTH, THUMB_HEIGHT);
      ctx.drawImage(img, (THUMB_WIDTH - w) / 2, (THUMB_HEIGHT - h) / 2, w, h);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
      resolve({ dataUrl, base64: dataUrl.substring(dataUrl.indexOf(',') + 1) });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject("The picture couldn't be read. Choose another one.");
    };
    img.src = url;
  });
}
