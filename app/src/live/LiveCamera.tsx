import { useEffect, useRef, useState } from "react";
import "../App.css";
import Processor, { VideoReadyPayload } from "../augmentedReality/Processor";
import StatsPanel from "../components/StatsPanel";

function stopStream(video: HTMLVideoElement | null) {
  if (!video) return;
  const stream = video.srcObject;
  if (typeof MediaStream !== "undefined" && stream instanceof MediaStream) {
    stream.getTracks().forEach((track) => track.stop());
  }
  video.srcObject = null;
}

export default function LiveCamera() {
  const [processor] = useState(() => new Processor());
  const videoRef = useRef<HTMLVideoElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  const [videoWidth, setVideoWidth] = useState(100);
  const [videoHeight, setVideoHeight] = useState(100);

  const [imageCaptureTime, setImageCaptureTime] = useState(0);
  const [thresholdTime, setThresholdTime] = useState(0);
  const [connectedComponentTime, setConnectedComponentTime] = useState(0);
  const [getCornerPointsTime, setGetCornerPOintsTime] = useState(0);
  const [extractImageTime, setExtractImageTime] = useState(0);
  const [extractBoxesTime, setExtractBoxesTime] = useState(0);
  const [ocrTime, setOcrTime] = useState(0);
  const [solveTime, setSolveTime] = useState(0);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let cancelled = false;
    processor.startVideo(video).then(
      () => {
        if (cancelled) stopStream(video);
      },
      (error: unknown) => {
        if (!cancelled) alert(error instanceof Error ? error.message : String(error));
      }
    );
    return () => {
      cancelled = true;
      processor.isVideoRunning = false;
      stopStream(video);
    };
  }, [processor]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      const canvas = previewCanvasRef.current;
      if (canvas && processor.isVideoRunning) {
        setImageCaptureTime(processor.captureTime);
        setThresholdTime(processor.thresholdTime);
        setConnectedComponentTime(processor.connectedComponentTime);
        setGetCornerPOintsTime(processor.cornerPointTime);
        setExtractImageTime(processor.extractPuzzleTime);
        setExtractBoxesTime(processor.extractBoxesTime);
        setOcrTime(processor.neuralNetTime);
        setSolveTime(processor.solveTime);
        const context = canvas.getContext("2d");
        if (context) {
          context.drawImage(processor.video, 0, 0);
          if (processor.corners) {
            const { topLeft, topRight, bottomLeft, bottomRight } = processor.corners;
            context.strokeStyle = "rgba(0,200,0,0.5)";
            context.fillStyle = "rgba(0,0,0,0.3)";
            context.lineWidth = 3;
            context.beginPath();
            context.moveTo(topLeft.x, topLeft.y);
            context.lineTo(topRight.x, topRight.y);
            context.lineTo(bottomRight.x, bottomRight.y);
            context.lineTo(bottomLeft.x, bottomLeft.y);
            context.closePath();
            context.stroke();
            context.fill();
          }
          if (processor.gridLines) {
            context.strokeStyle = "rgba(0,200,0,0.5)";
            context.lineWidth = 2;
            processor.gridLines.forEach((line) => {
              context.moveTo(line.p1.x, line.p1.y);
              context.lineTo(line.p2.x, line.p2.y);
            });
            context.stroke();
          }
          if (processor.solvedPuzzle) {
            context.fillStyle = "rgba(0,200,0,1)";
            for (let y = 0; y < 9; y++) {
              for (let x = 0; x < 9; x++) {
                if (processor.solvedPuzzle[y][x]) {
                  const { digit, digitHeight, digitRotation, position, isKnown } =
                    processor.solvedPuzzle[y][x];
                  if (!isKnown) {
                    context.font = `bold ${digitHeight}px sans-serif`;
                    context.translate(position.x, position.y);
                    context.rotate(Math.PI - digitRotation);
                    context.fillText(digit.toString(), -digitHeight / 4, digitHeight / 3);
                    context.setTransform();
                  }
                }
              }
            }
          }
        }
      }
    }, 100);
    return () => {
      window.clearInterval(interval);
    };
  }, [processor]);

  useEffect(() => {
    function videoReadyListener({ width, height }: VideoReadyPayload) {
      setVideoWidth(width);
      setVideoHeight(height);
    }
    processor.on("videoReady", videoReadyListener);
    return () => {
      processor.off("videoReady", videoReadyListener);
    };
  });

  return (
    <div className="App">
      <a className="live-back" href="#review">
        Back to photo review
      </a>
      <p className="live-caveat">
        Live preview: answers are drawn straight onto the camera feed with no review step, and it
        doesn't always read the grid correctly. Use Take a photo for checked results.
      </p>
      <video ref={videoRef} className="video-preview" width={10} height={10} playsInline muted />
      <canvas
        ref={previewCanvasRef}
        className="preview-canvas"
        width={videoWidth}
        height={videoHeight}
      />
      <StatsPanel
        imageCaptureTime={imageCaptureTime}
        thresholdTime={thresholdTime}
        connectedComponentTime={connectedComponentTime}
        getCornerPointsTime={getCornerPointsTime}
        extractImageTime={extractImageTime}
        extractBoxesTime={extractBoxesTime}
        ocrTime={ocrTime}
        solveTime={solveTime}
      />
    </div>
  );
}
