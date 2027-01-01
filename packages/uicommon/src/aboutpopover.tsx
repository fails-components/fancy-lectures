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

import { CloseButton, Popover, type PopoverProps } from '@mantine/core'
import React, { type ReactNode } from 'react'

export interface FailsAboutPopoverProps {
  opened: boolean
  onChange: (opened: boolean) => void
  target: ReactNode
  logoSrc: string
  appLabel: string
  version?: string
  experimental?: boolean
  ossUrl: string
  browserInfo?: ReactNode
  legalLinks?: ReactNode
  showCloseButton?: boolean
  onClose?: () => void
  children?: ReactNode
  position?: PopoverProps['position']
  zIndex?: number
  withArrow?: boolean
  arrowSize?: number
  withinPortal?: boolean
  dropdownClassName?: string
}

export function FailsAboutPopover({
  opened,
  onChange,
  target,
  logoSrc,
  appLabel,
  version,
  experimental,
  ossUrl,
  browserInfo,
  legalLinks,
  showCloseButton,
  onClose,
  children,
  position,
  zIndex,
  withArrow = true,
  arrowSize,
  withinPortal,
  dropdownClassName
}: FailsAboutPopoverProps): React.JSX.Element {
  return (
    <Popover
      opened={opened}
      onChange={onChange}
      position={position}
      zIndex={zIndex}
      withArrow={withArrow}
      arrowSize={arrowSize}
      withinPortal={withinPortal}
      shadow='md'
    >
      <Popover.Target>{target}</Popover.Target>
      <Popover.Dropdown
        className={dropdownClassName}
        style={{
          width: 'min(620px, 90vw)',
          maxWidth: '90vw',
          padding: '1.25rem',
          fontSize: '1rem',
          lineHeight: 1.45
        }}
      >
        {showCloseButton && (
          <CloseButton
            size='sm'
            style={{ position: 'absolute', top: '0.5rem', right: '0.5rem' }}
            onClick={() => {
              if (onClose) {
                onClose()
              } else {
                onChange(false)
              }
            }}
          />
        )}
        <div className='p-grid'>
          <div className='p-col-3'>
            <img
              src={logoSrc}
              alt='FAILS logo'
              style={{
                width: '100%',
                maxWidth: '130px',
                height: 'auto',
                display: 'block'
              }}
            />
          </div>
          <div className='p-col-9'>
            <h4 style={{ marginTop: '0.25rem' }}>
              <b>FAILS</b> - components <br />
              (Fancy automated internet lecture system)
            </h4>
            Copyright (C) 2015-2017 (original FAILS), <br />
            2021- (FAILS Components) Marten Richter
          </div>
        </div>
        FAILS logo by chadkills <br />
        Custom icons by icon_xpert786 and petedesignworks <br /> <br />
        Released under GNU Affero General Public License Version 3. <br />{' '}
        <br />
        Download the source code from{' '}
        <a href='https://github.com/fails-components'>
          https://github.com/fails-components
        </a>{' '}
        <br /> <br />
        Build upon the shoulders of giants, see{' '}
        <a href={ossUrl}> OSS attribution and licensing.</a>
        <br /> <br />
        {appLabel} version {version}{' '}
        {experimental && <b>(Experimental version)</b>}
        {browserInfo && (
          <React.Fragment>
            <br /> {browserInfo}
          </React.Fragment>
        )}
        {legalLinks}
        {children}
      </Popover.Dropdown>
    </Popover>
  )
}
