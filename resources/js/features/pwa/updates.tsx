import { useRef, useSyncExternalStore } from "react"
import { registerSW } from "virtual:pwa-register"

import { Box } from "@/components/ui/box"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPopup,
  DialogTitle,
} from "@/components/ui/dialog"
import { Text } from "@/components/ui/text"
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

function closeDialog(open: boolean) {
  if (!open) dismissUpdate()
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

  const laterButton = useRef<HTMLButtonElement>(null)

  if (state.error && !state.available) {
    return <Box render={<output>{state.error}</output>} />
  }

  return (
    <Dialog open={state.available} onOpenChange={closeDialog}>
      <DialogPopup initialFocus={laterButton} showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Update available</DialogTitle>
          <DialogDescription>
            A new version is ready. Save your work and pause your timer before
            reloading.
          </DialogDescription>
          {state.error && (
            <Text role="alert" tone="destructive">
              {state.error}
            </Text>
          )}
        </DialogHeader>
        <DialogFooter>
          <Button ref={laterButton} variant="outline" onClick={dismissUpdate}>
            Not now
          </Button>
          <Button onClick={update}>Reload now</Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  )
}
