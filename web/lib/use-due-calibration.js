'use client'

import { useEffect, useState } from 'react'
import { usePathname } from 'next/navigation'
import { apiRequest } from '@/lib/client-api'

/**
 * Number of bathrooms whose calibration is due (WA-11), read again on each page change.
 * @param {boolean} enabled  only admins can read the stats API
 */
export function useDueCalibration(enabled) {
  const pathname = usePathname()
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (!enabled) return undefined
    let cancelled = false
    apiRequest('/api/stats/falls?days=7').then((res) => {
      if (!cancelled && res.ok) setCount(res.data.calibration.due)
    })
    return () => {
      cancelled = true
    }
  }, [enabled, pathname])
  return count
}
