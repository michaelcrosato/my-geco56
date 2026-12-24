// The stand-in for browsers without WebGPU.
export function standIn(_canvas: HTMLCanvasElement, _hold: boolean): { device: GPUDevice; context: GPUCanvasContext; about: string } | null { return null }
