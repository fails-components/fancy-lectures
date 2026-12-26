declare module '*?url' {
  const src: string
  export default src
}

declare module 'libav.js/dist/libav-4.8.6.0.1-opus.js' {}

interface LibAVGlobal {
  nolibavworker?: boolean
  target?: () => string
  wasmurl?: string
  toImport?: string
  importedjs?: unknown
}

declare var LibAV: LibAVGlobal | undefined
