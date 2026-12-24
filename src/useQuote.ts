import { useEffect, useState } from 'react'
import { api, ApiError, phoneLooksComplete, type OrderLine, type Quote } from './api'

/**
 * Asks the server to price the basket whenever it changes (debounced). The phone is only sent
 * once it looks complete, so a half-typed number doesn't block the basket total.
 */
export function useQuote(lines: OrderLine[], phone: string, couponCode?: string) {
  const [result, setResult] = useState<{ quote: Quote | null; error: ApiError | null }>({ quote: null, error: null })
  const key = JSON.stringify({ lines, phone: phoneLooksComplete(phone) ? phone : undefined, couponCode })

  useEffect(() => {
    const body = JSON.parse(key) as Parameters<typeof api.quote>[0]
    if (body.lines.length === 0) return
    let stale = false
    const timer = setTimeout(() => {
      api.quote(body).then(
        (quote) => !stale && setResult({ quote, error: null }),
        (error: ApiError) => !stale && setResult((r) => ({ quote: r.quote, error })),
      )
    }, 200)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [key])

  return lines.length === 0 ? { quote: null, error: null } : result
}
