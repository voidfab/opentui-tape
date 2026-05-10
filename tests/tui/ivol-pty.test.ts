import { afterEach, describe, expect, test } from "bun:test"
import { launchTerminal, terminalSnapshot, type Session } from "@aestheta/tui-test"

const sessions: Session[] = []

afterEach(() => {
  for (const session of sessions.splice(0)) {
    session.close()
  }
})

describe("ivol demo PTY", () => {
  test("boots into the default raster/native surface", async () => {
    const session = await launchIvol()

    await session.getByText("ivol surface").expectVisible()
    await session.getByText("y=strike", { strict: false }).expectVisible()
    await session.getByText("raster", { strict: false }).expectVisible()
    await session.getByText("cam=balanced").expectVisible()
    await session.getByText("cell=native").expectVisible()
    await session.getByText(/legend.on/).expectVisible()
  }, 10_000)

  test("hotkeys update camera, cell encoder, and overlays", async () => {
    const session = await launchIvol()
    await session.getByText("cam=balanced").expectVisible()

    await session.press("c")
    await session.getByText("cam=front").expectVisible()

    await session.press("x")
    await session.getByText("cell=quarter").expectVisible()

    await session.press("l")
    await session.getByText(/legend.off/).expectVisible()

    await session.press("a")
    await session.getByText(/axes.on/).expectVisible()

    await session.press("m")
    await session.getByText(/mesh.on/).expectVisible()
  }, 10_000)

  test("terminal snapshot exposes visible title state", async () => {
    const session = await launchIvol()
    await session.getByText("cam=balanced").expectVisible()

    const snapshot = terminalSnapshot(session, { box: true })
    expect(snapshot).toContain("ivol surface")
    expect(snapshot).toContain("cam=balanced")
    expect(snapshot).toContain("ivol surface · all · y=strike")
  }, 10_000)
})

async function launchIvol(): Promise<Session> {
  const session = await launchTerminal({
    command: "bun",
    args: ["demos/ivol.ts", "--mode=raster", "--camera=balanced", "--raster-cell=native"],
    cwd: new URL("../..", import.meta.url).pathname,
    cols: 180,
    rows: 36,
    waitForDataTimeout: 10_000,
  })
  sessions.push(session)
  return session
}
