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

/* global VideoDecoderConfig, AudioDecoderConfig, SvcOutputMetadata, BufferSource, AllowSharedBufferSource */

import {
  AVTransformStream,
  type AVTransformStreamOptions
} from './transformstream.ts'
import type { KeyInfo, KeyStore } from '@fails-components/avkeystore'

export type AVDecoderConfig = VideoDecoderConfig | AudioDecoderConfig

export interface AVChunkMetadata<
  DecoderConfig extends AVDecoderConfig = AVDecoderConfig
> {
  decoderConfig?: DecoderConfig
  svc?: SvcOutputMetadata
  alphaSideData?: BufferSource
}

export interface AVEncodedFrame {
  readonly type: 'key' | 'delta'
  readonly timestamp: number
  readonly duration: number | null
  readonly byteLength: number
  copyTo(destination: AllowSharedBufferSource): void
}

export interface AVEncryptInputChunk {
  frame: AVEncodedFrame
  metadata?: AVChunkMetadata
}

export interface AVEncryptedFrameData {
  timestamp: number | bigint
  duration: number | null
  key: boolean
}

export interface AVEncryptedChunk {
  metadata: AVChunkMetadata
  framedata: AVEncryptedFrameData
  iv: Uint8Array<ArrayBuffer>
  keyindex: number
  rec: boolean
  data: Uint8Array<ArrayBuffer>
}

export interface AVDecryptInputChunk {
  metadata?: AVChunkMetadata
  framedata: AVEncryptedFrameData
  iv: BufferSource
  keyindex: number
  rec: boolean
  data: BufferSource
}

export interface AVChunkMakerInit {
  type: 'key' | 'delta'
  timestamp: number
  duration?: number
  data: ArrayBuffer
}

export interface AVDecryptedChunk<
  OutputFrame = EncodedVideoChunk | EncodedAudioChunk
> {
  metadata: AVChunkMetadata
  frame: OutputFrame
}

export interface AVEncryptOptions extends AVTransformStreamOptions {
  keyStore: KeyStore
}

export class AVEncrypt extends AVTransformStream<
  AVEncryptInputChunk,
  AVEncryptedChunk
> {
  private key: KeyInfo | null
  private keyindex: number | null
  private keyStore: KeyStore
  private newkey?: KeyInfo

  constructor(args: AVEncryptOptions) {
    super(args)
    this.key = null
    this.keyindex = null
    this.keyStore = args.keyStore
  }

  async transform(
    chunk: AVEncryptInputChunk
  ): Promise<AVEncryptedChunk | undefined> {
    // ok chunk is a video frame
    // 96 bits iv as recommend by specification
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12))

    const plaindata = new ArrayBuffer(chunk.frame.byteLength)
    chunk.frame.copyTo(plaindata)

    const keystore = this.keyStore

    try {
      const curkeyid = await keystore.getCurKeyId()
      if (curkeyid !== this.keyindex && chunk.frame.type === 'key') {
        // we only change the key on keyframes!
        this.key = await keystore.getKey(curkeyid)
        this.keyindex = curkeyid
      }
    } catch (error) {
      console.error('AVEncrypt failed to obtain encryption key:', error)
      this.key = null
      this.keyindex = null
      return
    }

    if (!this.key || this.keyindex === null) {
      console.log('AVEncrypt dropping frame: encryption key not initialized')
      return
    }

    const rec = false // fix e2e to true for now

    const encdata = globalThis.crypto.subtle.encrypt(
      {
        name: 'AES-GCM',
        iv
      },
      rec ? this.key.rec : this.key.e2e,
      plaindata
    )

    const encryptedchunk: AVEncryptedChunk = {
      metadata: {
        ...chunk.metadata
      },
      framedata: {
        timestamp: chunk.frame.timestamp,
        duration: chunk.frame.duration,
        key: chunk.frame.type === 'key'
      },
      iv,
      keyindex: this.keyindex, // identify current key
      rec, // recording or not
      data: new Uint8Array(await encdata)
    }

    return encryptedchunk
  }

  setKey(key: KeyInfo): void {
    this.newkey = key
  }

  static generateKey(): Promise<CryptoKey> {
    return globalThis.crypto.subtle.generateKey(
      {
        name: 'AES-GCM',
        length: 256
      },
      true,
      ['encrypt', 'decrypt']
    )
  }
}

export interface AVDecryptOptions<
  OutputFrame = EncodedVideoChunk | EncodedAudioChunk
> extends AVTransformStreamOptions {
  keyStore: KeyStore
  chunkMaker: (init: AVChunkMakerInit) => OutputFrame
}

export class AVDecrypt<
  OutputFrame = EncodedVideoChunk | EncodedAudioChunk
> extends AVTransformStream<
  AVDecryptInputChunk,
  AVDecryptedChunk<OutputFrame>
> {
  private key: KeyInfo | null
  private keyindex: number | null
  private chunkMaker: (init: AVChunkMakerInit) => OutputFrame
  private keyStore: KeyStore
  private skipToKeyFrame?: boolean
  private storedDecoderConfig?: AVDecoderConfig
  private newkey?: KeyInfo

  constructor(args: AVDecryptOptions<OutputFrame>) {
    super(args)
    this.key = null
    this.keyindex = null
    this.chunkMaker = args.chunkMaker
    this.keyStore = args.keyStore
  }

  async transform(
    chunk: AVDecryptInputChunk
  ): Promise<AVDecryptedChunk<OutputFrame> | undefined> {
    // ok chunk is encrypted data
    try {
      if (this.skipToKeyFrame) {
        if (!chunk.framedata.key) {
          // skip
          return
        } else this.skipToKeyFrame = false
      }
      const keystore = this.keyStore

      if (chunk.keyindex !== this.keyindex || !this.key) {
        console.log('AVDecrypt getKey', chunk.keyindex, this.keyindex)
        this.key = await keystore.getKey(chunk.keyindex)
        console.log('AVDecrypt getKey after', chunk.keyindex, this.keyindex)
        this.keyindex = chunk.keyindex
      }

      const decdata = globalThis.crypto.subtle.decrypt(
        {
          name: 'AES-GCM',
          iv: chunk.iv
        },
        chunk.rec ? this.key.rec : this.key.e2e,
        chunk.data
      )

      const decryptedchunk: AVDecryptedChunk<OutputFrame> = {
        metadata: {
          ...chunk.metadata
        },
        frame: this.chunkMaker({
          type: chunk.framedata.key ? 'key' : 'delta',
          timestamp: Number(chunk.framedata.timestamp),
          duration: chunk.framedata.duration ?? undefined,
          data: await decdata
        })
      }
      if (this.storedDecoderConfig) {
        if (!decryptedchunk.metadata.decoderConfig)
          decryptedchunk.metadata.decoderConfig = this.storedDecoderConfig
        delete this.storedDecoderConfig
      }
      return decryptedchunk
    } catch (error) {
      console.log('AVDecrypt error', error)
      console.log('Debug AVDecrypt', chunk)
      this.key = null
      this.keyindex = null
      if (chunk.metadata && chunk.metadata.decoderConfig)
        this.storedDecoderConfig = chunk.metadata.decoderConfig
      this.skipToKeyFrame = true
      return undefined
    }
  }

  setKey(key: KeyInfo): void {
    this.newkey = key
  }
}
