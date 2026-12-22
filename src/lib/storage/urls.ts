/** Delivery URL with an explicit strip-profile transformation (removes EXIF/GPS metadata). */
export function buildAssetDeliveryUrl(
  cloudName: string,
  publicId: string,
  width = 1600,
  height = 900,
): string {
  const safeCloud = encodeURIComponent(cloudName.trim());
  const safePublicId = publicId
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");
  return `https://res.cloudinary.com/${safeCloud}/image/upload/c_fill,w_${width},h_${height},q_auto:good,f_auto,fl_strip_profile/${safePublicId}`;
}
