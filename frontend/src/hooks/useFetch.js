import { useCallback, useEffect, useRef, useState } from 'react'

// Generic data-fetching hook. `fetcher` is called with params; reload() refetches.
export function useFetch(fetcher, params = {}, { immediate = true, deps = [] } = {}) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(immediate)
  const [error, setError] = useState(null)
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher
  const paramsRef = useRef(params)
  paramsRef.current = params

  const requestVersion = useRef(0)
  const reload = useCallback(async () => {
    const version = ++requestVersion.current
    setLoading(true)
    setError(null)
    try {
      const res = await fetcherRef.current(paramsRef.current)
      if (version === requestVersion.current) setData(res?.data ?? res)
    } catch (e) {
      if (version === requestVersion.current) {
        setError(e)
        setData(null)
      }
    } finally {
      if (version === requestVersion.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (immediate) reload()
    return () => { requestVersion.current++ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [immediate, reload, ...deps])

  return { data, loading, error, reload, setData }
}
