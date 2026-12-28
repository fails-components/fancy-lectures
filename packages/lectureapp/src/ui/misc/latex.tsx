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

const katex = await import('katex')

export function detectLatex(input: string | null | undefined): boolean {
  if (typeof input !== 'string') return false
  return input.indexOf('$') !== -1
}

export function convertToLatex(input: string): React.JSX.Element[] {
  const retarray: React.JSX.Element[] = []
  let secstart = 0
  let seclatex = false
  for (let curpos = 0; curpos < input.length; curpos++) {
    const curchar = input.charAt(curpos)
    if (curchar === '$') {
      if (seclatex) {
        const html = katex.renderToString(input.substring(secstart, curpos), {
          throwOnError: false,
          displayMode: false
        })
        retarray.push(
          <span
            key={'latex-' + retarray.length}
            dangerouslySetInnerHTML={{ __html: html }}
          ></span>
        )
        secstart = curpos + 1
        seclatex = false
      } else {
        retarray.push(
          <React.Fragment key={'latex-' + retarray.length}>
            {input.substring(secstart, curpos)}
          </React.Fragment>
        )
        secstart = curpos + 1
        seclatex = true
      }
    }
  }

  retarray.push(
    <React.Fragment key={'latex-' + retarray.length}>
      {input.substring(secstart, input.length)}
    </React.Fragment>
  )

  return retarray
}

export function maybeUseLatex(item: string): string | React.JSX.Element[] {
  return detectLatex(item) ? convertToLatex(item) : item
}
