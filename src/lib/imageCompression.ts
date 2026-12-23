const PROFILE_IMAGE_MAX_BYTES = 100 * 1024;
const PROFILE_IMAGE_MAX_DIMENSION = 1200;

interface ImageCompressionOptions {
  targetKb: number;
  maxWidth: number;
  maxHeight: number;
  minScale?: number;
}

function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error("Could not compress this image."));
        }
      },
      "image/jpeg",
      quality
    );
  });
}

export async function compressImageFile(
  file: File,
  { targetKb, maxWidth, maxHeight, minScale = 0.1 }: ImageCompressionOptions
): Promise<File> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file.");
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error("Choose an image smaller than 20 MB.");
  }

  const imageUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = imageUrl;
    await image.decode();

    const targetBytes = targetKb * 1024;
    let scale = Math.min(1, maxWidth / image.naturalWidth, maxHeight / image.naturalHeight);
    const canvas = document.createElement("canvas");

    while (scale >= minScale) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) {
        throw new Error("Image compression is not supported by this browser.");
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      let lowQuality = 0.2;
      let highQuality = 0.92;
      let bestBlob: Blob | null = null;
      for (let attempt = 0; attempt < 8; attempt += 1) {
        const quality = (lowQuality + highQuality) / 2;
        const blob = await canvasToJpeg(canvas, quality);
        if (blob.size <= targetBytes) {
          bestBlob = blob;
          lowQuality = quality;
        } else {
          highQuality = quality;
        }
      }

      if (bestBlob) {
        const baseName = file.name.replace(/\.[^.]+$/, "") || "image";
        return new File([bestBlob], `${baseName}.jpg`, {
          type: "image/jpeg",
          lastModified: Date.now(),
        });
      }
      scale *= 0.82;
    }

    throw new Error(`Could not compress this image below ${targetKb} KB. Try a different image.`);
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export async function compressProfileImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Choose an image file.");
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error("Choose an image smaller than 20 MB.");
  }

  const imageUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = imageUrl;
    await image.decode();

    const initialScale = Math.min(
      1,
      PROFILE_IMAGE_MAX_DIMENSION / image.naturalWidth,
      PROFILE_IMAGE_MAX_DIMENSION / image.naturalHeight
    );
    const canvas = document.createElement("canvas");

    for (let scale = initialScale; scale >= 0.1; scale *= 0.82) {
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext("2d");
      if (!context) {
        throw new Error("Image compression is not supported by this browser.");
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      let lowQuality = 0.2;
      let highQuality = 0.9;
      let bestBlob: Blob | null = null;

      for (let attempt = 0; attempt < 8; attempt += 1) {
        const quality = (lowQuality + highQuality) / 2;
        const blob = await canvasToJpeg(canvas, quality);
        if (blob.size <= PROFILE_IMAGE_MAX_BYTES) {
          bestBlob = blob;
          lowQuality = quality;
        } else {
          highQuality = quality;
        }
      }

      if (bestBlob) {
        return new File([bestBlob], "profile.jpg", {
          type: "image/jpeg",
          lastModified: Date.now(),
        });
      }
    }

    throw new Error("Could not compress this image below 100 KB. Try a different image.");
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}
