// The form of the setup: what to do with the tablet, and its password. The rest (the
// key, the server) the app does itself. A LAYOUT component.

import { createSignal, For, Show } from "solid-js"
import { Button, Card, Checkbox, Text, TextInput, View } from "@solidrt/components"
import { setupErrorText } from "@/pairing.ts"

const STEPS = [
  "Connect the reMarkable 2 to this computer with its USB cable, and wake it.",
  "On the tablet, open Settings > Help > Copyright and licenses. On some versions, it is in Settings > Help > About. The text there shows a password.",
  "Type the password here. The app uses it once, to put a key on the tablet, and does not store it.",
]

export function SetupPanel(props: {
  onSetUp: (password: string, useWifi: boolean, onStep: (text: string) => void) => Promise<void>
  /** For a tablet that was set up before: how to leave the setup, or to connect to an address on WiFi. */
  again?: { cancel: () => void; useAddress: (address: string) => Promise<void> }
  /** Whether Claude Code is on this computer. */
  hasClaude: boolean
}) {
  let [password, setPassword] = createSignal("")
  let [useWifi, setUseWifi] = createSignal(true)
  let [address, setAddress] = createSignal("")
  let [step, setStep] = createSignal<string | null>(null)
  let [error, setError] = createSignal<string | null>(null)

  let submit = () => run(password(), text => props.onSetUp(text, useWifi(), setStep))
  let submitAddress = () => run(address(), text => props.again!.useAddress(text))

  async function run(input: string, action: (text: string) => Promise<void>) {
    if (step() || !input.trim()) return
    setError(null)
    try {
      await action(input.trim())
    } catch (e) {
      setError(setupErrorText(e))
    } finally {
      setStep(null)
    }
  }

  return (
    <View layout={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      <Card layout={{ width: "100%", maxWidth: 520, gap: 16, padding: 24 }}>
        <Text variant="heading">Set up your tablet</Text>
        <For each={STEPS}>
          {(text, i) => (
            <View layout={{ flexDirection: "row", gap: 12 }}>
              <Text color="textMuted">{`${i() + 1}`}</Text>
              <Text layout={{ flex: 1 }}>{text}</Text>
            </View>
          )}
        </For>
        <View layout={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <view label="password" flex={1}>
            <TextInput
              type="password"
              placeholder="Password of the tablet"
              value={password()}
              onInput={setPassword}
              onSubmit={() => void submit()}
              disabled={step() !== null}
            />
          </view>
          <Button onPress={submit} disabled={step() !== null || !password().trim()}>
            Set up
          </Button>
        </View>
        <View layout={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          <view label="use wifi">
            <Checkbox checked={useWifi()} onChange={setUseWifi} disabled={step() !== null} />
          </view>
          <Text layout={{ flex: 1 }}>Also connect over WiFi. This turns on SSH over WiFi on the tablet.</Text>
        </View>
        <Text color={error() ? "danger" : "textMuted"}>
          {error() ?? step() ?? "The app makes a key pair for this tablet, and logs in with it from then on. The private key stays on this computer. The app also adds a small helper to the tablet, so that it can show the chat and read your pen. Your notes stay as they are."}
        </Text>
        <Show when={props.again}>
          <Text>Or, if only the WiFi address of the tablet changed, type it here. The tablet shows it below the password.</Text>
          <View layout={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
            <view label="address" flex={1}>
              <TextInput
                placeholder="WiFi address of the tablet"
                value={address()}
                onInput={setAddress}
                onSubmit={() => void submitAddress()}
                disabled={step() !== null}
              />
            </view>
            <Button variant="secondary" onPress={submitAddress} disabled={step() !== null || !address().trim()}>
              Use address
            </Button>
            <Button variant="secondary" onPress={() => props.again?.cancel()} disabled={step() !== null}>
              Cancel
            </Button>
          </View>
        </Show>
        <Show when={!props.hasClaude}>
          <Text color="danger">
            Claude Code is not on this computer. Install it from claude.com/claude-code, start it once to log in, then start this app again.
          </Text>
        </Show>
      </Card>
    </View>
  )
}
