import { readBookSnapshotsJsonl } from "../src/index.ts"
import type { OrderBookSnapshot } from "../src/index.ts"
import { ReplayInputError, validateReplayBookSnapshots } from "./replay-files.ts"

export class ReplayBookCursor {
  private readonly iterator: AsyncIterator<OrderBookSnapshot>
  private readonly path: string
  private current: OrderBookSnapshot | null = null
  private next: OrderBookSnapshot | null = null
  private readCount = 0

  private constructor(path: string, iterator: AsyncIterator<OrderBookSnapshot>) {
    this.path = path
    this.iterator = iterator
  }

  static async open(path: string): Promise<ReplayBookCursor> {
    const cursor = new ReplayBookCursor(path, readBookSnapshotsJsonl(path)[Symbol.asyncIterator]())
    cursor.next = await cursor.readNext()
    return cursor
  }

  getReadCount(): number {
    return this.readCount
  }

  async advanceTo(ts: number): Promise<OrderBookSnapshot | null> {
    while (this.next !== null && this.next.ts <= ts) {
      this.current = this.next
      this.next = await this.readNext()
    }
    return this.current !== null && this.current.ts <= ts ? this.current : null
  }

  private async readNext(): Promise<OrderBookSnapshot | null> {
    const result = await this.iterator.next()
    if (result.done === true) return null
    this.readCount++
    try {
      validateReplayBookSnapshots([result.value], this.path)
    } catch (err) {
      if (err instanceof ReplayInputError) {
        throw new ReplayInputError(err.message.replace("Record 1", `Record ${this.readCount}`))
      }
      throw err
    }
    return result.value
  }
}
