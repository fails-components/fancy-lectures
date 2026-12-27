declare module 'image-blob-reduce' {
  import type pica from 'pica'

  export interface ImageBlobReduceOptions {
    pica?: pica.Pica
  }

  export interface ImageBlobReduceToBlobOptions {
    max?: number
    unsharpAmount?: number
    unsharpRadius?: number
    unsharpThreshold?: number
  }

  export default class ImageBlobReduce {
    constructor(options?: ImageBlobReduceOptions)
    toBlob(blob: Blob, options?: ImageBlobReduceToBlobOptions): Promise<Blob>
  }
}

declare module 'react-dom' {
  import type * as React from 'react'

  export function render(
    element: React.ReactElement,
    container: Element | null,
    callback?: () => void
  ): void

  const ReactDOM: {
    render: typeof render
  }
  export default ReactDOM
}
