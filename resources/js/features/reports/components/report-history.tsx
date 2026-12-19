import type { MouseEvent } from "react"

import { PencilIcon, Trash2Icon } from "lucide-react"
import { startTransition, useActionState, useState } from "react"

import type { Session } from "@/features/focus/schema"
import type { WorkspaceOwner } from "@/features/focus/store"

import { ConfirmAction } from "@/components/confirm-action"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  CardFrame,
  CardFrameAction,
  CardFrameDescription,
  CardFrameFooter,
  CardFrameHeader,
  CardFrameTitle,
  CardPanel,
} from "@/components/ui/card"
import { Empty, EmptyDescription, EmptyHeader } from "@/components/ui/empty"
import { HStack } from "@/components/ui/hstack"
import { Stack } from "@/components/ui/stack"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Text } from "@/components/ui/text"
import {
  deleteSession,
  useWorkspaceMutationOwner,
} from "@/features/focus/store"
import { useReportNavigate } from "@/features/reports/navigation"
import { formatFocusTime } from "@/lib/focus-time"

const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone

const historyFormatters = {
  "12h": new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    hour12: true,
    timeZone,
  }),
  "24h": new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    hour12: false,
    timeZone,
  }),
}

async function removeSession(
  id: string,
  session: Session,
  owner: WorkspaceOwner,
) {
  await deleteSession({ id, expected: session }, { owner })
}

type HistoryAction =
  | { kind: "edit"; id: string }
  | { kind: "page"; direction: number }

export function ReportHistory({
  history,
  total,
  page,
  pages,
  rangeLabel,
  hourFormat,
  onEdit,
}: {
  history: Session[]
  total: number
  page: number
  pages: number
  rangeLabel: string
  hourFormat: "12h" | "24h"
  onEdit: (session: Session) => void
}) {
  const navigate = useReportNavigate()
  const owner = useWorkspaceMutationOwner()

  const [error, dispatch, pending] = useActionState(
    async (_previous: string | null, action: HistoryAction) => {
      if (action.kind === "edit") {
        const session = history.find((item) => item.id === action.id)

        if (session) onEdit(session)

        return null
      }

      try {
        await navigate({
          search: (previous) => ({
            ...previous,
            page: Math.max(1, Math.min(pages, page + action.direction)),
          }),
        })

        return null
      } catch {
        return "Could not change the history page. Try again."
      }
    },
    null,
  )

  const [events] = useState(function createHistoryEvents() {
    function edit(event: MouseEvent<HTMLButtonElement>) {
      const id = event.currentTarget.value
      startTransition(() => dispatch({ kind: "edit", id }))
    }

    function previous() {
      startTransition(() => dispatch({ kind: "page", direction: -1 }))
    }

    function next() {
      startTransition(() => dispatch({ kind: "page", direction: 1 }))
    }

    return { edit, previous, next }
  })

  return (
    <CardFrame render={<section aria-label="Focus history" />}>
      <CardFrameHeader>
        <CardFrameTitle render={<h2>Focus history</h2>} />
        <CardFrameDescription>{rangeLabel}</CardFrameDescription>
        <CardFrameAction>
          <Badge variant="secondary">
            {total} {total === 1 ? "record" : "records"}
          </Badge>
        </CardFrameAction>
      </CardFrameHeader>
      {history.length === 0 ? (
        <CardPanel>
          <Empty>
            <EmptyHeader>
              <Text>No focus records in this period.</Text>
              <EmptyDescription>
                Finish a session or add focus time to start your history.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        </CardPanel>
      ) : (
        <Table variant="card">
          <TableCaption>
            Focus history for {rangeLabel}. Times use your device time zone.
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Task / project</TableHead>
              <TableHead scope="col">Started</TableHead>
              <TableHead scope="col">Focus time</TableHead>
              <TableHead scope="col">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {history.map((session) => (
              <TableRow key={session.id}>
                <TableCell>
                  <Stack spacing="compact">
                    <Text>{session.task_title}</Text>
                    <Text size="small" tone="muted">
                      {session.project_name || "No project"}
                    </Text>
                  </Stack>
                </TableCell>
                <TableCell>
                  {historyFormatters[hourFormat].format(
                    new Date(session.started_at_ms),
                  )}
                </TableCell>
                <TableCell>
                  {formatFocusTime(session.duration_seconds)}
                </TableCell>
                <TableCell>
                  <HStack layout="row">
                    <Button
                      variant="ghost"
                      size="icon"
                      value={session.id}
                      aria-label={`Edit ${session.task_title}`}
                      onClick={events.edit}
                    >
                      <PencilIcon size={16} aria-hidden="true" />
                    </Button>
                    <ConfirmAction
                      title="Delete focus record"
                      description={`Remove ${formatFocusTime(session.duration_seconds)} of ${session.task_title} from reports. This does not change task pomodoro counts.`}
                      targetId={session.id}
                      data={session}
                      owner={owner}
                      onConfirm={removeSession}
                      trigger={
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete ${session.task_title}`}
                        />
                      }
                    >
                      <Trash2Icon size={16} aria-hidden="true" />
                    </ConfirmAction>
                  </HStack>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      <CardFrameFooter>
        <HStack layout="spread">
          <Text size="small" tone="muted">
            Page {page} of {pages}
          </Text>
          <HStack>
            <Button
              variant="outline"
              disabled={pending || page === 1}
              onClick={events.previous}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              disabled={pending || page === pages}
              onClick={events.next}
            >
              Next
            </Button>
          </HStack>
        </HStack>
        {error && <Text role="alert">{error}</Text>}
      </CardFrameFooter>
    </CardFrame>
  )
}
