import type { Map as MapLibreMap } from "maplibre-gl";
import { noIndexColor, noIndexHatchColor } from "./color-scale";

/** The pattern regions with no index are filled with. */
export const noIndexHatch = "no-index-hatch";

const size = 16;

/** Diagonal lines over the no-index grey, drawn once, at twice the pixel density for sharp screens. */
function hatchImage(): ImageData {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d")!;
  context.fillStyle = noIndexColor;
  context.fillRect(0, 0, size, size);
  context.strokeStyle = noIndexHatchColor;
  context.lineWidth = 2;
  context.beginPath();
  // Three segments so the lines meet across tiles.
  for (const offset of [-size, 0, size]) {
    context.moveTo(offset, size);
    context.lineTo(offset + size, 0);
  }
  context.stroke();
  return context.getImageData(0, 0, size, size);
}

/** Registers the hatch on a map, now and whenever its style asks for it again. */
export function addNoIndexHatch(map: MapLibreMap): void {
  const add = () => {
    if (!map.hasImage(noIndexHatch)) {
      map.addImage(noIndexHatch, hatchImage(), { pixelRatio: 2 });
    }
  };
  add();
  map.on("styleimagemissing", (event: { id: string }) => {
    if (event.id === noIndexHatch) {
      add();
    }
  });
}
