import type { FocusEvent } from "react"
import type { ChangeEvent, FormEvent, MouseEvent, RefObject } from "react"

import { useForm } from "@inertiajs/react"
import { nanoid } from "nanoid"
import { useRef, useState } from "react"

import type { Project, Template } from "@/features/focus/schema"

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
import { saveTemplate, useWorkspaceMutationOwner } from "@/features/focus/store"
import { useEventCallback } from "@/hooks/use-event-callback"

interface TemplateFormProps {
  finalFocus: RefObject<HTMLButtonElement | null>
  template: Template
  projects: Project[]
  expected: Template | null
  onOpenChange: (open: boolean) => void
}

export function useTemplateForm({
  template,
  expected,
  onOpenChange,
}: Pick<TemplateFormProps, "template" | "expected" | "onOpenChange">) {
  const owner = useWorkspaceMutationOwner()
  const formRef = useRef<HTMLFormElement>(null)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const [taskKeys, setTaskKeys] = useState(() =>
    template.tasks.map(() => nanoid()),
  )

  const form = useForm(template)

  function validateName() {
    const value = form.data.name.trim()

    const message = !value
      ? "Enter a name"
      : value.length > 500
        ? "Use at most 500 characters"
        : ""

    if (message) form.setError("name", message)
    else form.clearErrors("name")

    return !message
  }

  function validateTask(index: number, field: "title" | "note" | "estimate") {
    const task = form.data.tasks[index]

    if (!task) return true
    let message = ""

    if (field === "title")
      message = !task.title.trim()
        ? "Enter a name"
        : task.title.trim().length > 500
          ? "Use at most 500 characters"
          : ""

    if (field === "note" && task.note.length > 10000)
      message = "Use at most 10,000 characters"

    if (
      field === "estimate" &&
      (!Number.isInteger(task.estimate) ||
        task.estimate < 1 ||
        task.estimate > 10000)
    )
      message = "Enter a whole number from 1 to 10,000"
    const key = `tasks.${index}.${field}` as const

    if (message) form.setError(key, message)
    else form.clearErrors(key)

    return !message
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (pending) return
    let valid = validateName()
    form.data.tasks.forEach((_, index) => {
      if (!validateTask(index, "title")) valid = false

      if (!validateTask(index, "note")) valid = false

      if (!validateTask(index, "estimate")) valid = false
    })

    if (!valid) {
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
      await saveTemplate({ template: form.data, expected }, { owner })
      onOpenChange(false)
      toastManager.add({
        title: expected ? "Template updated" : "Template added",
        type: "success",
      })
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not save the template",
      )
    } finally {
      setPending(false)
    }
  }

  function changeName(event: ChangeEvent<HTMLInputElement>) {
    form.setData("name", event.currentTarget.value)
  }

  function blurTask(event: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) {
    const match = /^template-task-(\d+)-(title|note|estimate)$/.exec(
      event.currentTarget.id,
    )

    const field = match?.[2]

    if (
      match &&
      (field === "title" || field === "note" || field === "estimate")
    )
      validateTask(Number(match[1]), field)
  }

  function changeTaskText(
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) {
    const match = /^template-task-(\d+)-(title|note)$/.exec(
      event.currentTarget.id,
    )

    if (!match) return
    const index = Number(match[1])
    const value = event.currentTarget.value
    form.setData(
      "tasks",
      form.data.tasks.map((task, itemIndex) =>
        itemIndex === index ? { ...task, [match[2]]: value } : task,
      ),
    )
  }

  function changeEstimate(event: ChangeEvent<HTMLInputElement>) {
    const match = /^template-task-(\d+)-estimate$/.exec(event.currentTarget.id)

    if (!match) return
    const index = Number(match[1])
    const value = event.currentTarget.valueAsNumber
    form.setData(
      "tasks",
      form.data.tasks.map((task, itemIndex) =>
        itemIndex === index ? { ...task, estimate: value } : task,
      ),
    )
  }

  function changeProject(index: number, value: string | null) {
    form.setData(
      "tasks",
      form.data.tasks.map((task, itemIndex) =>
        itemIndex === index ? { ...task, project_id: value } : task,
      ),
    )
  }

  function removeTask(event: MouseEvent<HTMLButtonElement>) {
    const index = Number(event.currentTarget.value)
    setTaskKeys((keys) => keys.filter((_, itemIndex) => itemIndex !== index))
    form.setData(
      "tasks",
      form.data.tasks.filter((_, itemIndex) => itemIndex !== index),
    )
    const errors = form.errors
    form.data.tasks.forEach((_, itemIndex) => {
      for (const field of ["title", "note", "estimate"] as const) {
        const key = `tasks.${itemIndex}.${field}` as const
        form.clearErrors(key)

        if (itemIndex >= index) {
          const next = errors[`tasks.${itemIndex + 1}.${field}`]

          if (next) form.setError(key, next)
        } else if (errors[key]) form.setError(key, errors[key])
      }
    })
  }

  function addTask() {
    setTaskKeys((keys) => [...keys, nanoid()])
    form.setData("tasks", [
      ...form.data.tasks,
      { title: "", note: "", estimate: 1, project_id: null },
    ])
  }

  function cancel() {
    onOpenChange(false)
  }

  return {
    form,
    events: {
      submit,
      changeName,
      changeTaskText,
      changeEstimate,
      changeProject,
      removeTask,
      addTask,
      cancel,
      validateName,
      blurTask,
    },
    formRef,
    error,
    taskKeys,
    pending,
  }
}

export function TemplateProjectSelect({
  index,
  projects,
  value,
  onChange,
}: {
  index: number
  projects: Project[]
  value: string | null
  onChange: (index: number, value: string | null) => void
}) {
  const changeValue = useEventCallback(function selectValue(
    value: string | null,
  ) {
    if (value !== null) onChange(index, value || null)
  })

  const availableProjects = projects.filter((project) => !project.archived)
  const selectedProject = projects.find((project) => project.id === value)

  return (
    <Field>
      <FieldLabel htmlFor={`template-task-${index}-project`}>
        Task {index + 1} project
      </FieldLabel>
      <Select value={value ?? ""} onValueChange={changeValue}>
        <SelectTrigger id={`template-task-${index}-project`}>
          <SelectValue>
            {selectedProject?.name ?? "No project"}
            {selectedProject?.archived ? " (archived)" : null}
          </SelectValue>
        </SelectTrigger>
        <SelectPopup>
          <SelectItem value="">No project</SelectItem>
          {availableProjects.map((project) => (
            <SelectItem key={project.id} value={project.id}>
              {project.name}
            </SelectItem>
          ))}
        </SelectPopup>
      </Select>
    </Field>
  )
}

export function TemplateForm(props: TemplateFormProps) {
  const { form, events, formRef, error, taskKeys, pending } =
    useTemplateForm(props)

  const { projects, onOpenChange, finalFocus } = props

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogPopup
        finalFocus={finalFocus}
        render={<form ref={formRef} noValidate onSubmit={events.submit} />}
      >
        <DialogHeader>
          <DialogTitle>Template</DialogTitle>
          <DialogDescription>
            Save a named collection of tasks.
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <Stack>
            <Field invalid={!!form.errors.name}>
              <FieldLabel htmlFor="template-name">Template name</FieldLabel>
              <Input
                id="template-name"
                value={form.data.name}
                onBlur={events.validateName}
                onChange={events.changeName}
                aria-invalid={!!form.errors.name}
                aria-describedby={
                  form.errors.name ? "template-name-error" : undefined
                }
              />
              <FieldMessages
                id="template-name-error"
                error={form.errors.name}
              />
            </Field>
            <Stack>
              {form.data.tasks.map((task, index) => {
                const titleError = form.errors[`tasks.${index}.title`]
                const noteError = form.errors[`tasks.${index}.note`]
                const estimateError = form.errors[`tasks.${index}.estimate`]

                return (
                  <fieldset key={taskKeys[index]}>
                    <legend>Task {index + 1}</legend>
                    <Stack>
                      <Field invalid={!!titleError}>
                        <FieldLabel htmlFor={`template-task-${index}-title`}>
                          Task {index + 1} title
                        </FieldLabel>
                        <Input
                          id={`template-task-${index}-title`}
                          value={task.title}
                          onBlur={events.blurTask}
                          onChange={events.changeTaskText}
                          aria-invalid={!!titleError}
                          aria-describedby={
                            titleError
                              ? `template-task-${index}-title-error`
                              : undefined
                          }
                        />
                        <FieldMessages
                          id={`template-task-${index}-title-error`}
                          error={titleError}
                        />
                      </Field>
                      <Field invalid={!!noteError}>
                        <FieldLabel htmlFor={`template-task-${index}-note`}>
                          Task {index + 1} note
                        </FieldLabel>
                        <Textarea
                          id={`template-task-${index}-note`}
                          value={task.note}
                          onBlur={events.blurTask}
                          onChange={events.changeTaskText}
                          aria-invalid={!!noteError}
                          aria-describedby={
                            noteError
                              ? `template-task-${index}-note-error`
                              : undefined
                          }
                        />
                        <FieldMessages
                          id={`template-task-${index}-note-error`}
                          error={noteError}
                        />
                      </Field>
                      <Field invalid={!!estimateError}>
                        <FieldLabel htmlFor={`template-task-${index}-estimate`}>
                          Task {index + 1} estimated sessions
                        </FieldLabel>
                        <Input
                          id={`template-task-${index}-estimate`}
                          type="number"
                          min={1}
                          max={10000}
                          value={
                            Number.isNaN(task.estimate) ? "" : task.estimate
                          }
                          onBlur={events.blurTask}
                          onChange={events.changeEstimate}
                          aria-invalid={!!estimateError}
                          aria-describedby={
                            estimateError
                              ? `template-task-${index}-estimate-error`
                              : undefined
                          }
                        />
                        <FieldMessages
                          id={`template-task-${index}-estimate-error`}
                          error={estimateError}
                        />
                      </Field>
                      <TemplateProjectSelect
                        index={index}
                        projects={projects}
                        value={task.project_id}
                        onChange={events.changeProject}
                      />
                      <Button
                        type="button"
                        variant="outline"
                        value={index}
                        onClick={events.removeTask}
                      >
                        Remove task {index + 1}
                      </Button>
                    </Stack>
                  </fieldset>
                )
              })}
              <Button type="button" variant="outline" onClick={events.addTask}>
                Add task
              </Button>
            </Stack>
            {error && <Text role="alert">{error}</Text>}
          </Stack>
        </DialogPanel>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={events.cancel}>
            Cancel
          </Button>
          <Button type="submit" loading={pending}>
            Save template
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  )
}
