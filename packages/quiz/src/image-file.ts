/**
 * Turns an image the author uploads into a data URL stored in the quiz
 * itself, so quizzes need no image hosting. Large images are scaled down
 * and re-encoded to keep documents small.
 */

/** Largest file an author may choose. */
export const MAX_IMAGE_UPLOAD_MB = 10;

/** Images up to this size are kept as they are (keeps GIF animation). */
const KEEP_AS_IS_BYTES = 200 * 1024;

/** Larger images are scaled to fit within this many pixels. */
const MAX_DIMENSION = 1280;

/** Longest data URL we embed (about 1 MB of image). */
const MAX_DATA_URL_LENGTH = 1.4 * 1024 * 1024;

const TOO_LARGE = "This image is too large. Try a smaller one, or use a URL.";

export async function imageFileToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file.");
  }
  if (file.size > MAX_IMAGE_UPLOAD_MB * 1024 * 1024) {
    throw new Error(`The image must be ${MAX_IMAGE_UPLOAD_MB} MB or smaller.`);
  }

  let url: string;
  if (file.size <= KEEP_AS_IS_BYTES || file.type === "image/svg+xml") {
    url = await readAsDataUrl(file);
  } else {
    url = await resize(file);
  }
  if (url.length > MAX_DATA_URL_LENGTH) throw new Error(TOO_LARGE);
  return url;
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Couldn't read that image."));
    reader.readAsDataURL(file);
  });
}

async function resize(file: File): Promise<string> {
  const image = await loadImage(file);
  const longest = Math.max(image.naturalWidth, image.naturalHeight);
  const scale = Math.min(1, MAX_DIMENSION / longest);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Couldn't read that image.");
  context.drawImage(image, 0, 0, canvas.width, canvas.height);

  // WebP keeps transparency; browsers that can't encode it give PNG.
  const type = file.type === "image/jpeg" ? "image/jpeg" : "image/webp";
  const url = canvas.toDataURL(type, 0.85);
  return url.length <= MAX_DATA_URL_LENGTH
    ? url
    : canvas.toDataURL("image/jpeg", 0.8);
}

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Couldn't read that image."));
    };
    image.src = objectUrl;
  });
}
