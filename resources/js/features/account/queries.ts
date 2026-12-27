import { mutationOptions, queryOptions } from "@tanstack/react-query"

import type { Workspace } from "@/features/focus/schema"

import { objectWithKeys, validRevision } from "@/features/account/sync-values"
import { workspaceSchema } from "@/features/focus/schema"
import { createBrowserApiClient } from "@/lib/api/client"
import { isString } from "@/lib/values"

export interface AccountUser {
  id: string
  name: string | null
  email: string | null
}

export interface AccountWorkspace {
  user_id: string
  workspace: Workspace
  revision: number
}

function parseString(value: ApiResult["data"]): string {
  if (!isString(value)) throw new Error("Invalid string")

  return value
}

function parseRevision(value: ApiResult["data"]): number {
  if (!validRevision(value)) throw new Error("Invalid revision")

  return value
}

function parseSession(value: ApiResult["data"]) {
  if (!objectWithKeys(value, ["user"])) throw new Error("Invalid session")

  if (value.user === null) return { user: null }
  const user = value.user

  if (
    !objectWithKeys(user, ["id", "name", "email"]) ||
    !isString(user.id) ||
    !(
      user.name === null ||
      (isString(user.name) &&
        user.name.length <= 500 &&
        user.name.isWellFormed() &&
        !user.name.includes("\0"))
    ) ||
    !(
      user.email === null ||
      (isString(user.email) &&
        user.email.length <= 254 &&
        user.email.isWellFormed() &&
        !user.email.includes("\0"))
    )
  )
    throw new Error("Invalid session")

  return { user: { id: user.id, name: user.name, email: user.email } }
}

function parseWorkspaceResponse(value: ApiResult["data"]): AccountWorkspace {
  if (!objectWithKeys(value, ["user_id", "workspace", "revision"]))
    throw new Error("Invalid workspace response")

  return {
    user_id: parseString(value.user_id),
    workspace: workspaceSchema.parse(value.workspace),
    revision: parseRevision(value.revision),
  }
}

interface SaveWorkspaceInput {
  beforeSend: () => void
  userId: string
  workspace: Workspace
  expected_revision: number
}

type ImportGuestInput = SaveWorkspaceInput & { import_id: string }

interface ApiResult {
  data?: unknown
  error?: unknown
  response: Response
}

export class AccountApiError extends Error {
  readonly status: number
  readonly requestId?: string

  constructor(status: number, requestId?: string) {
    super(
      status === 413
        ? "This operation exceeds the sync size limit. Reduce the workspace before retrying"
        : "The account request could not be completed",
    )
    this.name = "AccountApiError"
    this.status = status
    this.requestId = requestId
  }
}

function responseData(result: ApiResult) {
  if (!result.response.ok) {
    let error = result.error

    if (isString(error)) {
      try {
        error = JSON.parse(error)
      } catch {
        error = undefined
      }
    }

    const requestId =
      objectWithKeys(error, ["error", "request_id"]) &&
      isString(error.error) &&
      (error.request_id === null || isString(error.request_id))
        ? (error.request_id ?? undefined)
        : undefined

    throw new AccountApiError(result.response.status, requestId)
  }

  try {
    const data: unknown = JSON.parse(parseString(result.data))

    return data
  } catch {
    throw new AccountApiError(result.response.status)
  }
}

function validatedResponse<T>(
  parse: (value: ApiResult["data"]) => T,
  result: ApiResult,
) {
  const data = responseData(result)

  try {
    return parse(data)
  } catch {
    throw new AccountApiError(result.response.status)
  }
}

function workspaceRequestBody<
  T extends { workspace: Workspace; expected_revision: number },
>(body: T) {
  if (new TextEncoder().encode(JSON.stringify(body)).byteLength > 20_000_000) {
    throw new AccountApiError(413)
  }

  return body
}

function workspaceResponse(result: ApiResult, userId: string) {
  const data = validatedResponse(parseWorkspaceResponse, result)

  if (data.user_id !== userId) {
    throw new AccountApiError(result.response.status)
  }

  return data
}

async function accountRequest<T>(
  action: () => Promise<T>,
  signal?: AbortSignal,
) {
  try {
    return await action()
  } catch (error) {
    if (error instanceof AccountApiError || signal?.aborted) {
      throw error
    }

    throw new AccountApiError(0)
  }
}

export function sessionQueryOptions() {
  return queryOptions({
    queryKey: ["account", "session"],
    networkMode: "always",
    queryFn: ({ signal }) =>
      accountRequest(async () => {
        const result = await createBrowserApiClient().GET("/api/session", {
          signal,
          parseAs: "text",
        })

        return validatedResponse(parseSession, result)
      }, signal),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  })
}

export function workspaceQueryOptions(userId: string) {
  return queryOptions({
    queryKey: ["account", "workspace", userId],
    networkMode: "always",
    queryFn: ({ signal }) =>
      accountRequest(async () => {
        const owner = parseString(userId)

        const result = await createBrowserApiClient().GET("/api/workspace", {
          params: { header: { "X-Pomodoro-User": owner } },
          signal,
          parseAs: "text",
        })

        return workspaceResponse(result, owner)
      }, signal),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  })
}

export function saveWorkspaceMutationOptions() {
  return mutationOptions({
    mutationKey: ["account", "save"],
    networkMode: "always",
    gcTime: 0,
    mutationFn: (input: SaveWorkspaceInput) => {
      const owner = parseString(input.userId)

      const body = workspaceRequestBody({
        workspace: workspaceSchema.parse(input.workspace),
        expected_revision: parseRevision(input.expected_revision),
      })

      input.beforeSend()

      return accountRequest(async () => {
        const result = await createBrowserApiClient().PUT("/api/workspace", {
          params: { header: { "X-Pomodoro-User": owner } },
          body,
          parseAs: "text",
        })

        return workspaceResponse(result, owner)
      })
    },
    retry: false,
  })
}

export function importGuestMutationOptions() {
  return mutationOptions({
    mutationKey: ["account", "import"],
    networkMode: "always",
    gcTime: 0,
    mutationFn: (input: ImportGuestInput) => {
      const owner = parseString(input.userId)

      const body = workspaceRequestBody({
        workspace: workspaceSchema.parse(input.workspace),
        expected_revision: parseRevision(input.expected_revision),
        import_id: parseString(input.import_id),
      })

      input.beforeSend()

      return accountRequest(async () => {
        const result = await createBrowserApiClient().POST(
          "/api/workspace/import",
          {
            params: { header: { "X-Pomodoro-User": owner } },
            body,
            parseAs: "text",
          },
        )

        return workspaceResponse(result, owner)
      })
    },
    retry: false,
  })
}

export function logoutMutationOptions() {
  return mutationOptions({
    mutationKey: ["account", "logout"],
    networkMode: "always",
    gcTime: 0,
    mutationFn: (input: { userId: string; beforeSend: () => void }) => {
      const owner = parseString(input.userId)
      input.beforeSend()

      return accountRequest(async () => {
        const result = await createBrowserApiClient().POST("/auth/logout", {
          params: { header: { "X-Pomodoro-User": owner } },
        })

        if (!result.response.ok) responseData(result)

        if (result.response.status !== 204)
          throw new AccountApiError(result.response.status)
      })
    },
    retry: false,
  })
}
