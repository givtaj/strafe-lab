// HTTP may split even a UTF-8 character, or deliver many frames together.
// Cap each line separately and never include private wire data in errors.
const FRAME_BYTES = 16 * 1024

export async function* messages(body) {
  const reader = body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  const line = new Uint8Array(FRAME_BYTES)
  let length = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) {
        if (length) throw Error('Incomplete race frame')
        return
      }
      let start = 0
      while (start < value.length) {
        const newline = value.indexOf(10, start)
        const end = newline < 0 ? value.length : newline
        if (length + end - start > FRAME_BYTES) throw Error('Race frame too large')
        line.set(value.subarray(start, end), length)
        length += end - start
        if (newline < 0) break
        let packet
        try { packet = JSON.parse(decoder.decode(line.subarray(0, length))) }
        catch { throw Error('Invalid race frame') }
        yield packet
        length = 0
        start = newline + 1
      }
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}
