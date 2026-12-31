/** What a graphics chip can be asked for at the start. The frame time decides the rest while the film runs. */
export function settings() {
  let name = ''; try { const gl = document.createElement('canvas').getContext('webgl2'), info = gl?.getExtension('WEBGL_debug_renderer_info'); name = String(gl?.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? ''); gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* unknown, so treated as weak */ }
  const phone = innerWidth < 768 || matchMedia('(pointer: coarse)').matches, strong = /NVIDIA|GeForce|RTX|Radeon (RX|Pro)|Apple M\d/i.test(name) && !phone;
  const ratio = devicePixelRatio || 1;
  if (strong) return { scale: { row: 1, open: 1, inside: 1, msaa: 4, care: 1 }, ratio: Math.min(ratio, 1.5), most: Math.min(ratio, 1.5) };
  if (phone) return { scale: { row: 0.4, open: 0.3, inside: 0.62, msaa: 2, care: 0.7 }, ratio: Math.min(ratio, 1.25), most: Math.min(ratio, 1.6) };
  return { scale: { row: 0.7, open: 0.6, inside: 0.8, msaa: 2, care: 0.7 }, ratio: Math.min(ratio, 0.8), most: Math.min(ratio, 1.25) };
}
/** The next step for the number of points, from how long a frame takes. Quickly down, slowly up, and never below what still looks good. */
export function adjust(ms: number, now: number, most: number, calm: number): number {
  if (ms > 18.2) return Math.max(0.5, now * Math.max(0.62, Math.min(0.9, Math.sqrt(15 / ms))));
  if (ms < 11.5 && calm > 6) return Math.min(most, now * 1.12);
  return now;
}
