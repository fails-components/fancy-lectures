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

import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import React from 'react'
import {
  ActionIcon,
  Tooltip,
  type ActionIconProps,
  type MantineColor
} from '@mantine/core'

export type FailsTablerIcon = React.ComponentType<{
  size?: number | string
  stroke?: number | string
}>

export type FailsIconSpec =
  IconDefinition | FailsTablerIcon | React.ReactNode | (() => React.ReactNode)

function isTablerForwardRef(icon: unknown): icon is FailsTablerIcon {
  return (
    typeof icon === 'object' &&
    icon !== null &&
    '$$typeof' in icon &&
    'render' in icon
  )
}

export function renderFailsIcon(icon?: FailsIconSpec): React.ReactNode {
  if (!icon) return null
  if (typeof icon === 'function') {
    return (icon as () => React.ReactNode)()
  }
  if (isTablerForwardRef(icon)) {
    const TablerIcon = icon
    return <TablerIcon size={18} stroke={1.5} />
  }
  if (typeof icon === 'object' && icon !== null && 'iconName' in icon) {
    return <FontAwesomeIcon icon={icon} />
  }
  return icon
}

export interface FailsIconButtonProps {
  icon?: FailsIconSpec
  tooltip?: string
  tooltipDisabled?: boolean
  openDelay?: number
  color?: MantineColor
  variant?: ActionIconProps['variant']
  raised?: boolean
  rounded?: boolean
  size?: ActionIconProps['size']
  className?: string
  style?: React.CSSProperties
  id?: string
  disabled?: boolean
  onClick?: React.MouseEventHandler<HTMLButtonElement>
  onPointerDown?: React.PointerEventHandler<HTMLButtonElement>
  onPointerMove?: React.PointerEventHandler<HTMLButtonElement>
  onPointerUp?: React.PointerEventHandler<HTMLButtonElement>
  'aria-haspopup'?: React.AriaAttributes['aria-haspopup']
  'aria-controls'?: string
  'aria-label'?: string
}

export const FailsIconButton: React.FC<FailsIconButtonProps> = ({
  icon,
  tooltip,
  tooltipDisabled = false,
  openDelay = 1000,
  color = 'failsPrimary',
  variant = 'filled',
  raised = true,
  rounded = true,
  size = '2.357rem',
  className,
  style,
  id,
  disabled,
  onClick,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  'aria-haspopup': ariaHaspopup,
  'aria-controls': ariaControls,
  'aria-label': ariaLabel
}) => {
  const classes = [raised ? 'fails-btn-raised' : '', className ?? '']
    .filter(Boolean)
    .join(' ')

  const btn = (
    <ActionIcon
      id={id}
      color={color}
      variant={variant}
      radius={rounded ? 'xl' : 'sm'}
      size={size}
      className={classes || undefined}
      style={style}
      disabled={disabled}
      onClick={onClick}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      aria-haspopup={ariaHaspopup}
      aria-controls={ariaControls}
      aria-label={ariaLabel ?? tooltip}
    >
      {renderFailsIcon(icon)}
    </ActionIcon>
  )

  if (!tooltip) {
    return btn
  }

  return (
    <Tooltip
      label={tooltip}
      color='#009688'
      position='top'
      openDelay={openDelay}
      disabled={tooltipDisabled}
      zIndex={1400}
      withArrow
    >
      {disabled ? <span style={{ display: 'inline-flex' }}>{btn}</span> : btn}
    </Tooltip>
  )
}
