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

import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react'
import React, { Component } from 'react'

export interface PictureSelectItem {
  itemImageSrc: string
  thumbnailImageSrc: string
  title?: string
  alt?: string
  id?: string
}

export interface PictureSelectItemChangeEvent {
  index: number
}

export type PictureSelectItemChangeCallback = (
  event: PictureSelectItemChangeEvent
) => void

export interface PictureSelectProps {
  value?: PictureSelectItem[]
  activeIndex?: number
  onItemChange?: PictureSelectItemChangeCallback
}

interface ThumbnailPictureOptions {
  index: number
  posy: number
  pict: PictureSelectItem
  numThumbnails: number
  active: boolean
}

export class PictureSelect extends Component<PictureSelectProps> {
  private itemPictTemplate(item: PictureSelectItem): React.JSX.Element {
    return (
      <div
        key={item.itemImageSrc + 'IMG'}
        style={{ height: '25vh', top: '0px', position: 'relative' }}
      >
        <img
          src={item.itemImageSrc}
          key={item.itemImageSrc + 'IMGBody'}
          alt={item.title || item.alt}
          style={{
            width: 'auto',
            height: 'auto',
            maxHeight: '100%',
            maxWidth: '100%',
            marginLeft: 'auto',
            marginRight: 'auto',
            display: 'block',
            backgroundImage: 'url(' + item.thumbnailImageSrc + ')',
            backgroundSize: 'contain'
          }}
        />
        <span
          style={{
            right: 0,
            bottom: 0,
            position: 'absolute',
            color: '#2196F3'
          }}
        >
          {' '}
          {item.title || item.alt}
        </span>
      </div>
    )
  }

  private thumbnailPictTemplate({
    index,
    posy,
    pict,
    numThumbnails,
    active
  }: ThumbnailPictureOptions): React.JSX.Element {
    const imgstyles: React.CSSProperties = {
      width: '100%',
      height: '100%',
      marginLeft: 'auto',
      marginRight: 'auto',
      objectFit: 'contain',
      display: 'block',
      opacity: 1,
      transition: 'opacity 1s'
    }

    if (!active) {
      imgstyles.pointerEvents = 'none'
      imgstyles.opacity = 0
    }
    return (
      <div
        key={index + pict.itemImageSrc + 'IMGBody'}
        style={{
          width: (1 / numThumbnails) * 88 + '%',
          height: '100%',
          position: 'absolute',
          left: posy * 100 + '%',
          transition: 'left 1s'
        }}
      >
        <img
          src={pict?.thumbnailImageSrc}
          key={index + pict.itemImageSrc + 'IMGBodyThumb'}
          alt={pict?.alt}
          style={imgstyles}
          onClick={() => {
            this.props.onItemChange?.({ index })
          }}
        />
      </div>
    )
  }

  render(): React.JSX.Element {
    const activeIndex = this.props.activeIndex || 0
    const value = this.props.value ?? []
    const numPicts = value.length

    const numThumbnails = 3

    let thumbnailStart = activeIndex - Math.floor(numThumbnails * 0.5)
    if (thumbnailStart < 0) thumbnailStart = 0
    if (thumbnailStart + numThumbnails > numPicts) {
      thumbnailStart = Math.max(0, numPicts - numThumbnails)
    }
    let activeThumbs = thumbnailStart
    let activeLength = Math.min(numThumbnails, numPicts)
    if (thumbnailStart - 1 >= 0) {
      activeThumbs = thumbnailStart - 1
      activeLength++
    }
    if (activeThumbs + activeLength + 1 <= numPicts) {
      activeLength++
    }
    return (
      <div
        style={{
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px'
        }}
      >
        <div>
          {typeof activeIndex !== 'undefined' &&
            activeIndex < numPicts &&
            this.itemPictTemplate(value[activeIndex])}
        </div>
        <div
          style={{
            position: 'relative',
            bottom: 0,
            height: '50px',
            overflow: 'hidden'
          }}
        >
          {[...Array(activeLength).keys()].map((ind) =>
            this.thumbnailPictTemplate({
              index: activeThumbs + ind,
              posy:
                ((ind - thumbnailStart + activeThumbs) / numThumbnails) * 0.9 +
                0.05,
              numThumbnails,
              active:
                activeThumbs + ind >= thumbnailStart &&
                activeThumbs + ind < thumbnailStart + numThumbnails,
              pict: value[activeThumbs + ind]
            })
          )}
          <span
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              cursor: 'pointer'
            }}
            onClick={() => {
              this.props.onItemChange?.({
                index: Math.max(0, activeIndex - 1)
              })
            }}
          >
            <IconChevronLeft size={28} stroke={1.5} aria-hidden='true' />
          </span>
          <span
            style={{
              position: 'absolute',
              top: 0,
              right: 0,
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              cursor: 'pointer'
            }}
            onClick={() => {
              this.props.onItemChange?.({
                index: Math.max(0, Math.min(activeIndex + 1, numPicts - 1))
              })
            }}
          >
            <IconChevronRight size={28} stroke={1.5} aria-hidden='true' />
          </span>
        </div>
      </div>
    )
  }
}
