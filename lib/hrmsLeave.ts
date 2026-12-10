/**
 * Send leave requests and decisions to HRMS (`leave-ingest` edge function), so
 * leaves filed through /leave-req and /short-leave-req land in HRMS Leave
 * Management instead of only the Google Sheet.
 *
 * HRMS is called before the approval card is posted: its validation (Slack
 * account not linked, overlapping/duplicate leave, past dates, holidays, reason
 * length) comes back as `rejected` with a message safe to show in the Slack form.
 *
 * Skipped entirely when HRMS_LEAVE_URL / HRMS_LEAVE_TOKEN are unset (that is the
 * rollback switch). Network errors and timeouts come back as `unavailable`; the
 * timeout keeps the Slack form inside its 3 s response window.
 */
const TIMEOUT_MS = 2000

export type HrmsLeaveResult<T> =
  | { status: 'skipped' }
  | { status: 'ok'; data: T }
  | { status: 'rejected'; error: string }
  | { status: 'unavailable'; error: string }

type CreateData = { requestId: string }
type ReviewData = {
  status?: string
  alreadyDecided?: boolean
  requesterSlackUserId?: string | null
}

async function callLeaveIngest<T>(body: Record<string, unknown>): Promise<HrmsLeaveResult<T>> {
  const url = process.env.HRMS_LEAVE_URL
  const token = process.env.HRMS_LEAVE_TOKEN
  if (!url || !token) return { status: 'skipped' }

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }

    if (res.ok && json.ok) return { status: 'ok', data: json as T }
    // 422 = HRMS refused the leave (validation): show the message to the user.
    if (res.status === 422) return { status: 'rejected', error: json.error || 'HRMS refused this leave request.' }

    console.warn('HRMS leave sync failed:', res.status, json.error)
    return { status: 'unavailable', error: json.error || `HRMS responded ${res.status}` }
  } catch (error) {
    console.warn('HRMS leave sync failed:', error)
    return { status: 'unavailable', error: String(error) }
  }
}

export function createHrmsLeave(leave: {
  slackUserId: string
  leaveType: 'full-day' | 'short-leave'
  startDate: string // YYYY-MM-DD
  endDate: string
  startTime?: string // HH:mm, short leave only
  endTime?: string
  reason: string
}) {
  return callLeaveIngest<CreateData>({ action: 'create', ...leave })
}

export function reviewHrmsLeave(review: {
  requestId: string
  approverSlackId: string
  status: 'approved' | 'rejected'
}) {
  return callLeaveIngest<ReviewData>({ action: 'review', ...review })
}

/** Read the HRMS request id stored in an Approve/Reject button value, if any. */
export function readHrmsRequestId(buttonValue: string | undefined): string | undefined {
  if (!buttonValue) return undefined
  try {
    const id = JSON.parse(buttonValue)?.hrmsRequestId
    return typeof id === 'string' && id ? id : undefined
  } catch {
    return undefined
  }
}
