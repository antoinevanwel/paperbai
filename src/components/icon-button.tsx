// A button with only an icon, and the icons it takes.

import { Button, Icon } from "@solidrt/components"

/** An icon of lines, in a space of 24 by 24. */
export const lineIcon = (shapes: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${shapes}</svg>`

/** A LAYOUT component. `label` is its name in the tree: the button has no text. */
export function IconButton(props: { label: string; icon: string; onPress: () => void }) {
  return (
    <view label={props.label}>
      <Button variant="ghost" layout={{ paddingTop: 8, paddingBottom: 8, paddingLeft: 8, paddingRight: 8 }} onPress={() => props.onPress()}>
        <Icon src={props.icon} size={20} />
      </Button>
    </view>
  )
}
