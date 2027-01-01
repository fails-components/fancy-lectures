/*
    Fails Components (Fancy Automated Internet Lecture System - Components)
    Copyright (C)  2026- (FAILS Components)  Marten Richter <marten.richter@freenet.de>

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

import {
  Button,
  Card,
  Checkbox,
  Combobox,
  createTheme,
  Input,
  Menu,
  Modal,
  Paper,
  Pill,
  Popover,
  Radio,
  Stepper,
  Switch,
  Table,
  Tooltip,
  type CSSVariablesResolver,
  type MantineColorsTuple
} from '@mantine/core'
import { notifications, type NotificationData } from '@mantine/notifications'
import {
  IconAlertTriangle,
  IconCheck,
  IconCircleX,
  IconInfoCircle
} from '@tabler/icons-react'
import { createElement, type CSSProperties, type ReactNode } from 'react'

const failsPrimary: MantineColorsTuple = [
  '#e3f2fd',
  '#d9f2ff',
  '#a6d8f5',
  '#6dbde9',
  '#35a2dc',
  '#0d89ec',
  '#0077b6',
  '#00649a',
  '#00517d',
  '#003c5e'
]

const failsSecondary: MantineColorsTuple = [
  '#e5f2f9',
  '#c2dceb',
  '#96c3dc',
  '#68a8cb',
  '#3e8eb9',
  '#1a74a4',
  '#00456a',
  '#003d5e',
  '#003654',
  '#002a42'
]

const failsInfo: MantineColorsTuple = [
  '#e0f8fc',
  '#ade8f4',
  '#7ad9ed',
  '#47cae6',
  '#1dbde0',
  '#09b6da',
  '#00b4d8',
  '#009bb9',
  '#00829c',
  '#00657a'
]

const failsSuccess: MantineColorsTuple = [
  '#e3f7ee',
  '#c2eedb',
  '#96e3c1',
  '#65d7a5',
  '#37cb8b',
  '#12c175',
  '#00b663',
  '#00a057',
  '#008a4b',
  '#006d3b'
]

const failsWarning: MantineColorsTuple = [
  '#fff1e8',
  '#ffe0cc',
  '#ffc49e',
  '#ffa770',
  '#ff914d',
  '#ff853d',
  '#ff7c37',
  '#e66a29',
  '#cc5a1e',
  '#a64612'
]

const failsDanger: MantineColorsTuple = [
  '#fbeae2',
  '#f4cec0',
  '#eaa991',
  '#df8260',
  '#d56137',
  '#cb4e21',
  '#b63f00',
  '#9f3700',
  '#8a2f00',
  '#6e2400'
]

const failsHelp: MantineColorsTuple = [
  '#f3edf4',
  '#dfd1e1',
  '#c7afc9',
  '#ad8ab0',
  '#966b9a',
  '#835687',
  '#6e4571',
  '#603c62',
  '#523354',
  '#402742'
]

const failsTeal: MantineColorsTuple = [
  '#e0f5f3',
  '#b8e7e2',
  '#8ad7cf',
  '#5bc7bc',
  '#33b8ab',
  '#14a89a',
  '#009688',
  '#008275',
  '#006e63',
  '#00544c'
]

const SHADOW_CARD =
  '0 2px 1px -1px rgba(0, 0, 0, 0.2), 0 1px 1px 0 rgba(0, 0, 0, 0.14), 0 1px 3px 0 rgba(0, 0, 0, 0.12)'
const SHADOW_OVERLAY =
  '0 2px 4px -1px rgba(0, 0, 0, 0.2), 0 4px 5px 0 rgba(0, 0, 0, 0.14), 0 1px 10px 0 rgba(0, 0, 0, 0.12)'
const SHADOW_DIALOG =
  '0 11px 15px -7px rgba(0, 0, 0, 0.2), 0 24px 38px 3px rgba(0, 0, 0, 0.14), 0 9px 46px 8px rgba(0, 0, 0, 0.12)'

export const failsTheme = createTheme({
  colors: {
    failsPrimary,
    failsSecondary,
    failsInfo,
    failsSuccess,
    failsWarning,
    failsDanger,
    failsHelp,
    failsTeal
  },
  primaryColor: 'failsPrimary',
  primaryShade: 6,
  defaultRadius: 'sm',
  radius: {
    xs: '2px',
    sm: '3px',
    md: '6px',
    lg: '8px',
    xl: '2rem'
  },
  shadows: {
    xs: SHADOW_CARD,
    sm: SHADOW_CARD,
    md: SHADOW_OVERLAY,
    lg: SHADOW_OVERLAY,
    xl: SHADOW_DIALOG
  },
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol"',
  focusClassName: 'fails-focus-ring',
  components: {
    Button: Button.extend({
      styles: {
        root: {
          fontWeight: 400
        }
      },
      vars: (_theme, props) => {
        if (props.size === undefined) {
          return {
            root: {
              '--button-height': '2.15rem',
              '--button-fz': 'var(--mantine-font-size-md)'
            }
          }
        }
        if (props.size === 'sm') {
          return {
            root: {
              '--button-height': '2rem',
              '--button-fz': 'var(--mantine-font-size-sm)'
            }
          }
        }
        return { root: {} }
      }
    }),
    Input: Input.extend({
      vars: (_theme, props) => {
        if (props.size === undefined) {
          return {
            wrapper: {
              '--input-fz': 'var(--mantine-font-size-md)'
            }
          }
        }
        return { wrapper: {} }
      }
    }),
    Combobox: Combobox.extend({
      vars: (_theme, props) => {
        if (props.size === undefined) {
          return {
            options: {
              '--combobox-option-fz': 'var(--mantine-font-size-md)'
            },
            dropdown: {
              '--combobox-option-fz': 'var(--mantine-font-size-md)'
            }
          }
        }
        return { options: {}, dropdown: {} }
      }
    }),
    Pill: Pill.extend({
      vars: () => ({
        root: {
          '--pill-fz': 'var(--mantine-font-size-sm)'
        }
      })
    }),
    Checkbox: Checkbox.extend({
      styles: {
        label: {
          fontSize: 'var(--mantine-font-size-md)'
        }
      }
    }),
    Radio: Radio.extend({
      styles: {
        label: {
          fontSize: 'var(--mantine-font-size-md)'
        }
      }
    }),
    Switch: Switch.extend({
      styles: {
        label: {
          fontSize: 'var(--mantine-font-size-md)'
        }
      }
    }),
    Table: Table.extend({
      styles: {
        table: {
          fontSize: 'var(--mantine-font-size-md)'
        },
        th: {
          fontWeight: 600
        }
      }
    }),
    Card: Card.extend({
      defaultProps: {
        shadow: 'sm',
        radius: 'sm'
      }
    }),
    Paper: Paper.extend({
      defaultProps: {
        radius: 'sm'
      }
    }),
    Popover: Popover.extend({
      defaultProps: {
        zIndex: 500,
        shadow: 'xl',
        radius: 'md'
      },
      styles: {
        dropdown: {
          border: 'none'
        }
      }
    }),
    Menu: Menu.extend({
      defaultProps: {
        shadow: 'md',
        radius: 'md'
      },
      styles: {
        item: {
          fontSize: 'var(--mantine-font-size-md)'
        },
        label: {
          fontSize: 'var(--mantine-font-size-md)'
        }
      }
    }),
    Modal: Modal.extend({
      defaultProps: {
        zIndex: 1100,
        shadow: 'xl',
        radius: 'md',
        overlayProps: {
          backgroundOpacity: 0.4
        }
      },
      styles: {
        title: {
          fontSize: '1.25rem',
          fontWeight: 600
        }
      }
    }),
    Stepper: Stepper.extend({
      vars: () => ({
        root: {
          '--stepper-color': '#e3f2fd',
          '--stepper-icon-color': '#495057'
        }
      }),
      styles: {
        separator: {
          backgroundColor: '#dee2e6'
        }
      }
    }),
    Tooltip: Tooltip.extend({
      defaultProps: {
        zIndex: 1400,
        color: '#343a40',
        radius: 'sm'
      },
      styles: {
        tooltip: {
          fontSize: 'var(--mantine-font-size-md)'
        }
      }
    })
  }
})

export const failsCssVariablesResolver: CSSVariablesResolver = () => ({
  variables: {
    '--fails-focus-ring': '#d9f2ff',
    '--fails-error': '#e95100',
    '--fails-warning-text': '#212529',
    '--fails-highlight-bg': '#e3f2fd',
    '--fails-teal': '#009688',
    '--fails-toast-info-bg': '#ade8f4',
    '--fails-toast-info-border': '#199db8',
    '--fails-toast-info-fg': '#0c4e5c',
    '--fails-toast-success-bg': '#dff3ec',
    '--fails-toast-success-border': '#40a984',
    '--fails-toast-success-fg': '#205542',
    '--fails-toast-warn-bg': '#fdfac5',
    '--fails-toast-warn-border': '#dace08',
    '--fails-toast-warn-fg': '#6d6704',
    '--fails-toast-error-bg': '#e1a6ad',
    '--fails-toast-error-border': '#92313d',
    '--fails-toast-error-fg': '#49181e'
  },
  light: {
    '--mantine-color-body': '#ffffff',
    '--mantine-color-text': '#495057',
    '--mantine-color-dimmed': '#6c757d',
    '--mantine-color-default-border': '#dee2e6',
    '--mantine-color-default-hover': '#e9ecef',
    '--mantine-primary-color-light-color':
      'var(--mantine-color-failsPrimary-6)',
    '--mantine-color-failsPrimary-light-color':
      'var(--mantine-color-failsPrimary-6)',
    '--mantine-color-failsSecondary-light-color':
      'var(--mantine-color-failsSecondary-6)',
    '--mantine-color-failsInfo-light-color': 'var(--mantine-color-failsInfo-6)',
    '--mantine-color-failsSuccess-light-color':
      'var(--mantine-color-failsSuccess-6)',
    '--mantine-color-failsWarning-light-color':
      'var(--mantine-color-failsWarning-6)',
    '--mantine-color-failsDanger-light-color':
      'var(--mantine-color-failsDanger-6)',
    '--mantine-color-failsHelp-light-color': 'var(--mantine-color-failsHelp-6)',
    '--mantine-color-failsTeal-light-color': 'var(--mantine-color-failsTeal-6)'
  },
  dark: {}
})

export type FailsToastSeverity = 'info' | 'success' | 'warn' | 'error'

interface FailsToastPalette {
  bg: string
  bgTranslucent: string
  border: string
  borderTranslucent: string
  fg: string
}

const TOAST_PALETTES: Record<FailsToastSeverity, FailsToastPalette> = {
  info: {
    bg: '#ade8f4',
    bgTranslucent: 'rgba(173, 232, 244, 0.9)',
    border: '#199db8',
    borderTranslucent: 'rgba(25, 157, 184, 0.9)',
    fg: '#0c4e5c'
  },
  success: {
    bg: '#dff3ec',
    bgTranslucent: 'rgba(223, 243, 236, 0.9)',
    border: '#40a984',
    borderTranslucent: 'rgba(64, 169, 132, 0.9)',
    fg: '#205542'
  },
  warn: {
    bg: '#fdfac5',
    bgTranslucent: 'rgba(253, 250, 197, 0.9)',
    border: '#dace08',
    borderTranslucent: 'rgba(218, 206, 8, 0.9)',
    fg: '#6d6704'
  },
  error: {
    bg: '#e1a6ad',
    bgTranslucent: 'rgba(225, 166, 173, 0.9)',
    border: '#92313d',
    borderTranslucent: 'rgba(146, 49, 61, 0.9)',
    fg: '#49181e'
  }
}

const TOAST_ICONS: Record<FailsToastSeverity, typeof IconInfoCircle> = {
  info: IconInfoCircle,
  success: IconCheck,
  warn: IconAlertTriangle,
  error: IconCircleX
}

export interface FailsToastStyles {
  root: CSSProperties
  title: CSSProperties
  description: CSSProperties
  closeButton: CSSProperties
  icon: CSSProperties
}

export function getFailsToastStyle(
  severity: FailsToastSeverity = 'info',
  translucent = false
): FailsToastStyles {
  const palette = TOAST_PALETTES[severity] ?? TOAST_PALETTES.info
  return {
    root: {
      backgroundColor: translucent ? palette.bgTranslucent : palette.bg,
      borderLeft: `6px solid ${translucent ? palette.borderTranslucent : palette.border}`,
      borderRadius: '6px',
      boxShadow: SHADOW_OVERLAY,
      color: palette.fg,
      alignItems: 'flex-start'
    },
    title: {
      color: palette.fg,
      fontSize: '1rem',
      fontWeight: 700
    },
    description: {
      color: palette.fg,
      fontSize: '1rem',
      lineHeight: 1.45
    },
    closeButton: {
      color: palette.fg,
      alignSelf: 'flex-start'
    },
    icon: {
      background: 'transparent',
      color: palette.fg,
      alignSelf: 'flex-start'
    }
  }
}

export interface FailsToastOptions {
  severity?: FailsToastSeverity
  summary?: ReactNode
  detail?: ReactNode
  icon?: ReactNode
  life?: number
  sticky?: boolean
  id?: string
  position?: NotificationData['position']
  translucent?: boolean
  className?: string
}

export function showFailsToast(options: FailsToastOptions): string {
  const {
    severity = 'info',
    summary,
    detail,
    icon,
    life = 3000,
    sticky = false,
    id,
    position,
    translucent = false,
    className
  } = options

  const palette = TOAST_PALETTES[severity] ?? TOAST_PALETTES.info
  const styles = getFailsToastStyle(severity, translucent)
  const mergedClassName = className
    ? `fails-toast-root ${className}`
    : 'fails-toast-root'
  const resolvedIcon =
    icon !== undefined
      ? icon
      : summary
        ? createElement(TOAST_ICONS[severity] ?? IconInfoCircle, {
            size: 24,
            stroke: 1.5,
            style: { color: palette.fg },
            'aria-hidden': true
          })
        : undefined

  const data: NotificationData = {
    id,
    position,
    title: summary,
    message: detail ?? '',
    icon: resolvedIcon,
    autoClose: sticky ? false : life,
    withBorder: false,
    className: mergedClassName,
    styles
  }
  return notifications.show(data)
}
