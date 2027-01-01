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

import React from 'react'
import { ActionIcon, Button, Tooltip } from '@mantine/core'
import type { MantineSize } from '@mantine/core'
import type { CSSProperties, MouseEventHandler, ReactNode } from 'react'

export type FailsIconComponent = React.ComponentType<{
  size?: number | string
  stroke?: number | string
}>

function isIconComponent(icon: unknown): icon is FailsIconComponent {
  if (typeof icon === 'function') return true
  if (
    typeof icon === 'object' &&
    icon !== null &&
    !React.isValidElement(icon) &&
    'render' in icon
  ) {
    return true
  }
  return false
}

function renderIcon(icon?: FailsIconComponent | ReactNode): ReactNode {
  if (!icon) return undefined
  if (isIconComponent(icon)) {
    const IconComp = icon
    return <IconComp size={18} stroke={1.5} />
  }
  return icon
}

export type FailsButtonIntent =
  'primary' | 'secondary' | 'danger' | 'success' | 'warning' | 'info'

const INTENT_TO_COLOR: Record<FailsButtonIntent, string> = {
  primary: 'failsPrimary',
  secondary: 'failsSecondary',
  danger: 'failsDanger',
  success: 'failsSuccess',
  warning: 'failsWarning',
  info: 'failsInfo'
}

export interface FailsButtonProps {
  label?: ReactNode
  children?: ReactNode
  icon?: FailsIconComponent | ReactNode
  iconPos?: 'left' | 'right'
  intent?: FailsButtonIntent
  variant?: 'filled' | 'subtle' | 'outline' | 'light' | 'default'
  size?: MantineSize
  rounded?: boolean
  raised?: boolean
  compact?: boolean
  tooltip?: string
  tealTooltip?: boolean
  tooltipDelay?: number
  disabled?: boolean
  className?: string
  style?: CSSProperties
  onClick?: MouseEventHandler<HTMLButtonElement>
}

export function FailsButton({
  label,
  children,
  icon,
  iconPos = 'left',
  intent = 'primary',
  variant = 'filled',
  size,
  rounded = false,
  raised = false,
  compact = false,
  tooltip,
  tealTooltip = false,
  tooltipDelay,
  disabled = false,
  className,
  style,
  onClick
}: FailsButtonProps): React.JSX.Element {
  const color = INTENT_TO_COLOR[intent]
  const content = children ?? label
  const isIconOnly = Boolean(icon) && content === undefined

  const classes = [
    raised ? 'fails-btn-raised' : '',
    compact ? 'fails-tree-btn' : '',
    className ?? ''
  ]
    .filter(Boolean)
    .join(' ')

  const iconEl = renderIcon(icon)

  const buttonEl = isIconOnly ? (
    <ActionIcon
      color={color}
      variant={variant}
      size={
        size === 'xs' ? 'sm' : size === undefined || size === 'sm' ? 'md' : 'lg'
      }
      radius={rounded ? 'xl' : 'sm'}
      disabled={disabled}
      className={classes || undefined}
      style={style}
      onClick={onClick}
      aria-label={
        tooltip ||
        (typeof label === 'string' ? label : undefined) ||
        (isIconComponent(icon) ? icon.displayName : undefined) ||
        'action'
      }
    >
      {iconEl}
    </ActionIcon>
  ) : (
    <Button
      color={color}
      variant={variant}
      size={size}
      radius={rounded ? 'xl' : 'sm'}
      disabled={disabled}
      className={classes || undefined}
      style={{
        ...(compact
          ? {
              paddingLeft: '0.4rem',
              paddingRight: '0.4rem',
              paddingTop: '2px',
              paddingBottom: '2px',
              height: 'auto',
              lineHeight: 1.35,
              fontSize: '1rem',
              fontWeight: 400
            }
          : {}),
        ...style
      }}
      leftSection={iconPos === 'left' ? iconEl : undefined}
      rightSection={iconPos === 'right' ? iconEl : undefined}
      onClick={onClick}
    >
      {content}
    </Button>
  )

  if (!tooltip) {
    return buttonEl
  }

  return (
    <Tooltip
      label={tooltip}
      position='top'
      openDelay={tooltipDelay ?? (tealTooltip ? 1000 : 300)}
      classNames={tealTooltip ? { tooltip: 'fails-teal-tooltip' } : undefined}
    >
      {disabled ? (
        <span style={{ display: 'inline-block' }}>{buttonEl}</span>
      ) : (
        buttonEl
      )}
    </Tooltip>
  )
}

export interface FailsToggleButtonProps {
  checked: boolean
  onLabel: string
  offLabel: string
  onIcon?: FailsIconComponent | ReactNode
  offIcon?: FailsIconComponent | ReactNode
  onChange: (value: boolean) => void
  tooltip?: string
  tealTooltip?: boolean
  size?: MantineSize
  compact?: boolean
  className?: string
  style?: CSSProperties
}

export function FailsToggleButton({
  checked,
  onLabel,
  offLabel,
  onIcon,
  offIcon,
  onChange,
  tooltip,
  tealTooltip = false,
  size,
  compact = false,
  className,
  style
}: FailsToggleButtonProps): React.JSX.Element {
  const icon = checked ? onIcon : offIcon
  const iconEl = renderIcon(icon)
  const btn = (
    <Button
      color='failsPrimary'
      variant={checked ? 'filled' : 'outline'}
      size={size}
      radius='sm'
      className={className}
      style={{
        ...(compact
          ? {
              paddingLeft: '0.45rem',
              paddingRight: '0.45rem',
              minHeight: '1.75rem',
              height: 'auto',
              fontWeight: 400
            }
          : {}),
        ...style
      }}
      leftSection={iconEl}
      onClick={(e) => {
        e.stopPropagation()
        onChange(!checked)
      }}
    >
      {checked ? onLabel : offLabel}
    </Button>
  )

  if (!tooltip) {
    return btn
  }

  return (
    <Tooltip
      label={tooltip}
      position='top'
      openDelay={tealTooltip ? 1000 : 300}
      classNames={tealTooltip ? { tooltip: 'fails-teal-tooltip' } : undefined}
    >
      {btn}
    </Tooltip>
  )
}
