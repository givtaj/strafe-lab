import { messages } from './stream.js'

// The local game uses real HTTP. The Pages build selects a worker instead.
export function transport(map, signal) {
  function post(path, body) {
    return fetch('/race/' + path + '?map=' + map, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal, credentials: 'omit',
    })
  }
  return {
    mode: 'node',
    async join(body, receive) {
      const response = await post('join', body)
      if (response.ok) {
        for await (const packet of messages(response.body)) receive(packet)
      }
      return response.status
    },
    async input(body) {
      const result = await post('input', body)
      if (!result.ok) throw Error('Input refused')
    },
  }
}
