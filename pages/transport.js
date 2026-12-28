// Selected only for the static site. Commands stay inside this browser.
// A module worker loads the very same simulation as the local Node server.
let shared = typeof SharedWorker === 'function'

export function transport(map, signal) {
  const url = new URL('../pages/worker.js', import.meta.url)
  let worker
  if (shared) {
    try { worker = new SharedWorker(url, { type: 'module' }) }
    catch { shared = false }
  }
  worker ??= new Worker(url, { type: 'module' })
  const port = worker.port ?? worker

  return {
    mode: worker.port ? 'shared' : 'solo',
    join(body, receive) {
      return new Promise(resolve => {
        let closed = false
        function stop(status = 0) {
          if (closed) return
          closed = true
          if (worker.port) {
            port.postMessage({ type: 'leave' })
            port.close()
          } else worker.terminate()
          resolve(status)
        }
        signal.addEventListener('abort', () => stop(), { once: true })
        worker.onerror = () => {
          // Some browsers expose SharedWorker but cannot load a module in one.
          if (worker.port) shared = false
          stop()
        }
        port.onmessageerror = () => stop()
        port.onmessage = ({ data }) => {
          if (closed) return
          if (!data.packet) return stop(data.status)
          try {
            receive(data.packet)
            port.postMessage({ type: 'read' })
          } catch { stop() }
        }
        port.postMessage({ type: 'join', map, body })
      })
    },
    input(body) {
      port.postMessage({ type: 'input', body })
    },
  }
}
