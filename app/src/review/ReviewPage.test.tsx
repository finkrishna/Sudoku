import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, vi } from "vitest";
import type { CellReading, CellRecognizer } from "../ocr/types";
import type { PhotoRead } from "../recognition/photoPipeline";
import { GRID_NOT_FOUND_MESSAGE, GridNotFoundError } from "../recognition/photoPipeline";
import { solve } from "../sudoku";
import { LOW_CONFIDENCE_THRESHOLD } from "./confidence";
import ReviewPage from "./ReviewPage";

/**
 * The example on the English Wikipedia "Sudoku" article.
 * Same clue set as the solver tests.
 */
const WIKIPEDIA_PUZZLE = [
  5, 3, 0, 0, 7, 0, 0, 0, 0, 6, 0, 0, 1, 9, 5, 0, 0, 0, 0, 9, 8, 0, 0, 0, 0, 6,
  0, 8, 0, 0, 0, 6, 0, 0, 0, 3, 4, 0, 0, 8, 0, 3, 0, 0, 1, 7, 0, 0, 0, 2, 0, 0,
  0, 6, 0, 6, 0, 0, 0, 0, 2, 8, 0, 0, 0, 0, 4, 1, 9, 0, 0, 5, 0, 0, 0, 0, 8, 0,
  0, 7, 9,
];

const CORNERS = {
  topLeft: { x: 4, y: 6 },
  topRight: { x: 70, y: 8 },
  bottomRight: { x: 68, y: 90 },
  bottomLeft: { x: 5, y: 88 },
};

function blanks(): number[] {
  return new Array(81).fill(0);
}

function photoFrom(
  digits: readonly number[],
  tweak?: (cell: CellReading, index: number) => CellReading
): PhotoRead {
  const cells = digits.map((digit, index) => {
    const cell: CellReading = { digit, confidence: 0.99, kind: "printed" };
    return tweak ? tweak(cell, index) : cell;
  });
  return { cells, crops: [], corners: CORNERS };
}

function setup(options?: { initialRead?: PhotoRead; lowConfidenceThreshold?: number }) {
  const recognizer: CellRecognizer = {
    id: "test-recognizer",
    load: vi.fn(async () => undefined),
    recognize: vi.fn(async () => []),
  };
  const loadRecognizer = vi.fn(async () => recognizer);
  const readPuzzlePhoto = vi.fn();
  render(
    <ReviewPage
      loadRecognizer={loadRecognizer}
      readPuzzlePhoto={readPuzzlePhoto}
      initialRead={options?.initialRead}
      lowConfidenceThreshold={options?.lowConfidenceThreshold}
    />
  );
  return { recognizer, loadRecognizer, readPuzzlePhoto };
}

function cell(name: RegExp) {
  return screen.getByRole("button", { name });
}

function choose(row: number, col: number, digit: number | "clear") {
  fireEvent.click(cell(new RegExp(`Row ${row}, column ${col}`, "i")));
  if (digit === "clear") {
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
  } else {
    fireEvent.click(screen.getByRole("button", { name: String(digit) }));
  }
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test("offers a camera upload and names the recognizer from loadRecognizer", async () => {
  const { loadRecognizer } = setup();
  const input = screen.getByLabelText(/take a photo or upload/i);
  expect(input).toHaveAttribute("type", "file");
  expect(input).toHaveAttribute("accept", "image/*");
  expect(input).toHaveAttribute("capture", "environment");
  expect(screen.getByRole("link", { name: /live camera/i })).toHaveAttribute("href", "#live");
  expect(await screen.findByText("Recognizer: test-recognizer")).toBeInTheDocument();
  expect(loadRecognizer).toHaveBeenCalled();
});

test("reads a chosen photo with that recognizer and still shows the grid if the outline cannot be drawn", async () => {
  const photo = photoFrom(blanks());
  const { recognizer, readPuzzlePhoto } = setup();
  readPuzzlePhoto.mockResolvedValue(photo);
  await screen.findByText("Recognizer: test-recognizer");
  const file = new File(["png"], "puzzle.png", { type: "image/png" });
  fireEvent.change(screen.getByLabelText(/take a photo or upload/i), {
    target: { files: [file] },
  });
  expect(await screen.findByRole("group", { name: /sudoku review/i })).toBeInTheDocument();
  expect(readPuzzlePhoto).toHaveBeenCalledWith(file, { recognizer });
  expect(screen.getAllByRole("button", { name: /blank/i })).toHaveLength(81);
  expect(screen.getByRole("alert")).toHaveTextContent(/could not draw the photo/i);
});

test("draws the detected corners on the original photo", async () => {
  const calls: string[] = [];
  const bitmap = { width: 100, height: 120, close: vi.fn() };
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(async (_file: Blob, options?: ImageBitmapOptions) => {
      expect(options).toEqual({ imageOrientation: "from-image" });
      return bitmap;
    })
  );
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind: string) {
    if (kind !== "2d") return null;
    return {
      drawImage() {
        calls.push("draw");
      },
      beginPath() {},
      moveTo(x: number, y: number) {
        calls.push(`move ${x},${y}`);
      },
      lineTo(x: number, y: number) {
        calls.push(`line ${x},${y}`);
      },
      closePath() {},
      stroke() {
        calls.push("stroke");
      },
      strokeStyle: "",
      lineWidth: 1,
    } as unknown as CanvasRenderingContext2D;
  } as typeof HTMLCanvasElement.prototype.getContext;

  try {
    const { readPuzzlePhoto } = setup();
    readPuzzlePhoto.mockResolvedValue(photoFrom(blanks()));
    await screen.findByText("Recognizer: test-recognizer");
    fireEvent.change(screen.getByLabelText(/take a photo or upload/i), {
      target: { files: [new File(["png"], "puzzle.png", { type: "image/png" })] },
    });
    await waitFor(() => {
      expect(calls).toContain("draw");
      expect(calls).toContain(`move ${CORNERS.topLeft.x},${CORNERS.topLeft.y}`);
      expect(calls).toContain(`line ${CORNERS.topRight.x},${CORNERS.topRight.y}`);
      expect(calls).toContain(`line ${CORNERS.bottomRight.x},${CORNERS.bottomRight.y}`);
      expect(calls).toContain(`line ${CORNERS.bottomLeft.x},${CORNERS.bottomLeft.y}`);
      expect(calls).toContain("stroke");
    });
    expect(
      screen.getByRole("img", { name: /original photo with the detected grid outline/i })
    ).toBeInTheDocument();
  } finally {
    HTMLCanvasElement.prototype.getContext = original;
  }
});

test("says when no grid was found and does not show an empty board", async () => {
  const { readPuzzlePhoto } = setup();
  readPuzzlePhoto.mockRejectedValue(new GridNotFoundError());
  await screen.findByText("Recognizer: test-recognizer");
  fireEvent.change(screen.getByLabelText(/take a photo or upload/i), {
    target: { files: [new File(["png"], "empty.png", { type: "image/png" })] },
  });
  expect(await screen.findByRole("alert")).toHaveTextContent(GRID_NOT_FOUND_MESSAGE);
  expect(screen.getByRole("alert").textContent).toMatch(/fill the frame/i);
  expect(screen.getByRole("alert").textContent).toMatch(/glare/i);
  expect(screen.getByRole("alert").textContent).toMatch(/crop the screenshot/i);
  expect(screen.queryByRole("group", { name: /sudoku review/i })).not.toBeInTheDocument();
});

test("shows Loading reader… until the recognizer is ready", async () => {
  let resolveLoad: (recognizer: CellRecognizer) => void = () => {};
  const loadRecognizer = vi.fn(
    () =>
      new Promise<CellRecognizer>((resolve) => {
        resolveLoad = resolve;
      })
  );
  render(<ReviewPage loadRecognizer={loadRecognizer} readPuzzlePhoto={vi.fn()} />);
  expect(screen.getByText("Loading reader…")).toBeInTheDocument();
  expect(screen.queryByText(/Recognizer:/)).not.toBeInTheDocument();
  resolveLoad({
    id: "test-recognizer",
    load: async () => undefined,
    recognize: async () => [],
  });
  expect(await screen.findByText("Recognizer: test-recognizer")).toBeInTheDocument();
  expect(screen.queryByText("Loading reader…")).not.toBeInTheDocument();
});

test("reports a recognizer that fails to load", async () => {
  render(
    <ReviewPage
      loadRecognizer={vi.fn(async () => {
        throw new Error("model 404");
      })}
      readPuzzlePhoto={vi.fn()}
    />
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    /could not load the recognizer\. model 404/i
  );
  expect(screen.queryByText("Loading reader…")).not.toBeInTheDocument();
  expect(screen.getByLabelText(/take a photo or upload/i)).toBeEnabled();
});

test("cell buttons name the row, column, digit, and a low-confidence read", async () => {
  const photo = photoFrom(blanks(), (reading, index) => {
    if (index === 2 * 9 + 4) return { ...reading, digit: 7, confidence: 0.1 };
    return reading;
  });
  setup({ initialRead: photo });
  await screen.findByText("Recognizer: test-recognizer");
  const named = screen.getByRole("button", {
    name: "Row 3, column 5, 7, read, low confidence",
  });
  expect(named).toHaveAttribute("type", "button");
  expect(named).toHaveAttribute("data-low-confidence", "true");
});

test("the number pad and digit keys edit the selected cell", async () => {
  setup({ initialRead: photoFrom(blanks()) });
  await screen.findByText("Recognizer: test-recognizer");
  const target = cell(/Row 3, column 5, blank/i);
  fireEvent.keyDown(window, { key: "7" });
  expect(target).toBeInTheDocument();

  fireEvent.click(target);
  const pad = screen.getByRole("group", { name: "Digits" });
  const seven = screen.getByRole("button", { name: "7" });
  expect(pad).toContainElement(seven);
  seven.focus();
  expect(seven).toHaveFocus();
  fireEvent.keyDown(seven, { key: "7" });
  expect(cell(/Row 3, column 5, 7, read/i)).toBeInTheDocument();

  fireEvent.keyDown(screen.getByRole("button", { name: "Clear" }), { key: "Backspace" });
  expect(cell(/Row 3, column 5, blank/i)).toBeInTheDocument();

  fireEvent.keyDown(window, { key: "4" });
  expect(cell(/Row 3, column 5, 4, read/i)).toBeInTheDocument();
  fireEvent.keyDown(window, { key: "Delete" });
  expect(cell(/Row 3, column 5, blank/i)).toBeInTheDocument();
});

test("edits a cell from the number pad and can clear it", async () => {
  setup({ initialRead: photoFrom(blanks()) });
  await screen.findByText("Recognizer: test-recognizer");
  expect(cell(/Row 1, column 1, blank/i)).toBeInTheDocument();
  choose(1, 1, 4);
  const edited = cell(/Row 1, column 1, 4, read/i);
  expect(edited).toHaveClass("kind-unknown");
  expect(edited).not.toHaveClass("kind-printed");
  choose(1, 1, "clear");
  expect(cell(/Row 1, column 1, blank/i)).toBeInTheDocument();
});

test("highlights conflicts from validate as the digits change", async () => {
  setup({ initialRead: photoFrom(blanks()) });
  await screen.findByText("Recognizer: test-recognizer");
  choose(1, 1, 4);
  expect(cell(/Row 1, column 1, 4, read/i)).toHaveAttribute("data-conflict", "false");
  choose(1, 2, 4);
  const left = cell(/Row 1, column 1, 4, read, conflict/i);
  const right = cell(/Row 1, column 2, 4, read, conflict/i);
  expect(left).toHaveClass("is-conflict");
  expect(right).toHaveClass("is-conflict");
  expect(left).toHaveAttribute("aria-invalid", "true");
  expect(left.style.backgroundColor.replace(/\s/g, "")).toBe("rgb(255,217,214)");
  expect(screen.getByRole("status")).toHaveTextContent("Row 1 has more than one 4");
  expect(screen.getByRole("status")).toHaveTextContent("The top-left box has more than one 4");
  choose(1, 2, "clear");
  expect(cell(/Row 1, column 1, 4, read/i)).toHaveAttribute("data-conflict", "false");
  expect(screen.getByRole("status")).not.toHaveTextContent("Conflict.");
});

test("styles printed and handwritten digits differently when kind is known", async () => {
  const photo = photoFrom(blanks(), (cell, index) => {
    if (index === 0) return { ...cell, digit: 7, kind: "printed", confidence: 0.99 };
    if (index === 1) return { ...cell, digit: 7, kind: "handwritten", confidence: 0.99 };
    if (index === 2) return { ...cell, digit: 7, kind: "unknown", confidence: 0.99 };
    return cell;
  });
  setup({ initialRead: photo });
  await screen.findByText("Recognizer: test-recognizer");
  const printed = cell(/Row 1, column 1, 7, read/i);
  const handwritten = cell(/Row 1, column 2, 7, read/i);
  const unknown = cell(/Row 1, column 3, 7, read/i);
  expect(printed).toHaveClass("kind-printed");
  expect(handwritten).toHaveClass("kind-handwritten");
  expect(unknown).not.toHaveClass("kind-printed");
  expect(unknown).not.toHaveClass("kind-handwritten");
  expect(printed.style.fontFamily).toBe('Georgia, "Times New Roman", serif');
  expect(handwritten.style.fontFamily).toBe('"Segoe Script", "Comic Sans MS", cursive');
  expect(printed.style.fontWeight).toBe("700");
  expect(handwritten.style.fontWeight).toBe("600");
  expect(unknown.style.fontFamily).toBe("");
});

test("highlights scores below the named threshold and follows a configured override", async () => {
  expect(LOW_CONFIDENCE_THRESHOLD).toBeGreaterThan(0);
  expect(LOW_CONFIDENCE_THRESHOLD).toBeLessThanOrEqual(1);

  const atThreshold = photoFrom(blanks(), (cell, index) => {
    if (index === 0) return { ...cell, digit: 1, confidence: LOW_CONFIDENCE_THRESHOLD };
    if (index === 1) {
      return { ...cell, digit: 2, confidence: LOW_CONFIDENCE_THRESHOLD - 0.01 };
    }
    return cell;
  });
  setup({ initialRead: atThreshold });
  await screen.findByText("Recognizer: test-recognizer");
  expect(cell(/Row 1, column 1, 1, read/i)).toHaveAttribute("data-low-confidence", "false");
  const unsure = cell(/Row 1, column 2, 2, read, low confidence/i);
  expect(unsure).toHaveClass("is-low-confidence");
  expect(unsure.style.backgroundColor.replace(/\s/g, "")).toBe("rgb(255,244,214)");
  cleanup();

  render(
    <ReviewPage
      loadRecognizer={vi.fn(async () => ({
        id: "override-recognizer",
        load: async (): Promise<void> => undefined,
        recognize: async (): Promise<never[]> => [],
      }))}
      readPuzzlePhoto={vi.fn()}
      lowConfidenceThreshold={0.2}
      initialRead={photoFrom(blanks(), (cell, index) => {
        if (index === 0) return { ...cell, digit: 3, confidence: 0.3 };
        if (index === 1) return { ...cell, digit: 4, confidence: 0.1 };
        return cell;
      })}
    />
  );
  await screen.findByText("Recognizer: override-recognizer");
  expect(screen.getByRole("button", { name: /Row 1, column 1, 3, read/i })).toHaveAttribute(
    "data-low-confidence",
    "false"
  );
  expect(screen.getByRole("button", { name: /Row 1, column 2, 4, read, low confidence/i })).toHaveAttribute(
    "data-low-confidence",
    "true"
  );
});

test("solve status solved fills only the empty cells in the solved style", async () => {
  const expected = solve(WIKIPEDIA_PUZZLE);
  expect(expected.status).toBe("solved");
  setup({ initialRead: photoFrom(WIKIPEDIA_PUZZLE) });
  await screen.findByText("Recognizer: test-recognizer");
  fireEvent.click(screen.getByRole("button", { name: "Solve" }));
  expect(screen.getByRole("status")).toHaveTextContent(
    "Solved. Digits that were empty are filled in and shown in the solved style."
  );
  const readClue = cell(/Row 1, column 1, 5, read/i);
  expect(readClue).not.toHaveClass("is-solved");
  expect(readClue.style.fontStyle).not.toBe("italic");
  if (expected.solution) {
    for (let index = 0; index < 81; index++) {
      if (WIKIPEDIA_PUZZLE[index] !== 0) continue;
      const row = Math.floor(index / 9) + 1;
      const col = (index % 9) + 1;
      const solvedCell = cell(
        new RegExp(`Row ${row}, column ${col}, ${expected.solution[index]}, solved`)
      );
      expect(solvedCell).toHaveClass("is-solved");
      expect(solvedCell.style.fontStyle).toBe("italic");
      expect(solvedCell.style.color.replace(/\s/g, "")).toBe("rgb(11,110,79)");
    }
  }
  choose(1, 3, 9);
  expect(screen.queryByRole("button", { name: /solved/i })).not.toBeInTheDocument();
  expect(screen.getByRole("status")).not.toHaveTextContent("Solved.");
});

test("solve status no_solution explains that and fills nothing", async () => {
  const grid = WIKIPEDIA_PUZZLE.slice();
  grid[2] = 2;
  expect(solve(grid)).toEqual({ status: "no_solution" });
  setup({ initialRead: photoFrom(grid) });
  await screen.findByText("Recognizer: test-recognizer");
  fireEvent.click(screen.getByRole("button", { name: "Solve" }));
  expect(screen.getByRole("status")).toHaveTextContent(
    "No solution. These digits cannot be completed. Correct a cell and try again."
  );
  expect(screen.queryByRole("button", { name: /solved/i })).not.toBeInTheDocument();
  expect(cell(/Row 1, column 6, blank/i)).toBeInTheDocument();
});

test("solve status multiple_solutions explains that and fills nothing", async () => {
  const grid = blanks();
  expect(solve(grid)).toEqual({ status: "multiple_solutions" });
  setup({ initialRead: photoFrom(grid) });
  await screen.findByText("Recognizer: test-recognizer");
  fireEvent.click(screen.getByRole("button", { name: "Solve" }));
  expect(screen.getByRole("status")).toHaveTextContent(
    "More than one solution. Enter another digit you can read so only one answer remains."
  );
  expect(screen.getAllByRole("button", { name: /blank/i })).toHaveLength(81);
  expect(screen.queryByRole("button", { name: /solved/i })).not.toBeInTheDocument();
});

test("solve status invalid_input keeps the conflict highlight and fills nothing", async () => {
  const grid = WIKIPEDIA_PUZZLE.slice();
  grid[2] = 5;
  expect(solve(grid)).toEqual({ status: "invalid_input" });
  setup({ initialRead: photoFrom(grid) });
  await screen.findByText("Recognizer: test-recognizer");
  expect(cell(/Row 1, column 1, 5, read, conflict/i)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Solve" }));
  expect(screen.getByRole("status")).toHaveTextContent(
    "Can't solve this grid. Fix the conflicts first. Nothing was filled in."
  );
  expect(screen.queryByRole("button", { name: /solved/i })).not.toBeInTheDocument();
  expect(cell(/Row 1, column 6, blank/i)).toBeInTheDocument();
  expect(cell(/Row 1, column 3, 5, read, conflict/i)).toHaveClass("is-conflict");
});
