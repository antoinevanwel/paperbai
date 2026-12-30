// The path /trace: the messages that went to Claude, the newest first, with their
// images, the transcriptions that came back, and the requests to the web. Beside
// them, or above them in a narrow window, is a copy of the tablet's screen.

import { createEffect, createMemo, For, Show, useContext } from "solid-js"
import { Card, Image, Text, View, VirtualList } from "@solidrt/components"
import { capabilities, pct, type LayoutProps, type Virtualizer } from "@solidrt/core"
import { useNavigate } from "@solidrt/router"
import { fromBase64, type ContentBlock } from "@/claude.ts"
import { IconButton, lineIcon } from "@/components/icon-button"
import { TabletPreview } from "@/components/tablet-preview"
import { formatBytes, formatTime } from "@/format.ts"
import { AppContext } from "@/state.ts"
import { PAGE_EDGE } from "@/theme.ts"
import type { TraceEntry, WebRequest } from "@/trace.ts"

const WIDTH = 1200

const ARROW_LEFT = lineIcon(`<path d="M20 12H4M11 5l-7 7 7 7"/>`)

const WEB_LABELS: Record<WebRequest["kind"], string> = { search: "Web search", page: "Web page", picture: "Picture" }

export function TracePage() {
  let { trace, chat } = useContext(AppContext)
  let navigate = useNavigate()
  let list!: Virtualizer
  let wide = () => capabilities.windowSizeClass === "expanded"
  // Wide: from the top of the list, as high as its width asks for.
  let preview = (): LayoutProps =>
    wide() ? { flex: 2, minWidth: 0, maxHeight: pct(100), alignSelf: "flex-start" } : { width: pct(100), height: pct(40), flexShrink: 0 }
  // The list keeps its rows in place when one comes in above them: go to the new one.
  createEffect(
    () => trace.entries().length,
    () => list.scrollToIndex(0, { align: "start" }),
    { defer: true },
  )
  return (
    <View layout={{ flex: 1, alignItems: "center", padding: 16, gap: 16 }}>
      <View layout={{ width: "100%", maxWidth: WIDTH, flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 8 }}>
        <IconButton label="back" icon={ARROW_LEFT} onPress={() => void navigate("/", { reset: true })} />
        <Text variant="heading" layout={{ flex: 1 }}>Trace</Text>
      </View>
      <View layout={{ width: "100%", maxWidth: WIDTH, flex: 1, minHeight: 0, flexDirection: wide() ? "row-reverse" : "column", gap: 16 }}>
        <TabletPreview chat={chat} layout={preview()} />
        <VirtualList
          each={trace.entries()}
          keyed={entry => entry.id}
          layout={{ flex: 3, minWidth: 0, minHeight: 0 }}
          virtualizerRef={v => (list = v)}
          fallback={<Text color="textMuted">Nothing sent yet. This page shows each message to Claude after you tap Send on the tablet.</Text>}
        >
          {entry => <Entry entry={entry()} />}
        </VirtualList>
      </View>
    </View>
  )
}

/** A LAYOUT component. */
function Entry(props: { entry: TraceEntry }) {
  let outcome = () => props.entry.outcome
  return (
    <View layout={{ paddingBottom: 16 }}>
      <Card layout={{ gap: 12, padding: 16 }}>
        <Text color="textMuted">{`Sent to Claude at ${formatTime(props.entry.at)}`}</Text>
        <For each={props.entry.content}>{block => <Block block={block} />}</For>
        <For each={props.entry.web}>{request => <Text>{`${WEB_LABELS[request.kind]}: ${request.target}`}</Text>}</For>
        <Outcome outcome={outcome()} />
      </Card>
    </View>
  )
}

function Block(props: { block: ContentBlock }) {
  let text = () => (props.block.type === "text" ? props.block.text : null)
  let data = () => (props.block.type === "image" ? props.block.source.data : null)
  return (
    <>
      <Show when={text()}>{text => <Text>{text()}</Text>}</Show>
      <Show when={data()}>{data => <SentImage data={data()} />}</Show>
    </>
  )
}

/** An image exactly as Claude got it, made smaller to fit. */
function SentImage(props: { data: string }) {
  let png = createMemo(() => fromBase64(props.data))
  // The size is in the header of a PNG file: the row then has its height before the image is decoded.
  let size = createMemo(() => {
    let header = new DataView(png().buffer, 16, 8)
    return { width: header.getUint32(0), height: header.getUint32(4) }
  })
  return (
    <View layout={{ gap: 4 }}>
      <view label="sent image">
        <Image
          src={png()}
          fit="contain"
          layout={{ width: pct(100), aspectRatio: size().width / size().height }}
          style={{ borderColor: PAGE_EDGE, borderWidth: 1 }}
        />
      </view>
      <Text color="textMuted">{`${size().width} × ${size().height} pixels, ${formatBytes(png().length)}`}</Text>
    </View>
  )
}

function Outcome(props: { outcome: TraceEntry["outcome"] }) {
  let transcript = () => (props.outcome.state === "answered" ? props.outcome.transcript : null)
  let status = () => {
    let o = props.outcome
    if (o.state === "waiting") return "Waiting for the reply…"
    if (o.state === "failed") return `Failed: ${o.message}`
    return o.transcript === null ? "The reply has no transcription." : "Transcription"
  }
  return (
    <View layout={{ gap: 4 }}>
      <Text color={props.outcome.state === "failed" ? "danger" : "textMuted"}>{status()}</Text>
      <Show when={transcript()}>{text => <Text>{text()}</Text>}</Show>
    </View>
  )
}
