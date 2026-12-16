type Props = {
  onDigit: (digit: number) => void;
};

export default function NumberPad({ onDigit }: Props) {
  return (
    <div className="number-pad" id="number-pad" role="group" aria-label="Digits">
      {Array.from({ length: 9 }, (_, index) => index + 1).map((digit) => (
        <button key={digit} type="button" onClick={() => onDigit(digit)}>
          {digit}
        </button>
      ))}
      <button type="button" onClick={() => onDigit(0)}>
        Clear
      </button>
    </div>
  );
}
