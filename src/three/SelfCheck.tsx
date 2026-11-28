import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';

/* ============================================================
   Sonda de pixels. No modo leve o canvas é criado com
   preserveDrawingBuffer, então dá pra ler o que foi pintado.
   Se depois de ~1,5 s o centro da tela está preto de verdade,
   o jogo AVISA em vez de deixar o jogador olhando pra escuridão.
   ============================================================ */

export interface ProbeResult { mean: number; peak: number; w: number; h: number; err?: string }

export function SelfCheck({ enabled, wait = 90, onResult }:
  { enabled: boolean; wait?: number; onResult: (r: ProbeResult) => void }) {
  const gl = useThree(s => s.gl);
  const frames = useRef(0);
  const done = useRef(false);

  useEffect(() => { frames.current = 0; done.current = false; }, [gl]);

  useFrame(() => {
    if (!enabled || done.current) return;
    frames.current++;
    if (frames.current < wait) return;
    done.current = true;
    try {
      const ctx: any = gl.getContext();
      const w = ctx.drawingBufferWidth | 0;
      const h = ctx.drawingBufferHeight | 0;
      const n = Math.min(48, Math.max(8, w >> 2));
      const x = Math.max(0, (w - n) >> 1);
      const y = Math.max(0, (h - n) >> 1);
      const buf = new Uint8Array(n * n * 4);
      ctx.readPixels(x, y, n, n, ctx.RGBA, ctx.UNSIGNED_BYTE, buf);
      let sum = 0; let peak = 0;
      for (let i = 0; i < buf.length; i += 4) {
        const l = 0.2126 * buf[i] + 0.7152 * buf[i + 1] + 0.0722 * buf[i + 2];
        sum += l; if (l > peak) peak = l;
      }
      onResult({ mean: sum / (n * n), peak, w, h });
    } catch (e: any) {
      onResult({ mean: -1, peak: -1, w: 0, h: 0, err: String(e?.message ?? e) });
    }
  });

  return null;
}
