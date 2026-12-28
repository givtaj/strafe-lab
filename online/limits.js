// Reserve the next block before admitting work. A restart loses unused
// capacity, never resets the day's count. The only persisted record is a
// UTC day number and two counters, shared by every room in this hub.
export function budget(kv) {
  let day, record, sockets = 0, messages = 0
  return (now, opening = false) => {
    const current = Math.floor(now/86400000)
    if (day !== current) {
      const previous = kv.get('allowance')
      record = previous?.day === current ? previous : { day:current, sockets:0, messages:0 }
      day = current
      sockets = messages = 0
    }
    if (opening) {
      if (!sockets) {
        if (record.sockets >= 3000 || (record.messages >= 360000 && !messages)) return false
        record.sockets += 10
        kv.put('allowance',record)
        sockets = 10
      }
      sockets--
    } else {
      if (!messages) {
        if (record.messages >= 360000) return false
        record.messages += 1000
        kv.put('allowance',record)
        messages = 1000
      }
      messages--
    }
    return true
  }
}
