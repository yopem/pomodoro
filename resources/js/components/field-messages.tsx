import { FieldError } from "@/components/ui/field"

export function FieldMessages({
  id,
  error,
}: {
  id: string
  error: string | undefined
}) {
  return (
    <FieldError id={id} match={Boolean(error)}>
      {error}
    </FieldError>
  )
}
