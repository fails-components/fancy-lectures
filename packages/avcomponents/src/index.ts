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
  AVDecoder,
  AVVideoEncoder,
  AVVideoDecoder,
  AVAudioEncoder,
  AVAudioDecoder,
  createEncodedAudioChunk,
  type AVCodecOptions,
  type AVEncodedChunk,
  type AVVideoEncoderOptions,
  type AVAudioEncoderOptions
} from './codecs.ts'
export {
  AVDecrypt,
  AVEncrypt,
  type AVDecoderConfig,
  type AVChunkMetadata,
  type AVEncodedFrame,
  type AVEncryptInputChunk,
  type AVEncryptedFrameData,
  type AVEncryptedChunk,
  type AVDecryptInputChunk,
  type AVChunkMakerInit,
  type AVDecryptedChunk,
  type AVEncryptOptions,
  type AVDecryptOptions
} from './crypt.ts'
export {
  AVFrameSceneChange,
  type AVFrameSceneChangeOptions
} from './framescenechange.ts'
export {
  AVFramer,
  AVDeFramer,
  BsonFramer,
  BsonDeFramer,
  type AVFramedChunk,
  type AVDeframerInputChunk,
  type AVFramerInputChunk,
  type DeframerPacketState,
  type AVDeframedFrameData,
  type AVDeframedChunk,
  type AVFrameInspectorCallback,
  type AVGoneCallback
} from './framing.ts'
export type {
  RGBColor,
  BackgroundRemoverType,
  BackgroundRemoverConfigOptions,
  BackgroundRemoverResult,
  BackgroundRemoverCallback,
  BackgroundRemoverConfigCallback,
  BackgroundRemoverHandle
} from './mediapipe/index.ts'
export {
  AVOneToMany,
  AVOneFrameToManyScaler,
  AVOneToManyCopy,
  type AVOneToManyOptions,
  type AVOneFrameToManyScalerOptions,
  type ChangeBackgroundRemoverOptions
} from './onetomany.ts'
export { AVSink, type AVSinkOptions } from './sink.ts'
export type {
  AVTransformOutputKey,
  AVChunkResult,
  AVTransformResult,
  AVTransformStreamOptions
} from './transformstream.ts'
