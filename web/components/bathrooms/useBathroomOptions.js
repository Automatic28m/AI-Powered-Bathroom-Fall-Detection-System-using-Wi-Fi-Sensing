'use client'

// Bathrooms of one house for a <select> (the API's first 100, sorted by name).
// Empty while no house is chosen.
import { useEffect, useState } from 'react'
import { apiRequest } from '@/lib/client-api'

/**
 * @param {string} houseId
 * @returns {{ id: number, name: string }[]}
 */
export function useBathroomOptions(houseId) {
  const [list, setList] = useState(/** @type {{ id: number, name: string }[]} */ ([]))
  useEffect(() => {
    setList([])
    if (!houseId) return undefined
    let cancelled = false
    apiRequest(`/api/bathrooms?houseId=${houseId}&pageSize=100`).then((res) => {
      if (cancelled || !res.ok) return
      setList(
        res.data.items
          .map((/** @type {any} */ b) => ({ id: b.id, name: b.name }))
          .sort((/** @type {any} */ a, /** @type {any} */ b) => a.name.localeCompare(b.name, 'th'))
      )
    })
    return () => {
      cancelled = true
    }
  }, [houseId])
  return list
}
