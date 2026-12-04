import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

/**
 * Shoppers who are not signed in have no token carrying the store's currency, so ask the store once per browser
 * session before the first render (prices would otherwise show in the USD fallback). Gives up after 1.5 s.
 */
async function rememberStoreCurrency(): Promise<void> {
  try {
    if (sessionStorage.getItem('ucp.currency')) return
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 1500)
    const res = await fetch('/api/users/storefront/currency', { signal: controller.signal })
    clearTimeout(timer)
    if (!res.ok) return
    const body = await res.json()
    if (typeof body?.currency === 'string' && /^[A-Z]{3}$/.test(body.currency)) {
      sessionStorage.setItem('ucp.currency', body.currency)
      sessionStorage.setItem('ucp.currency.rates', JSON.stringify(body.displayRates && typeof body.displayRates === 'object' ? body.displayRates : {}))
    }
  } catch {
    // offline or blocked: screens fall back to their default currency
  }
}

rememberStoreCurrency().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
})
