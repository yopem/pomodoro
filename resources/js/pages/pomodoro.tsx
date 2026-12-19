import "@fontsource-variable/geist"
import "@fontsource-variable/geist-mono"
import "@/styles/styles.css"
import { CSPProvider } from "@base-ui/react/csp-provider"
import { Head, usePage } from "@inertiajs/react"
import * as stylex from "@stylexjs/stylex"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { Component, useState, type ReactNode } from "react"
import { z } from "zod"

import { AppShell } from "@/components/app-shell"
import { RouteError, RouteNotFound } from "@/components/route-feedback"
import { ToastProvider } from "@/components/ui/toast"
import { useFocusSnapshot } from "@/features/focus/store"
import { formatTimerClock, timerPhaseLabels } from "@/features/timer/countdown"
import { publicConfig } from "@/lib/env"
import { FocusRoute } from "@/screens/focus"
import { LoginRoute } from "@/screens/login"
import { ProjectsRoute } from "@/screens/projects"
import { ReportsRoute } from "@/screens/reports"
import { SettingsRoute } from "@/screens/settings"
import { TemplatesRoute } from "@/screens/templates"
import { TimerRoute } from "@/screens/timer"
import { tokens } from "@/styles/tokens.stylex"
import { ThemeProvider } from "@/themes/theme-provider"

const screens = {
  "/": TimerRoute,
  "/focus": FocusRoute,
  "/projects": ProjectsRoute,
  "/reports": ReportsRoute,
  "/settings": SettingsRoute,
  "/templates": TemplatesRoute,
  "/auth/login": LoginRoute,
} as const

const descriptions = {
  "/": "Plan tasks with a Pomodoro timer, work in focus intervals, and take regular breaks. Track completed sessions and review your focus time in daily reports.",
  "/focus": "Use the timer in a small window.",
  "/projects": "Organize focus tasks by project.",
  "/reports": "Review your focus time by day, week, month, year, and project.",
  "/settings": "Manage your timer and workspace preferences.",
  "/templates": "Create and reuse collections of focus tasks.",
  "/auth/login": "Log in to sync your Pomodoro workspace across devices.",
} as const

const titles = {
  "/projects": "Projects — Pomodoro",
  "/reports": "Focus reports — Pomodoro",
  "/settings": "Settings — Pomodoro",
  "/templates": "Templates — Pomodoro",
  "/auth/login": "Log in — Pomodoro",
} as const

function isScreen(pathname: string): pathname is keyof typeof screens {
  return Object.hasOwn(screens, pathname)
}

const socialTitle = "Pomodoro Timer - Focus, Tasks & Breaks"

export function usePageTitle(route: keyof typeof screens | null) {
  const {
    workspace: { timer },
    hydrated,
    nowMs,
  } = useFocusSnapshot((value) => value)

  if (!route) return "Pomodoro - Focus timer"

  if (route !== "/" && route !== "/focus") return titles[route]

  if (!hydrated) return socialTitle

  const paused = timer.run_id !== null && timer.deadline_ms === null

  return `${paused ? "Paused · " : ""}${formatTimerClock(timer, nowMs)} · ${timerPhaseLabels[timer.phase]} - Pomodoro`
}

export function PageMetadata({
  route,
  nonce,
}: {
  route: keyof typeof screens | null
  nonce: string | undefined
}) {
  const title = usePageTitle(route)
  const { props } = usePage()

  const canonical =
    route === "/" && props.indexable === true && publicConfig.publicOrigin
      ? new URL("/", publicConfig.publicOrigin).href
      : undefined

  const description = route
    ? descriptions[route]
    : "Plan tasks, focus in intervals, and track your time."

  const image = canonical ? new URL("/og.png", canonical).href : undefined

  return (
    <>
      <Head title={title}>
        <meta name="description" content={description} />
        <meta
          name="robots"
          content={canonical ? "index, follow" : "noindex, nofollow"}
        />
      </Head>
      {route === "/" && (
        <Head>
          <meta property="og:type" content="website" />
          <meta property="og:title" content={socialTitle} />
          <meta property="og:description" content={description} />
          <meta property="og:site_name" content="Pomodoro by Yopem" />
          <meta name="twitter:card" content="summary_large_image" />
          <meta name="twitter:title" content={socialTitle} />
          <meta name="twitter:description" content={description} />
        </Head>
      )}
      {canonical && (
        <Head>
          <link rel="canonical" href={canonical} />
          <meta property="og:url" content={canonical} />
        </Head>
      )}
      {image && (
        <Head>
          <meta property="og:image" content={image} />
          <meta property="og:image:width" content="3500" />
          <meta property="og:image:height" content="1440" />
          <meta property="og:image:alt" content="Yopem logo" />
          <meta name="twitter:image" content={image} />
          <meta name="twitter:image:alt" content="Yopem logo" />
        </Head>
      )}
      {canonical && (
        <Head>
          <script nonce={nonce} type="application/ld+json">
            {JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebApplication",
              name: "Pomodoro",
              url: canonical,
              description,
              applicationCategory: "ProductivityApplication",
              operatingSystem: "Web browser",
            }).replaceAll("<", "\\u003c")}
          </script>
        </Head>
      )}
    </>
  )
}

export function Pomodoro() {
  const { url, props } = usePage()

  const pathname =
    new URL(url, "http://localhost").pathname.replace(/\/$/, "") || "/"

  const [queryClient] = useState(() => new QueryClient())

  const { workspace, hydrated, error, owner } = useFocusSnapshot(
    (value) => value,
  )

  const { settings, timer } = workspace

  const [nonce] = useState(
    () => z.string().nullish().parse(props.cspNonce) ?? undefined,
  )

  const route = isScreen(pathname) ? pathname : null
  const Screen = route ? screens[route] : null

  return (
    <CSPProvider nonce={nonce}>
      <ThemeProvider
        theme={settings.theme}
        ready={hydrated}
        mirrorPreference={error === null}
        forcedTheme={
          settings.dark_while_running && timer.deadline_ms !== null
            ? "dark"
            : undefined
        }
      >
        <QueryClientProvider client={queryClient}>
          <ToastProvider>
            <PageMetadata route={route} nonce={nonce} />
            <a href="#main" {...stylex.props(styles.skipLink)}>
              Skip to content
            </a>
            <AppShell>
              <RouteBoundary key={pathname}>
                {Screen ? <Screen key={owner.generation} /> : <RouteNotFound />}
              </RouteBoundary>
            </AppShell>
          </ToastProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </CSPProvider>
  )
}

const styles = stylex.create({
  skipLink: {
    position: "fixed",
    insetBlockStart: 12,
    insetInlineStart: 12,
    zIndex: 100,
    padding: 12,
    backgroundColor: tokens["--background"],
    color: tokens["--foreground"],
    transform: { default: "translateY(-200%)", ":focus": "translateY(0)" },
  },
})

class RouteBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? <RouteError /> : this.props.children
  }
}
