// Arithmetic of the square picture crop: the picture always covers the frame, moved and zoomed inside its limits.
// Offsets are how far the picture's centre is from the frame's, in frame widths, so they fit any frame size.
export interface PictureSize {
  width: number;
  height: number;
}
export interface Crop {
  zoom: number;
  x: number;
  y: number;
}

export const START_CROP: Crop = { zoom: 1, x: 0, y: 0 };
export const MAX_ZOOM = 3;

/** The picture's width and height in frame widths. */
export function shownSize({ width, height }: PictureSize, zoom: number): PictureSize {
  const shorter = Math.min(width, height);
  return { width: (width / shorter) * zoom, height: (height / shorter) * zoom };
}

/** "+ 0" turns -0 into 0. */
const limit = (value: number, most: number) => Math.min(Math.max(value, -most), most) + 0;

/** Moves the picture back as far as needed, so no empty edge shows. */
export function clampCrop(size: PictureSize, crop: Crop): Crop {
  const zoom = Math.min(Math.max(crop.zoom, 1), MAX_ZOOM);
  const shown = shownSize(size, zoom);
  return {
    zoom,
    x: limit(crop.x, (shown.width - 1) / 2),
    y: limit(crop.y, (shown.height - 1) / 2),
  };
}

/** The part of the original inside the frame, in its own pixels. */
export function sourceSquare(size: PictureSize, crop: Crop) {
  const side = Math.min(size.width, size.height) / crop.zoom;
  return {
    side,
    left: (size.width - side) / 2 - crop.x * side,
    top: (size.height - side) / 2 - crop.y * side,
  };
}
