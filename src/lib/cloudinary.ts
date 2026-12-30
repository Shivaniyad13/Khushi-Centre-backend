import { v2 as cloudinary } from "cloudinary";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

export function extractCloudinaryPublicId(url: string): {
  publicId: string;
  resourceType: "image" | "raw" | "video";
} | null {
  if (!url || !url.includes("res.cloudinary.com")) return null;
  try {
    const match = url.match(/\/(image|raw|video)\/upload\/(?:v\d+\/)?(.+)$/);
    if (!match) return null;
    const resourceType = match[1] as "image" | "raw" | "video";
    const pathAfterVersion = match[2];
    // Raw files in Cloudinary include their extension as part of public_id
    const publicId =
      resourceType === "raw"
        ? pathAfterVersion
        : pathAfterVersion.replace(/\.[^/.]+$/, "");
    return { publicId, resourceType };
  } catch {
    return null;
  }
}

export { cloudinary };
