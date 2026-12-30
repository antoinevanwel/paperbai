// One line of the window's status: a dot, what it is about, its state with the
// details below it, and the buttons for it at the right. A LAYOUT component.

import type { Element } from "@solidrt/core"
import { Show } from "solid-js"
import { Text, View } from "@solidrt/components"

const DOT = { off: "#b5b0a6", busy: "#d9a13b", ok: "#3d9a5b", error: "#c4493d" }

export type StatusTone = keyof typeof DOT

export function StatusLine(props: { label: string; tone: StatusTone; text: string; detail?: string; children?: Element }) {
  return (
    <View layout={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40 }}>
      <oval width={10} height={10} flexShrink={0} color={DOT[props.tone]} />
      <Text color="textMuted" layout={{ width: 56, flexShrink: 0 }}>{props.label}</Text>
      <View layout={{ flex: 1, minWidth: 0 }}>
        <Text>{props.text}</Text>
        <Show when={props.detail}>
          <Text color="textMuted">{props.detail}</Text>
        </Show>
      </View>
      <view flexDirection="row" gap={8} flexShrink={0}>
        {props.children}
      </view>
    </View>
  )
}
