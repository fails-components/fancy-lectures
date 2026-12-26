/* global AudioWorkletNodeOptions */

declare class AudioWorkletProcessor {
  readonly port: MessagePort
  constructor(options?: AudioWorkletNodeOptions)
  process(
    inputs: Float32Array[][],
    outputs: Float32Array[][],
    parameters: Record<string, Float32Array>
  ): boolean
}

type AudioWorkletProcessorConstructor = new (
  options?: AudioWorkletNodeOptions
) => AudioWorkletProcessor

declare function registerProcessor(
  name: string,
  processorCtor: AudioWorkletProcessorConstructor
): void

declare const sampleRate: number
declare const currentTime: number
declare const currentFrame: number
