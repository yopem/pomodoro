import type { ChangeEvent, FormEvent } from "react"

import { useForm } from "@inertiajs/react"
import { ArchiveIcon, FolderIcon, PencilIcon, PlusIcon } from "lucide-react"
import { nanoid } from "nanoid"
import { startTransition, useActionState, useState } from "react"

import type { Project, Workspace } from "@/features/focus/schema"
import type { WorkspaceOwner } from "@/features/focus/store"

import { ConfirmAction } from "@/components/confirm-action"
import { FieldMessages } from "@/components/field-messages"
import { Badge } from "@/components/ui/badge"
import { Box } from "@/components/ui/box"
import { Button } from "@/components/ui/button"
import { Card, CardFooter, CardPanel } from "@/components/ui/card"
import { Container } from "@/components/ui/container"
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
} from "@/components/ui/empty"
import { Field, FieldLabel } from "@/components/ui/field"
import { Form } from "@/components/ui/form"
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
import { Text } from "@/components/ui/text"
import { toastManager } from "@/components/ui/toast"
import { ColorIndicator } from "@/features/focus/color-indicator"
import {
  deleteProject,
  saveProject,
  useFocusSnapshot,
  useWorkspaceMutationOwner,
} from "@/features/focus/store"
import { useEventCallback } from "@/hooks/use-event-callback"
import { formatFocusTime } from "@/lib/focus-time"

export function ProjectsRoute() {
  const { workspace, hydrated } = useFocusSnapshot((value) => value)
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Project | null>(null)

  const [events] = useState(function createProjectEvents() {
    function add() {
      setEditing(null)
      setOpen(true)
    }

    function close() {
      setOpen(false)
    }

    return { add, close }
  })

  return (
    <Box render={<main id="main" tabIndex={-1} />}>
      <Container variant="workspace">
        <Stack spacing="page">
          <HStack layout="pageHeader">
            <Stack spacing="compact">
              <Heading render={<h1>Projects</h1>} />
              <Text tone="muted">See where your focus goes.</Text>
            </Stack>
            <Button disabled={!hydrated} onClick={events.add}>
              <PlusIcon size={18} aria-hidden="true" /> Add project
            </Button>
          </HStack>
          {workspace.projects.length === 0 ? (
            <Card>
              <CardPanel>
                <Empty>
                  <EmptyHeader>
                    <EmptyMedia>
                      <FolderIcon size={32} aria-hidden="true" />
                    </EmptyMedia>
                    <Heading>Your projects start here</Heading>
                    <EmptyDescription>
                      Add a project, then assign tasks to track its focus time.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              </CardPanel>
            </Card>
          ) : (
            <Box render={<section aria-label="Project list" />}>
              <Grid variant="workspace">
                {workspace.projects.map((project) => {
                  const seconds = workspace.sessions.reduce(
                    (total, session) =>
                      total +
                      (session.project_id === project.id
                        ? session.duration_seconds
                        : 0),
                    0,
                  )

                  const tasks = workspace.tasks.filter(
                    (task) => task.project_id === project.id && !task.completed,
                  ).length

                  return (
                    <ProjectCard
                      key={project.id}
                      project={project}
                      workspace={workspace}
                      seconds={seconds}
                      tasks={tasks}
                      onEdit={setEditing}
                      onOpenChange={setOpen}
                    />
                  )
                })}
              </Grid>
            </Box>
          )}
        </Stack>
      </Container>
      <Dialog open={open} onOpenChange={setOpen}>
        {open && (
          <ProjectForm
            key={editing?.id ?? "new"}
            project={editing}
            onSaved={events.close}
          />
        )}
      </Dialog>
    </Box>
  )
}

async function removeProject(
  id: string,
  workspace: Workspace,
  owner: WorkspaceOwner,
) {
  const expected = workspace.projects.find((project) => project.id === id)

  if (!expected) throw new Error("The project could not be found")

  await deleteProject(
    { id, expected, expected_workspace: workspace },
    { owner },
  )
}

export function ProjectCard({
  project,
  workspace,
  seconds,
  tasks,
  onEdit,
  onOpenChange,
}: {
  project: Project
  workspace: Workspace
  seconds: number
  tasks: number
  onEdit: (project: Project) => void
  onOpenChange: (open: boolean) => void
}) {
  const owner = useWorkspaceMutationOwner()

  const [error, dispatch, pending] = useActionState(
    async (_previous: string | null) => {
      try {
        await saveProject(
          {
            expected: project,
            project: { ...project, archived: !project.archived },
          },
          { owner },
        )

        return null
      } catch (cause) {
        return cause instanceof Error
          ? cause.message
          : "The project could not be saved"
      }
    },
    null,
  )

  const edit = useEventCallback(() => {
    onEdit(project)
    onOpenChange(true)
  })

  const archive = useEventCallback(() => {
    startTransition(dispatch)
  })

  return (
    <Card>
      <CardPanel render={<Stack spacing="relaxed" />}>
        <HStack layout="spread">
          <HStack layout="row">
            <ColorIndicator color={project.color} />
            <Heading>{project.name}</Heading>
          </HStack>
          <Badge variant="secondary">
            {project.archived ? "Archived" : "Active"}
          </Badge>
        </HStack>
        <Stack spacing="compact">
          <Text size="small">{formatFocusTime(seconds)} focused</Text>
          <HStack layout="row">
            <Text size="small" tone="muted">
              {project.color}
            </Text>
            <Text size="small" tone="muted">
              {tasks} open {tasks === 1 ? "task" : "tasks"}
            </Text>
          </HStack>
        </Stack>
        {error && (
          <Text role="alert" tone="destructive">
            {error}
          </Text>
        )}
      </CardPanel>
      <CardFooter separator>
        <HStack layout="row">
          <Button
            variant="outline"

            disabled={pending}
            onClick={edit}
          >
            <PencilIcon size={16} aria-hidden="true" /> Edit
          </Button>
          <Button
            variant="ghost"

            disabled={pending}
            onClick={archive}
          >
            <ArchiveIcon size={16} aria-hidden="true" />{" "}
            {project.archived ? "Restore" : "Archive"}
          </Button>
          <ConfirmAction
            title="Delete project"
            description={`Remove ${project.name} from your projects. Saved focus history will remain. Tasks will have no project.`}
            targetId={project.id}
            data={workspace}
            owner={owner}
            onConfirm={removeProject}
          >
            Delete
          </ConfirmAction>
        </HStack>
      </CardFooter>
    </Card>
  )
}

const projectColorItems = [
  { value: "green", label: "Green" },
  { value: "blue", label: "Blue" },
  { value: "orange", label: "Orange" },
  { value: "red", label: "Red" },
  { value: "yellow", label: "Yellow" },
  { value: "gray", label: "Gray" },
]

export function ProjectForm({
  project,
  onSaved,
}: {
  project: Project | null
  onSaved: () => void
}) {
  const owner = useWorkspaceMutationOwner()
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const form = useForm<Pick<Project, "name" | "color">>({
    name: project?.name ?? "",
    color: project?.color ?? "green",
  })

  const validateName = useEventCallback(function handleValidatename() {
    const name = form.data.name.trim()

    const message = !name
      ? "Enter a project name"
      : name.length > 500
        ? "Use at most 500 characters"
        : ""

    if (message) form.setError("name", message)
    else form.clearErrors("name")

    return !message
  })

  const submit = useEventCallback(async function handleSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()

    if (pending) return
    const element = event.currentTarget

    if (!validateName()) {
      requestAnimationFrame(() =>
        element.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      )

      return
    }

    setError(null)
    setPending(true)

    try {
      await saveProject(
        {
          expected: project,
          project: {
            id: project?.id ?? nanoid(),
            name: form.data.name.trim(),
            color: form.data.color,
            archived: project?.archived ?? false,
          },
        },
        { owner },
      )
      onSaved()
      toastManager.add({
        title: project ? "Project updated" : "Project added",
        type: "success",
      })
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The project could not be saved",
      )
    } finally {
      setPending(false)
    }
  })

  const changeName = useEventCallback(function handleChangename(
    event: ChangeEvent<HTMLInputElement>,
  ) {
    form.setData("name", event.currentTarget.value)
  })

  const changeColor = useEventCallback(function handleChangecolor(
    value: string | null,
  ) {
    if (
      value === "green" ||
      value === "blue" ||
      value === "orange" ||
      value === "red" ||
      value === "yellow" ||
      value === "gray"
    )
      form.setData("color", value)
  })

  return (
    <DialogPopup render={<Form noValidate onSubmit={submit} />}>
      <DialogHeader>
        <DialogTitle>{project ? "Edit project" : "Add project"}</DialogTitle>
      </DialogHeader>
      <DialogPanel>
        <Stack>
          <Field invalid={!!form.errors.name}>
            <FieldLabel htmlFor="project-name">Project name</FieldLabel>
            <Input
              id="project-name"
              name="name"
              value={form.data.name}
              onChange={changeName}
              onBlur={validateName}
              aria-invalid={!!form.errors.name}
              aria-describedby="project-name-error"
              maxLength={500}
            />
            <FieldMessages id="project-name-error" error={form.errors.name} />
          </Field>
          <Field>
            <FieldLabel htmlFor="project-color">Project color</FieldLabel>
            <Select
              value={form.data.color}
              items={projectColorItems}
              onValueChange={changeColor}
            >
              <SelectTrigger id="project-color">
                <SelectValue />
              </SelectTrigger>
              <SelectPopup>
                {projectColorItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectPopup>
            </Select>
          </Field>
          {error && (
            <Text role="alert" tone="destructive">
              {error}
            </Text>
          )}
        </Stack>
      </DialogPanel>
      <DialogFooter>
        <Button variant="outline" onClick={onSaved}>
          Cancel
        </Button>
        <Button type="submit" loading={pending}>
          Save project
        </Button>
      </DialogFooter>
    </DialogPopup>
  )
}
