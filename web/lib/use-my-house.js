'use client'

// GET /api/me/house for the user pages (WU-2, WU-3)
import { useCallback, useEffect, useState } from 'react'
import { apiRequest } from '@/lib/client-api'

/**
 * @typedef {object} MyHouse
 * @property {{ id: number, name: string, address: string } | null} house
 * @property {number} bathroomCount
 * @property {{ id: number, fullName: string, username: string }[]} members
 * @property {{ alertsEnabled: boolean, bathroom: { id: number, name: string } }[]} watches
 */

export function useMyHouse() {
  const [data, setData] = useState(/** @type {MyHouse | null} */ (null))
  const [error, setError] = useState('')

  const reload = useCallback(async () => {
    const res = await apiRequest('/api/me/house')
    if (res.ok) {
      setData(res.data)
      setError('')
    } else {
      setError(res.error.code === 'NETWORK' ? res.error.message : 'โหลดข้อมูลบ้านไม่สำเร็จ')
    }
  }, [])

  useEffect(() => {
    reload()
  }, [reload])

  return { data, setData, error, reload }
}
