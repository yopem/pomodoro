import type { Settings, Timer, Workspace } from "./schema"

export type TimerAction =
  | { kind: "start" }
  | { kind: "pause" }
  | { kind: "reset" }
  | { kind: "skip" }
  | { kind: "phase"; phase: Timer["phase"] }

interface TimerTransition {
  workspace: Workspace
  nowMs: number
  createRunId: () => string
}

export function phaseSeconds(settings: Settings, phase: Timer["phase"]) {
  if (phase === "focus") return 60 * settings.focus_minutes

  if (phase === "short_break") return 60 * settings.short_minutes

  return 60 * settings.long_minutes
}

export function remainingTimerSeconds(timer: Timer, nowMs: number) {
  return timer.deadline_ms === null
    ? timer.remaining_seconds
    : Math.max(0, (timer.deadline_ms - nowMs) / 1000)
}

function startTimerRun({ workspace, nowMs, createRunId }: TimerTransition) {
  const timer = workspace.timer

  if (timer.deadline_ms !== null) return

  if (timer.remaining_seconds <= 0)
    throw new Error("Reset the timer before starting")

  timer.run_id ??= createRunId()
  timer.started_at_ms ??= nowMs
  timer.deadline_ms = nowMs + Math.round(timer.remaining_seconds * 1000)
}

function recordFocus({
  workspace,
  nowMs,
  completed,
}: {
  workspace: Workspace
  nowMs: number
  completed: boolean
}) {
  const { timer, settings } = workspace

  if (timer.phase !== "focus" || !timer.run_id || timer.started_at_ms === null)
    return

  if (workspace.sessions.some((session) => session.id === timer.run_id)) return

  const seconds = Math.floor(
    (phaseSeconds(settings, "focus") * 1000 -
      Math.round(remainingTimerSeconds(timer, nowMs) * 1000)) /
      1000,
  )

  if (seconds <= 0) return

  const task = workspace.tasks.find(
    (item) => item.id === timer.selected_task_id,
  )

  const project = workspace.projects.find(
    (item) => item.id === task?.project_id,
  )

  workspace.sessions.push({
    id: timer.run_id,
    task_id: task?.id ?? null,
    task_title: task?.title ?? "Focus",
    project_id: project?.id ?? null,
    project_name: project?.name ?? "",
    started_at_ms: timer.started_at_ms,
    duration_seconds: seconds,
    completed,
  })

  if (completed && task) {
    if (task.actual === 4_294_967_295)
      throw new Error("Task count has reached its limit")
    task.actual += 1

    if (settings.auto_check_tasks && task.actual >= task.estimate)
      task.completed = true

    if (task.completed && settings.check_to_bottom) {
      workspace.tasks = [
        ...workspace.tasks.filter((item) => item.id !== task.id),
        task,
      ]
    }
  }
}

function resetPhase(workspace: Workspace, phase: Timer["phase"]) {
  const { timer, settings } = workspace
  timer.phase = phase
  timer.remaining_seconds = phaseSeconds(settings, phase)
  timer.deadline_ms = null
  timer.run_id = null
  timer.started_at_ms = null
}

export function applyTimerTransition(
  action: TimerAction,
  transition: TimerTransition,
) {
  const { workspace, nowMs } = transition
  const { timer } = workspace

  if (action.kind === "start") {
    startTimerRun(transition)

    return
  }

  if (action.kind === "pause") {
    if (timer.deadline_ms === null) return
    timer.remaining_seconds = remainingTimerSeconds(timer, nowMs)
    timer.deadline_ms = null

    return
  }

  recordFocus({ workspace, nowMs, completed: false })

  if (action.kind === "phase") resetPhase(workspace, action.phase)
  else if (action.kind === "reset") resetPhase(workspace, timer.phase)
  else resetPhase(workspace, timer.phase === "focus" ? "short_break" : "focus")
}

export function completeElapsedTimer(transition: TimerTransition) {
  const { workspace, nowMs } = transition
  const { timer } = workspace

  if (timer.deadline_ms === null || timer.deadline_ms > nowMs) return null
  const { phase } = timer
  const settings = structuredClone(workspace.settings)
  let nextPhase: Timer["phase"] = "focus"

  if (phase === "focus") {
    recordFocus({ workspace, nowMs, completed: true })

    if (timer.completed_focus_count === 4_294_967_295)
      throw new Error("Focus count has reached its limit")
    timer.completed_focus_count += 1

    const longBreak =
      timer.completed_focus_count % settings.long_break_interval === 0

    nextPhase = longBreak ? "long_break" : "short_break"
  }

  resetPhase(workspace, nextPhase)

  const autoStart =
    phase === "focus" ? settings.auto_start_breaks : settings.auto_start_focus

  if (autoStart) startTimerRun(transition)

  return { phase, settings }
}
