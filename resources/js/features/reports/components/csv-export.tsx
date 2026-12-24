import type { FormEvent } from "react"

import { useForm } from "@inertiajs/react"
import { DownloadIcon } from "lucide-react"
import { useState } from "react"

import type { DateRange } from "@/features/focus/reports"
import type { Session } from "@/features/focus/schema"

import { DatePicker } from "@/components/date-picker"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Form } from "@/components/ui/form"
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
import { exportSessionsCsv } from "@/features/focus/reports"
import { isReportDate } from "@/features/reports/schema"
import { useEventCallback } from "@/hooks/use-event-callback"
import { downloadText } from "@/lib/download"
import { localDateText } from "@/lib/local-date"

const unitItems = [
  { value: "minutes", label: "Minutes" },
  { value: "hours", label: "Hours" },
]

const delimiterItems = [
  { value: "comma", label: "Comma" },
  { value: "tab", label: "Tab" },
]

export function CsvExport({
  sessions,
  range,
}: {
  sessions: readonly Session[]
  range: DateRange
}) {
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" />}>
        <DownloadIcon size={18} aria-hidden="true" /> Download report
      </DialogTrigger>
      {open && (
        <CsvExportForm
          sessions={sessions}
          range={range}
          onOpenChange={setOpen}
        />
      )}
    </Dialog>
  )
}

export function CsvExportForm({
  sessions,
  range,
  onOpenChange,
}: {
  sessions: readonly Session[]
  range: DateRange
  onOpenChange: (open: boolean) => void
}) {
  const [error, setError] = useState<string | null>(null)

  const form = useForm<{
    from: string
    to: string
    includeTask: boolean
    unit: "minutes" | "hours"
    delimiter: "comma" | "tab"
  }>({
    from: localDateText(new Date(range.startMs)),
    to: localDateText(new Date(range.endMs - 1)),
    includeTask: true,
    unit: "minutes",
    delimiter: "comma",
  })

  function download() {
    const value = form.data
    setError(null)

    try {
      const start = new Date(`${value.from}T00:00:00`)
      const end = new Date(`${value.to}T00:00:00`)
      end.setDate(end.getDate() + 1)

      const content = exportSessionsCsv(sessions, {
        startMs: start.getTime(),
        endMs: end.getTime(),
        includeTask: value.includeTask,
        unit: value.unit,
        delimiter: value.delimiter,
      })

      downloadText({
        content: `\uFEFF${content}`,
        filename: `focus-${value.from}-${value.to}.csv`,
        contentType: "text/csv;charset=utf-8",
      })
      onOpenChange(false)
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The report could not be downloaded",
      )
    }
  }

  function validate(field?: "from" | "to") {
    const errors: Partial<Record<"from" | "to", string>> = {}

    if (!isReportDate(form.data.from)) errors.from = "Enter a valid date"

    if (!isReportDate(form.data.to)) errors.to = "Enter a valid date"
    else if (isReportDate(form.data.from) && form.data.from > form.data.to)
      errors.to = "Choose an end date on or after the start date"

    if (field) {
      form.clearErrors(field)

      if (errors[field]) form.setError(field, errors[field])
    } else {
      form.clearErrors()
      form.setError(errors)
    }

    return Object.keys(errors).length === 0
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const element = event.currentTarget

    if (validate()) download()
    else
      setTimeout(
        () =>
          element.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
        0,
      )
  }

  function changeFrom(value: string) {
    form.setData("from", value)
  }

  function changeTo(value: string) {
    form.setData("to", value)
  }

  function changeUnit(value: string | null) {
    if (value === null) return
    form.setData("unit", value === "hours" ? "hours" : "minutes")
  }

  function changeDelimiter(value: string | null) {
    if (value === null) return
    form.setData("delimiter", value === "tab" ? "tab" : "comma")
  }

  function changeIncludeTask(value: boolean) {
    form.setData("includeTask", value)
  }

  function cancel() {
    onOpenChange(false)
  }

  const submitEvent = useEventCallback(submit)
  const changeFromEvent = useEventCallback(changeFrom)
  const changeToEvent = useEventCallback(changeTo)
  const changeUnitEvent = useEventCallback(changeUnit)
  const changeDelimiterEvent = useEventCallback(changeDelimiter)
  const cancelEvent = useEventCallback(cancel)
  const changeIncludeTaskEvent = useEventCallback(changeIncludeTask)

  const blurFrom = useEventCallback(function blurFromField() {
    validate("from")
  })

  const blurTo = useEventCallback(function blurToField() {
    validate("to")
  })

  return (
    <DialogPopup render={<Form noValidate onSubmit={submitEvent} />}>
      <DialogHeader>
        <DialogTitle>Download focus report</DialogTitle>
      </DialogHeader>
      <DialogPanel>
        <Stack>
          <Field invalid={Boolean(form.errors.from)}>
            <FieldLabel htmlFor="export-from">From</FieldLabel>
            <DatePicker
              id="export-from"
              clearable
              value={form.data.from}
              onChange={changeFromEvent}
              onBlur={blurFrom}
              invalid={Boolean(form.errors.from)}
              describedBy="export-from-error"
            />
            <FieldError
              id="export-from-error"
              match={Boolean(form.errors.from)}
            >
              {form.errors.from}
            </FieldError>
          </Field>
          <Field invalid={Boolean(form.errors.to)}>
            <FieldLabel htmlFor="export-to">Through</FieldLabel>
            <DatePicker
              id="export-to"
              clearable
              value={form.data.to}
              onChange={changeToEvent}
              onBlur={blurTo}
              invalid={Boolean(form.errors.to)}
              describedBy="export-to-error"
            />
            <FieldError id="export-to-error" match={Boolean(form.errors.to)}>
              {form.errors.to}
            </FieldError>
          </Field>
          <Field>
            <FieldLabel htmlFor="export-task">Include task names</FieldLabel>
            <Switch
              id="export-task"
              checked={form.data.includeTask}
              onCheckedChange={changeIncludeTaskEvent}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="export-unit">Focus time unit</FieldLabel>
            <Select
              value={form.data.unit}
              onValueChange={changeUnitEvent}
              items={unitItems}
            >
              <SelectTrigger id="export-unit">
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value="minutes">Minutes</SelectItem>
                <SelectItem value="hours">Hours</SelectItem>
              </SelectPopup>
            </Select>
          </Field>
          <Field>
            <FieldLabel htmlFor="export-delimiter">Delimiter</FieldLabel>
            <Select
              value={form.data.delimiter}
              onValueChange={changeDelimiterEvent}
              items={delimiterItems}
            >
              <SelectTrigger id="export-delimiter">
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                <SelectItem value="comma">Comma</SelectItem>
                <SelectItem value="tab">Tab</SelectItem>
              </SelectPopup>
            </Select>
          </Field>
          <Text size="small" tone="muted">
            Exports use your local dates and the current project filter.
            Spreadsheet formulas in names are escaped.
          </Text>
          {error && (
            <Text role="alert" tone="destructive">
              {error}
            </Text>
          )}
        </Stack>
      </DialogPanel>
      <DialogFooter>
        <Button variant="outline" onClick={cancelEvent}>
          Cancel
        </Button>
        <Button type="submit">Download CSV</Button>
      </DialogFooter>
    </DialogPopup>
  )
}
