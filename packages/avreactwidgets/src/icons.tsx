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

export interface ScreenCastIconOptions {
  newSize?: string
  className?: string
}

// inlined icon by Marten Richter (subject to AGPL-3.0-or-later)
const screenCastIcon = (
  <React.Fragment>
    <path
      fill='none'
      stroke='currentColor'
      strokeWidth='16.84'
      strokeLinecap='round'
      d='m 14.242714,29.309291 v 53.259754 a 92.609656,92.238481 0 0 1 87.557376,85.747315 h 83.83282 V 29.309291 Z'
    />
    <path
      fill='none'
      stroke='currentColor'
      strokeWidth='16.84'
      strokeLinecap='round'
      d='m 13.981907,113.1336 a 55.665901,55.442799 0 0 1 55.665901,55.4428'
    />
    <path
      fill='none'
      stroke='currentColor'
      strokeWidth='16.84'
      strokeLinecap='round'
      d='m 15.145685,142.62067 a 25.384514,25.282774 0 0 1 25.384514,25.28277'
    />
    <path
      fill='currentColor'
      stroke='currentColor'
      strokeWidth='16.84'
      strokeLinecap='round'
      strokeLinejoin='round'
      d='m 14.242714,82.569045 c 46.750662,2.432538 84.326623,39.231695 87.557376,85.747315 m 0,0 h 83.83282 V 29.309291 H 14.242714 v 53.259754'
    />
    <ellipse
      fill='currentColor'
      cx='14.701151'
      cy='168.39371'
      rx='7.5427713'
      ry='7.2563357'
    />
  </React.Fragment>
)

const screenCastIconMaker = (
  args?: ScreenCastIconOptions
): React.ReactElement => {
  return (
    <svg
      viewBox='0 0 200 200'
      className='fiIcons'
      width={args?.newSize || '20px'}
      height={args?.newSize || '20px'}
      aria-label='Screencast'
    >
      {screenCastIcon}
    </svg>
  )
}
screenCastIconMaker.displayName = 'iconMakerGenerated'

export const fiScreenCast: ((
  options?: ScreenCastIconOptions
) => React.ReactElement) & {
  displayName?: string
} = screenCastIconMaker
