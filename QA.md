# Pomodoro QA

Run workflows, not the full checklist, for a small change. Use the sections
below as the coverage map. Select the affected section and any shared boundary
that changed. For a release, run P0 before P1, then P2. Reuse setup and capture
one evidence bundle per case. When a case has variants, record the result of
each variant before you mark the case passed.

## Shared setup and evidence

1. Record the revision, installed Bun and Rust versions, local web and API
   origins, browser version, and approved scope. Check for existing services
   before startup. Use pinned tools and lockfiles. Lint, format, and typecheck
   can run by default; builds, tests, browser/API runs, and service changes need
   approval. Use Playwriter in this project's tab group for browser runs.
2. Use only approved isolated non-production resources. Guest runs start with
   `GET /api/session` returning 200 and `user: null`. For account runs, use a
   dedicated test account A; add account B or a second tab only where needed and
   approved. Do not copy cookies, read secrets, or use another project's
   services. If prerequisites are missing, record the case as blocked.
3. From the repository root, use the documented commands. Get paths, methods,
   request bodies, and expected responses from current OpenAPI and source; do
   not guess a payload. Use the exact fixtures in the case or its detailed
   reference. When a case modifies a workspace, save its baseline first.
4. Save sanitized results in ignored `qa-artifacts/<run>/<case-id>/`. For
   browser work, save a screenshot, trace, or state comparison; for HTTP work,
   save the status, safe headers, and relevant body fields; for static or build
   work, save command output. Inspect the evidence. Record date, revision,
   environment, result (`pending`, `passed`, `failed`, or `blocked`), artifact
   path, and failures or blockers by variant. Unchecked cases are pending unless
   a run record says otherwise.
5. Remove only named QA records. Restore the original data, session, route,
   browser settings, and cache or network settings that the case changed.
   Release held responses and remove only case-owned handlers. Stop only
   case-owned services. Read-only cases need no data cleanup.

**Detailed procedures and prior results:** old `QA-###` IDs refer to `QA.md` at
`437375bb856c` (`git show 437375bb856c:QA.md`). The previous edited checklist is
also available locally in ignored `docs/qa-case-history.md`. Use the linked IDs
for fault injection, exact fixtures, and prior evidence, not as separate
checklists to rerun. Old approvals and passes do not apply to a new revision. If
a prior procedure differs from current source or approval, stop and record what
needs confirmation.

## Account, privacy, and public boundaries

- [ ] **QA-301 · P0 — OAuth entry and callback.** With an approved issuer test
      account, open `/auth/login`, `/auth/login/`, and `/auth/login?example=1`.
      Verify the login page sends users to `/auth/authorize`, not back to
      itself; verify callback, logout, `/auth/login/extra`, `/auth/unknown`, and
      `/api/unknown` do not render the login page or the frontend fallback.
      Check login HTML for `no-store`, `noindex`, CSP, and a request ID.
      Complete one safe local return. Use the isolated callback variants in
      QA-015: altered state, missing verifier, and repeated callback. Verify no
      session is issued for a denied callback and return paths stay local.
      Reference: QA-015, QA-129, QA-137–141, QA-147.
- [ ] **QA-302 · P0 — Account boundary.** In A's workspace create
      `QA-private-A`. Switch to approved B in the account test setup. Repeat A's
      captured workspace read, save, import, and logout using B's session and
      A's `X-Pomodoro-User` header. With equal workspace revisions, expect 409
      for the mismatch and 400 for missing or malformed headers. Check that B
      stays signed in, neither workspace changes, and no private data is
      returned. Verify a fresh B request works. Repeat the denial check with an
      invalid or expired session against the current contract. Reference:
      QA-016, QA-034, QA-045, QA-053.
- [ ] **QA-303 · P0 — Session or partition failure.** With `QA-private-A`
      visible, fail the next partition read per QA-028. Verify A's data
      disappears from the new context. Resume a queued action after the owner
      changes and again after A returns. Verify no stale action or response
      takes effect. Reference: QA-028, QA-034–035, QA-053.
- [ ] **QA-304 · P0 — Logout when local data is unavailable.** In approved A,
      block the account cache, fail session verification, and separately inject
      a cache error after the server confirms logout. Use the account recovery
      UI to sign out in each variant. Check the confirmed signed-out state and
      that prior private content cannot reappear; a failed server logout must
      not claim success. Reference: QA-099–102, QA-220.
- [ ] **QA-305 · P0 — SSR CSP and security headers.** Request `/` twice in
      parallel. Compare each response's CSP with its own script nonces, verify
      different nonces, and verify that the authorized app hydrates under the
      policy. Check same-origin headers and production-only HTTPS/HSTS in the
      approved environment. Use QA-037 for the browser CSP check. Reference:
      QA-037, QA-066, QA-141.
- [ ] **QA-306 · P0 — Trusted proxy addresses.** In an approved isolated API
      with `TRUSTED_PROXY_IPS=127.0.0.3`, use the reserved addresses and
      malformed header variants in QA-071. Verify that only the configured peer
      can supply one valid client address and that rate limits use the intended
      identity. Reference: QA-071.
- [ ] **QA-307 · P0 — Private responses stay out of PWA caches.** With the
      installed production worker and A signed in, visit API, auth, and private
      pages per QA-134. Inspect Cache Storage. Verify none of those responses is
      stored or served offline. Repeat after a worker update when cache rules
      change. Reference: QA-020, QA-134.

## Workspace persistence, recovery, and import

- [ ] **QA-308 · P0 — Guest storage and backup isolation.** Create `Study`,
      `Read chapter 1` (estimate 2), and template `Evening`. Reload and export a
      baseline. With the approved guest fault procedure, fail a write and try a
      corrupt or unsupported backup; verify existing work survives and automatic
      recovery copies stay bounded. Review a valid backup, cancel, then repeat
      and confirm as the original owner. In an approved account variant, switch
      owner after review; old confirmation must never replace the new workspace.
      Reference: QA-004–005, QA-029–031, QA-057, QA-148, QA-150, QA-155,
      QA-161–163, QA-218.
- [ ] **QA-309 · P0 — Concurrent saves and stale cache.** Open two approved A
      tabs. Add `Read` and `Review` independently; then edit notes to
      `older tab` and `newer persisted` with a delayed storage event. Force a
      revision conflict. Verify valid additions converge, newer persisted work
      is not overwritten, and an unready or stale tab cannot dispatch. Compare
      server revision and both tabs after reload. Reference: QA-017, QA-059,
      QA-090–091, QA-119, QA-145–146.
- [ ] **QA-310 · P0 — Uncertain save after reload.** Hold the response to
      `PUT /api/workspace` for `Read` after the server commits, then reload and
      recover. Repeat for reload before send and missing primary data. Verify
      recovery preserves the original request identity, never duplicates a
      write, and only retires the journal after it can confirm the result. A
      missing cache with no pending work must restore the account copy.
      Reference: QA-054, QA-086–087, QA-097, QA-103–104.
- [ ] **QA-311 · P0 — Recovery fences and storage failures.** Run the delayed
      original save and import with the account-copy choice. Repeat with an
      uncertain replacement fence and with failure during local replacement
      after a later edit. Verify old work cannot overwrite the selected copy,
      later edits survive, and uncommitted fences are not acknowledged. A
      corrupt or unknown journal must remain preserved and must not dispatch.
      Use the controlled failure points in QA-058 and QA-092–095. Reference:
      QA-058, QA-088–089, QA-092–095, QA-112–116.
- [ ] **QA-312 · P0 — Explicit and repeatable guest import.** Start with guest
      task `Read` and account task `Review`. Check that the UI explains the
      scope for timer and settings, and that cancel does not write. Import once.
      Run the interrupted cases before the marker, after the marker, and before
      retirement with exact retry data; repeat with absent/different marker,
      journal failure, and a metadata write. Verify no duplicate records, no
      lost pending import, and no import or retirement under a different owner.
      Compare guest and account snapshots and the saved receipt. Reference:
      QA-018, QA-055, QA-080, QA-096, QA-110–116, QA-118.
- [ ] **QA-313 · P1 — Workspace request validation.** With isolated data, use
      current OpenAPI to build save/import envelopes of 20,000,000 and
      20,000,001 UTF-8 bytes. Include Japanese text and emoji. Repeat with
      missing fields, unknown fields, malformed Unicode, PostgreSQL null
      characters, duplicate keys, and the documented safe JSON and non-JSON
      errors. Verify exact status and error shape, supported Unicode round-trip,
      and no mutation on rejection. Check generated client alignment once for
      both operations. Reference: QA-022–023, QA-032–033, QA-047, QA-052.
- [ ] **QA-314 · P0 — Workspace size without data loss.** Build near-limit guest
      and account fixtures using QA-105–108. Verify browser JSON byte counts
      agree with the server. Reject a merge over the limit without losing either
      copy or changing revisions or receipts. For an oversized legacy workspace,
      check that the recovery and export paths still work. Reference:
      QA-105–108.
- [ ] **QA-315 · P1 — Account timeouts and retry UI.** In A, delay session read,
      workspace read, save, import, and logout beyond 30 seconds; cancel one
      read before the deadline. Verify bounded pending state, accurate status
      and conditional retry, and no state change from a canceled or obsolete
      response. Reference: QA-056, QA-142, QA-146.

## Session history regression checks

### Shared setup

Use the root `QA.md` shared setup in an approved isolated guest workspace with
the browser time zone set to UTC. Use the existing local web origin (default
`http://127.0.0.1:13001`) and its configured API. From `/settings`, use **Export
backup** to save the clean baseline. In a copy of that backup, set `projects` to
`[{"id":"qa-study","name":"Study","color":"blue","archived":false},{"id":"qa-reading","name":"Reading","color":"green","archived":false}]`
and set `sessions` to one record:

```json
{
  "id": "qa-focus",
  "task_id": null,
  "task_title": "Read",
  "project_id": "qa-study",
  "project_name": "Study",
  "started_at_ms": 1767345277421,
  "duration_seconds": 95,
  "completed": false
}
```

Restore the copy using the backup controls. Open
`/reports/?period=week&date=2026-01-02&page=1`. Use **Edit Read** or the
**Edit** button for the current title, then **Save focus record**. Before each
case, restore this fixture unless the case lists a change to it. Save sanitized
backup comparisons and report screenshots in `qa-artifacts/<run>/<case-id>/`.
After each case restore the clean baseline, release case-owned browser control,
and remove any unsanitized downloads. Record revision, date, environment, and
result per root `QA.md`.

### Pending cases

- [ ] **QA-SESSION-01 · P1 — Rename without changing report totals.** Purpose:
      preserve history when the live project name changes. With the shared
      fixture,
  1. Capture the total and the `Study` project row in `/reports`.
  2. In `/projects`, edit `Study`, set **Project name** to `Research`, and
     select **Save project**. Reopen `/reports` before editing history.
  3. Open **Edit Read**, change only **Task name** to `Read revised`, and save.
     Reload the report and export a backup. The historical project remains
     `Study` before and after the record edit. Total focus and project time stay
     equal to baseline; only `task_title` changes in `qa-focus`. Evidence:
     `QA-SESSION-01/` report screenshots at all three stages and the
     before/after session JSON. Cleanup: shared. Status: pending.
- [ ] **QA-SESSION-02 · P1 — Deleted project stays selected.** Purpose: retain
      the historical ID and name, not `No project`. With the shared fixture,
  1. In `/projects`, delete `Study` with the **Delete project** confirmation.
  2. Open **Edit Read** in the report. Verify the **Project** control shows
     `Study` and offers `No project` separately. Save with no changes.
  3. Reopen, change only **Task name** to `Read after deletion`, save and
     reload. The original ID, name, timestamp and 95 seconds remain; the report
     still groups the record under `Study`. Evidence: `QA-SESSION-02/` selection
     and report screenshots plus before/after session JSON. Cleanup: shared.
     Status: pending.
- [ ] **QA-SESSION-03 · P1 — Time and duration edits are independent.** Purpose:
      check precise storage, end-time math, and report updates. With the
      fixture,
  1. Set **Focus minutes** to `3`, save, and export; expect 180 seconds and
     exact timestamp `1767345277421`.
  2. Reopen, set **Start time** to `09:15`, and save. Expect timestamp
     `1767345300000`, 180 seconds, and unchanged project snapshot.
  3. Restore the fixture. Set only **End time** to `09:16` and save. Expect 83
     seconds (round 82.579), exact original timestamp and unchanged project.
  4. Restore the fixture. Set only **Date** to `2026-01-03` and save. Expect
     timestamp `1767431640000` (`09:14` UTC), 95 seconds, and unchanged project.
     Check that the report moves the record to January 3. Evidence:
     `QA-SESSION-03/` session exports and resulting report totals. Cleanup:
     shared. Status: pending.
- [ ] **QA-SESSION-04 · P1 — Explicit project reassignment and removal.**
      Purpose: confirm intentional grouping changes. With the shared fixture,
  1. Edit `Read`, select `Reading`, save, and export. Expect `qa-reading` and
     `Reading`; timestamp and duration are unchanged.
  2. Reopen, select `No project`, save and reload. Expect `project_id: null`,
     `project_name: ""`, the `No project` report row, and unchanged total.
     Evidence: `QA-SESSION-04/` report and session exports. Cleanup: shared.
     Status: pending.
- [ ] **QA-SESSION-05 · P1 — Existing long duration and invalid replacements.**
      Purpose: keep stored values outside the manual entry limit editable
      without expanding that limit. Restore the fixture with
      `duration_seconds: 90001`.
  1. Change the title only and save. Expect exactly 90001 seconds after reload.
  2. Reopen and set **Focus minutes** to `1441`. Save. Expect inline limit
     feedback and no write. Repeat with `0`, then with start `09:14` and end
     `09:13` (restore the minutes before the last variant). Expect invalid
     fields to receive focus; values in the saved record do not change.
     Evidence: `QA-SESSION-05/` field errors, focus, and session exports.
     Cleanup: shared. Status: pending.
- [ ] **QA-SESSION-06 · P1 — Create a manual record.** Purpose: retain add flow.
      With the shared fixture, select **Add focus time**, set **Date** to
      `2026-01-02`, **Task name** to `Manual read`, **Project** to `Reading`,
      leave start and end blank, and enter `25` minutes. Save and reload. Expect
      a new session at noon UTC (`1767355200000`) with 1500 seconds and
      `qa-reading` / `Reading`; the original record is unchanged. Evidence:
      `QA-SESSION-06/` report and session exports. Cleanup: shared. Status:
      pending.
- [ ] **QA-SESSION-07 · P1 — Project disappears before save.** Purpose: avoid
      assigning a stale project or silently clearing it. Open the fixture
      workspace in two same-origin browser tabs. In tab A edit `Read` and select
      `Reading`. In tab B delete `Reading`. In tab A save. Expect the dialog to
      stay open, a project-unavailable error, and the stored `Study` session
      unchanged. Select `No project` and save to recover. Evidence:
      `QA-SESSION-07/` error and before/after session exports. Cleanup: shared;
      close only the case tab. Status: pending.

Coverage: snapshot retention and totals 01–02; independent precision 03; project
selection 04 and 07; manual validation 05; add flow 06. No backend schema,
authorization, PWA, or deployment behavior changes.

## Local logout and concurrent authentication

### Shared setup

Use the isolated PostgreSQL database and pinned server toolchain in the root
`QA.md` setup. Use the registered QA origin (`http://127.0.0.1:13001` by
default; API listener `127.0.0.1:18001`). From the repository root, run
`bun run db:migrate` on the disposable database before starting the new backend.
Stop old backend replicas before enabling refresh on the new version; old code
does not honor the lease. Sign in through the approved issuer as accounts A and
B. Obtain their app user IDs from `GET /api/session`; use their isolated cookie
jars. Use `X-Pomodoro-User: <A ID>` and `Origin: <QA origin>` on A's logout. Use
a second backend process only in the approved concurrency environment. Issuer
delay, token rotation, and failure controls require an approved issuer fixture
or controlled QA egress; no local issuer override is shipped. Mark those cases
blocked until the fixture or controls exist. Save sanitized status summaries and
timestamped DB/issuer traces to ignored `docs/qa-auth-evidence/`; omit cookies,
token bodies, hashes, personal data and live headers. Delete isolated
users/session data and stop only QA processes after each case, or reset the
disposable database after all cases.

- [ ] **AUTH-F2-01 · P0 — Local logout during issuer outage.** With A's live app
      session and expired access token, deny QA backend access to issuer
      endpoints. `POST /auth/logout` as A. Expect `204`, both app cookie
      expirations, and deletion of only A's session. Expect no issuer request
      and no app session on subsequent `GET /api/session` using the former
      cookie. Record status, expiration attributes and scoped row counts.
- [ ] **AUTH-F2-02 · P0 — Origin and account checks.** With fresh A and B app
      sessions, separately send A logout with missing, duplicate or foreign
      `Origin` (expect `403`); with correct origin but missing, duplicate or
      malformed `X-Pomodoro-User` (expect `400`); and with B's ID (expect
      `409`). Each must leave both rows and cookies intact. With correct headers
      but missing or expired app session expect `401`; with a duplicate
      `pomodoro_session` cookie expect `400`. Save status and row-count
      evidence. Confirm workspace requests still require verified issuer
      identity.
- [ ] **AUTH-F4-01 · P1 — Routine verification and pool use.** Use concurrent
      `GET /api/session` requests for live A with a cold JWKS cache. Delay the
      allowed JWKS response. Inspect PostgreSQL while requests wait: no state
      `idle in transaction`, session row lock or checked-out auth connection
      from these requests. Restore issuer response and expect `200` and A's app
      ID. Save sanitized DB activity and status timelines.
- [ ] **AUTH-F4-02 · P0 — Coordinated refresh and rotation.** Expire A's access
      token but keep its app session live. Send parallel `GET /api/session`
      requests to two replicas against the same DB. Delay a successful rotating
      refresh, then release it. Expect one refresh exchange, both requests to
      return A on completion, and a subsequent request to reuse the new state.
      Inspect DB activity during the delay as in AUTH-F4-01. Save status, issuer
      call counts and activity timelines.
- [ ] **AUTH-F4-03 · P0 — Logout during refresh.** Hold A's refresh response
      after the exchange starts. Log out as A before releasing it. Expect
      immediate local `204`; release the response and expect the pending lookup
      to return `200` with `user: null`, no row recreated, and B unaffected.
      Repeat with app expiry during the exchange. Save status and scoped DB
      counts.
- [ ] **AUTH-F4-04 · P0 — Refresh failure and abandoned owner.** On separate
      expired-access sessions, return `invalid_grant` (expect `200` with
      `user: null` and deleted row), then return a transient issuer error
      (expect `503` and intact row, then successful retry). Interrupt a replica
      after claim but before the exchange reaches the issuer; wait for claim
      expiry and expect another replica to refresh. Return a refreshed token for
      the wrong subject in a separate run (expect no authorized response and no
      live row). Save status, row counts and refresh timelines. A lost response
      after issuer-side token rotation can require sign-in again.
- [ ] **AUTH-F4-05 · P1 — Migration compatibility.** On isolated PostgreSQL with
      the previous migration and an existing app session, apply the new
      migration with `bun run db:migrate` from the repository root. Verify
      existing rows start without a lease and authenticate after startup. Stop
      the new backend and run
      `cargo run --locked -p pomodoro-migration -- down -n 1` from the
      repository root; verify original session data remains. Save migration
      versions and sanitized row counts.

- [ ] **AUTH-F4-06 · P0 — Temporary verification failure after rotation.** Start
      with A's expired access token and a cached matching verification key.
      Return a refresh response signed under a new key, and fail the key fetch.
      Expect `503`, a live session row, and no user response. Restore key access
      and allow the verifier retry interval to pass. Expect `200` with A's ID,
      and no second refresh exchange. Save status, row counts and issuer call
      totals.
- [ ] **AUTH-F4-07 · P0 — Logout during routine verification.** With A's live
      app session and unexpired access token, delay a cold-cache JWKS lookup for
      `GET /api/session`. Complete A's local logout before releasing the JWKS
      response. Expect `204` from logout, `200` with `user: null` from the
      pending lookup, and no A session row. Save status, issuer call totals and
      scoped DB counts.

Coverage: local authorization and request guards → AUTH-F2-01/02; verification
and refresh pool use, ownership, revocation and retry → AUTH-F4-01 through 04
and AUTH-F4-06/07; database rollout → AUTH-F4-05. UI, PWA, analytics and
unrelated APIs are out of scope.

## Account reconcile decisions

### Setup

Use `QA.md` shared setup and its approved isolated account A. Use account B only
in the ownership case. Use the pinned browser/runtime and documented localhost
web origin (`127.0.0.1:13001` for Vite). Run P0 before P1. Save A's workspace
baseline before each case. Use the existing fault procedures linked from
`QA.md`; if a fault point is not available on this revision, stop and record it
as blocked rather than changing production data. Save only sanitized request
order, revisions, hashes, status text, and named fixture results in
`qa-artifacts/account-sync/<case-id>/result.md`. No credentials or full private
snapshots. Release held requests, remove case-owned hooks, restore storage and
network settings, restore the isolated baseline, and remove only named QA data.

- [ ] **QA-SYNC-01 · P1 — Acknowledge or apply the server copy.** Pending.
      Covers the clean reconciliation paths. In isolated A, let task
      `QA sync baseline` settle. 1. Reload at `/` with an equal local and remote
      copy. 2. Use A in a second isolated browser profile to save
      `QA sync remote`; reload the first profile with its unchanged local
      copy. 3. Repeat with the first profile's primary account cache absent and
      no journal (QA-310). Inspect the account status, task names, stamp and
      network trace. Equal copies need no `PUT`; unchanged or fresh local data
      receives the server copy and its stamp without a `PUT`. Both profiles show
      the expected data after reload. Save variant results and apply shared
      cleanup.
- [ ] **QA-SYNC-02 · P0 — Journal before dispatch.** Pending. Covers safe local
      saves and the before-send baseline check (QA-309–311). With matching
      server and acknowledged revisions, add `QA sync local`. 1. Observe journal
      creation and the `PUT /api/workspace` in order; allow a successful
      response. 2. Repeat with journal creation blocked. 3. Repeat with a newer
      persisted edit (`QA sync newest`) added before dispatch. Inspect the
      journal and trace. The first request uses the acknowledged revision,
      follows a durable journal write, and retires the journal only after
      acknowledgement. No request leaves after a failed journal write. No
      request sends the obsolete snapshot in step 3; the newest edit remains.
      Save the evidence and apply shared cleanup.
- [ ] **QA-SYNC-03 · P0 — Pending request recovery.** Pending. Covers journal
      precedence (QA-310–312). Use `QA sync local` and a guest task
      `QA sync guest`.
  1. Hold the save response after commit and reload. 2. Repeat before commit or
     with a nonmatching remote hash. 3. Repeat with a pending import, then a
     pending resolution (matching newer revision and hash, ambiguous
     predecessor, and nonmatching revision or hash). 4. Repeat with the primary
     cache absent. Observe `GET /api/workspace`, the journal identity, and the
     conflict status. A proven save or unambiguous resolution can finish;
     uncertain attempts, pending imports, or missing primary data remain for
     review without automatic resends. Check that a proven result does not
     overwrite a later local edit. Save the variant results and apply shared
     cleanup.
- [ ] **QA-SYNC-04 · P0 — Reject an obsolete owner.** Pending. Covers the
      asynchronous continuation guards (QA-303, QA-315). Start A with
      `QA sync private A` and B without that task. 1. Hold A's workspace read or
      remote hash completion and switch to B through the approved account
      flow. 2. Release A's continuation. 3. Repeat while the local hash,
      replacement lock, or stamp lock is pending. Inspect request order, visible
      task names, stamps and journals. A's obsolete work cannot replace B's
      cache, acknowledge a stamp, retire a journal, publish a stale conflict, or
      send a save. Save the sanitized results and apply shared cleanup,
      including restoring the original signed-in state.
- [ ] **QA-SYNC-05 · P0 — Keep both copies on disagreement.** Pending. Covers
      the conflict branches (QA-309–311). Start from a matched stamp and
      workspace; use `QA sync local` and `QA sync remote` as divergent edits. 1.
      Make both changes and reload the first profile. 2. Repeat with an invalid
      stamp and differing hashes. 3. Use the isolated stamp fault procedure to
      set a newer stamp or a same-revision stamp with a different hash, even
      when the workspaces match. Inspect the conflict status, local/remote task
      names, stamps, and write trace. No automatic replacement, acknowledgement,
      or `PUT` occurs. The revision disagreement retains its specific message.
      Save variant results and apply shared cleanup, including restoring the
      original stamp.

Coverage: normal alignment → QA-SYNC-01; local write and ordering → QA-SYNC-02;
pending save/import/resolution → QA-SYNC-03; ownership → QA-SYNC-04; conflict
and invalid or mismatched stored baselines → QA-SYNC-05. PWA, payment, and
deployment are out of scope: no changes to those boundaries.

## Timer, tasks, and collections

Use the isolated guest setup in root `QA.md`. Run from the repository root. Use
the existing local web origin (`http://127.0.0.1:13001` by default), the project
Bun pin, and two tabs from the same disposable browser profile. Confirm Web
Locks are available. Save the guest baseline before each case. Record the
revision, Bun and browser versions, and origin. Use ignored artifacts under
`qa-artifacts/<run>/<case-id>/`. Run P1 cases after any applicable P0 cases in
`QA.md`. Do not run browser, runtime, build, or automated tests without
approval.

- [ ] **QA-317 · P1 · Pending — Stale timer actions stay local.**
  - **Purpose:** An outdated timer action cannot write the workspace, replace
    the timer UI with a storage error, or interrupt sound on a current run.
  - **Prerequisites and inputs:** Use the shared guest setup. Set a 2-minute
    focus period and audible rain focus sound. Start a focus run in tab A and
    confirm that audio is active. Open `/` in A and `/focus` in B.
  - **Steps:** (1) In A, open Reset and leave its confirmation open. (2) In B,
    pause and resume the run. (3) Wait for A to show the current run behind the
    dialog, then confirm the old Reset. (4) Confirm that a fresh Pause works in
    A and clears its alert. (5) Restore the baseline and repeat with Skip and
    Short break, then with B letting the old run complete and starting a
    replacement. For non-dialog Start/Pause races, use the existing lock/clock
    procedure in the QA-038–043 references in root `QA.md`.
  - **Expected:** Only the timer card shows
    `Timer changed in another tab. Review it before retrying.` The current run,
    audio if enabled, and other workspace controls remain available. The
    rejected action does not change the run ID, deadline, phase, history,
    counters, or stored workspace bytes. A fresh action applies to the current
    run. A stale owner cannot change a later workspace. Use existing ownership
    case coverage for the latter.
  - **Evidence:** Save the timer alert screenshot and before/after storage,
    history, and audio observations under `qa-artifacts/<run>/QA-317/`.
  - **Cleanup:** Close B, release any test lock, and restore the guest baseline
    and sound settings. Stop only services started for this case.

- [ ] **QA-316 · P1 · Pending — Timer transitions preserve accounting.**
  - **Purpose:** Timer transition extraction preserves locked persistence,
    partial history, phase order, and automatic completion.
  - **Prerequisites and inputs:** Use the shared guest setup. Select task
    `Read chapter 1` (estimate 1) in project `Study`. Set Focus, Short break,
    and Long break to 1 minute, long break interval to 2, and enable auto-check,
    check-to-bottom, auto-start breaks, and auto-start focus. Add an unchecked
    task `Review notes` below the selected task.
  - **Steps:** (1) Start, pause after more than 1 second at a fractional
    remainder, reload, and resume on `/focus`. (2) Repeat from a saved running
    baseline for Reset, Skip, and Short break. Confirm each interruption. (3)
    From a fresh baseline, let two focus runs complete with both tabs open. For
    the deadline/action tie, use root `QA.md` references QA-038–043. (4) Repeat
    a focus completion with auto-start breaks off and a break completion with
    auto-start focus off. (5) Repeat Reset before one second.
  - **Expected:** Pause preserves the run ID, start time, and millisecond
    precision. Each interrupted focus run of at least one second records one
    incomplete record with its original task and project, a floored duration,
    and no completion count change. Reset stays in its phase; Skip goes to a
    short break; phase selection goes to its target. A subsecond interruption
    and a completed break add no focus record. Natural completion wins for a
    still-current timer at its deadline. Each natural focus completion records
    once across both tabs. It increments the focus and task counts, checks and
    moves the task to the bottom, and chooses short then long break. Enabled
    auto-start creates a new run at the transition; disabled auto-start leaves
    the next phase stopped. Reload preserves results.
  - **Evidence:** Save clock, run ID, deadline, task order, session and count
    comparisons for each variant under `qa-artifacts/<run>/QA-316/`.
  - **Cleanup:** Release any test lock, close B, and restore guest baseline,
    timer settings, and test clock. Stop only services started for this case.

- [ ] **QA-318 · P1 — Task queue.** Create `Read chapter 1` (estimate 2, note
      `Pages 1–10`) and `Review notes` (estimate 1). Edit, reorder, select, and
      complete the tasks. Cancel one removal, then remove the intended task.
      Reload to verify identity, order, notes, and timer selection. Repeat menu
      and editor actions by keyboard and verify focus returns. Reference:
      QA-009, QA-046, QA-200, QA-211–213, QA-215.
- [ ] **QA-319 · P1 — Projects and templates.** Add `Study`, link a focus
      record, and archive it. Create `Template 1` through `Template 4`, each
      with task `Read` and estimate 1. Apply a template, reload, and check the
      task, project label (including the archived label), and unchanged old
      history. Check editor focus return and project color selection during the
      same run. Reference: QA-010–011, QA-049, QA-156, QA-201, QA-224,
      QA-227–228.
- [ ] **QA-320 · P1 — Focus mode controls.** On `/focus`, start the timer and
      use compact mode and supported browser focus controls, including the
      icon-only controls with keyboard and screen-reader names. Return to `/`
      and verify the same run continues. If the browser does not support an
      optional control, verify the fallback. Reference: QA-048, QA-180.

## History, reports, CSV, and Settings

- [ ] **QA-321 · P1 — Report totals, filters, and date boundaries.** Create
      `Study` records of 25 minutes on `2026-01-01` and 50 on `2026-01-02`; use
      `/reports` to check the sum, each day, and the streak. Also use
      `/reports/?period=week&date=2024-02-28&page=1`; page, change the range,
      and use Back/Forward. Verify the selected year, time zone, queued page
      actions, keyboard focus, and URL agree. Cross local midnight per QA-051.
      For account data, reload after sync and verify the same records and totals
      return. Reference: QA-012, QA-026, QA-044, QA-051, QA-136, QA-157,
      QA-164–165, QA-167, QA-206, QA-222–223.
- [ ] **QA-322 · P1 — Manual history validation.** Enter task `Read`, 25 minutes
      on `2026-01-01` in `Study`. Verify the saved row and report totals. Repeat
      with 0, -1, empty title, and reversed start/end times. Verify errors
      appear once per field, the first invalid control receives focus, and no
      invalid row is stored. Reference: QA-014, QA-117, QA-158, QA-206.
- [ ] **QA-323 · P0 — Scoped, formula-safe CSV.** Export records for
      `2024-02-28` through `2024-02-29` with Hours, Tab, and Include task names.
      Include task name `=1+1`, one out-of-range record, and a record from B if
      using account data. Inspect the file as text: no out-of-scope records,
      expected units and separator, and formula-like text is neutralized. Verify
      reversed and empty ranges as specified in QA-159. Reference: QA-013,
      QA-159.
- [ ] **QA-324 · P1 — Settings save and conflict.** At `/settings`, set Focus
      minutes to 25, change theme and week start, and save with the final page
      action. Check success, focus return, and persistence after reload. Check 1
      and 180 as valid; check 0, 181, empty, and 1.5 as invalid. Invalid values
      must not write; errors must be linked to the field. Dirty the draft,
      change first day of week from an approved peer, and use the explicit
      reload control; verify no silent overwrite. Inject a save failure and
      check status stays accurate. Reference: QA-135, QA-143, QA-149,
      QA-151–152, QA-154, QA-169, QA-177–178, QA-202, QA-216–218, QA-226.
- [ ] **QA-325 · P0 — Destructive confirmations.** From Account, backup restore,
      and the task menu, open each destructive confirmation by keyboard. With
      the named fixture from its detailed procedure, cancel and reopen before
      confirming. Verify no mutation on open/cancel, only the named target on
      confirm, and focus return. Repeat a pending confirmation and verify it
      cannot dispatch twice. With an approved failure, verify the error stays
      visible and retry does not lose the target. Run owner-change restore in
      QA-308, not again here. Reference: QA-144, QA-161, QA-212–213, QA-219.

## Completion alerts

- [ ] **QA-326 · P1 — Notification delivery and navigation.** Complete one
      isolated timer in an installed PWA and in the supported desktop fallback.
      Try granted and denied permission, turn off alerts while a delivery is
      pending, and inject a delivery failure. Verify no duplicate or disabled
      notification, safe failure status, and click-to-open without losing an
      open form. Do not send notifications outside the isolated origin.
      Reference: QA-019, QA-076, QA-078–081, QA-098.
- [ ] **QA-327 · P0 — Stale alerts cannot cross owners.** Queue a completion
      notification and a sound callback, change owners before delivery, and
      repeat with an unready workspace. Verify the old sound or notification
      does not appear for the new owner. Reference: QA-077, QA-084, QA-101.
- [ ] **QA-328 · P1 — Sound activation and missed alarms.** Reload a running
      timer in a browser that requires audio activation. Verify it offers
      activation, a miss does not replay after the next interaction, and a
      failed audio path does not block completion or the next timer. Reference:
      QA-019, QA-082–085.

## Browser shell, accessibility, and PWA

- [ ] **QA-329 · P1 — Navigation and responsive controls.** At 320 and 1440 CSS
      pixels, use the header to open `/`, `/focus`, `/projects`, `/templates`,
      `/reports`, and `/settings`. During that pass use a keyboard and screen
      reader for the navigation menu, Account, a Select, and a long dialog.
      Check visible focus, labels, Escape and focus return, reachable dialog
      actions, one main heading, and no clipping or horizontal overflow. Verify
      at 200% zoom and 400% reflow where applicable. Reference: QA-021, QA-024,
      QA-067–068, QA-073, QA-142, QA-160, QA-168, QA-170, QA-179, QA-203,
      QA-214–215.
- [ ] **QA-330 · P1 — Loading and hydration.** At 320 and 1440 CSS pixels, hold
      only the client entry for `/`, `/focus`, `/reports`, and `/settings` using
      the bounded delay in QA-221. Reuse the same loaded reference, capture
      light and dark states, and check reduced motion. Verify visible
      placeholders match the loaded geometry, are not focusable, and expose one
      loading status. Release scripts and check content and controls replace
      placeholders without hydration errors or changed data. Reference: QA-128,
      QA-153, QA-171–172, QA-194, QA-204, QA-215, QA-221.
- [ ] **QA-331 · P1 — Route error recovery.** Open an unknown local URL, then
      reproduce the approved route error from QA-132. Verify the unknown route
      is a 404, a failure is not shown as success or an empty state, and the
      error shell offers a usable path back to `/`. Confirm workspace contents
      do not change. Reference: QA-131–132, QA-173.
- [ ] **QA-332 · P1 — Install and offline recovery.** From an approved
      production build (shared setup), open `/` in a browser profile with no app
      installed. Inspect `/icons/site.webmanifest` in DevTools, then install
      `Pomodoro by Yopem`. Check that both PNG icons load at their declared 192
      and 512 pixel sizes for normal and maskable use. Launch in standalone mode
      at `/`. In Cache Storage, confirm the worker precaches `/offline.html`,
      `/offline.css`, and `/icons/favicon.svg`. Set the viewport to 320 CSS
      pixels, then go offline and open an uncached `/reports`. Expect the
      offline page to show the Yopem mark and “You’re offline” without missing
      assets in light or dark mode. Reconnect and activate “Try opening the
      timer” with the keyboard. Expect `/` and saved local work, with no false
      sync confirmation. Save the manifest, launch view, and offline screenshots
      under `qa-artifacts/<run>/QA-332/`. Uninstall the test app and restore
      network and theme settings. Status: pending. Affects the static manifest,
      offline assets, and `vite.config.ts`. Reference: QA-020, QA-133, QA-205.
- [ ] **QA-333 · P1 — PWA update and worker failure.** In the same approved
      installation, record caches and serve an approved newer build. Verify
      update is announced, requires confirmation, activates before reload, and
      removes old app caches. For the branding update, start from the prior
      build with `/manifest.webmanifest` and `/favicon.svg`, then update to the
      current build. Check that Cache Storage drops the old icon and that `/`
      uses `/icons/site.webmanifest` after reload. Save both cache listings in
      `qa-artifacts/<run>/QA-333/`. Inject a registration failure and verify
      safe feedback; confirm development does not register the worker. Restore
      the browser profile after collecting evidence. Status: pending. Reference:
      QA-025, QA-070.
- [ ] **QA-334 · P1 — Public metadata and sitemap.** Request `/`,
      `/sitemap.xml`, `/robots.txt`, and private routes from QA-061. Verify
      public timer content and canonical metadata are in SSR, private routes are
      not in the sitemap and are not indexed, and any structured data matches
      visible content. In an approved isolated production build configured with
      `PUBLIC_ORIGIN=https://pomodoro.yopem.com` (use the isolated listener, not
      the live host), inspect the HTML head for `/`. Expect the canonical URL
      and Open Graph URL to be `https://pomodoro.yopem.com/`. Expect Open Graph
      and Twitter to use `https://pomodoro.yopem.com/og.png`, with Yopem image
      text and Pomodoro as the service name. Request `/og.png` on that listener;
      expect 200 and the supplied 3500 × 1440 PNG. Verify the sitemap lists only
      the production home URL and `robots.txt` points to that sitemap. Save the
      sanitized head, discovery responses, and image headers under
      `qa-artifacts/<run>/QA-334/`. No data cleanup. Status: pending. Affects
      `apps/web/src/routes/index.tsx` and the documented production origin.
      Reference: QA-061, QA-147, QA-181–182.
- [ ] **QA-340 · P1 — Yopem mark and browser icons.** With the shared web setup,
      open `/projects` as a guest in a fresh browser profile. At 320 and 1440
      CSS pixels, switch between light and dark themes. The header must show the
      Yopem SVG mark at both widths, with no missing image or loss of contrast.
      Expect the Pomodoro service label at 1440 CSS pixels and the mark alone at
      320 CSS pixels. Tab to the “Pomodoro by Yopem” link and press Enter;
      expect `/` and no change to saved records. Inspect the document head and
      check that `/icons/favicon.svg`, `/icons/favicon-96x96.png`,
      `/icons/favicon.ico`, and `/icons/apple-touch-icon.png` return 200 and
      show the Yopem mark. Save screenshots and status codes under
      `qa-artifacts/<run>/QA-340/`. Restore theme and viewport. Status: pending.
      Affects `app-shell.tsx`, `__root.tsx`, and `apps/web/public/icons/`.

## Tooling, build, and local services

- [ ] **QA-335 · P1 — Static policy and CI.** From the repository root run
      `bun run lint`, `bun run format:check`, and `bun run typecheck`. Verify
      the CI and Lefthook tasks still invoke their intended checks on affected
      targets. When policy changes, use the positive and negative examples in
      QA-001–002; do not count a passing run as proof that an omitted rule is
      enabled. Reference: QA-001–003, QA-036, QA-121.
- [ ] **QA-336 · P1 — Production artifacts.** With build approval, run
      `bun run build` from the repository root. Inspect route chunks, extracted
      StyleX CSS and Geist font assets, generated worker, and SSR hydration on
      the approved origin. With container approval, check locked builds,
      separate web and API processes, same-origin routing, and graceful
      shutdown. Use current config, not the old binary revision or sample ports
      in QA-072. Reference: QA-066, QA-069–070, QA-072, QA-204, QA-207, QA-209.
- [ ] **QA-337 · P1 — Isolated database setup and failure.** Only on a fresh,
      approved local volume, set `LOCAL_POSTGRES_PASSWORD` and the matching
      `DATABASE_URL` without printing either. Run `bun run db:migrate` from the
      repository root and verify account data persists. For supervision changes,
      run the adopted-helper failure in separate disposable containers per
      QA-122. Verify the supervised database stays ready and the active request
      completes. Reference: QA-060, QA-122, QA-130.
- [ ] **QA-338 · P1 — Locked dependency advisories.** On a lockfile change or
      before release, use the approved public advisory procedure in QA-074 for
      `bun.lock` and `Cargo.lock`. Keep a sanitized report of relevant
      advisories, unavailable scanners, and disposition. Reference: QA-074.

## Visual changes only

- [ ] **QA-339 · P2 — Shared presentation.** Reuse screenshots from QA-329 and
      QA-330 when possible. At 320 and 1440 CSS pixels in light and dark mode,
      compare the changed screen against its loaded reference. Check shared
      control sizes, task card edges, typography, and overlay spacing. For timer
      ring changes, check shape in fullscreen, unobstructed text and controls,
      and a decorative SVG that adds no focus stop or announcement on each tick.
      For alert color changes, measure text contrast against its card in both
      themes. Reference: QA-049, QA-075, QA-175–176, QA-179, QA-198–201, QA-204,
      QA-207–211, QA-219, QA-225.

Payments, external task integrations, webhooks, analytics, queues, and native
clients are outside this QA plan because the app does not use them.

## Bun setup and lint scope

- [ ] QA-350 (P1, pending): From a clean Linux checkout with Node/npm, follow
      README setup. Compare `bun --revision` with the documented revision, run
      the frozen install, then run the CI type, lint, and format commands.
      Confirm the workflow reads `packageManager`, web rules remain active, and
      removed notes/desktop paths do not exist in `git ls-files`. Save sanitized
      command output in `qa-artifacts/QA-350/`. Remove the temporary checkout
      and tool prefix.

## Full starter migration (supersedes QA-350 for new revisions)

Use isolated checkout, starter toolchain, local PostgreSQL and existing QA setup. Run P0 first. Save sanitized evidence under qa-artifacts/<ID>/ and discard isolated checkout and database after each case.

- [ ] QA-351 (P0, pending): Data continuity. 1. Create task `Migration A` with old client and sync. 2. Upgrade server and reload same profile. Expect one task, unchanged owner and no anonymous access to saved account data. Record before/after export and denied response.
- [ ] QA-352 (P1, pending): Inertia navigation. 1. Start 25 minute session at /focus. 2. Visit /projects, /templates, /reports and /settings then go back. Expect same active timer and original controls. Save comparison screenshots and browser log.
- [ ] QA-353 (P1, pending): Starter deployment. 1. Follow updated README from repository root. 2. Reload /focus offline after installation. Expect production assets, no hydration errors and original offline behavior. Save build log and network trace.

## Release migration (pending)

Scope: `Dockerfile`, `docker-entrypoint.sh`, `compose.yaml`,
`compose.production.yaml`, `.dockerignore`, `.github/workflows/ci.yml`,
`lefthook.yml`, `scripts/git-hooks.sh`, `scripts/git-hooks.test.sh`, and
`README.md`. No queue or automatic migrations are part of this change.

Shared setup: Use an isolated local checkout at the tested revision. Use the
pinned Rust, Node, and pnpm versions and Docker Compose. Use a new local
PostgreSQL database only. Set `.env` from `.env.example`, with `APP_KEY` and a
URL-safe `LOCAL_POSTGRES_PASSWORD`. Set `DATABASE_URL` to that database and
confirm its host, port, and database name. Default app URL is
`http://127.0.0.1:13001`; confirm ports 13001 and 5432 are free. Keep evidence
outside the repository in `/tmp/pomodoro-release-qa/`. Do not save secrets.
All commands below run from the repository root. These cases require a separate
QA request and approval for builds, service startup, and database changes.

Coverage: startup, SSR and shutdown: QA-354; migration and existing data:
QA-355; CI and Git hooks: QA-356. Authentication, payments, and visual design
are not changed; check existing affected cases separately. Runtime behavior is
not established by source review.

- [ ] **QA-354 (P1): Container startup and shutdown**
  - Purpose: Check root binary, SSR, readiness, and process supervision.
  - Prerequisites: Shared setup; approve local image build and services. Apply
    QA-355 to the isolated database first.
  - Inputs: `APP_ENV=local`; default app and database ports.
  - Steps: 1. Run `docker compose build app`. 2. Run `docker compose up -d
    --wait app`. 3. Open the app URL and inspect `/ready`. 4. Stop app with
    `docker compose stop app`.
  - Expected results: Image builds; app becomes healthy; page renders with SSR;
    `/ready` returns 200; both app and SSR stop. No migration runs at startup.
  - Evidence: Save sanitized build and container output and response headers to
    `/tmp/pomodoro-release-qa/QA-354.txt`; inspect health and exit status.
  - Cleanup: Stop only services started for this case. Keep the database volume.
  - Status: pending.

- [ ] **QA-355 (P0): Explicit migration and data retention**
  - Purpose: Verify existing Cargo migrations and no startup schema changes.
  - Prerequisites: Shared setup; approve changes to the isolated database.
  - Inputs: A new isolated `pomodoro` database and one non-sensitive record
    created using the existing application workflow after migration.
  - Steps: 1. Run `docker compose up -d --wait postgres`. 2. Export the
    confirmed local `DATABASE_URL` in the shell. 3. Run `cargo run --locked -p
    pomodoro-migration -- up`. 4. Start the app, create a record, stop and
    restart it, then read the record again.
  - Expected results: Migration succeeds against only the selected database;
    the record survives restart; app startup does not apply migrations or
    replace the database volume.
  - Evidence: Save sanitized command output and record confirmation to
    `/tmp/pomodoro-release-qa/QA-355.txt`; inspect target and results.
  - Cleanup: Remove only isolated records if desired. Stop services started
    for this case. Retain the volume unless its removal is separately approved.
  - Status: pending.

- [ ] **QA-356 (P1): Snapshot hooks and CI configuration**
  - Purpose: Check staged and pushed snapshots and workspace checks.
  - Prerequisites: Shared setup; use a disposable clone with no real remote;
    approve focused test and CI checks. Do not push to a real remote.
  - Inputs: A staged TypeScript change and a different unstaged change.
  - Steps: 1. Run `bash scripts/git-hooks.test.sh`. 2. In the disposable clone,
    stage a TypeScript change, change it again without staging, and invoke
    `bash scripts/git-hooks.sh pre-commit`. 3. Review CI results for the tested
    revision in a pull request, including Docker and frontend build jobs.
  - Expected results: Focused hook test succeeds; checks use staged content and
    leave unstaged content intact; CI reports each configured job and its result.
  - Evidence: Save sanitized hook output and CI job links or report to
    `/tmp/pomodoro-release-qa/QA-356.txt`; inspect snapshot and job results.
  - Cleanup: Delete only the disposable clone. No production data is used.
  - Status: pending.
