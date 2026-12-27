/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly REACT_APP_JUPYTER_PROXY_DOMAINS: string
  readonly REACT_APP_VERSION?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

interface FeaturePolicy {
  allowedFeatures(): string[]
  getAllowlistForFeature(feature: string): string[]
}

interface Document {
  featurePolicy?: FeaturePolicy
}
