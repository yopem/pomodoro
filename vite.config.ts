import type { Plugin } from "vite"

import inertia from "@inertiajs/vite"
import babel from "@rolldown/plugin-babel"
import react from "@vitejs/plugin-react"
import { recommendedRules } from "@yopem-ui/oxlint-plugin"
import formatPreset from "@yopem/oxfmt-config/config"
import baseLint from "@yopem/oxlint-config"
import reactLint from "@yopem/oxlint-config/react"
import laravel from "laravel-vite-plugin"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"
import { VitePWA } from "vite-plugin-pwa"
import { defineConfig, lazyPlugins } from "vite-plus"

function singleServiceWorkerOutput(): Plugin {
  return {
    name: "single-service-worker-output",
    config(config) {
      const output = config.build?.rolldownOptions?.output

      if (
        !output ||
        Array.isArray(output) ||
        output.inlineDynamicImports !== true
      )
        throw new Error("Unexpected service worker output configuration")

      delete output.inlineDynamicImports
      output.codeSplitting = false
    },
  }
}

const source = fileURLToPath(new URL("./resources/js", import.meta.url))
const stylexPlugins = [
  [
    "@stylexjs/babel-plugin",
    {
      aliases: { "@/*": [`${source}/*`] },
      dev: process.env.NODE_ENV !== "production",
      runtimeInjection: false,
      treeshakeCompensation: true,
      unstable_moduleResolution: { type: "commonJS" },
    },
  ],
] satisfies NonNullable<NonNullable<Parameters<typeof babel>[0]>["plugins"]>

const require = createRequire(import.meta.url)
const stylexPostcss = require("@stylexjs/postcss-plugin")({
  cwd: fileURLToPath(new URL(".", import.meta.url)),
  include: ["resources/js/**/*.{ts,tsx}"],
  babelConfig: {
    babelrc: false,
    parserOpts: { plugins: ["typescript", "jsx"] },
    plugins: stylexPlugins,
  },
  useCSSLayers: true,
})

if (typeof stylexPostcss?.postcssPlugin !== "string")
  throw new Error("Invalid StyleX PostCSS plugin")

const config = defineConfig({
  lint: {
    ...baseLint,
    plugins: [...baseLint.plugins, ...reactLint.plugins],
    jsPlugins: [
      ...baseLint.jsPlugins,
      ...reactLint.jsPlugins,
      { name: "yopem-ui", specifier: "@yopem-ui/oxlint-plugin" },
    ],
    rules: {
      ...reactLint.rules,
      ...recommendedRules,
      "yopem-ui/no-raw-stylex-colors": "error",
    },
    overrides: [
      // Keep React and UI checks active on files that only the base preset skips.
      {
        files: ["**/*"],
        // Override globs match files, not their parent directories.
        excludeFiles: (baseLint.ignorePatterns ?? []).flatMap(
          (pattern: string) => [pattern, `${pattern}/**`],
        ),
        rules: baseLint.rules,
      },
      ...(baseLint.overrides ?? []),
      {
        files: ["resources/js/components/ui/**/*.{tsx,jsx}"],
        rules: {
          "yopem-ui/enforce-styling-methods": "off",
          "yopem-ui/no-restyle": "off",
          "yopem-ui/no-raw-stylex-colors": "off",
          "yopem-ui/prefer-layout-primitives": "off",
          "yopem-ui/static-stylex": "off",
        },
      },
    ],
    ignorePatterns: [
      "public/**",
      "bootstrap/ssr/**",
      "storage/**",
      "target/**",
    ],
    options: {
      ...baseLint.options,
      denyWarnings: true,
      typeAware: true,
      typeCheck: true,
    },
  },
  fmt: {
    ...formatPreset,
    experimentalTailwindcss: undefined,
    ignorePatterns: [
      ...(formatPreset.ignorePatterns ?? []),
      "**/*.md",
      "resources/views/**",
    ],
  },
  plugins: lazyPlugins(() => [
    laravel({
      input: ["resources/js/app.tsx"],
      refresh: ["resources/views/**"],
      detectTls: false,
    }),
    inertia({ ssr: { host: "127.0.0.1" } }),
    babel({ plugins: ["babel-plugin-react-compiler", ...stylexPlugins] }),
    react(),
    VitePWA({
      strategies: "injectManifest",
      srcDir: "resources/js/service-worker",
      outDir: "public/build",
      base: "/",
      scope: "/",
      filename: "sw.ts",
      registerType: "prompt",
      injectRegister: false,
      manifest: false,
      injectManifest: {
        buildPlugins: { vite: [singleServiceWorkerOutput()] },
        globDirectory: "public",
        globPatterns: [
          "build/assets/**/*.{js,css,woff2}",
          "icons/*.{png,svg,ico}",
          "site.webmanifest",
          "offline.html",
          "offline.css",
        ],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
      },
    }),
  ]),
  envPrefix: "PUBLIC_",
  server: {
    host: "localhost",
    port: 5173,
    strictPort: true,
    // The app writes to storage/ and Cargo to target/: neither is a change to the frontend.
    watch: { ignored: ["**/storage/**", "**/target/**"] },
  },

  resolve: { alias: { "@": source } },
  css: { postcss: { plugins: [stylexPostcss] } },
})

export default config
