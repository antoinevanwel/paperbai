// The look of the desktop window: paper colors, light or dark. The tablet's
// screen has its own colors (components/tablet-page.tsx), and does not change.
import { createSignal } from "solid-js"
import { darkTheme, lightTheme, setTheme } from "@solidrt/components"
import { file } from "flux:fs"

const THEME_FILE = "theme.json"

const LIGHT = { background: "#efece6", primary: "#262626", onPrimary: "#ffffff", secondary: "#ffffff", onSecondary: "#262626" }
const DARK = {
  background: "#1c1b19",
  surface: "#282623",
  surfaceAlt: "#35322e",
  text: "#cfcac0",
  textMuted: "#a09a90",
  primary: "#e6e2da",
  onPrimary: "#262626",
  secondary: "#3a3733",
  onSecondary: "#e6e2da",
}

let [dark, setDarkSignal] = createSignal(false)

/** Whether the window is dark. */
export { dark }

export function applyTheme(dark = false) {
  setDarkSignal(dark)
  // The full theme first: it also takes away the colors of the other one.
  setTheme(dark ? darkTheme : lightTheme)
  setTheme({ color: dark ? DARK : LIGHT })
}

/** Changes the window, and stores it for the next start. */
export async function setDark(dark: boolean) {
  applyTheme(dark)
  try {
    await file(THEME_FILE).write(JSON.stringify({ dark }) + "\n", { atomic: true })
  } catch (e) {
    console.warn(`${THEME_FILE} is not stored: ${e}`)
  }
}

/** Applies what the last start had. */
export async function loadTheme() {
  try {
    let f = file(THEME_FILE)
    if (await f.exists()) applyTheme((await f.json())?.dark === true)
  } catch (e) {
    console.warn(`${THEME_FILE} is not readable, using the default: ${e}`)
  }
}

/** The line around the tablet's page in the window. */
export const PAGE_EDGE = "#cfcac0"
