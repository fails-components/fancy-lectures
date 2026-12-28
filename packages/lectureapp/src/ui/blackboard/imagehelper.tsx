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

import React, { Component } from 'react'

export interface ImageHelperProps {
  x: number
  y: number
  zIndex: number
  width?: number
  height?: number
  url?: string
  urlthumb?: string
  uuid?: string
  selected?: boolean
}

interface ImageHelperState {
  height: number
  width: number
}

export class ImageHelper extends Component<ImageHelperProps, ImageHelperState> {
  constructor(props: ImageHelperProps) {
    super(props)
    this.imageLoaded = this.imageLoaded.bind(this)
    this.state = { height: 100, width: 100 }
  }

  private imageLoaded(img: React.SyntheticEvent<HTMLImageElement>): void {
    this.setState({
      height: img.currentTarget.naturalHeight,
      width: img.currentTarget.naturalWidth
    })
  }

  public Aspect(): number {
    return this.state.width / this.state.height
  }

  public render(): React.JSX.Element {
    let x = this.props.x
    let y = this.props.y
    let width: number | undefined
    let height: number | undefined
    let transform: string | undefined
    if (this.props.width) {
      width = Math.abs(this.props.width)
      if (this.props.width < 0) {
        transform = 'rotateY(180deg)'
        x -= width
      }
    }
    if (this.props.height) {
      height = Math.abs(this.props.height)
      if (this.props.height < 0) {
        transform = transform
          ? transform + ' rotateX(180deg)'
          : 'rotateX(180deg)'
        y -= height
      }
    }
    const style: React.CSSProperties = {
      position: 'absolute',
      zIndex: this.props.zIndex,
      left: x + 'px',
      top: y + 'px',
      userSelect: 'none',
      pointerEvents: 'none',
      transform,
      backgroundImage: this.props.urlthumb
        ? 'url(' + this.props.urlthumb + ')'
        : undefined,
      backgroundSize: 'contain'
    }

    if (width) style.width = Math.abs(width) + 'px'
    if (height) style.height = Math.abs(height) + 'px'
    let classname = ''
    if (this.props.selected) classname += 'selectedImage'

    return (
      <img
        className={classname}
        src={this.props.url}
        alt={this.props.uuid}
        style={style}
        onLoad={this.imageLoaded}
      ></img>
    )
  }
}
