import * as stylex from "@stylexjs/stylex"
import { MonitorIcon } from "lucide-react"
import { useState } from "react"

import type { Theme } from "@/themes/theme"

import {
  MenuRadioGroup,
  MenuRadioItem,
  MenuSub,
  MenuSubPopup,
  MenuSubTrigger,
  menuSlotStyles,
} from "@/components/ui/menu"
import { Text } from "@/components/ui/text"
import { updateSettings, useFocusSnapshot } from "@/features/focus/store"
import { useEventCallback } from "@/hooks/use-event-callback"

export function ThemeSwitcher() {
  const { workspace, owner, hydrated, error } = useFocusSnapshot(
    (value) => value,
  )

  const [saving, setSaving] = useState(false)

  const { settings, timer } = workspace
  const forcedDark = settings.dark_while_running && timer.deadline_ms !== null
  const unavailable = !hydrated || error !== null || forcedDark || saving
  const { className } = stylex.props(menuSlotStyles.icon)

  const selectTheme = useEventCallback(async function selectTheme(
    theme: Theme,
  ) {
    if (theme === settings.theme) return

    setSaving(true)

    try {
      await updateSettings(
        { settings: { ...settings, theme }, expected: settings },
        { owner },
      )
    } catch {
      // The workspace store reports the save error.
      return
    } finally {
      setSaving(false)
    }
  })

  const selectSystem = useEventCallback(() => selectTheme("system"))
  const selectLight = useEventCallback(() => selectTheme("light"))
  const selectDark = useEventCallback(() => selectTheme("dark"))

  return (
    <MenuSub>
      <MenuSubTrigger>
        <MonitorIcon className={className} aria-hidden="true" /> Appearance
      </MenuSubTrigger>
      <MenuSubPopup>
        <MenuRadioGroup aria-label="Theme" value={settings.theme}>
          <MenuRadioItem
            value="system"
            disabled={unavailable}
            onClick={selectSystem}
          >
            System
          </MenuRadioItem>
          <MenuRadioItem
            value="light"
            disabled={unavailable}
            onClick={selectLight}
          >
            Light
          </MenuRadioItem>
          <MenuRadioItem
            value="dark"
            disabled={unavailable}
            onClick={selectDark}
          >
            Dark
          </MenuRadioItem>
        </MenuRadioGroup>
        {forcedDark && (
          <Text size="small" tone="muted">
            Dark theme is enabled while the timer runs.
          </Text>
        )}
      </MenuSubPopup>
    </MenuSub>
  )
}
