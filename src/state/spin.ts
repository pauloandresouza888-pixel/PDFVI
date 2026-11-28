import type { EngineSpec } from '@/sim/types';

/** ref compartilhado entre loop e cenas: ângulo do virabrequim + spec atual do carro */
export interface Spin {
  angle: number;
  spec?: EngineSpec;
}
