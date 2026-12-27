import type * as React from 'react'

declare module 'primereact/card' {
  interface CardProps {
    children?: React.ReactNode
  }
}

declare module 'primereact/dialog' {
  interface DialogProps {
    children?: React.ReactNode
  }
}

declare module 'primereact/scrollpanel' {
  interface ScrollPanelProps {
    children?: React.ReactNode
  }
}

declare module 'primereact/overlaypanel' {
  interface OverlayPanelProps {
    children?: React.ReactNode
  }
}

declare module 'primereact/datatable' {
  interface DataTableProps {
    children?: React.ReactNode
  }
}
