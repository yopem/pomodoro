import { createInertiaApp, router } from "@inertiajs/react"

import { Pomodoro } from "@/pages/pomodoro"

if (typeof document !== "undefined") {
  let pathname = window.location.pathname
  router.on("navigate", () => {
    if (pathname === window.location.pathname) return
    pathname = window.location.pathname
    requestAnimationFrame(() => document.getElementById("main")?.focus())
  })
}

void createInertiaApp({
  serverHead: true,
  resolve: () => Pomodoro,
  progress: false,
})
