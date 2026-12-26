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

export {
  VideoControl,
  type AVMediaDirectionState,
  type AVState,
  type AVStateHookCallback,
  type VideoControlProps,
  type VideoControlState
} from './videocontrol.tsx'
export {
  AVVideoRender,
  type AVVideoRenderProps,
  type AVVideoRenderState
} from './videorender.tsx'
export {
  FloatingVideo,
  type FloatingVideoProps,
  type FloatingVideoState
} from './floatingvideo.tsx'
export { SpeakerSet } from './speakerset.ts'
export { DbMeter, type DbMeterProps, type DbMeterState } from './dbmeter.tsx'
export { fiScreenCast, type ScreenCastIconOptions } from './icons.tsx'
