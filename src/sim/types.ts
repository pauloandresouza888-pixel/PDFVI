/* ============================================================
   Tipos centrais da simulação. Módulo puro (sem React/three) —
   portável para outro engine (Godot/C#) mantendo a mesma matemática.
   ============================================================ */

export type PartSlot =
  // internos do motor
  | 'pistons' | 'rods' | 'crank' | 'flywheel' | 'cam' | 'valvesprings' | 'headgasket'
  // indução / forçamento
  | 'airfilter' | 'intake' | 'throttle' | 'manifold' | 'turbo' | 'intercooler'
  | 'wastegate' | 'header' | 'downpipe' | 'exhaust'
  // combustível / ignição
  | 'injectors' | 'fuelpump' | 'regulator' | 'fuel' | 'ecu' | 'plugs' | 'coil' | 'nitrous'
  // transmissão
  | 'clutch' | 'gearset' | 'diff' | 'transbrake' | 'axles'
  // chassi / pneu / carroceria
  | 'wheels' | 'tires' | 'suspension' | 'weight' | 'wheeliebars' | 'parachute'
  | 'hood' | 'bumperF' | 'radiator' | 'battery' | 'seats' | 'glass' | 'trim';

export type ToolKind = '10mm' | '12mm' | '13mm' | '16mm' | '17mm' | '19mm' | 'torx' | 'allen' | 'chave' | 'manual';

/** Todos os parâmetros físicos do powertrain. `mods` dos itens do catálogo operam aqui. */
export interface EngineSpec {
  // bloco
  displacementCC: number;
  cylinders: number;
  compressionRatio: number;
  redline: number;
  idleRpm: number;
  blockMassKg: number;
  // cabeçote / comando
  camDurationIn: number;
  camDurationEx: number;
  camLiftMm: number;
  lsaDeg: number;
  headFlowPct: number;      // fluxo do cabeçote (%)
  vePeak: number;            // eficiência volumétrica máxima
  veCenterRpm: number;       // RPM do pico de VE
  veWidth: number;           // largura da curva (gaussiana)
  // forçamento
  maxBoostBar: number;       // pressão de sobrealimentação alcançável (gauge)
  turboFlowLbMin: number;    // vazão do turbo
  turboInertiaKgM2: number;  // inércia do rotor (spool)
  spoolRpm: number;
  intakeRestrictionPct: number;
  exhaustRestrictionPct: number;
  intercoolerEff: number;    // 0..1 queda de temperatura do ar
  // combustível / ignição
  octane: number;            // research octane
  fuelEnergyPct: number;     // densidade energética relativa (gasolina = 100)
  injectorFlowCcMin: number; // por bico
  stoichAfr: number;            // estequiométrica do combustível (14,7 gasolina / 9 etanol)
  fuelPressureBar: number;
  nitrousHp: number;
  baseTimingDeg: number;
  // resistências
  strengthBar: number;       // pressão de pico que o conjunto aguenta (pistão/biela/ junta)
  rotatingInertiaKgM2: number; // virabrequim+volante+polias
  // transmissão
  gears: number[];           // marcha 1..n
  finalDrive: number;
  diffOpenPct: number;       // 100 = aberto
  drivetrainEff: number;
  clutchCapacityNm: number;
  shiftTimeS: number;
  hasTransBrake: boolean;
  // carro
  massKg: number;
  wheelbaseM: number;
  cgHeightM: number;
  rearStaticPct: number;     // % da carga no eixo traseiro parado
  frontalAreaM2: number;
  dragCd: number;
  tireRadiusM: number;
  tireWidthM: number;
  tireMuPeak: number;
  tireSlipStiffness: number; // B do Pacejka
}

/** Ajustes que o jogador controla na tela do ECU / banco. */
export interface Tune {
  boostTargetBar: number;   // dial do controlador de boost
  timingDeg: number;        // avanço no mapa (aditivo à base)
  lambdaWot: number;        // mistura em carga total (0.75 = rico, 1.0 = estequiométrica)
  revLimit: number;
  shiftAuto: boolean;
  autoShiftRpm: number;
  transBrake: boolean;
  throttleControl: 'full' | 'modulated';
  preloadPct: number;       // pré-carga na suspensão traseira (%)
  launchRpm: number;
  /** launch control: dosa a embreagem pra segurar o pneu na borda do grip */
  launchControl: boolean;
}

export interface Ambient {
  tempC: number;
  altitudeM: number;
  humidityPct: number;
  trackMuBase: number;
  windMs: number; // a favor = positivo
}

export interface DynoPoint {
  rpm: number;
  torqueNm: number;
  hp: number;
  kW: number;
  boostBar: number;
  airFlowLbMin: number;
  knockPull: number;   // 0..1 retrocesso de ponto
  peakPressBar: number;
  lambda: number;
}

export interface DynoResult {
  points: DynoPoint[];
  peakHp: number;
  peakHpRpm: number;
  peakTorque: number;
  peakTorqueRpm: number;
  powerBand: [number, number];
  risk: number;            // 0..1 risco de detonação sustentada
  fuelLimitRpm: number;    // acima disso o motor fomece
  turboLimitRpm: number;
  whpAt: number;           // roda motriz estimada (dyno de rolo)
}

export interface SplitRow {
  feet: number;
  timeS: number;
  speedKmh: number;
}

export interface RaceResult {
  finished: boolean;
  foul: boolean;
  reason?: string;
  et: number;
  reaction: number;
  trapSpeedKmh: number;
  splits: SplitRow[];
  topSpeedKmh: number;
  bestRpm: number;
  shifts: number;
  wheelieS: number;
  spinS: number;
  tiresUsedPct: number;
  damage: number;
  opponent: { name: string; et: number; speed: number };
  delta: number;
  payout: number;
}
