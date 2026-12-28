/// <reference types="vite/client" />

interface ScreenDetailed extends Screen {
  readonly availLeft: number
  readonly availTop: number
  readonly left: number
  readonly top: number
  readonly isPrimary: boolean
  readonly isInternal: boolean
  readonly devicePixelRatio: number
  readonly label: string
}

interface ScreenDetails extends EventTarget {
  readonly screens: readonly ScreenDetailed[]
  readonly currentScreen: ScreenDetailed
}

interface Screen extends EventTarget {
  readonly isExtended?: boolean
  readonly availLeft?: number
  readonly availTop?: number
}

interface Window {
  getScreenDetails?: () => Promise<ScreenDetails>
  chrome?: unknown
}

interface FeaturePolicy {
  allowedFeatures(): string[]
  getAllowlistForFeature(feature: string): string[]
}

interface FullscreenOptions {
  screen?: Screen | ScreenDetailed
}

interface Document {
  readonly webkitFullscreenElement?: Element | null
  readonly featurePolicy?: FeaturePolicy
  webkitExitFullscreen?: () => Promise<void> | void
}

interface Element {
  webkitRequestFullscreen?: (
    options?: FullscreenOptions
  ) => Promise<void> | void
}

interface NavigatorUABrandVersion {
  readonly brand: string
  readonly version: string
}

interface NavigatorUAData {
  readonly brands: readonly NavigatorUABrandVersion[]
  readonly mobile: boolean
  readonly platform: string
}

interface Navigator {
  readonly userAgentData?: NavigatorUAData
}

interface ImportMetaEnv {
  readonly REACT_APP_VERSION?: string
  readonly REACT_APP_JUPYTER_PROXY_DOMAINS?: string
}
