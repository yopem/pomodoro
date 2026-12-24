import type { ChangeEvent, FormEvent } from "react"

import { useForm } from "@inertiajs/react"
import { nanoid } from "nanoid"
import { useRef, useState } from "react"

import type { Project, Task } from "@/features/focus/schema"

import { FieldMessages } from "@/components/field-messages"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldLabel } from "@/components/ui/field"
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
import { Textarea } from "@/components/ui/textarea"
import { toastManager } from "@/components/ui/toast"
import { saveTask, useWorkspaceMutationOwner } from "@/features/focus/store"
import { useEventCallback } from "@/hooks/use-event-callback"

export function TaskForm({
  openingId,
  task,
  currentTask,
  projects,
  onClose,
}: {
  openingId: string
  task: Task | null
  currentTask: Task | undefined
  projects: Project[]
  onClose: (id: string) => void
}) {
  const owner = useWorkspaceMutationOwner()
  const formRef = useRef<HTMLFormElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const form = useForm({
    title: task?.title ?? "",
    note: task?.note ?? "",
    estimate: String(task?.estimate ?? 1),
    project: task?.project_id ?? "",
  })

  function validate(field: "title" | "note" | "estimate") {
    const value = form.data[field]
    let message = ""

    if (field === "title")
      message = !value.trim()
        ? "Enter a task title"
        : value.trim().length > 500
          ? "Use at most 500 characters"
          : ""

    if (field === "note" && value.length > 10000)
      message = "Use at most 10,000 characters"

    if (field === "estimate")
      message = !/^[0-9]+$/.test(value)
        ? "Enter a whole number"
        : Number(value) < 1 || Number(value) > 10000
          ? "Enter a number from 1 to 10,000"
          : ""

    if (message) form.setError(field, message)
    else form.clearErrors(field)

    return !message
  }

  const blurTitle = useEventCallback(() => validate("title"))

  const blurNote = useEventCallback(() => validate("note"))

  const blurEstimate = useEventCallback(() => validate("estimate"))

  const submit = useEventCallback(async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()
    event.stopPropagation()

    if (pending) return
    const validTitle = validate("title")
    const validEstimate = validate("estimate")
    const validNote = validate("note")

    if (!validTitle || !validEstimate || !validNote) {
      requestAnimationFrame(() =>
        formRef.current
          ?.querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.focus(),
      )

      return
    }

    setError(null)
    setPending(true)

    try {
      if (task && JSON.stringify(task) !== JSON.stringify(currentTask)) {
        setError(
          "This task changed while you were editing. Close and reopen it before saving.",
        )

        return
      }

      await saveTask(
        {
          expected: task,
          task: {
            id: task?.id ?? nanoid(),
            title: form.data.title.trim(),
            note: form.data.note,
            estimate: Number(form.data.estimate),
            project_id: form.data.project || null,
            actual: task?.actual ?? 0,
            completed: task?.completed ?? false,
          },
        },
        { owner },
      )
      onClose(openingId)
      toastManager.add({
        title: task ? "Task updated" : "Task added",
        type: "success",
      })
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not save the task",
      )
    } finally {
      setPending(false)
    }
  })

  const close = useEventCallback(function handleClose() {
    onClose(openingId)
  })

  const changeOpen = useEventCallback(function handleChangeopen(open: boolean) {
    if (!open) close()
  })

  const changeTitle = useEventCallback(function handleChangetitle(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    form.setData("title", event.currentTarget.value)
  })

  const changeEstimate = useEventCallback(function handleChangeestimate(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    form.setData("estimate", event.currentTarget.value)
  })

  const changeNote = useEventCallback(function handleChangenote(
    event: ChangeEvent<HTMLTextAreaElement>,
  ) {
    form.setData("note", event.currentTarget.value)
  })

  const changeProject = useEventCallback(function handleChangeproject(
    value: string | null,
  ) {
    if (value !== null) form.setData("project", value)
  })

  const items = [
    { value: "", label: "No project" },
    ...projects
      .filter((project) => !project.archived || project.id === task?.project_id)
      .map((project) => ({
        value: project.id,
        label: `${project.name}${project.archived ? " (archived)" : ""}`,
      })),
  ]

  return (
    <Dialog open onOpenChange={changeOpen}>
      <DialogPopup render={<form ref={formRef} noValidate onSubmit={submit} />}>
        <DialogHeader>
          <DialogTitle>{task ? "Edit task" : "Add task"}</DialogTitle>
          <DialogDescription>
            Plan the work and the focus intervals it may need.
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <Stack>
            <Field invalid={!!form.errors.title}>
              <FieldLabel htmlFor="task-title">Task name</FieldLabel>
              <Input
                id="task-title"
                name="title"
                value={form.data.title}
                onBlur={blurTitle}
                onChange={changeTitle}
                aria-invalid={!!form.errors.title}
                aria-describedby={
                  form.errors.title ? "task-title-error" : undefined
                }
              />
              {form.errors.title && (
                <FieldMessages
                  id="task-title-error"
                  error={form.errors.title}
                />
              )}
            </Field>
            <Field invalid={!!form.errors.estimate}>
              <FieldLabel htmlFor="task-estimate">
                Estimated focus sessions
              </FieldLabel>
              <Input
                id="task-estimate"
                name="estimate"
                type="number"
                min={1}
                max={10000}
                step={1}
                value={form.data.estimate}
                onBlur={blurEstimate}
                onChange={changeEstimate}
                aria-invalid={!!form.errors.estimate}
                aria-describedby={
                  form.errors.estimate ? "task-estimate-error" : undefined
                }
              />
              {form.errors.estimate && (
                <FieldMessages
                  id="task-estimate-error"
                  error={form.errors.estimate}
                />
              )}
            </Field>
            <Field invalid={!!form.errors.note}>
              <FieldLabel htmlFor="task-note">Notes (optional)</FieldLabel>
              <Textarea
                id="task-note"
                name="note"
                rows={3}
                value={form.data.note}
                onBlur={blurNote}
                onChange={changeNote}
                aria-invalid={!!form.errors.note}
                aria-describedby={
                  form.errors.note ? "task-note-error" : undefined
                }
              />
              {form.errors.note && (
                <FieldMessages id="task-note-error" error={form.errors.note} />
              )}
            </Field>
            <Field>
              <FieldLabel htmlFor="task-project">Project (optional)</FieldLabel>
              <Select
                name="project"
                value={form.data.project}
                onValueChange={changeProject}
              >
                <SelectTrigger id="task-project">
                  <SelectValue>
                    {items.find((item) => item.value === form.data.project)
                      ?.label ?? "No project"}
                  </SelectValue>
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
            {error && <Text role="alert">{error}</Text>}
          </Stack>
        </DialogPanel>
        <DialogFooter>
          <Button variant="outline" onClick={close}>
            Cancel
          </Button>
          <Button type="submit" loading={pending}>
            Save task
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  )
}
