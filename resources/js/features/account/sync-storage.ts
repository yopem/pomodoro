import type { Workspace } from "@/features/focus/schema"

import {
  objectWithKeys,
  validRevision,
  validHash,
} from "@/features/account/sync-values"
import { workspaceSchema } from "@/features/focus/schema"
import { isString } from "@/lib/values"

export interface SyncStamp {
  revision: number
  hash: string
}

export interface StoredSyncState {
  stamp: SyncStamp | null
  invalid: boolean
  cacheExists: boolean
}

export const ACCOUNT_MARKER_KEY = "pomodoro:account-marker:v1"

function parseStamp<Value>(value: Value): SyncStamp {
  if (
    !objectWithKeys(value, ["revision", "hash"]) ||
    !validRevision(value.revision) ||
    !validHash(value.hash)
  )
    throw new Error("Invalid sync stamp")

  return { revision: value.revision, hash: value.hash }
}

function parseHash(value: string) {
  if (!validHash(value)) throw new Error("Invalid hash")

  return value
}

function requireUserId(value: string) {
  if (!isString(value)) throw new Error("Invalid user ID")

  return value
}

function stampKey(userId: string) {
  return `pomodoro:sync:v1:${encodeURIComponent(requireUserId(userId))}`
}

function readStamp(key: string) {
  const value = window.localStorage.getItem(key)

  if (value === null) return { stamp: null, invalid: false }

  try {
    return { stamp: parseStamp(JSON.parse(value)), invalid: false }
  } catch {
    return { stamp: null, invalid: true }
  }
}

export function readStoredSyncState(userId: string): StoredSyncState {
  const key = stampKey(userId)
  const cacheKey = `pomodoro:workspace:account:${encodeURIComponent(userId)}`
  const cacheExists = window.localStorage.getItem(cacheKey) !== null

  return { ...readStamp(key), cacheExists }
}

export async function hashWorkspace(workspace: Workspace) {
  const json = JSON.stringify(workspaceSchema.parse(workspace))

  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(json),
  )

  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("")
}

export async function acknowledgeWorkspace(
  userId: string,
  stamp: SyncStamp,
  isCurrent: () => boolean,
  resolution?: { expected: SyncStamp },
) {
  const key = stampKey(userId)
  const incoming = parseStamp(stamp)
  const expected = resolution ? parseStamp(resolution.expected) : null

  if (!navigator.locks) throw new Error("Web Locks are unavailable")

  await navigator.locks.request(key, () => {
    if (!isCurrent()) return
    const previous = readStamp(key).stamp

    if (previous && previous.revision > incoming.revision) {
      throw new Error("Cannot replace a newer sync stamp")
    }

    if (previous && previous.revision === incoming.revision) {
      if (previous.hash === incoming.hash) return

      if (
        expected === null ||
        expected.revision !== previous.revision ||
        expected.hash !== previous.hash
      ) {
        throw new Error("Sync stamp hashes do not match")
      }
    }

    if (!isCurrent()) return
    window.localStorage.setItem(key, JSON.stringify(incoming))
  })
}

export function importedGuestHash(userId: string) {
  const value = window.localStorage.getItem(
    `${stampKey(userId)}:imported-guest`,
  )

  return validHash(value) ? value : null
}

export async function forgetGuestImport(
  userId: string,
  hash: string,
  isCurrent: () => boolean,
) {
  const key = stampKey(userId)
  const digest = parseHash(hash)

  if (!navigator.locks) throw new Error("Web Locks are unavailable")

  await navigator.locks.request(key, () => {
    if (!isCurrent()) return

    if (importedGuestHash(userId) === digest)
      window.localStorage.removeItem(`${key}:imported-guest`)
  })
}

export async function rememberGuestImport(
  userId: string,
  hash: string,
  isCurrent: () => boolean,
) {
  const key = stampKey(userId)
  const digest = parseHash(hash)

  if (!navigator.locks) throw new Error("Web Locks are unavailable")

  await navigator.locks.request(key, () => {
    if (!isCurrent()) return
    window.localStorage.setItem(`${key}:imported-guest`, digest)
  })
}
