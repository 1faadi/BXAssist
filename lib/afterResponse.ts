/**
 * Run slow follow-up work (Google Sheets, HRMS) after the HTTP response is sent.
 *
 * Slack only closes a modal if the view_submission reply arrives within 3 seconds.
 * Awaiting a Sheets/HRMS write first pushed submits past that (3.4s seen on Netlify),
 * so Slack showed "We had some trouble connecting" even though the request was
 * already posted to the channel, and people submitted again (duplicate requests).
 *
 * Netlify's Next.js runtime registers `waitUntil` on the `@next/request-context`
 * global, which keeps the function alive until the promise settles. Where it is not
 * available (local `next dev` / `next start`) the work is awaited as before.
 * Failures are logged, never thrown: the Slack post has already happened.
 */
const NEXT_REQUEST_CONTEXT: unique symbol = Symbol.for('@next/request-context') as any

type RequestContextGlobal = typeof globalThis & {
  [NEXT_REQUEST_CONTEXT]?: {
    get(): { waitUntil?: (promise: Promise<unknown>) => void } | undefined
  }
}

export async function runAfterResponse(
  label: string,
  task: () => Promise<unknown>
): Promise<void> {
  const work = task().catch((error) => {
    console.error(`[afterResponse] ${label} failed:`, error)
  })

  const waitUntil = (globalThis as RequestContextGlobal)[NEXT_REQUEST_CONTEXT]?.get()?.waitUntil
  if (waitUntil) {
    waitUntil(work)
    return
  }

  await work
}
