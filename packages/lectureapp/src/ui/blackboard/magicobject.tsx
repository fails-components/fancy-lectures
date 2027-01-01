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
import type {
  DrawObject,
  PointTest,
  RectType,
  ShiftTarget
} from '@fails-components/drawobjects'

export interface MagicPoint {
  x: number
  y: number
}

export interface MagicObjectOptions {
  changemagic: () => void
  datatarget: ShiftTarget
}

export interface MagicObjectRenderOptions {
  zIndex: number
  pixelwidth: number
}

export interface MagicObjectId {
  objid: number
  storagenum: number | undefined
}

export class MagicObject implements PointTest {
  private points: MagicPoint[]
  private pathdirty: boolean
  private readonly svgscale: number = 2000 // should be kept constant
  private readonly isvgscale: number = 1 / this.svgscale
  private readonly mw: number = 5
  private changemagic: () => void
  private datatarget: ShiftTarget
  private bbwidth: number
  private ref: React.RefObject<SVGPathElement | null>
  private svgref: React.RefObject<SVGSVGElement | null>
  private selectedObj: DrawObject[]
  private inputhandling: boolean
  private lastinputhandling: boolean
  private lastpixelwidth: number | undefined = undefined
  private lastzindex: number | undefined = undefined
  private moveison: boolean = false
  private area: RectType | undefined = undefined
  private spx: number = 0
  private spy: number = 0
  private preshift: MagicPoint | undefined = undefined
  private svgpath: string | undefined = undefined
  private movemodeactiv: boolean = false
  private moveid: number | undefined = undefined
  private movestartx: number | undefined = undefined
  private movestarty: number | undefined = undefined
  private lastmovetime: number | undefined = undefined
  private jsxobj: React.JSX.Element | undefined = undefined

  public constructor(options: MagicObjectOptions) {
    this.points = []
    this.pathdirty = true
    this.changemagic = options.changemagic
    this.datatarget = options.datatarget

    this.bbwidth = 2000

    this.ref = React.createRef<SVGPathElement>()
    this.svgref = React.createRef<SVGSVGElement>()

    this.selectedObj = []

    this.inputhandling = false
    this.lastinputhandling = false

    this.pointerdown = this.pointerdown.bind(this)
    this.pointerup = this.pointerup.bind(this)
    this.pointermove = this.pointermove.bind(this)
  }

  public activateMove(): void {
    this.moveison = true
  }

  public activateInputHandling(): void {
    this.inputhandling = true
  }

  public testAndSelectDrawObject(obj: DrawObject): boolean {
    const obarea = obj.getArea()
    if (!obarea || !this.rectIntersectionTest(obarea)) {
      return false
    }
    if (obj.doPointTest(this)) {
      obj.select()
      this.selectedObj.push(obj)
      return true
    } else {
      return false
    }
  }

  public getObjIds(): MagicObjectId[] {
    return this.selectedObj.map((el) => ({
      objid: el.objid,
      storagenum: el.storagenum()
    }))
  }

  public copyObjsAndSelect(): DrawObject[] {
    const oldSelectedObjs = this.selectedObj
    const shift = { x: 0.01, y: 0.01 }
    this.selectedObj = oldSelectedObjs.map((el) => {
      return el.copyAndDeselect(this.datatarget, shift)
    })

    const dx = ((this.preshift?.x ?? 0) + shift.x) * this.svgscale
    const dy = ((this.preshift?.y ?? 0) + shift.y) * this.svgscale
    this.points.forEach((el) => {
      el.x += dx
      el.y += dy
    })
    this.spx += dx
    this.spy += dy
    this.preshift = undefined
    this.pathdirty = true

    this.changemagic()
    return this.selectedObj
  }

  public cleanup(): void {
    this.selectedObj.forEach((el) => el.deselect())

    this.selectedObj = []
  }

  private rectIntersectionTest(area: RectType): boolean {
    if (!this.area) return false
    const myarea = {
      left: (this.area.left + this.spx) * this.isvgscale,
      right: (this.area.right + this.spx) * this.isvgscale,
      top: (this.area.top + this.spy) * this.isvgscale,
      bottom: (this.area.bottom + this.spy) * this.isvgscale
    }
    if (myarea.left === myarea.right || myarea.top === myarea.bottom)
      return false

    if (area.left >= myarea.right || myarea.left >= area.right) return false

    if (area.top >= myarea.bottom || myarea.top >= area.bottom) return false
    return true
  }

  public pointTest(point: MagicPoint): boolean {
    const px = point.x - this.spx
    const py = point.y - this.spy
    if (this.ref.current && this.svgref.current) {
      const sp = this.svgref.current.createSVGPoint() // it say it is deprecated, but chrome does not support the alternative
      sp.x = px
      sp.y = py
      return this.ref.current.isPointInFill(sp)
    } else return false
  }

  public addPoint(x: number, y: number): void {
    this.pathdirty = true

    // the following lines rescale at the borders
    const margin = 0.02
    const marginscale = 2.5
    let wx = x
    if (wx > 1 - margin)
      wx = marginscale * wx + (1 - marginscale) * (1 - margin)
    else if (wx < margin) wx = marginscale * wx + (1 - marginscale) * margin

    const px = wx * this.svgscale
    const py = y * this.svgscale
    this.points.push({ x: px, y: py })
    if (!this.area) {
      this.area = {
        left: -this.mw,
        right: +this.mw,
        top: -this.mw,
        bottom: +this.mw
      }
      this.spx = px
      this.spy = py
    } else {
      const ws = this.area
      this.area = {
        left: Math.min(px - this.spx - 2 * this.mw, ws.left),
        right: Math.max(px - this.spx + 2 * this.mw, ws.right),
        top: Math.min(py - this.spy - 2 * this.mw, ws.top),
        bottom: Math.max(py - this.spy + 2 * this.mw, ws.bottom)
      }
    }
  }

  private buildPath(): void {
    if (this.points.length < 1) {
      this.svgpath = undefined
      this.pathdirty = false
      return
    }

    const strings: string[] = []
    const firstpoint = this.points[0]
    const sx = firstpoint.x
    const sy = firstpoint.y

    strings.push(
      'M' +
        (firstpoint.x - sx).toFixed(2) +
        ',' +
        (firstpoint.y - sy).toFixed(2) +
        ' '
    )
    for (let i = 1; i < this.points.length; i++) {
      const cp = this.points[i]
      strings.push(
        'L' + (cp.x - sx).toFixed(2) + ',' + (cp.y - sy).toFixed(2) + ' '
      )
    }
    strings.push('Z')
    this.svgpath = strings.join('')

    this.pathdirty = false
  }

  public findCopyDeleteBoxPos(): MagicPoint | undefined {
    // first identify, the area of the right edge
    if (this.points.length === 0) return undefined
    let left = this.points[0].x
    let right = this.points[0].x
    for (const point of this.points) {
      left = Math.min(left, point.x)
      right = Math.max(right, point.x)
    }
    // ok we like to place the box within 20 % of the right side
    left += (right - left) * 0.8
    let selpoint: MagicPoint | undefined
    let top = Infinity
    let bottom = -Infinity
    for (const point of this.points) {
      if (point.x >= left && point.x <= right) {
        top = Math.min(top, point.y)
        bottom = Math.max(bottom, point.y)
      }
    }

    top += (bottom - top) * 0.8
    let selweight = -1
    for (const point of this.points) {
      if (
        point.x >= left &&
        point.x <= right &&
        point.y >= top &&
        point.y <= bottom
      ) {
        const weight =
          (right > left ? (point.x - left) / (right - left) : 0) +
          (bottom > top ? (point.y - top) / (bottom - top) : 0)
        if (!selpoint || weight > selweight) {
          selpoint = point
          selweight = weight
        }
      }
    }
    if (!selpoint) {
      console.log('no point for delete box?')
      return undefined
    }
    let ox = 0
    let oy = 0
    if (
      this.preshift &&
      typeof this.preshift.x !== 'undefined' &&
      typeof this.preshift.y !== 'undefined'
    ) {
      ox = this.preshift.x
      oy = this.preshift.y
    }
    return {
      x: ox + selpoint.x * this.isvgscale,
      y: oy + selpoint.y * this.isvgscale
    }
  }

  private pointerdown(event: React.PointerEvent<SVGSVGElement>): void {
    if (!this.moveison) return
    if (
      !(event.target instanceof Element) ||
      event.target.id !== 'theMagicPath'
    )
      return // only if the path is hit, we will proceed, says joda
    event.preventDefault()
    window.getSelection()?.removeAllRanges()
    if (this.svgref.current) {
      this.svgref.current.setPointerCapture(event.pointerId)
    }
    this.movemodeactiv = true
    this.moveid = event.pointerId
    this.movestartx = event.clientX
    this.movestarty = event.clientY
    this.lastmovetime = Date.now()
    event.stopPropagation()
  }

  private pointermove(event: React.PointerEvent<SVGSVGElement>): void {
    if (!this.moveison) return
    // by pass for better smoothness
    const now = Date.now()
    if (
      this.movemodeactiv &&
      this.moveid === event.pointerId &&
      this.lastmovetime !== undefined &&
      this.movestartx !== undefined &&
      this.movestarty !== undefined &&
      now - this.lastmovetime > 16
    ) {
      this.updatePreShift(
        (event.clientX - this.movestartx) / this.bbwidth,
        (event.clientY - this.movestarty) / this.bbwidth
      )
      this.lastmovetime = now
    }
    event.stopPropagation()
  }

  private pointerup(event: React.PointerEvent<SVGSVGElement>): void {
    if (!this.moveison) return
    if (this.movemodeactiv && this.moveid === event.pointerId) {
      if (
        typeof event.clientY !== 'undefined' &&
        typeof event.clientX !== 'undefined' &&
        this.movestartx !== undefined &&
        this.movestarty !== undefined
      )
        this.updatePreShift(
          (event.clientX - this.movestartx) / this.bbwidth,
          (event.clientY - this.movestarty) / this.bbwidth,
          true
        )
      this.movemodeactiv = false
      this.commitPreShift()
    }
    event.stopPropagation()
  }

  private updatePreShift(x: number, y: number, nochange?: boolean): void {
    this.pathdirty = true
    this.preshift = { x, y }
    this.selectedObj.forEach((el) => el.setPreshift(this.preshift))
    if (!nochange) this.changemagic()
  }

  private commitPreShift(): void {
    if (this.preshift) {
      const dx = this.preshift.x * this.svgscale
      const dy = this.preshift.y * this.svgscale
      this.points.forEach((el) => {
        el.x += dx
        el.y += dy
      })
      this.spx += dx
      this.spy += dy
    }

    this.pathdirty = true
    this.selectedObj.forEach((el) => el.commitPreshift(this.datatarget))
    this.preshift = undefined
    this.changemagic()
  }

  public getRenderObject(
    options: MagicObjectRenderOptions
  ): React.JSX.Element | undefined {
    if (!this.area) return undefined
    if (
      this.pathdirty ||
      !this.jsxobj ||
      this.lastinputhandling !== this.inputhandling ||
      this.lastpixelwidth !== options.pixelwidth ||
      this.lastzindex !== options.zIndex
    ) {
      if (this.pathdirty) this.buildPath()
      this.lastinputhandling = this.inputhandling
      this.lastpixelwidth = options.pixelwidth
      this.lastzindex = options.zIndex
      let ox = 0
      let oy = 0
      if (options.pixelwidth) this.bbwidth = options.pixelwidth
      if (
        this.preshift &&
        typeof this.preshift.x !== 'undefined' &&
        typeof this.preshift.y !== 'undefined'
      ) {
        ox = this.preshift.x * this.svgscale
        oy = this.preshift.y * this.svgscale
      }

      const viewbox =
        Math.round(this.area.left) +
        ' ' +
        Math.round(this.area.top) +
        ' ' +
        Math.round(this.area.right - this.area.left) +
        ' ' +
        Math.round(this.area.bottom - this.area.top) +
        ' '

      const style: React.CSSProperties = {
        position: 'absolute',
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        zIndex: options.zIndex,
        left:
          Math.round(
            ((this.area.left + this.spx + ox) * options.pixelwidth) /
              this.svgscale
          ) + 'px',
        width:
          Math.round(
            ((this.area.right - this.area.left) * options.pixelwidth) /
              this.svgscale
          ) + 'px',
        top:
          Math.round(
            ((this.area.top + this.spy + oy) * options.pixelwidth) /
              this.svgscale
          ) + 'px',
        height:
          Math.round(
            ((this.area.bottom - this.area.top) * options.pixelwidth) /
              this.svgscale
          ) + 'px',
        pointerEvents: 'fill' // deactive this option , if you like to pick an svg element by cursor for debugging
      }
      const innerobject = (
        <path
          d={this.svgpath}
          ref={this.ref}
          id='theMagicPath'
          className='magicPath'
          stroke='#80ffff'
          strokeWidth={(this.mw * options.pixelwidth) / this.svgscale}
        ></path>
      )
      if (this.inputhandling)
        this.jsxobj = (
          <svg
            viewBox={viewbox}
            style={style}
            ref={this.svgref}
            onPointerDown={this.pointerdown}
            onPointerMove={this.pointermove}
            onPointerUp={this.pointerup}
          >
            {this.svgpath && innerobject}
          </svg>
        )
      else {
        style.pointerEvents = 'none'
        this.jsxobj = (
          <svg viewBox={viewbox} style={style} ref={this.svgref}>
            {this.svgpath && innerobject}
          </svg>
        )
      }
      return this.jsxobj
    } else return this.jsxobj
  }
}
