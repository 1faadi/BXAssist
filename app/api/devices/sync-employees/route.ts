import { NextResponse } from 'next/server'
import { syncK50Employees } from '@/lib/k50Sync'

export const dynamic = 'force-dynamic'

export async function POST(): Promise<NextResponse> {
  try {
    const result = await syncK50Employees()
    return NextResponse.json({ ok: true, result })
  } catch (err) {
    console.error('Error in /api/devices/sync-employees:', err)
    return NextResponse.json(
      { ok: false, error: 'Failed to sync employees' },
      { status: 500 }
    )
  }
}
