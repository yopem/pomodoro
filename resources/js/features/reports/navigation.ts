import { router, usePage } from "@inertiajs/react"

import { isPeriod, isReportDate } from "@/features/reports/schema"

function readReportSearch(url: string) {
  const params = new URL(url, "http://localhost").searchParams
  const period = params.get("period")
  const date = params.get("date")
  const project = params.get("project")
  const page = params.has("page") ? Number(params.get("page")) : 1

  if (
    (period !== null && !isPeriod(period)) ||
    (date !== null && !isReportDate(date)) ||
    !Number.isInteger(page) ||
    page < 1 ||
    page > 100000
  )
    return {
      period: "week" as const,
      date: undefined,
      project: undefined,
      page: 1,
    }

  return {
    period: period !== null && isPeriod(period) ? period : ("week" as const),
    date: date ?? undefined,
    project: project ?? undefined,
    page,
  }
}

export function useReportSearch() {
  return readReportSearch(usePage().url)
}

export function useReportNavigate() {
  const { url } = usePage()
  const search = readReportSearch(url)

  return function navigate({
    search: update,
  }: {
    search: (previous: typeof search) => typeof search
  }) {
    const next = update(search)
    const destination = new URL(url, "http://localhost")
    destination.search = ""

    for (const [key, value] of Object.entries(next)) {
      if (value !== undefined) destination.searchParams.set(key, String(value))
    }

    return new Promise<void>((resolve, reject) => {
      router.push({
        onError: () => reject(new Error("Could not update report filters")),
        onFinish: () => resolve(),
        url: `${destination.pathname}${destination.search}${destination.hash}`,
        preserveState: true,
        preserveScroll: true,
      })
    })
  }
}
