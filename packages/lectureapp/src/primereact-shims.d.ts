/*
    Fails Components (Fancy Automated Internet Lecture System - Components)
    Copyright (C)  2015-2017 (original FAILS), 
                   2021- (FAILS Components)  Marten Richter <marten.richter@freenet.de>

    This program is free software: you can redistribute it and/or modify
    it under the terms of the GNU Affero General Public License as
    published by the Free Software Foundation, either version 3 of the
    License, or (at your option) any later version.

    This program is distributed in the hope that it will be useful,
    but WITHOUT ANY WARRANTY; without even the implied warranty of
    MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
    GNU Affero General Public License for more details.

    You should have received a copy of the GNU Affero General Public License
    along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import type * as React from 'react'
import type { ToastMessage } from 'primereact/toast'

declare module 'primereact/menu' {
  interface Menu {
    show(event: React.SyntheticEvent): void
    hide(event: React.SyntheticEvent): void
  }
}

declare module 'primereact/tooltip/tooltipoptions' {
  export default interface TooltipOptions {
    disabled?: boolean
  }
}

declare module 'primereact/overlaypanel' {
  interface OverlayPanelProps {
    children?: React.ReactNode
  }

  interface OverlayPanel {
    toggle(
      event: React.SyntheticEvent | undefined | null,
      target?: HTMLElement | EventTarget | undefined | null
    ): void
    show(
      event: React.SyntheticEvent | undefined | null,
      target?: HTMLElement | EventTarget | undefined | null
    ): void
  }
}

declare module 'primereact/dialog' {
  interface DialogProps {
    children?: React.ReactNode
  }
}

declare module 'primereact/sidebar' {
  interface SidebarProps {
    children?: React.ReactNode
  }
}

declare module 'primereact/toast' {
  export interface ToastMessageContentProps {
    message: ToastMessage
    onClose: () => void
    onClick?: (message: ToastMessage) => void
  }

  export interface ToastMessageWithRenderContent extends Omit<
    ToastMessage,
    'content'
  > {
    content?:
      React.ReactNode | ((props: ToastMessageContentProps) => React.ReactNode)
  }

  interface Toast {
    show(
      message: ToastMessageWithRenderContent | ToastMessageWithRenderContent[]
    ): void
  }
}
