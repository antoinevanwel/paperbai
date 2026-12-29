// The look of the desktop window: the light theme on paper colors.
import { lightTheme, setTheme } from "@solidrt/components"

export function applyTheme() {
  setTheme(lightTheme)
  setTheme({ color: { background: "#efece6", primary: "#262626", onPrimary: "#ffffff", secondary: "#ffffff", onSecondary: "#262626" } })
}

/** The line around the tablet's page in the window. */
export const PAGE_EDGE = "#cfcac0"
