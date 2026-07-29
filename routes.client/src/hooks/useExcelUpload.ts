import { useState } from 'react'
import type { ExcelUploadResponse } from '../types'
import { uploadExcel } from '../services/excelService'

interface UseExcelUploadReturn {
  selectedFile: File | null
  loading: boolean
  uploadResult: ExcelUploadResponse | null
  error: string | null
  setSelectedFile: (file: File | null) => void
  handleUpload: () => Promise<ExcelUploadResponse | null>
  reset: () => void
}

export function useExcelUpload(): UseExcelUploadReturn {
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(false)
  const [uploadResult, setUploadResult] = useState<ExcelUploadResponse | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleUpload = async () => {
    if (!selectedFile) {
      setError('Please select a file first.')
      return null
    }

    setLoading(true)
    setError(null)
    setUploadResult(null)

    try {
      const result = await uploadExcel(selectedFile)
      setUploadResult(result)

      if (!result.success) {
        setError(result.error ?? 'Unknown error processing the file.')
      }

      return result
    } catch (err) {
      const message = err instanceof Error ? err.message : 'An unexpected error occurred.'
      setError(message)
      return null
    } finally {
      setLoading(false)
    }
  }

  const reset = () => {
    setSelectedFile(null)
    setUploadResult(null)
    setError(null)
  }

  return {
    selectedFile,
    loading,
    uploadResult,
    error,
    setSelectedFile,
    handleUpload,
    reset,
  }
}
