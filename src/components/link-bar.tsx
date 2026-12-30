// The status of the link to the tablet, Connect, and what the tablet needs. A
// LAYOUT component.

import { Show } from "solid-js"
import { Button } from "@solidrt/components"
import { useNavigate } from "@solidrt/router"
import { StatusLine } from "./status-line"
import { statusText, type Tablet } from "@/tablet.ts"

const TONE = { idle: "off", connecting: "busy", installing: "busy", connected: "ok", error: "error" } as const

export function LinkBar(props: { tablet: Tablet }) {
  let navigate = useNavigate()
  let status = () => props.tablet.link.status()
  let idle = () => status().state === "idle"
  /** The server tells its version at each connection. */
  let server = () => {
    let s = status()
    return s.state === "connected" ? `remlink-server ${s.hello.server}` : undefined
  }
  return (
    <StatusLine label="Tablet" tone={TONE[status().state]} text={statusText(status())} detail={server()}>
      <Show when={status().state === "error"}>
        <Button onPress={() => navigate("/setup")}>Set up tablet</Button>
      </Show>
      <Button variant={idle() ? "primary" : "secondary"} onPress={() => (idle() ? props.tablet.start() : props.tablet.link.disconnect())}>
        {idle() ? "Connect" : "Disconnect"}
      </Button>
    </StatusLine>
  )
}
