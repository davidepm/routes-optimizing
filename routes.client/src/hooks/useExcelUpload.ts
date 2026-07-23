import { useState } from 'react'
import type { PdvMarker, ExcelUploadResponse } from '../types'
import { uploadExcel } from '../services/excelService'

interface UseExcelUploadReturn {
  selectedFile: File | null
  loading: boolean
  uploadResult: ExcelUploadResponse | null
  markers: PdvMarker[]
  error: string | null
  setSelectedFile: (file: File | null) => void
  handleUpload: () => Promise<void>
  reset: () => void
}

export function useExcelUpload(): UseExcelUploadReturn {
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [uploadResult, setUploadResult] = useState<ExcelUploadResponse | null>(null)
  const [markers, setMarkers] = useState<PdvMarker[]>([])
  const [error, setError] = useState<string | null>(null)

  const handleUpload = async () => {
    if (!selectedFile) {
      setError('Please select a file first.')
      return
    }

    setLoading(true)
    setError(null)
    setUploadResult(null)
    setMarkers([])

    try {
      const result = await uploadExcel(selectedFile)
      setUploadResult(result)

      if (result.success) {
        setMarkers(result.data)
      } else {
        setError(result.error ?? 'Unknown error processing the file.')
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.'
      setError(message)
    } finally {
      setLoading(false)
    }
  }

  const reset = () => {
    setSelectedFile(null)
    setUploadResult(null)
    setMarkers([])
    setError(null)
  }

  return {
    selectedFile,
    loading,
    uploadResult,
    markers,
    error,
    setSelectedFile,
    handleUpload,
    reset,
  }
}
