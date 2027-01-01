/*
    Fails Components (Fancy Automated Internet Lecture System - Components)
    Copyright (C)  2022- (FAILS Components)  Marten Richter <marten.richter@freenet.de>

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
import React, { Component } from 'react'
import type { AVMicrophoneStream } from '@fails-components/avcore'

export interface DbMeterProps {
  microphone?: AVMicrophoneStream | null
}

export type DbMeterState = Record<string, never>

export class DbMeter extends Component<DbMeterProps, DbMeterState> {
  private readonly barRef = React.createRef<HTMLDivElement>()
  private lastRatio = 0

  constructor(props: DbMeterProps) {
    super(props)
    this.dbUpdate = this.dbUpdate.bind(this)
  }

  componentDidMount(): void {
    if (this.props.microphone) this.props.microphone.registerDB(this.dbUpdate)
  }

  componentDidUpdate(prevProps: DbMeterProps): void {
    if (this.props.microphone !== prevProps.microphone) {
      if (prevProps.microphone) prevProps.microphone.unregisterDB(this.dbUpdate)
      if (this.props.microphone) this.props.microphone.registerDB(this.dbUpdate)
    }
  }

  componentWillUnmount(): void {
    if (this.props.microphone) this.props.microphone.unregisterDB(this.dbUpdate)
  }

  private dbUpdate(db: number): void {
    const rawRatio = Math.max(Math.min((db - -70) / 40, 1), 0)
    const ratio = Math.round(rawRatio * 1000) / 1000
    if (ratio === this.lastRatio) return
    this.lastRatio = ratio
    const bar = this.barRef.current
    if (bar) {
      bar.style.transform = `scaleY(${ratio})`
    }
  }

  render(): React.ReactElement {
    return (
      <div
        style={{
          width: '4px',
          height: '100%',
          background: 'black',
          display: 'inline-block',
          position: 'relative'
        }}
      >
        <div
          ref={this.barRef}
          style={{
            width: '100%',
            height: '100%',
            background: 'green',
            position: 'absolute',
            left: 0,
            bottom: 0,
            transformOrigin: 'bottom',
            willChange: 'transform',
            transform: `scaleY(${this.lastRatio})`
          }}
        ></div>
      </div>
    )
  }
}
