import { createInertiaApp, router } from "@inertiajs/react"
import * as stylex from "@stylexjs/stylex"

import { Pomodoro } from "@/pages/pomodoro"
import { rootStyles } from "@/styles/tokens.stylex"

if (typeof document !== "undefined") {
  let pathname = window.location.pathname
  router.on("navigate", () => {
    if (pathname === window.location.pathname) return
    pathname = window.location.pathname
    requestAnimationFrame(() => document.getElementById("main")?.focus())
  })
  document.body.className = stylex.props(rootStyles.body).className ?? ""
}

void createInertiaApp({
  serverHead: true,
  resolve: () => Pomodoro,
  progress: false,
})
