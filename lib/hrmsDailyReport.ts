/**
 * Send a submitted /daily-report to HRMS, so its daily performance report counts
 * it as the person's written report (instead of "no written report").
 *
 * Best effort: skipped when HRMS_DAILY_REPORT_URL / HRMS_DAILY_REPORT_TOKEN are
 * unset, and any failure is logged, never shown to the user. The timeout keeps
 * the Slack modal inside its 3 s response window.
 */
const TIMEOUT_MS = 2000

export async function syncDailyReportToHrms(report: {
  slackUserId: string
  reportDate: string // YYYY-MM-DD, the date picked in the form
  projectName: string
  hours: string
  progressText: string
  slackChannelId: string
  slackTs: string
}) {
  const url = process.env.HRMS_DAILY_REPORT_URL
  const token = process.env.HRMS_DAILY_REPORT_TOKEN
  if (!url || !token) return

  const text = [
    `Project: ${report.projectName} · Hours: ${report.hours}`,
    report.progressText.trim(),
  ].join('\n')

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        slackUserId: report.slackUserId,
        reportDate: report.reportDate,
        text,
        slackChannelId: report.slackChannelId,
        slackTs: report.slackTs,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    })
    if (!res.ok) console.warn('HRMS daily report sync failed:', res.status, await res.text())
  } catch (error) {
    console.warn('HRMS daily report sync failed:', error)
  }
}
