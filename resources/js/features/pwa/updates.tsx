import { useSyncExternalStore } from "react"
import { registerSW } from "virtual:pwa-register"

import { Box } from "@/components/ui/box"
import { UpdateAvailableDialog } from "@/components/update-available-dialog"
import { isProduction } from "@/lib/env"

interface UpdateSnapshot {
  available: boolean
  error: string | null
}

const initial: UpdateSnapshot = { available: false, error: null }

let snapshot = initial

let registered = false

let updateWorker: ((reloadPage?: boolean) => Promise<void>) | undefined

const listeners = new Set<() => void>()

function notify(next: typeof initial) {
  snapshot = next

  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
  listeners.add(listener)

  if (!registered && isProduction && "serviceWorker" in navigator) {
    registered = true
    updateWorker = registerSW({
      immediate: false,
      onNeedRefresh() {
        notify({ available: true, error: null })
      },
      onRegisterError() {
        notify({ available: false, error: "Offline setup is unavailable" })
      },
    })
  }

  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot() {
  return snapshot
}

function getServerSnapshot() {
  return initial
}

function dismissUpdate() {
  notify(initial)
}

async function update() {
  if (!snapshot.available || !updateWorker) return

  dismissUpdate()

  try {
    await updateWorker(true)
  } catch (error) {
    notify({
      available: true,
      error:
        error instanceof Error
          ? error.message
          : "The update could not be installed",
    })
  }
}

export function PwaUpdates() {
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  if (state.error && !state.available) {
    return <Box render={<output>{state.error}</output>} />
  }

  return (
    <UpdateAvailableDialog
      open={state.available}
      description="A new version is ready. Save your work and pause your timer before reloading."
      error={state.error}
      onDismiss={dismissUpdate}
      onReload={update}
    />
  )
}
