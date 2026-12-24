import { useEffect, useState } from 'react'
import { api, ApiError, phoneLooksComplete, type Menu, type OrderLine, type Quote } from './api'

const RETRY_MS = 3000

/**
 * Asks the server to price the basket whenever it changes (debounced), and again after a network or
 * server failure until it answers. The phone is only sent once it looks complete, so a half-typed
 * number doesn't block the basket total. A changed menu also reprices the basket.
 */
export function useQuote(lines: OrderLine[], phone: string, couponCode?: string, menu?: Menu) {
  const [result, setResult] = useState<{ quote: Quote | null; error: ApiError | null }>({ quote: null, error: null })
  const [retries, setRetries] = useState(0)
  const key = JSON.stringify({ lines, phone: phoneLooksComplete(phone) ? phone : undefined, couponCode })

  useEffect(() => {
    const body = JSON.parse(key) as Parameters<typeof api.quote>[0]
    if (body.lines.length === 0) return
    let stale = false
    let timer = setTimeout(async () => {
      try {
        const quote = await api.quote(body)
        if (!stale) setResult({ quote, error: null })
      } catch (e) {
        if (stale) return
        const error = e as ApiError
        setResult((r) => ({ quote: r.quote, error }))
        if (error.isTemporary) timer = setTimeout(() => setRetries((n) => n + 1), RETRY_MS)
      }
    }, 200)
    return () => {
      stale = true
      clearTimeout(timer)
    }
  }, [key, retries, menu])

  return lines.length === 0 ? { quote: null, error: null } : result
}
