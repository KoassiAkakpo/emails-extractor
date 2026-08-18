import type { ExtractorApi } from '../preload/index'

declare global {
  interface Window {
    api: ExtractorApi
  }
}
