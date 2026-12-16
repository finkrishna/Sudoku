import { render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import App from "./App";

vi.mock("./recognition/config", () => ({
  RECOGNIZER_ID: "digits-v2",
  RECOGNIZER_IDS: ["digits-v2", "upstream-printed-v1"],
  loadRecognizer: vi.fn(async () => ({
    id: "digits-v2",
    load: async (): Promise<void> => undefined,
    recognize: async (): Promise<never[]> => [],
  })),
}));

vi.mock("./augmentedReality/Processor", () => ({
  default: class Processor {
    isVideoRunning = false;
    captureTime = 0;
    thresholdTime = 0;
    connectedComponentTime = 0;
    cornerPointTime = 0;
    extractPuzzleTime = 0;
    extractBoxesTime = 0;
    neuralNetTime = 0;
    solveTime = 0;
    video: HTMLVideoElement | null = null;
    corners: null = null;
    gridLines: null = null;
    solvedPuzzle: null = null;
    async startVideo() {
      throw new Error("no camera in test");
    }
    on() {}
    off() {}
  },
}));

beforeEach(() => {
  window.location.hash = "";
  vi.spyOn(window, "alert").mockImplementation(() => {});
});

afterEach(() => {
  window.location.hash = "";
  vi.restoreAllMocks();
});

test("opens on the photo review page and links to the live camera", async () => {
  render(<App />);
  const input = await screen.findByLabelText(/take a photo or upload/i);
  expect(input).toHaveAttribute("accept", "image/*");
  expect(input).toHaveAttribute("capture", "environment");
  expect(screen.getByRole("link", { name: /live preview of results/i })).toHaveAttribute("href", "#live");
  expect(screen.getByRole("link", { name: "Credits" })).toHaveAttribute(
    "href",
    "https://github.com/finkrishna/Sudoku/blob/master/ACKNOWLEDGEMENTS.md"
  );
  expect(screen.queryByText(/imageCaptureTime/i)).not.toBeInTheDocument();
  expect(await screen.findByText("Recognizer: digits-v2")).toBeInTheDocument();
});

test("opens the live camera from #live and links back to review", async () => {
  window.location.hash = "#live";
  render(<App />);
  expect(await screen.findByRole("link", { name: /back to photo review/i })).toHaveAttribute(
    "href",
    "#review"
  );
  await waitFor(() => expect(window.alert).toHaveBeenCalledWith("no camera in test"));
  expect(screen.getByText(/imageCaptureTime/i)).toBeInTheDocument();
});
