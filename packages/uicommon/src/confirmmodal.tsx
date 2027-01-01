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

import { Text } from '@mantine/core'
import { modals } from '@mantine/modals'
import { IconAlertTriangle } from '@tabler/icons-react'
import React, { type ReactNode } from 'react'

type OpenConfirmModalParams = Parameters<typeof modals.openConfirmModal>[0]

export interface FailsConfirmModalOptions {
  title: string
  message: ReactNode
  icon?: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  confirmProps?: OpenConfirmModalParams['confirmProps']
  cancelProps?: OpenConfirmModalParams['cancelProps']
  onConfirm?: () => void
  onCancel?: () => void
  zIndex?: number
  centered?: boolean
}

export function openFailsConfirmModal({
  title,
  message,
  icon = (
    <IconAlertTriangle
      size={24}
      stroke={1.5}
      style={{ marginTop: '2px', color: '#495057', flexShrink: 0 }}
      aria-hidden='true'
    />
  ),
  confirmLabel = 'Ok',
  cancelLabel = 'Cancel',
  confirmProps,
  cancelProps,
  onConfirm,
  onCancel,
  zIndex = 1100,
  centered = true
}: FailsConfirmModalOptions): void {
  modals.openConfirmModal({
    title,
    centered,
    zIndex,
    children: (
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
        {icon}
        <Text size='md' className='fails-confirm-message'>
          {message}
        </Text>
      </div>
    ),
    labels: { confirm: confirmLabel, cancel: cancelLabel },
    confirmProps: { color: 'failsPrimary', ...confirmProps },
    cancelProps,
    onConfirm,
    onCancel
  })
}
