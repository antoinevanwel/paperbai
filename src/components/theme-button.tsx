// The button that makes the window dark or light. The icon shows what a click
// gives: a moon for dark, a sun for light. A LAYOUT component.

import { Button, Icon } from "@solidrt/components"
import { dark, setDark } from "@/theme.ts"

const icon = (shapes: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${shapes}</svg>`

const MOON = icon(`<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>`)
const SUN = icon(
  `<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>`,
)

export function ThemeButton() {
  return (
    <view label="dark mode">
      <Button variant="ghost" layout={{ paddingTop: 8, paddingBottom: 8, paddingLeft: 8, paddingRight: 8 }} onPress={() => void setDark(!dark())}>
        <Icon src={dark() ? SUN : MOON} size={20} />
      </Button>
    </view>
  )
}
