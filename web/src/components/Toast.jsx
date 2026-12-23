import { Show, createSignal } from 'solid-js'

const [message, setMessage] = createSignal('')
let timer
export const toast = (text, ms = 2600) => {
  setMessage(text)
  clearTimeout(timer)
  timer = setTimeout(() => setMessage(''), ms)
}

export default function Toast() {
  return (
    <Show when={message()}>
      <div class="toast" role="status">{message()}</div>
    </Show>
  )
}
