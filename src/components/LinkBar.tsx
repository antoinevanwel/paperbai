// The left end of the toolbar: the link's status, Connect, and what the tablet
// needs. A LAYOUT component.

import { Show } from "solid-js"
import { Button, Text, View } from "@solidrt/components"
import { statusText, type Tablet } from "@/tablet"

const DOT = { idle: "#b5b0a6", connecting: "#d9a13b", connected: "#3d9a5b", error: "#c4493d" }

export function LinkBar(props: { tablet: Tablet; onUpdate: () => Promise<void> }) {
  let status = () => props.tablet.link.status()
  let idle = () => status().state === "idle"
  return (
    <>
      <View layout={{ flexDirection: "row", alignItems: "center", gap: 8, flexShrink: 1 }}>
        <oval width={10} height={10} flexShrink={0} color={DOT[status().state]} />
        <Text layout={{ flexShrink: 1 }}>{statusText(status())}</Text>
      </View>
      <view flex={1} />
      <Show when={props.tablet.needsUpdate()}>
        <Button onPress={() => props.onUpdate()}>Update tablet</Button>
      </Show>
      <Show when={status().state === "error"}>
        <Button onPress={() => props.tablet.askSetup()}>Set up tablet</Button>
      </Show>
      <Button variant={idle() ? "primary" : "secondary"} onPress={() => (idle() ? props.tablet.start() : props.tablet.link.disconnect())}>
        {idle() ? "Connect" : "Disconnect"}
      </Button>
    </>
  )
}
