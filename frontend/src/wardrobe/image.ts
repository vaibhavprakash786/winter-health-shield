const types = ['image/png', 'image/jpeg', 'image/webp']
export const accepted = types.join(',')

export async function preview(file: File) {
  if (!file.size || file.size > 10 * 1024 * 1024) throw Error('Choose a non-empty photo up to 10 MB.')
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer())
  const header = String.fromCharCode(...bytes)
  const type = header.startsWith('\x89PNG\r\n\x1a\n') ? types[0] :
    header.startsWith('\xff\xd8\xff') ? types[1] :
      header.startsWith('RIFF') && header.slice(8) === 'WEBP' ? types[2] : undefined
  if (!type || file.type !== type) throw Error('Choose a JPEG, PNG or WebP photo with a matching file type.')
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    if (!image.naturalWidth || !image.naturalHeight) throw Error()
    return url
  } catch {
    URL.revokeObjectURL(url)
    throw Error('This image could not be decoded. Choose another photo or select clothes manually.')
  }
}
