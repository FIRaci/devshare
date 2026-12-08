/**
 * Compress large raster images client-side before upload to keep comment/post
 * image uploads snappy even on slow connections. Skips GIFs, SVGs, and small files.
 */
export async function compressImageIfNeeded(file, { maxDim = 1600, quality = 0.85, thresholdBytes = 350 * 1024 } = {}) {
  if (!file || !file.type?.startsWith('image/')) return file
  if (file.type === 'image/gif' || file.type === 'image/svg+xml') return file
  if (file.size <= thresholdBytes) return file

  return new Promise((resolve) => {
    const img = new Image()
    const objUrl = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(objUrl)
      let { width, height } = img
      if (width > maxDim || height > maxDim) {
        const scale = Math.min(maxDim / width, maxDim / height)
        width = Math.round(width * scale)
        height = Math.round(height * scale)
      }
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        resolve(file)
        return
      }
      ctx.drawImage(img, 0, 0, width, height)
      const outType = file.type === 'image/png' ? 'image/webp' : 'image/jpeg'
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file)
            return
          }
          const ext = outType === 'image/webp' ? 'webp' : 'jpg'
          const baseName = file.name.replace(/\.[^.]+$/, '')
          resolve(new File([blob], `${baseName}.${ext}`, { type: outType }))
        },
        outType,
        quality
      )
    }
    img.onerror = () => {
      URL.revokeObjectURL(objUrl)
      resolve(file)
    }
    img.src = objUrl
  })
}
