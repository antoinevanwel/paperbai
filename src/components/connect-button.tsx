// The button that connects to the tablet or disconnects from it. The icon shows
// what a click gives: a plug to connect, a plug with a line through it to
// disconnect. A LAYOUT component.

import { IconButton, lineIcon } from "./icon-button"
import type { Tablet } from "@/tablet.ts"

const SHAPE = `<path d="M12 22v-5M9 8V2M15 8V2M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8z"/>`
const PLUG = lineIcon(SHAPE)
const PLUG_OFF = lineIcon(`${SHAPE}<path d="M2 3l20 18"/>`)

export function ConnectButton(props: { tablet: Tablet }) {
  let idle = () => props.tablet.link.status().state === "idle"
  return (
    <IconButton
      label={idle() ? "connect" : "disconnect"}
      icon={idle() ? PLUG : PLUG_OFF}
      onPress={() => (idle() ? void props.tablet.start() : props.tablet.link.disconnect())}
    />
  )
}
