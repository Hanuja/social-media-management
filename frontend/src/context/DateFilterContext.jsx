import { createContext, useContext, useMemo, useState } from 'react'

export const DATE_PRESETS = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: '7d', label: 'Last 7 Days' },
  { key: '30d', label: 'Last 30 Days' },
  { key: 'this_month', label: 'This Month' },
  { key: 'last_month', label: 'Last Month' },
  { key: 'this_year', label: 'This Year' },
  { key: 'custom', label: 'Custom Range' },
]

const DateFilterContext = createContext(null)

export function DateFilterProvider({ children }) {
  const [range, setRange] = useState('30d')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')
  const [platform, setPlatform] = useState('')

  const queryParams = useMemo(() => {
    const p = { range }
    if (range === 'custom' && dateFrom && dateTo) {
      p.date_from = dateFrom
      p.date_to = dateTo
    }
    if (platform) p.platform = platform
    return p
  }, [range, dateFrom, dateTo, platform])

  const value = {
    range, setRange,
    dateFrom, setDateFrom,
    dateTo, setDateTo,
    platform, setPlatform,
    queryParams,
  }

  return <DateFilterContext.Provider value={value}>{children}</DateFilterContext.Provider>
}

export function useDateFilter() {
  return useContext(DateFilterContext)
}
