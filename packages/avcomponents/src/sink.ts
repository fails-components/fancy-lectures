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
export interface AVSinkOptions {
  highWaterMarkWritable?: number
}

export abstract class AVSink<T = unknown> {
  private highWaterMarkWritable: number
  private _writable: WritableStream<T>

  constructor(args?: AVSinkOptions) {
    this.write = this.write.bind(this)
    this.closeWritable = this.closeWritable.bind(this)

    this.highWaterMarkWritable = args?.highWaterMarkWritable || 2

    this._writable = new WritableStream<T>(
      {
        start(/*controller*/) {},
        write: this.write,
        close: this.closeWritable,
        abort(/*reason*/) {}
      },
      { highWaterMark: this.highWaterMarkWritable }
    )
  }

  get writable(): WritableStream<T> {
    return this._writable
  }

  abstract process(chunk: T): Promise<void> | void

  close(): Promise<void> | void {}

  async closeWritable(/*controller*/): Promise<void> {
    await this.close()
  }

  async write(chunk: T): Promise<void> {
    if (!chunk) return
    await this.process(chunk)
  }
}
