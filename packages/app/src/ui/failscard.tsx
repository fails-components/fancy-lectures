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
import { Card } from '@mantine/core'
import type { CSSProperties, ReactNode } from 'react'

export interface FailsCardProps {
  title?: ReactNode
  children?: ReactNode
  className?: string
  style?: CSSProperties
}

export function FailsCard({
  title,
  children,
  className,
  style
}: FailsCardProps): React.JSX.Element {
  return (
    <Card
      withBorder
      shadow='xs'
      padding='md'
      className={className}
      style={style}
    >
      {title && (
        <div
          style={{
            fontSize: '1.5rem',
            fontWeight: 700,
            marginBottom: '0.75rem'
          }}
        >
          {title}
        </div>
      )}
      <div>{children}</div>
    </Card>
  )
}
