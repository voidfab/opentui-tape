/** Base class for all opentui-tape errors. */
export class TapeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "TapeError"
  }
}

/** Series contains NaN, Infinity, or required fields are missing. */
export class InvalidSeriesError extends TapeError {
  constructor(message: string) {
    super(message)
    this.name = "InvalidSeriesError"
  }
}

/** Scale is degenerate (min >= max) or non-finite. */
export class InvalidScaleError extends TapeError {
  constructor(message: string) {
    super(message)
    this.name = "InvalidScaleError"
  }
}

/** Rect has non-positive dimensions or non-integer coordinates. */
export class InvalidRectError extends TapeError {
  constructor(message: string) {
    super(message)
    this.name = "InvalidRectError"
  }
}
