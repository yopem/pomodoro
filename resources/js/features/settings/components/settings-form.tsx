import type { ChangeEvent, FocusEvent, FormEvent, ReactNode } from "react"

import { useForm, type InertiaFormProps } from "@inertiajs/react"
import { useRef, useState } from "react"

import type { Settings } from "@/features/focus/schema"

import { Box } from "@/components/ui/box"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardDescription,
  CardHeader,
  CardPanel,
} from "@/components/ui/card"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Grid } from "@/components/ui/grid"
import { Heading } from "@/components/ui/heading"
import { HStack } from "@/components/ui/hstack"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Stack } from "@/components/ui/stack"
import { Switch } from "@/components/ui/switch"
import { Text } from "@/components/ui/text"
import { toastManager } from "@/components/ui/toast"
import { requestFocusNotificationPermission } from "@/features/focus/notifications"
import { projectColorSchema } from "@/features/focus/schema"
import {
  updateSettings,
  useWorkspaceMutationOwner,
} from "@/features/focus/store"
import { useEventCallback } from "@/hooks/use-event-callback"

const colorOptions = projectColorSchema.options.map((value) => ({
  value,
  label: value.charAt(0).toUpperCase() + value.slice(1),
}))

const selectOptions = {
  alarm: [
    { value: "none", label: "None" },
    { value: "bell", label: "Bell" },
    { value: "chime", label: "Chime" },
  ],
  focus_sound: [
    { value: "none", label: "None" },
    { value: "rain", label: "Rain" },
    { value: "white_noise", label: "White noise" },
  ],
  focus_color: colorOptions,
  short_color: colorOptions,
  long_color: colorOptions,
  theme: [
    { value: "system", label: "System" },
    { value: "light", label: "Light" },
    { value: "dark", label: "Dark" },
  ],
  week_start: [
    { value: "sunday", label: "Sunday" },
    { value: "monday", label: "Monday" },
    { value: "saturday", label: "Saturday" },
  ],
  hour_format: [
    { value: "12h", label: "12-hour" },
    { value: "24h", label: "24-hour" },
  ],
} as const

type SelectSettingName = keyof typeof selectOptions

interface SettingsSelectChange {
  name: SelectSettingName
  value: string | null
}

const numbers = [
  { name: "focus_minutes", label: "Focus minutes", min: 1, max: 180 },
  { name: "short_minutes", label: "Short break minutes", min: 1, max: 180 },
  { name: "long_minutes", label: "Long break minutes", min: 1, max: 180 },
  {
    name: "long_break_interval",
    label: "Focus sessions before long break",
    min: 1,
    max: 10000,
  },
  { name: "alarm_volume", label: "Alarm volume", min: 0, max: 100 },
  { name: "alarm_repeat", label: "Alarm repetitions", min: 1, max: 10 },
  { name: "focus_sound_volume", label: "Focus sound volume", min: 0, max: 100 },
  { name: "reminder_minutes", label: "Reminder minutes", min: 0, max: 180 },
] as const

const colors = [
  { name: "focus_color", label: "Focus color" },
  { name: "short_color", label: "Short break color" },
  { name: "long_color", label: "Long break color" },
] as const

const switches = [
  { name: "auto_start_breaks", label: "Start breaks automatically" },
  { name: "auto_start_focus", label: "Start focus automatically" },
  { name: "auto_check_tasks", label: "Complete tasks automatically" },
  { name: "check_to_bottom", label: "Move completed tasks to bottom" },
  { name: "dark_while_running", label: "Use dark theme while running" },
  { name: "notifications", label: "Enable notifications" },
] as const

export function useSettingsForm({ settings }: { settings: Settings }) {
  const owner = useWorkspaceMutationOwner()
  const formRef = useRef<HTMLFormElement>(null)
  const [baseline, setBaseline] = useState(settings)
  const [error, setError] = useState<string | null>(null)

  const form = useForm(settings)
  const [saving, setSaving] = useState(false)

  function validateNumber(field: (typeof numbers)[number]) {
    const { name, min, max } = field
    const value = form.data[name]

    if (!Number.isInteger(value) || value < min || value > max) {
      form.setError(name, `Enter a whole number from ${min} to ${max}.`)

      return false
    }

    form.clearErrors(name)

    return true
  }

  const submit = useEventCallback(async function submit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    if (saving) return
    const invalid = numbers.filter((field) => !validateNumber(field))

    if (invalid.length) {
      formRef.current
        ?.querySelector<HTMLElement>(`#${invalid[0].name}`)
        ?.focus()

      return
    }

    setError(null)
    setSaving(true)

    try {
      await updateSettings(
        { settings: form.data, expected: baseline },
        { owner },
      )
      setBaseline(form.data)
      toastManager.add({ title: "Settings saved", type: "success" })
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not save settings",
      )
    }

    setSaving(false)
  })

  const reloadSettings = useEventCallback(function reloadSettings() {
    form.setData(settings)
    form.clearErrors()
    setBaseline(settings)
    setError(null)
  })

  const blurNumber = useEventCallback(function blurNumber(
    event: FocusEvent<HTMLInputElement>,
  ) {
    const field = numbers.find((item) => item.name === event.currentTarget.id)

    if (field) validateNumber(field)
  })

  return {
    form,
    formRef,
    submit,
    blurNumber,
    saving,
    error,
    baseline,
    reloadSettings,
  }
}

export function useSettingsChanges(
  setData: InertiaFormProps<Settings>["setData"],
) {
  const changeNumber = useEventCallback(function changeNumber(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    const name = numbers.find(
      (item) => item.name === event.currentTarget.id,
    )?.name

    if (name) setData(name, event.currentTarget.valueAsNumber)
  })

  const changeSelect = useEventCallback(function changeSelect({
    name,
    value,
  }: SettingsSelectChange) {
    const option = selectOptions[name].find((item) => item.value === value)

    if (option) setData(name, option.value)
  })

  const changeSwitch = useEventCallback(function changeSwitch(
    name: SwitchName,
    checked: boolean,
  ) {
    setData(name, checked)
  })

  return { changeNumber, changeSelect, changeSwitch }
}

export function SettingsForm({
  settings,
  children,
}: {
  settings: Settings
  children: ReactNode
}) {
  const {
    form,
    formRef,
    submit,
    blurNumber,
    saving,
    error,
    baseline,
    reloadSettings,
  } = useSettingsForm({ settings })

  const { changeNumber, changeSelect, changeSwitch } = useSettingsChanges(
    form.setData,
  )

  const changedElsewhere = JSON.stringify(settings) !== JSON.stringify(baseline)

  const hasUnsavedChanges =
    JSON.stringify(form.data) !== JSON.stringify(baseline)

  let message = "Changes apply when you save."

  if (hasUnsavedChanges) message = "Unsaved changes."

  if (changedElsewhere) message = "Settings changed elsewhere."

  return (
    <>
      <form
        id="workspace-preferences"
        ref={formRef}
        noValidate
        onSubmit={submit}
      >
        <Stack spacing="relaxed">
          {[
            {
              title: "Timer",
              id: "settings-timer",
              description: "Set the length of your focus sessions and breaks.",
              fields: numbers.slice(0, 4),
            },
            {
              title: "Sound",
              id: "settings-sound",
              description: "Choose session alerts and background audio.",
              fields: numbers.slice(4, 7),
            },
          ].map((group) => (
            <Card
              key={group.title}
              render={
                <section id={group.id} aria-labelledby={`${group.id}-title`} />
              }
            >
              <CardHeader separator>
                <Heading
                  id={`${group.id}-title`}
                  render={<h2>{group.title}</h2>}
                />
                <CardDescription>{group.description}</CardDescription>
              </CardHeader>
              <CardPanel>
                <Grid variant="workspace">
                  {group.fields.map((field) => (
                    <NumberField
                      key={field.name}
                      {...field}
                      value={form.data[field.name]}
                      error={form.errors[field.name]}
                      onBlur={blurNumber}
                      onChange={changeNumber}
                    />
                  ))}
                  {group.title === "Sound" && (
                    <>
                      <SettingsSelect
                        name="alarm"
                        label="Alarm"
                        value={form.data.alarm}

                        onChange={changeSelect}
                      />

                      <SettingsSelect
                        name="focus_sound"
                        label="Focus sound"
                        value={form.data.focus_sound}

                        onChange={changeSelect}
                      />
                    </>
                  )}
                </Grid>
              </CardPanel>
            </Card>
          ))}
          <Card
            render={
              <section
                id="settings-appearance"
                aria-labelledby="settings-appearance-title"
              />
            }
          >
            <CardHeader separator>
              <Heading
                id="settings-appearance-title"
                render={<h2>Appearance &amp; display</h2>}
              />
              <CardDescription>
                Choose colors, theme, and how dates and times appear.
              </CardDescription>
            </CardHeader>
            <CardPanel>
              <Grid variant="workspace">
                {colors.map(({ name, label }) => (
                  <SettingsSelect
                    key={name}
                    name={name}
                    label={label}
                    value={form.data[name]}

                    onChange={changeSelect}
                  />
                ))}

                <SettingsSelect
                  name="theme"
                  label="Theme"
                  value={form.data.theme}

                  onChange={changeSelect}
                />

                <SettingsSelect
                  name="week_start"
                  label="First day of week"
                  value={form.data.week_start}

                  onChange={changeSelect}
                />

                <SettingsSelect
                  name="hour_format"
                  label="Time format"
                  value={form.data.hour_format}

                  onChange={changeSelect}
                />
              </Grid>
            </CardPanel>
          </Card>
          <Card
            render={
              <section
                id="settings-behavior"
                aria-labelledby="settings-behavior-title"
              />
            }
          >
            <CardHeader separator>
              <Heading
                id="settings-behavior-title"
                render={<h2>Automation &amp; reminders</h2>}
              />
              <CardDescription>
                Choose what happens between sessions and when to be notified.
              </CardDescription>
            </CardHeader>
            <CardPanel>
              <Stack spacing="relaxed">
                <Grid variant="workspace">
                  {numbers.slice(7).map((field) => (
                    <NumberField
                      key={field.name}
                      {...field}
                      value={form.data[field.name]}
                      error={form.errors[field.name]}
                      onBlur={blurNumber}
                      onChange={changeNumber}
                    />
                  ))}
                </Grid>
                <Grid>
                  {switches.map(({ name, label }) => (
                    <SettingSwitch
                      key={name}
                      name={name}
                      label={label}
                      checked={form.data[name]}
                      onChange={changeSwitch}
                    />
                  ))}
                </Grid>
                <NotificationPermission />
              </Stack>
            </CardPanel>
          </Card>
        </Stack>
      </form>
      {children}
      <Box variant="settingsSave">
        <Stack spacing="compact">
          {error && (
            <Text role="alert" tone="destructive">
              {error}
            </Text>
          )}
          <Stack spacing="compact">
            {changedElsewhere && (
              <Text>
                Reload to use the current settings. Your draft stays here until
                you reload.
              </Text>
            )}
            <HStack layout="spread">
              <Stack spacing="compact">
                <Text variant="label">Workspace preferences</Text>
                <output aria-live="polite">{message}</output>
              </Stack>
              <HStack layout="actions">
                {changedElsewhere && (
                  <Button
                    type="button"
                    variant="outline"

                    onClick={reloadSettings}
                    disabled={saving}
                  >
                    Reload settings
                  </Button>
                )}
                <Button
                  type="submit"
                  form="workspace-preferences"
                  loading={saving}
                  disabled={changedElsewhere}
                >
                  Save settings
                </Button>
              </HStack>
            </HStack>
          </Stack>
        </Stack>
      </Box>
    </>
  )
}

type SwitchName = (typeof switches)[number]["name"]

export function SettingSwitch({
  name,
  label,
  checked,
  onChange,
}: {
  name: SwitchName
  label: string
  checked: boolean
  onChange: (name: SwitchName, checked: boolean) => void
}) {
  const change = useEventCallback(function handleChange(value: boolean) {
    onChange(name, value)
  })

  return (
    <Field layout="switch">
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <Switch id={name} checked={checked} onCheckedChange={change} />
    </Field>
  )
}

export function SettingsSelect({
  name,
  label,
  value,
  onChange,
}: {
  name: SelectSettingName
  label: string
  value: Settings[SelectSettingName]
  onChange: (input: SettingsSelectChange) => void
}) {
  const items: readonly { label: string; value: string }[] = selectOptions[name]

  const changeValue = useEventCallback(function selectValue(
    value: string | null,
  ) {
    onChange({ name, value })
  })

  return (
    <Field>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <Select
        name={name}
        value={value}
        items={items}
        onValueChange={changeValue}
      >
        <SelectTrigger id={name}>
          <SelectValue />
        </SelectTrigger>
        <SelectPopup>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectPopup>
      </Select>
    </Field>
  )
}

export function NumberField({
  name,
  label,
  min,
  max,
  value,
  error,
  onBlur,
  onChange,
}: {
  name: string
  label: string
  min: number
  max: number
  value: number
  error: string | undefined
  onBlur: (event: FocusEvent<HTMLInputElement>) => void
  onChange: (event: ChangeEvent<HTMLInputElement>) => void
}) {
  return (
    <Field invalid={Boolean(error)}>
      <FieldLabel htmlFor={name}>
        {label} ({min}–{max})
      </FieldLabel>
      <Input
        id={name}
        type="number"
        min={min}
        max={max}
        step={1}
        value={Number.isNaN(value) ? "" : value}
        onBlur={onBlur}
        onChange={onChange}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${name}-error` : undefined}
      />
      <FieldError id={`${name}-error`} match={Boolean(error)}>
        {error}
      </FieldError>
    </Field>
  )
}

export function NotificationPermission() {
  const [permission, setPermission] = useState<string | null>(null)

  const [requestPermission] = useState(function createPermissionHandler() {
    return async function requestPermission() {
      try {
        const result = await requestFocusNotificationPermission()

        const messages = {
          unsupported: "Notifications are not supported in this browser.",
          granted: "Notification permission granted.",
          denied:
            "Notification permission denied. Change browser permissions to allow notifications.",
          default: "Notification permission was not granted.",
        }

        setPermission(messages[result])
      } catch {
        setPermission("Could not request notification permission.")
      }
    }
  })

  return (
    <>
      <Button type="button" variant="outline" onClick={requestPermission}>
        Request notification permission
      </Button>
      {permission && <output>{permission}</output>}
    </>
  )
}
