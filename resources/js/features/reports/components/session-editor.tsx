import type { ChangeEvent, FormEvent } from "react"

import { useForm } from "@inertiajs/react"
import { nanoid } from "nanoid"
import { useState } from "react"

import type { Project, Session } from "@/features/focus/schema"

import { DatePicker } from "@/components/date-picker"
import { Button } from "@/components/ui/button"
import {
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import { Form } from "@/components/ui/form"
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
import { Text } from "@/components/ui/text"
import { toastManager } from "@/components/ui/toast"
import { saveSession, useWorkspaceMutationOwner } from "@/features/focus/store"
import { isReportDate } from "@/features/reports/schema"
import { useEventCallback } from "@/hooks/use-event-callback"
import { localDateText } from "@/lib/local-date"

interface SessionEntry {
  date: string
  title: string
  minutes: number
  project: string
  start: string
  end: string
}

function localTimeInputValue(date: Date) {
  return `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`
}

function sessionEntryTiming({
  value,
  initialValues,
  session,
}: {
  value: SessionEntry
  initialValues: SessionEntry
  session: Session | null
}) {
  let startedAtMs = session?.started_at_ms

  if (
    startedAtMs === undefined ||
    value.date !== initialValues.date ||
    value.start !== initialValues.start
  ) {
    const start = new Date(`${value.date}T${value.start || "12:00"}:00`)
    startedAtMs = start.getTime()

    if (!Number.isFinite(startedAtMs) || localDateText(start) !== value.date)
      throw new Error("Enter a valid local date and time")

    if (value.start && localTimeInputValue(start) !== value.start)
      throw new Error("This local time does not exist in your time zone")
  }

  let durationSeconds = session?.duration_seconds

  if (value.end) {
    const end = new Date(`${value.date}T${value.end}:00`)
    durationSeconds = Math.round((end.getTime() - startedAtMs) / 1000)
  } else if (
    durationSeconds === undefined ||
    value.minutes !== initialValues.minutes
  ) {
    durationSeconds = value.minutes * 60
  }

  return { startedAtMs, durationSeconds }
}

function sessionProjectItems(
  projects: readonly Project[],
  session: Session | null,
) {
  const sessionProjectId = session?.project_id ?? null
  const sessionProjectName = session?.project_name ?? ""

  const projectItems = [
    { value: "", label: "No project" },
    ...projects
      .values()
      .filter((project) => !project.archived || project.id === sessionProjectId)
      .map((project) => ({
        value: project.id,
        label:
          project.id === sessionProjectId
            ? sessionProjectName || project.name
            : project.name,
      }))
      .toArray(),
  ]

  if (
    sessionProjectId !== null &&
    !projectItems.some((item) => item.value === sessionProjectId)
  ) {
    projectItems.push({
      value: sessionProjectId,
      label: sessionProjectName || "Deleted project",
    })
  }

  return projectItems
}

function sessionEntryErrors(value: SessionEntry, initialMinutes: number) {
  const errors: Partial<Record<keyof SessionEntry, string>> = {}

  if (!isReportDate(value.date)) errors.date = "Enter a valid date"

  if (!value.title.trim()) errors.title = "Enter a task name"
  else if (value.title.trim().length > 500)
    errors.title = "Enter at most 500 characters"

  if (!Number.isInteger(value.minutes) || value.minutes < 1)
    errors.minutes = "Enter at least 1 minute"
  else if (value.minutes > 1440 && value.minutes !== initialMinutes)
    errors.minutes = "Enter at most 1440 minutes"

  if (value.end && (!value.start || value.end <= value.start))
    errors.end = "End time must be after the start time on the same day"

  return errors
}

export function SessionEditor({
  openingId,
  session,
  projects,
  date,
  onClose,
}: {
  openingId: string
  session: Session | null
  projects: readonly Project[]
  date: string
  onClose: (id: string) => void
}) {
  const projectItems = sessionProjectItems(projects, session)

  const owner = useWorkspaceMutationOwner()
  const [error, setError] = useState<string | null>(null)
  const initialDate = session ? new Date(session.started_at_ms) : null

  const initialValues = {
    date: initialDate ? localDateText(initialDate) : date,
    title: session?.task_title ?? "",
    minutes: session
      ? Math.max(1, Math.round(session.duration_seconds / 60))
      : 25,
    project: session?.project_id ?? "",
    start: initialDate ? localTimeInputValue(initialDate) : "",
    end: "",
  }

  const form = useForm(initialValues)
  const [pending, setPending] = useState(false)

  async function save() {
    const value = form.data
    setPending(true)
    setError(null)

    try {
      const { startedAtMs, durationSeconds } = sessionEntryTiming({
        value,
        initialValues,
        session,
      })

      await saveSession(
        {
          expected: session,
          session: {
            id: session?.id ?? nanoid(),
            task_id: session?.task_id ?? null,
            task_title: value.title.trim(),
            project_id:
              session && value.project === initialValues.project
                ? session.project_id
                : value.project || null,
            started_at_ms: startedAtMs,
            duration_seconds: durationSeconds,
            completed: session?.completed ?? false,
          },
        },
        { owner },
      )
      onClose(openingId)
      toastManager.add({
        title: session ? "Focus record updated" : "Focus record added",
        type: "success",
      })
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The focus record could not be saved",
      )
    } finally {
      setPending(false)
    }
  }

  function validate(field?: keyof SessionEntry) {
    const errors = sessionEntryErrors(form.data, initialValues.minutes)

    if (field) {
      form.clearErrors(field)

      if (errors[field]) form.setError(field, errors[field])
    } else {
      form.clearErrors()
      form.setError(errors)
    }

    return Object.keys(errors).length === 0
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const element = event.currentTarget

    if (pending) return

    if (validate()) await save()
    else
      setTimeout(
        () =>
          element.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
        0,
      )
  }

  function changeDate(value: string) {
    form.setData("date", value)
  }

  function changeTitle(event: ChangeEvent<HTMLInputElement>) {
    form.setData("title", event.currentTarget.value)
  }

  function changeProject(value: string | null) {
    if (value !== null) form.setData("project", value)
  }

  function changeStart(event: ChangeEvent<HTMLInputElement>) {
    form.setData("start", event.currentTarget.value)
  }

  function changeEnd(event: ChangeEvent<HTMLInputElement>) {
    form.setData("end", event.currentTarget.value)
  }

  function changeMinutes(event: ChangeEvent<HTMLInputElement>) {
    form.setData("minutes", Number(event.currentTarget.value))
  }

  function cancel() {
    onClose(openingId)
  }

  const submitEvent = useEventCallback(submit)
  const changeDateEvent = useEventCallback(changeDate)
  const changeTitleEvent = useEventCallback(changeTitle)
  const changeProjectEvent = useEventCallback(changeProject)
  const changeStartEvent = useEventCallback(changeStart)
  const changeEndEvent = useEventCallback(changeEnd)
  const changeMinutesEvent = useEventCallback(changeMinutes)
  const cancelEvent = useEventCallback(cancel)

  const blurDate = useEventCallback(function blurDateField() {
    validate("date")
  })

  const blurTitle = useEventCallback(function blurTitleField() {
    validate("title")
  })

  const blurEnd = useEventCallback(function blurEndField() {
    validate("end")
  })

  const blurMinutes = useEventCallback(function blurMinutesField() {
    validate("minutes")
  })

  return (
    <DialogPopup render={<Form noValidate onSubmit={submitEvent} />}>
      <DialogHeader>
        <DialogTitle>
          {session ? "Edit focus record" : "Add focus time"}
        </DialogTitle>
      </DialogHeader>
      <DialogPanel>
        <Stack>
          <Field invalid={Boolean(form.errors.date)}>
            <FieldLabel htmlFor="session-date">Date</FieldLabel>
            <DatePicker
              id="session-date"
              clearable
              value={form.data.date}
              onChange={changeDateEvent}
              onBlur={blurDate}
              invalid={Boolean(form.errors.date)}
              describedBy="session-date-error"
            />
            <FieldError
              id="session-date-error"
              match={Boolean(form.errors.date)}
            >
              {form.errors.date}
            </FieldError>
          </Field>
          <Field invalid={Boolean(form.errors.title)}>
            <FieldLabel htmlFor="session-title">Task name</FieldLabel>
            <Input
              id="session-title"
              value={form.data.title}
              onChange={changeTitleEvent}
              onBlur={blurTitle}
              aria-invalid={Boolean(form.errors.title)}
              aria-describedby="session-title-error"
              maxLength={500}
            />
            <FieldError
              id="session-title-error"
              match={Boolean(form.errors.title)}
            >
              {form.errors.title}
            </FieldError>
          </Field>
          <Field>
            <FieldLabel htmlFor="session-project">Project</FieldLabel>
            <Select
              value={form.data.project}
              onValueChange={changeProjectEvent}
              items={projectItems}
            >
              <SelectTrigger id="session-project">
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                {projectItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          </Field>
          <HStack layout="row">
            <Field>
              <FieldLabel htmlFor="session-start">
                Start time (optional)
              </FieldLabel>
              <Input
                id="session-start"
                type="time"
                value={form.data.start}
                onChange={changeStartEvent}
              />
            </Field>
            <Field invalid={Boolean(form.errors.end)}>
              <FieldLabel htmlFor="session-end">End time (optional)</FieldLabel>
              <Input
                id="session-end"
                type="time"
                value={form.data.end}
                onChange={changeEndEvent}
                onBlur={blurEnd}
                aria-invalid={Boolean(form.errors.end)}
                aria-describedby="session-end-error"
              />
              <FieldError
                id="session-end-error"
                match={Boolean(form.errors.end)}
              >
                {form.errors.end}
              </FieldError>
            </Field>
          </HStack>
          <Field invalid={Boolean(form.errors.minutes)}>
            <FieldLabel htmlFor="session-minutes">Focus minutes</FieldLabel>
            <Input
              id="session-minutes"
              type="number"
              min={1}
              max={1440}
              value={form.data.minutes}
              onChange={changeMinutesEvent}
              onBlur={blurMinutes}
              aria-invalid={Boolean(form.errors.minutes)}
              aria-describedby="session-minutes-help session-minutes-error"
            />
            <Text id="session-minutes-help" size="small" tone="muted">
              Start and end times override minutes when both are set.
            </Text>
            <FieldError
              id="session-minutes-error"
              match={Boolean(form.errors.minutes)}
            >
              {form.errors.minutes}
            </FieldError>
          </Field>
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
        <Button type="submit" loading={pending}>
          Save focus record
        </Button>
      </DialogFooter>
    </DialogPopup>
  )
}
