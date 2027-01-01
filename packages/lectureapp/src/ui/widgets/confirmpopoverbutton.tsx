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

import { IconAlertTriangle } from '@tabler/icons-react'
import React, { useState } from 'react'
import {
  Button,
  Group,
  Popover,
  type ActionIconProps,
  type MantineColor
} from '@mantine/core'
import { FailsIconButton, type FailsIconSpec } from './failsiconbutton.tsx'

export interface ConfirmPopoverButtonProps {
  icon: FailsIconSpec
  tooltip?: string
  color?: MantineColor
  variant?: ActionIconProps['variant']
  className?: string
  message: React.ReactNode
  acceptLabel?: string
  rejectLabel?: string
  alertOnly?: boolean
  onAccept?: () => void
  onReject?: () => void
}

export const ConfirmPopoverButton: React.FC<ConfirmPopoverButtonProps> = ({
  icon,
  tooltip,
  color = 'failsDanger',
  variant = 'outline',
  className,
  message,
  acceptLabel = 'Yes',
  rejectLabel = 'No',
  alertOnly = false,
  onAccept,
  onReject
}) => {
  const [opened, setOpened] = useState(false)

  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      withinPortal
      zIndex={1350}
      withArrow
      shadow='md'
      position='top'
    >
      <Popover.Target>
        <span style={{ display: 'inline-flex' }}>
          <FailsIconButton
            icon={icon}
            tooltip={tooltip}
            openDelay={0}
            color={color}
            variant={variant}
            raised={false}
            rounded
            className={className}
            onClick={() => setOpened((prev) => !prev)}
          />
        </span>
      </Popover.Target>
      <Popover.Dropdown style={{ maxWidth: '34vw' }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
          <IconAlertTriangle
            size={24}
            stroke={1.5}
            style={{ marginTop: '2px', color: '#495057', flexShrink: 0 }}
            aria-hidden='true'
          />
          <div style={{ color: '#495057' }}>{message}</div>
        </div>
        <Group justify='flex-end' gap='xs' mt='sm'>
          {!alertOnly && (
            <Button
              size='sm'
              variant='subtle'
              color='gray'
              onClick={() => {
                setOpened(false)
                onReject?.()
              }}
            >
              {rejectLabel}
            </Button>
          )}
          <Button
            size='sm'
            color='failsPrimary'
            onClick={() => {
              setOpened(false)
              onAccept?.()
            }}
          >
            {acceptLabel}
          </Button>
        </Group>
      </Popover.Dropdown>
    </Popover>
  )
}
