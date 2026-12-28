const uploadLimit = 5 * 1024 * 1024;
const readFailure = '无法读取图片，请将原图保存到本机后重新选择。';

export class ImageUploadError extends Error {}

function encode(canvas: HTMLCanvasElement, type: string) {
  return new Promise<Blob | null>(resolve => canvas.toBlob(resolve, type, 0.88));
}

async function shrink(file: File): Promise<File> {
  const source = URL.createObjectURL(file);
  const image = new Image();
  const canvas = document.createElement('canvas');
  try {
    image.src = source;
    await image.decode();
    const context = canvas.getContext('2d');
    if (!context) throw new ImageUploadError('浏览器无法压缩图片，请选择小于 5 MB 的图片。');
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
    // WebP keeps transparency. Browsers without a WebP encoder return PNG.
    for (let edge = Math.min(longest, 2560); edge >= 1; edge = Math.floor(edge * 0.75)) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * edge / longest));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * edge / longest));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await encode(canvas, type);
      if (!blob) break;
      if (blob.size > 0 && blob.size < uploadLimit) {
        const extension = blob.type === 'image/jpeg' ? 'jpg' : blob.type === 'image/webp' ? 'webp' : 'png';
        return new File([blob], 'upload.' + extension, {type: blob.type});
      }
    }
    throw new ImageUploadError('图片压缩失败，请选择小于 5 MB 的图片。');
  } finally {
    URL.revokeObjectURL(source);
    canvas.width = canvas.height = 0;
  }
}

export async function prepareImage(file: File): Promise<File> {
  if (!file.size) throw new ImageUploadError('图片为空，请重新选择。');
  if (!/\.(jpe?g|png|webp)$/i.test(file.name) && !/^image\/(jpeg|png|webp)$/.test(file.type)) {
    throw new ImageUploadError('请选择 JPEG、PNG 或 WebP 图片。');
  }
  try {
    // Multer rejects files at the exact size limit as well.
    if (file.size >= uploadLimit) return await shrink(file);
    // Detach the multipart body from the file picker and any temporary file.
    const bytes = await file.arrayBuffer();
    return new File([bytes], file.name, {type: file.type});
  } catch (error) {
    if (error instanceof ImageUploadError) throw error;
    if (error instanceof DOMException && error.name === 'EncodingError') {
      throw new ImageUploadError('图片无法解码，请检查原图是否完整或重新导出。');
    }
    throw new ImageUploadError(readFailure);
  }
}
