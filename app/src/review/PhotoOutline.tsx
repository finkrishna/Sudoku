import { useEffect, useRef, useState } from "react";
import type { CornerPoints } from "../augmentedReality/imageProcessing/getCornerPoints";

type Props = {
  bitmap: ImageBitmap;
  corners: CornerPoints;
};

export default function PhotoOutline({ bitmap, corners }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    if (!context) {
      setError("Could not draw the photo.");
      return;
    }
    context.drawImage(bitmap, 0, 0);
    context.strokeStyle = "#0b7a3b";
    context.lineWidth = Math.max(3, Math.round(Math.min(bitmap.width, bitmap.height) / 120));
    context.beginPath();
    context.moveTo(corners.topLeft.x, corners.topLeft.y);
    context.lineTo(corners.topRight.x, corners.topRight.y);
    context.lineTo(corners.bottomRight.x, corners.bottomRight.y);
    context.lineTo(corners.bottomLeft.x, corners.bottomLeft.y);
    context.closePath();
    context.stroke();
    setError(null);
  }, [bitmap, corners]);

  return (
    <figure className="photo">
      <figcaption>
        Original photo with the detected grid outline. The outline should sit on the puzzle.
      </figcaption>
      <canvas
        ref={canvasRef}
        className="photo-outline"
        role="img"
        aria-label="Original photo with the detected grid outline"
      />
      {error ? <p role="alert">{error}</p> : null}
    </figure>
  );
}
