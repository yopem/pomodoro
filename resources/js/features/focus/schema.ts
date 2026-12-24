import { isString, isNumber } from "@/lib/values"

class ValidationError extends Error {}

// oxlint-disable-next-line quality/no-unknown-parameters -- SAFETY: The decoder must check untrusted backup and storage values before use.
type Decode<T> = (value: unknown) => T

export interface Schema<T> {
  parse: Decode<T>
  safeParse: Decode<
    { success: true; data: T } | { success: false; error: Error }
  >
}

type Output<S> = S extends Schema<infer T> ? T : never

function schema<T>(parse: Decode<T>): Schema<T> {
  return {
    parse,
    safeParse(value) {
      try {
        return { success: true, data: parse(value) }
      } catch (error) {
        if (error instanceof ValidationError) return { success: false, error }
        throw error
      }
    },
  }
}

function invalid(message = "Invalid value"): never {
  throw new ValidationError(message)
}

type ReadField = <T>(key: string, field: Schema<T>) => T

function object<T extends object>(decode: (read: ReadField) => T) {
  return schema((value) => {
    if (!(value instanceof Object) || Array.isArray(value)) return invalid()

    const result = decode((key, field) => {
      const input: unknown = Object.getOwnPropertyDescriptor(value, key)?.value

      return field.parse(input)
    })

    if (Object.keys(value).some((key) => !Object.hasOwn(result, key)))
      return invalid("Unrecognized key")

    return result
  })
}

function array<T>(item: Schema<T>, max: number) {
  return schema((value) => {
    if (!Array.isArray(value) || value.length > max) return invalid()

    return Array.from(value, item.parse)
  })
}

function nullable<T>(item: Schema<T>) {
  return schema((value) => (value === null ? null : item.parse(value)))
}

function enumeration<const T extends readonly string[]>(options: T) {
  return {
    ...schema((value): T[number] => {
      if (!isString(value) || !options.includes(value)) return invalid()

      return value
    }),
    options,
  }
}

function number(min: number, max: number, integer = true) {
  return schema((value) => {
    if (
      !isNumber(value) ||
      !Number.isFinite(value) ||
      (integer && !Number.isInteger(value)) ||
      value < min ||
      value > max
    )
      return invalid()

    return value
  })
}

const id = schema((value) => (isString(value) ? value : invalid()))

const boolean = schema((value) =>
  value === true || value === false ? value : invalid(),
)

const count = number(0, 4_294_967_295)

const estimate = number(1, 10_000)

const timestamp = number(-8_640_000_000_000_000, 8_640_000_000_000_000)

const minutes = number(1, 180)

function text(max: number, title: "trim" | "canonical" | false = false) {
  return schema((value) => {
    if (!isString(value) || !value.isWellFormed() || value.includes("\0"))
      return invalid("Use valid Unicode text without null characters")
    const parsed = title === "trim" ? value.trim() : value

    if (
      parsed.length > max ||
      (title &&
        (!parsed.length || (title === "canonical" && parsed !== parsed.trim())))
    )
      return invalid()

    return parsed
  })
}

export const projectColorSchema = enumeration([
  "red",
  "orange",
  "yellow",
  "green",
  "blue",
  "purple",
  "gray",
] as const)

function defaultColor(color: Output<typeof projectColorSchema>) {
  return schema((value) =>
    projectColorSchema.parse(value === undefined ? color : value),
  )
}

function makeSchemas(journal: boolean) {
  const title = text(500, journal ? "canonical" : "trim")
  const note = text(10_000)

  const task = object((read) => ({
    id: read("id", id),
    title: read("title", title),
    note: read("note", note),
    estimate: read("estimate", estimate),
    actual: read("actual", count),
    completed: read("completed", boolean),
    project_id: read("project_id", nullable(id)),
  }))

  const project = object((read) => ({
    id: read("id", id),
    name: read("name", title),
    color: read("color", projectColorSchema),
    archived: read("archived", boolean),
  }))

  const templateTask = object((read) => ({
    title: read("title", title),
    note: read("note", note),
    estimate: read("estimate", estimate),
    project_id: read("project_id", nullable(id)),
  }))

  const template = object((read) => ({
    id: read("id", id),
    name: read("name", title),
    tasks: read("tasks", array(templateTask, 10_000)),
  }))

  const session = object((read) => ({
    id: read("id", id),
    task_id: read("task_id", nullable(id)),
    task_title: read("task_title", title),
    project_id: read("project_id", nullable(id)),
    project_name: read("project_name", text(500)),
    started_at_ms: read("started_at_ms", timestamp),
    duration_seconds: read("duration_seconds", number(1, 4_294_967_295)),
    completed: read("completed", boolean),
  }))

  const settings = object((read) => ({
    focus_minutes: read("focus_minutes", minutes),
    short_minutes: read("short_minutes", minutes),
    long_minutes: read("long_minutes", minutes),
    focus_color: read(
      "focus_color",
      journal ? projectColorSchema : defaultColor("orange"),
    ),
    short_color: read(
      "short_color",
      journal ? projectColorSchema : defaultColor("green"),
    ),
    long_color: read(
      "long_color",
      journal ? projectColorSchema : defaultColor("blue"),
    ),
    long_break_interval: read("long_break_interval", number(1, 10_000)),
    auto_start_breaks: read("auto_start_breaks", boolean),
    auto_start_focus: read("auto_start_focus", boolean),
    auto_check_tasks: read("auto_check_tasks", boolean),
    check_to_bottom: read("check_to_bottom", boolean),
    alarm: read("alarm", enumeration(["none", "bell", "chime"] as const)),
    alarm_volume: read("alarm_volume", number(0, 100)),
    alarm_repeat: read("alarm_repeat", number(1, 10)),
    focus_sound: read(
      "focus_sound",
      enumeration(["none", "rain", "white_noise"] as const),
    ),
    focus_sound_volume: read("focus_sound_volume", number(0, 100)),
    week_start: read(
      "week_start",
      enumeration(["sunday", "monday", "saturday"] as const),
    ),
    hour_format: read("hour_format", enumeration(["12h", "24h"] as const)),
    dark_while_running: read("dark_while_running", boolean),
    theme: read("theme", enumeration(["system", "light", "dark"] as const)),
    reminder_minutes: read("reminder_minutes", number(0, 180)),
    notifications: read("notifications", boolean),
  }))

  const timerFields = object((read) => ({
    phase: read(
      "phase",
      enumeration(["focus", "short_break", "long_break"] as const),
    ),
    remaining_seconds: read("remaining_seconds", number(0, 10_800, false)),
    deadline_ms: read("deadline_ms", nullable(timestamp)),
    run_id: read("run_id", nullable(id)),
    started_at_ms: read("started_at_ms", nullable(timestamp)),
    completed_focus_count: read("completed_focus_count", count),
    selected_task_id: read("selected_task_id", nullable(id)),
  }))

  const timer = schema((value) => {
    const result = timerFields.parse(value)

    if (result.deadline_ms !== null && result.run_id === null)
      return invalid("A running timer needs a run ID")

    if ((result.run_id === null) !== (result.started_at_ms === null))
      return invalid("A timer run needs an ID and start time")

    return result
  })

  const fields = object((read) => ({
    schema_version: read(
      "schema_version",
      schema((value): 1 => (value === 1 ? 1 : invalid())),
    ),
    tasks: read("tasks", array(task, 10_000)),
    projects: read("projects", array(project, 10_000)),
    templates: read("templates", array(template, 10_000)),
    sessions: read("sessions", array(session, 100_000)),
    settings: read("settings", settings),
    timer: read("timer", timer),
  }))

  const workspace = schema((value) => {
    const result = fields.parse(value)

    for (const key of ["tasks", "projects", "templates", "sessions"] as const) {
      const ids = result[key].map((item) => item.id)

      if (new Set(ids).size !== ids.length)
        return invalid(`Duplicate IDs in ${key}`)
    }

    if (
      result.timer.run_id !== null &&
      result.sessions.some((item) => item.id === result.timer.run_id)
    )
      return invalid("Active timer ID already belongs to a session")

    const phaseMinutes = {
      focus: result.settings.focus_minutes,
      short_break: result.settings.short_minutes,
      long_break: result.settings.long_minutes,
    }

    if (result.timer.remaining_seconds > phaseMinutes[result.timer.phase] * 60)
      return invalid("Remaining time exceeds the phase length")
    const projects = new Set(result.projects.map((item) => item.id))

    for (const item of [
      ...result.tasks,
      ...result.templates.flatMap((template) => template.tasks),
    ]) {
      if (item.project_id !== null && !projects.has(item.project_id))
        return invalid("Task refers to an unknown project")
    }

    if (
      result.timer.selected_task_id !== null &&
      !result.tasks.some((item) => item.id === result.timer.selected_task_id)
    )
      return invalid("Timer refers to an unknown task")

    return result
  })

  return {
    task,
    project,
    templateTask,
    template,
    session,
    settings,
    timer,
    workspace,
  }
}

const focus = makeSchemas(false)

export const taskSchema = focus.task

export const projectSchema = focus.project

export const templateTaskSchema = focus.templateTask

export const templateSchema = focus.template

export const sessionSchema = focus.session

export const settingsSchema = focus.settings

export const timerSchema = focus.timer

export const workspaceSchema = focus.workspace

export const journalWorkspaceSchema = makeSchemas(true).workspace

export type Task = Output<typeof taskSchema>

export type Project = Output<typeof projectSchema>

export type Template = Output<typeof templateSchema>

export type Session = Output<typeof sessionSchema>

export type Settings = Output<typeof settingsSchema>

export type Timer = Output<typeof timerSchema>

export type Workspace = Output<typeof workspaceSchema>

export function createEmptyWorkspace(): Workspace {
  return {
    schema_version: 1,
    tasks: [],
    projects: [],
    templates: [],
    sessions: [],
    settings: {
      focus_minutes: 25,
      short_minutes: 5,
      long_minutes: 15,
      focus_color: "orange",
      short_color: "green",
      long_color: "blue",
      long_break_interval: 4,
      auto_start_breaks: false,
      auto_start_focus: false,
      auto_check_tasks: false,
      check_to_bottom: false,
      alarm: "bell",
      alarm_volume: 50,
      alarm_repeat: 1,
      focus_sound: "none",
      focus_sound_volume: 50,
      week_start: "monday",
      hour_format: "24h",
      dark_while_running: false,
      theme: "system",
      reminder_minutes: 0,
      notifications: false,
    },
    timer: {
      phase: "focus",
      remaining_seconds: 1500,
      deadline_ms: null,
      run_id: null,
      started_at_ms: null,
      completed_focus_count: 0,
      selected_task_id: null,
    },
  }
}
