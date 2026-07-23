import type { ExcelUploadResponse } from '../types'

const API_BASE = '/api/excel'

export async function uploadExcel(file: File): Promise<ExcelUploadResponse> {
  const formData = new FormData()
  formData.append('file', file)

  const response = await fetch(`${API_BASE}/upload`, {
    method: 'POST',
    body: formData,
  })

  if (!response.ok) {
    const errorBody = await response.json().catch(() => null)
    if (errorBody && !errorBody.success) {
      return errorBody as ExcelUploadResponse
    }
    throw new Error(`Upload failed with status ${response.status}`)
  }

  return response.json()
}
