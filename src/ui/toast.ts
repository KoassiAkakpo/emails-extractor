const DURATION_MS = 1800

let timer: number | undefined

export function showToast(element: HTMLElement, message: string): void {
  element.textContent = message
  element.classList.add('show')
  if (timer !== undefined) window.clearTimeout(timer)
  timer = window.setTimeout(() => element.classList.remove('show'), DURATION_MS)
}
