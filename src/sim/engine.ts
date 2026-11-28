import type { DynoPoint, DynoResult, EngineSpec, Tune, Ambient } from './types';

/* ============================================================
   MODELO DO MOTOR
   Torque estimado por pressão média efetiva de indução (IMEP):
       T[N·m] = K · Vd[L] · VE(rpm) · Pabs[bar] · ηcomb
   calibrado em K = 62 → 2.0L aspirado ~118 N·m (≈100 cv/L), coerente
   com motores AP/Família I preparados de arrancada.
   ============================================================ */

/** Calibração: 2.0L 8v de série (CR 9,6:1, ~74% de fluxo de cabeçote) precisa dar
 *  ~110 cv / 165 N·m. Com VE≈0,80 e Pabs≈1,01 bar isso fecha em K≈105.
 *  (É BMEP de verdade: 165 N·m num 2.0 → BMEP 10,4 bar.) */
export const K_TORQUE = 112;
/** pico de pressão no cilindro: Ppico = Pabs · CR^1,32 · 1,92  → NA ~38 bar, 3 bar ~150 bar */
export const K_PEAK = 1.92;
export const INJECTOR_DUTY = 0.85;
export const FUEL_DENSITY = 0.745; // kg/L gasolina
export const R_AIR = 287.05;
export const GAMMA = 1.4;

export function powerFromTorque(nm: number, rpm: number) {
  const kW = (nm * 2 * Math.PI * rpm) / 60000;
  // no Brasil se fala em cv (PS métrico), não hp imperial
  return { kW, hp: kW * 1.359622, ps: kW * 1.359622, bhp: kW * 1.341022 };
}

/** Densidade do ar (kg/m³) por temperatura, altitude e umidade. Marataízes = nível do mar → ar denso e úmido. */
export function airDensity(a: Ambient) {
  const p = 101325 * Math.pow(1 - 0.0065 * a.altitudeM / 288.15, 5.255);
  const pvSat = 610.78 * Math.exp(17.27 * a.tempC / (a.tempC + 237.3));
  const pv = (a.humidityPct / 100) * pvSat;
  const pd = p - pv;
  return pd / (R_AIR * (a.tempC + 273.15)) + pv / (461.5 * (a.tempC + 273.15));
}

export function densityAltitudeM(a: Ambient) {
  const rho = airDensity(a);
  return (1 - rho / 1.225) * 42555;
}

/** Curva de eficiência volumétrica: gaussiana em torno do pico ditado pelo comando. */
export function volumetricEfficiency(spec: EngineSpec, rpm: number) {
  const dur = (spec.camDurationIn + spec.camDurationEx) / 2;
  const center = spec.veCenterRpm + (dur - 270) * 2.4;
  const width = spec.veWidth * (0.75 + dur / 900);
  const g = Math.exp(-Math.pow((rpm - center) / width, 2));
  const base = 0.55 * spec.headFlowPct / 100;
  let ve = (base + (spec.vePeak - base) * g) * (1 - spec.exhaustRestrictionPct * 0.35);
  // overlap alto derruba marcha lenta e baixo regime
  if (rpm < 1600) ve *= 0.55 + (rpm / 1600) * 0.45;
  return Math.max(0.2, ve);
}

/** Pressão absoluta no coletor depois do intercooler, dado o alvo de boost e a vazão disponível. */
export function manifoldPressure(spec: EngineSpec, rpm: number, boostBar: number, rho: number) {
  const pAmb = (101325 / 100000) * (rho / 1.225);
  const heat = 1 - spec.intercoolerEff * 0.28; // aquecimento do compressor
  const afterIC = 1 + (boostBar * heat - spec.intercoolerEff * boostBar * 0.32) / Math.max(pAmb, 0.6);
  const pAbs = pAmb * Math.max(1, afterIC);
  const intakeLoss = pAbs * (1 - spec.intakeRestrictionPct * 0.25);
  return Math.max(pAmb * 0.35, intakeLoss);
}

/** Fluxo de ar exigido (lb/min) para encher o motor naquela pressão — usado contra a tabela do turbo. */
export function requiredAirflow(spec: EngineSpec, rpm: number, pAbsBar: number, ve: number) {
  const volPerMin = (spec.displacementCC / 1e6) * (rpm / 2) * ve * (pAbsBar / 1.013);
  const massKgPerMin = volPerMin * 1.184 * pAbsBar / 1.013; // ar ambiente ~1.184 kg/m³
  return massKgPerMin * 2.20462;
}

/** Capacidade real do turbo decompõe em regime alto (mapa simplificado de compressor). */
export function turboSupply(spec: EngineSpec, rpm: number, needLbMin: number) {
  const usable = spec.turboFlowLbMin * (0.55 + 0.45 * Math.min(1, rpm / 3200));
  return usable;
}

export interface Combustion {
  torqueNm: number;
  knockPull: number;
  peakPressBar: number;
  lambda: number;
  fuelLimit: boolean;
  boostBar: number;
  airFlowLbMin: number;
  egt: number;
}

/**
 * Torque instantâneo. `boostBar` é a pressão **de trabalho atual** (que sobe com o spool),
 * não o alvo — é isso que cria o atraso do turbo e a inércia do rotor.
 *
 * Cadeia física:  ar no cilindro → combustível disponível (limite de bico/bomba)
 * → eficiência de combustão → pressão de pico → limite de detonação (recuo de ponto)
 * → torque indicado − atrito (FMEP).
 */
export function cylinderTorque(
  spec: EngineSpec,
  tune: Tune,
  rpm: number,
  boostBar: number,
  rho: number,
  opts: { nitrous?: number; revCut?: boolean } = {},
): Combustion {
  const out: Combustion = {
    torqueNm: 0, knockPull: 0, peakPressBar: 1, lambda: 1, fuelLimit: false,
    boostBar, airFlowLbMin: 0, egt: 620,
  };
  if (rpm < spec.idleRpm * 0.6) return out;
  if (opts.revCut) return out;

  const pAmb = (101325 / 1e5) * (rho / 1.225);
  let pAbs = Math.max(pAmb * 0.35, manifoldPressure(spec, rpm, boostBar, rho));
  const ve0 = Math.max(0.18, volumetricEfficiency(spec, rpm) * (1 - Math.max(0, pAbs / pAmb - 1) * 0.015));

  /* ---- encher o cilindro, limitado pela TABELA DO TURBO ----
     O compressor só entrega uma vazão; se o motor pede mais ar do que ele
     consegue mandar, a pressão real despenca. É isto que separa um GT25
     (enche cedo, morre em cima) de um G35 (demora, mas sustenta). */
  let airKgPerMin = 0;
  let ve = ve0;
  let flowRatio = 1;
  for (let pass = 0; pass < 2; pass++) {
    const rhoIntake = (pAbs * 1e5) / (R_AIR * (20 + 273.15 + boostBar * (1 - spec.intercoolerEff) * 92));
    airKgPerMin = (spec.displacementCC / 1e6) * (rpm / 2) * ve * rhoIntake;
    if (spec.turboFlowLbMin <= 0 || boostBar <= 0.02) break;
    const needLbMin = airKgPerMin * 2.20462;
    const supply = turboSupply(spec, rpm, needLbMin);
    flowRatio = Math.min(1, supply / Math.max(needLbMin, 0.5));
    if (flowRatio >= 0.999) break;
    pAbs = pAmb + (pAbs - pAmb) * Math.pow(flowRatio, 0.75);
    ve = ve0 * (0.55 + 0.45 * flowRatio);
  }
  out.airFlowLbMin = airKgPerMin * 2.20462;
  out.boostBar = Math.max(0, pAbs - pAmb);

  /* ---- limite de combustível (é isto que segura o boost, não a vontade do motorista) ---- */
  const afr = Math.max(6.5, spec.stoichAfr * tune.lambdaWot);
  const needCcMin = (airKgPerMin / afr) / FUEL_DENSITY * 1000 / INJECTOR_DUTY;
  const capCcMin = spec.injectorFlowCcMin * spec.cylinders * (spec.fuelPressureBar / 3.0);
  let lambda = tune.lambdaWot;
  let fuelLimit = false;
  if (needCcMin > capCcMin) {
    fuelLimit = true;
    // ECU protege: fica mais magro do que o pedido (e o motor perde torque porque falta ar+combustível)
    const ratio = capCcMin / needCcMin;
    lambda = tune.lambdaWot / Math.max(0.45, ratio);
  }
  out.fuelLimit = fuelLimit;
  out.lambda = lambda;
  const airScale = fuelLimit ? Math.max(0.45, capCcMin / needCcMin) : 1;

  /* ---- eficiência da mistura: potência máxima em λ≈0,83 no turbo, 0,86 aspirado ---- */
  const mixCenter = spec.turboFlowLbMin > 0 ? 0.83 : 0.87;
  const mixEff = 1 - Math.min(0.8, Math.abs(lambda - mixCenter) * (lambda > mixCenter ? 1.5 : 1.9));

  /* ---- detonação: pressão de pico × octanagem × resfriamento de carga ---- */
  const timing = spec.baseTimingDeg + tune.timingDeg;
  const pressFactor = 1 + (timing - 26) * 0.021;
  const nitrous = opts.nitrous ?? 0;
  let peak = pAbs * Math.pow(spec.compressionRatio, 1.32) * K_PEAK * pressFactor
    * (1 - Math.max(0, spec.octane - 91) * 0.0125)
    * (1 + Math.max(0, 1.0 - lambda) * 0.12)
    * (1 + (nitrous > 0 ? nitrous * 0.0009 : 0));
  if (spec.fuelEnergyPct < 80) peak *= 0.90;          // etanol: resfriamento de carga
  out.peakPressBar = peak;

  let knockPull = 0;
  const margin = spec.strengthBar - peak;
  if (margin < 0) knockPull = Math.min(0.72, -margin / Math.max(20, spec.strengthBar) * 2.1);
  else if (peak > spec.strengthBar * 0.92) knockPull = ((peak - spec.strengthBar * 0.92) / (spec.strengthBar * 0.08)) * 0.3;
  if (lambda > 1.0) knockPull = Math.min(0.8, knockPull + (lambda - 1) * 1.35);
  out.knockPull = knockPull;

  const timingEff = 1 - knockPull * 0.86;
  const octaneBonus = 1 + Math.max(-0.14, Math.min(0.12, (spec.octane - 95) * 0.007));
  // etanol tem ~1/3 menos energia por litro, mas o fluxo de combustível extra e o
  // resfriamento de carga compensam quase tudo — por isso o "tanque E" é barato no dyno
  const energy = 0.93 + (spec.fuelEnergyPct / 100) * 0.07;

  let nm = K_TORQUE * (spec.displacementCC / 1000) * ve * pAbs * mixEff * energy
    * timingEff * octaneBonus * airScale;

  /* ---- óxido nitroso: entra como torque extra convertido dos cv do jato ---- */
  if (nitrous > 0) nm += (nitrous * 735.5) / ((2 * Math.PI * rpm) / 60) * timingEff;

  /* ---- atrito (FMEP cresce com o giro e com a inércia do conjunto) ---- */
  const friction = (spec.displacementCC / 1000)
    * (2.6 + rpm * 0.00078 + spec.rotatingInertiaKgM2 * 9 + spec.blockMassKg * 0.004);
  out.torqueNm = Math.max(0, nm - friction);
  out.egt = 640 + (1 - lambda) * -210 + (timing - 26) * 4.4 + boostBar * 26
    - knockPull * 120 + (nitrous > 0 ? -90 : 0);
  return out;
}

/** Rampa de boost do turbo (inércia do rotor) — usada no dyno e na pista. */
export function boostTargetAt(spec: EngineSpec, tune: Tune, rpm: number) {
  const cap = spec.maxBoostBar;
  const target = Math.min(tune.boostTargetBar, cap);
  const spool = spec.spoolRpm;
  // abaixo do spool o turbo não enche; logo acima ele já empurra. O piso não é zero
  // porque em arrancada se segura o giro em cima do spool com o carro preso.
  const ramp = Math.min(1, Math.max(0, (rpm - spool * 0.7) / (spool * 0.95 + spec.displacementCC * 0.08)));
  return target * (0.16 + 0.84 * Math.pow(ramp, 0.62));
}

export function runDyno(spec: EngineSpec, tune: Tune, ambient: Ambient): DynoResult {
  const rho = airDensity(ambient);
  const points: DynoPoint[] = [];
  const start = Math.max(1000, spec.idleRpm + 300);
  const end = Math.min(tune.revLimit, spec.redline + 200);
  const step = 150;
  let peakHp = 0, peakHpRpm = 0, peakTq = 0, peakTqRpm = 0;
  let maxKnock = 0, fuelLimitRpm = 0, turboLimitRpm = 0;
  let boostActual = 0;

  for (let rpm = start; rpm <= end; rpm += step) {
    const tgt = boostTargetAt(spec, tune, rpm);
    // dyno segura o motor no regime → o turbo tem tempo de encher, mas não passa do limite de vazão
    boostActual = tgt;
    const c = cylinderTorque(spec, tune, rpm, boostActual, rho);
    const { hp, kW } = powerFromTorque(c.torqueNm, rpm);
    points.push({
      rpm, torqueNm: c.torqueNm, hp, kW, boostBar: c.boostBar,
      airFlowLbMin: c.airFlowLbMin, knockPull: c.knockPull, peakPressBar: c.peakPressBar, lambda: c.lambda,
    });
    if (hp > peakHp) { peakHp = hp; peakHpRpm = rpm; }
    if (c.torqueNm > peakTq) { peakTq = c.torqueNm; peakTqRpm = rpm; }
    maxKnock = Math.max(maxKnock, c.knockPull);
    if (c.fuelLimit && !fuelLimitRpm) fuelLimitRpm = rpm;
    if (c.boostBar < tgt * 0.8 && !turboLimitRpm && rpm > spec.spoolRpm + 900) turboLimitRpm = rpm;
  }

  const usable = points.filter(p => p.torqueNm > peakTq * 0.8);
  const band: [number, number] = usable.length
    ? [usable[0].rpm, usable[usable.length - 1].rpm]
    : [start, end];
  const grip = spec.drivetrainEff;

  return {
    points, peakHp, peakHpRpm, peakTorque: peakTq, peakTorqueRpm: peakTqRpm,
    powerBand: band,
    risk: Math.min(1, maxKnock * 1.35),
    fuelLimitRpm, turboLimitRpm,
    whpAt: peakHp * grip,
  };
}
