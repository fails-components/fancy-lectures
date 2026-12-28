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

export type ScreenChangeCallback = () => void

export interface ScreenManagerOptions {
  informScreenChange?: ScreenChangeCallback
}

export type ScreenLike = Screen | ScreenDetailed

export interface ScreenEntry {
  screen: ScreenLike
  isCurrent: boolean
  number: number
}

export interface ScreenToggleEntry extends ScreenEntry {
  toggle: () => void
}

export type QueryExtendedResult =
  { status: 'onescreen' } | { status: 'selector'; screens: ScreenEntry[] }

export type ToggleFullscreenResult =
  { status: 'ready' } | { status: 'selector'; screens: ScreenToggleEntry[] }

interface ScreenInfo {
  readonly screens: readonly ScreenLike[]
  readonly currentScreen?: ScreenLike
}

export class ScreenManager {
  private inited: boolean = false
  private informScreenChange?: ScreenChangeCallback
  private screens: ScreenInfo = { screens: [window.screen] }

  constructor(args?: ScreenManagerOptions) {
    if (args && args.informScreenChange)
      this.informScreenChange = args.informScreenChange
  }

  public isFullscreen(): boolean {
    /* console.log(
        'FS element',
        document.fullscreenElement,
        document.webkitFullscreenElement
      ) */
    if (document.fullscreenElement) return true
    else if (document.webkitFullscreenElement) return true
    return false
  }

  private async exitFullscreen(): Promise<void> {
    if (document.exitFullscreen) await document.exitFullscreen()
    else if (document.webkitExitFullscreen)
      await document.webkitExitFullscreen()
    else console.log('exit fullscreen failed')
  }

  private async requestFullscreen(): Promise<void> {
    if (document.documentElement.requestFullscreen)
      await document.documentElement.requestFullscreen()
    else if (document.documentElement.webkitRequestFullscreen)
      await document.documentElement.webkitRequestFullscreen()
  }

  public getScreens(): ScreenToggleEntry[] {
    const cur = this.screens.currentScreen
    // console.log('get screens debug', this.screens)
    const retobj = this.screens.screens.map((el, index) => ({
      screen: el,
      isCurrent: el === cur,
      number: index,
      toggle: () => {
        if (document.documentElement.requestFullscreen)
          document.documentElement.requestFullscreen({ screen: el })
        else if (document.documentElement.webkitRequestFullscreen)
          document.documentElement.webkitRequestFullscreen({ screen: el })
      }
    }))
    return retobj
  }

  public async initializeScreenInfo(): Promise<void> {
    if ('getScreenDetails' in window && window.getScreenDetails) {
      // The Multi-Screen Window Placement API is supported.
      console.log('multi screen supported!')
      try {
        this.screens = await window.getScreenDetails()
      } catch (error) {
        console.log('getScreenDetails fails', error)
        this.screens = { screens: [window.screen] }
      }
      const isextended = window.screen.isExtended
      if (!this.inited) {
        window.screen.addEventListener('change', () => {
          if (isextended !== window.screen.isExtended)
            this.initializeScreenInfo()
        })
        document.addEventListener('fullscreenchange', () => {
          this.statusChanged()
        })
      }
    } else {
      console.log('multi screen unsupported!')
      this.screens = { screens: [window.screen] }
      if (!this.inited) {
        document.addEventListener('fullscreenchange', () => {
          this.statusChanged()
        })
      }
      // window.screen.isExtended = false
    }
    // console.log('Available screens', this.screens)
    this.inited = true
    this.statusChanged()
  }

  private statusChanged(): void {
    if (this.informScreenChange) this.informScreenChange()
  }

  public async queryExtended(): Promise<QueryExtendedResult> {
    await this.initializeScreenInfo()
    if (!window.screen.isExtended) {
      return { status: 'onescreen' }
    }
    const cur = this.screens.currentScreen

    const retobj: QueryExtendedResult = {
      screens: this.screens.screens.map((el, index) => ({
        screen: el,
        isCurrent: el === cur,
        number: index
      })),
      status: 'selector'
    }
    return retobj
  }

  public async toggleFullscreen(): Promise<ToggleFullscreenResult> {
    if (this.isFullscreen()) {
      await this.exitFullscreen()
      return { status: 'ready' }
    }
    await this.initializeScreenInfo()
    if (!window.screen.isExtended) {
      console.log('screen is not extended', this.screens)
      this.requestFullscreen()
      return { status: 'ready' }
    }
    const cur = this.screens.currentScreen

    const retobj: ToggleFullscreenResult = {
      screens: this.screens.screens.map((el, index) => ({
        screen: el,
        isCurrent: el === cur,
        number: index,
        toggle: () => {
          if (document.documentElement.requestFullscreen)
            document.documentElement
              .requestFullscreen({ screen: el })
              .catch((error) => {
                console.log('Problem request fullscreen', error)
              })
          else if (document.documentElement.webkitRequestFullscreen)
            Promise.resolve(
              document.documentElement.webkitRequestFullscreen({ screen: el })
            ).catch((error) => {
              console.log('Problem request fullscreen', error)
            })
        }
      })),
      status: 'selector'
    }

    return retobj
  }
}
