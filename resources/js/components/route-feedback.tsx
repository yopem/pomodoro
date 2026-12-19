import { Link } from "@inertiajs/react"
import { CircleAlertIcon, CompassIcon } from "lucide-react"

import { Box } from "@/components/ui/box"
import { Button } from "@/components/ui/button"
import { Container } from "@/components/ui/container"
import {
  Empty,
  EmptyContent,
  EmptyHeader,
  EmptyMedia,
} from "@/components/ui/empty"
import { Heading } from "@/components/ui/heading"
import { HStack } from "@/components/ui/hstack"
import { Stack } from "@/components/ui/stack"
import { Text } from "@/components/ui/text"

function reloadPage() {
  window.location.reload()
}

export function RouteError() {
  return (
    <Box render={<main id="main" tabIndex={-1} />}>
      <Container variant="focus">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CircleAlertIcon size={20} aria-hidden="true" />
            </EmptyMedia>
            <Stack spacing="compact" layout="centered">
              <Text variant="eyebrow">Something went wrong</Text>
              <Heading render={<h1>This page could not load</h1>} />
              <Text tone="muted">
                Try loading the page again, or return to your timer.
              </Text>
            </Stack>
          </EmptyHeader>
          <EmptyContent>
            <HStack layout="centered">
              <Button onClick={reloadPage}>Reload page</Button>
              <Button
                variant="outline"
                render={<a href="/" aria-label="Return to timer" />}
              >
                Return to timer
              </Button>
            </HStack>
          </EmptyContent>
        </Empty>
      </Container>
    </Box>
  )
}

export function RouteNotFound() {
  return (
    <Box render={<main id="main" tabIndex={-1} />}>
      <Container variant="focus">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CompassIcon size={20} aria-hidden="true" />
            </EmptyMedia>
            <Stack spacing="compact" layout="centered">
              <Text variant="eyebrow">Error 404</Text>
              <Heading render={<h1>Page not found</h1>} />
              <Text tone="muted">
                This page may have moved, or the address may be incorrect. Check
                the address or return to your timer.
              </Text>
            </Stack>
          </EmptyHeader>
          <EmptyContent>
            <Button
              render={
                <Link href="/" preserveState aria-label="Return to timer" />
              }
            >
              Return to timer
            </Button>
          </EmptyContent>
        </Empty>
      </Container>
    </Box>
  )
}
