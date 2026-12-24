export const periods = ["day", "week", "month", "year"] as const

export type Period = (typeof periods)[number]

export function isPeriod(value: string): value is Period {
  return periods.some((period) => period === value)
}

export function isReportDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false

  const date = new Date(`${value}T00:00:00Z`)

  return (
    Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
  )
}
