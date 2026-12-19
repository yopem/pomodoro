import { router, usePage } from "@inertiajs/react"

import { reportSearchSchema } from "@/features/reports/schema"

export function useReportSearch() {
  const { url } = usePage()
  const params = new URL(url, "http://localhost").searchParams
  const result = reportSearchSchema.safeParse(Object.fromEntries(params))

  return result.success ? result.data : reportSearchSchema.parse({})
}

export function useReportNavigate() {
  const { url } = usePage()
  const search = useReportSearch()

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
