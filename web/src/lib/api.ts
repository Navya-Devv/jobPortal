// web/src/lib/api.ts
export type ApiError = {
  message: string
  status?: number
  details?: any
}


export async function api<T = any>(path: string, opts?: RequestInit): Promise<T> {
  
  const BASE_URL = '' // e.g. 'https://my-backend.example.com' (leave empty to use current origin)

  const url = BASE_URL ? `${BASE_URL}${path}` : path

  try {
    const res = await fetch(url, opts)
    const text = await res.text()

  
    if (!text) {
      if (!res.ok) {
        const err: ApiError = { message: `HTTP ${res.status}`, status: res.status }
        const e = new Error(err.message) as Error & { data?: ApiError }
        e.data = err
        throw e
      } 
      return (undefined as unknown) as T
    }

    let json: any
    try {
      json = JSON.parse(text)
    } catch (parseErr) {
    
      const err: ApiError = { message: 'Failed to parse JSON', details: parseErr, status: res.status }
      const e = new Error(err.message) as Error & { data?: ApiError }
      e.data = err
      throw e
    }

    if (!res.ok) {
      const err: ApiError = {
        message: (json && (json.error || json.message)) || `HTTP ${res.status}`,
        status: res.status,
        details: json
      }
      const e = new Error(err.message) as Error & { data?: ApiError }
      e.data = err
      throw e
    }

    return json as T
  } catch (err: any) {
   
    if (err instanceof Error) throw err
    const e = new Error(err?.message || 'Unknown fetch error') as Error & { data?: ApiError }
    e.data = { message: err?.message || String(err) }
    throw e
  }
}
