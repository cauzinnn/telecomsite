import { useMemo, useState } from 'react';
import {
  F1_HZ,
  F2_HZ,
  F3_HZ,
  getGrooveDisplacementDb,
  getRiaaDeEmphasisDb,
  getRiaaPreEmphasisDb,
} from '../audio/riaaMath';

const FREQ_GRID = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000];
const DB_GRID = [24, 12, 0, -12, -24];

export function RiaaChart() {
  // Logarithmic slider position 0..1 mapped to 20 Hz .. 20 kHz
  const [sliderNorm, setSliderNorm] = useState(0.566); // ~1000 Hz default
  const [showPre, setShowPre] = useState(true);
  const [showDe, setShowDe] = useState(true);
  const [showNet, setShowNet] = useState(true);
  const [showDisplacement, setShowDisplacement] = useState(false);

  const probeFreqHz = useMemo(() => {
    const minLog = Math.log10(20);
    const maxLog = Math.log10(20000);
    return Math.round(Math.pow(10, minLog + sliderNorm * (maxLog - minLog)));
  }, [sliderNorm]);

  const width = 880;
  const height = 340;
  const padL = 56;
  const padR = 24;
  const padT = 22;
  const padB = 36;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const logMin = Math.log10(20);
  const logMax = Math.log10(20000);

  const freqToX = (hz: number) =>
    padL + ((Math.log10(hz) - logMin) / (logMax - logMin)) * plotW;
  const dbToY = (db: number) =>
    padT + ((24 - Math.max(-24, Math.min(24, db))) / 48) * plotH;

  const paths = useMemo(() => {
    const samples = 160;
    const prePts: string[] = [];
    const dePts: string[] = [];
    const netPts: string[] = [];
    const dispRawPts: string[] = [];

    for (let i = 0; i <= samples; i++) {
      const frac = i / samples;
      const hz = Math.pow(10, logMin + frac * (logMax - logMin));
      const x = freqToX(hz).toFixed(1);

      const preDb = getRiaaPreEmphasisDb(hz);
      const deDb = getRiaaDeEmphasisDb(hz);
      const netDb = preDb + deDb;
      const dispDb = getGrooveDisplacementDb(hz, false);

      prePts.push(`${i === 0 ? 'M' : 'L'}${x},${dbToY(preDb).toFixed(1)}`);
      dePts.push(`${i === 0 ? 'M' : 'L'}${x},${dbToY(deDb).toFixed(1)}`);
      netPts.push(`${i === 0 ? 'M' : 'L'}${x},${dbToY(netDb).toFixed(1)}`);
      dispRawPts.push(`${i === 0 ? 'M' : 'L'}${x},${dbToY(dispDb).toFixed(1)}`);
    }

    return {
      pre: prePts.join(' '),
      de: dePts.join(' '),
      net: netPts.join(' '),
      dispRaw: dispRawPts.join(' '),
    };
  }, []);

  const preAtProbe = getRiaaPreEmphasisDb(probeFreqHz);
  const deAtProbe = getRiaaDeEmphasisDb(probeFreqHz);
  const netAtProbe = preAtProbe + deAtProbe;
  const dispNoEqAtProbe = getGrooveDisplacementDb(probeFreqHz, false);
  const dispWithEqAtProbe = getGrooveDisplacementDb(probeFreqHz, true);
  const probeX = freqToX(probeFreqHz);

  return (
    <div className="bg-[#F7F3EA] border border-[#1F2BE0]/20 rounded p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div className="flex flex-wrap items-center gap-4 text-xs font-medium">
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showPre}
              onChange={(e) => setShowPre(e.target.checked)}
              className="accent-[#1F2BE0]"
            />
            <span className="inline-block w-4 h-0.5 bg-[#1F2BE0]" />
            <span>Pré-ênfase (Gravação)</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showDe}
              onChange={(e) => setShowDe(e.target.checked)}
              className="accent-[#0D7A5F]"
            />
            <span className="inline-block w-4 h-0.5 bg-[#0D7A5F]" />
            <span>De-ênfase (Reprodução)</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showNet}
              onChange={(e) => setShowNet(e.target.checked)}
              className="accent-[#161925]"
            />
            <span className="inline-block w-4 h-0.5 bg-[#161925] border-t border-dashed border-[#161925]" />
            <span>Resposta Combinada (0 dB)</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showDisplacement}
              onChange={(e) => setShowDisplacement(e.target.checked)}
              className="accent-[#B91C1C]"
            />
            <span className="inline-block w-4 h-0.5 bg-[#B91C1C]" />
            <span>Deslocamento bruto (x ∝ 1/f)</span>
          </label>
        </div>

        <div className="font-mono text-xs text-[#4C5266] tabular-nums">
          Polos/Zeros RIAA: {F1_HZ.toFixed(1)} Hz · {F2_HZ.toFixed(1)} Hz · {F3_HZ.toFixed(0)} Hz
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[600px] h-auto block"
          role="img"
          aria-label="Gráfico Bode da Curva de Equalização RIAA"
        >
          {/* Horizontal dB lines */}
          {DB_GRID.map((db) => {
            const y = dbToY(db);
            return (
              <g key={db}>
                <line
                  x1={padL}
                  y1={y}
                  x2={padL + plotW}
                  y2={y}
                  stroke={db === 0 ? 'rgba(22, 25, 37, 0.28)' : 'rgba(31, 43, 224, 0.1)'}
                  strokeDasharray={db === 0 ? '4 4' : undefined}
                />
                <text
                  x={padL - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[#4C5266] text-[11px]"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {db > 0 ? `+${db} dB` : `${db} dB`}
                </text>
              </g>
            );
          })}

          {/* Vertical Frequency lines */}
          {FREQ_GRID.map((f) => {
            const x = freqToX(f);
            const label = f >= 1000 ? `${f / 1000}k` : `${f}`;
            return (
              <g key={f}>
                <line
                  x1={x}
                  y1={padT}
                  x2={x}
                  y2={padT + plotH}
                  stroke="rgba(31, 43, 224, 0.09)"
                />
                <text
                  x={x}
                  y={padT + plotH + 18}
                  textAnchor="middle"
                  className="fill-[#4C5266] text-[11px]"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {label} Hz
                </text>
              </g>
            );
          })}

          {/* Outer Frame */}
          <rect
            x={padL}
            y={padT}
            width={plotW}
            height={plotH}
            fill="none"
            stroke="rgba(31, 43, 224, 0.25)"
          />

          {/* Curves */}
          {showDisplacement && (
            <path
              d={paths.dispRaw}
              fill="none"
              stroke="#B91C1C"
              strokeWidth="2"
              strokeDasharray="6 3"
            />
          )}
          {showNet && (
            <path
              d={paths.net}
              fill="none"
              stroke="#161925"
              strokeWidth="2"
              strokeDasharray="5 4"
            />
          )}
          {showDe && (
            <path d={paths.de} fill="none" stroke="#0D7A5F" strokeWidth="2.5" />
          )}
          {showPre && (
            <path d={paths.pre} fill="none" stroke="#1F2BE0" strokeWidth="2.5" />
          )}

          {/* Probe vertical cursor */}
          <line
            x1={probeX}
            y1={padT}
            x2={probeX}
            y2={padT + plotH}
            stroke="#161925"
            strokeWidth="1"
            strokeOpacity="0.45"
          />
          {showPre && (
            <circle cx={probeX} cy={dbToY(preAtProbe)} r="4.5" fill="#1F2BE0" />
          )}
          {showDe && (
            <circle cx={probeX} cy={dbToY(deAtProbe)} r="4.5" fill="#0D7A5F" />
          )}
          {showNet && (
            <circle cx={probeX} cy={dbToY(netAtProbe)} r="4" fill="#161925" />
          )}
        </svg>
      </div>

      {/* Interactive Frequency Probe & Tabular Readout */}
      <div className="mt-4 pt-4 border-t border-[#1F2BE0]/15 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
        <div className="lg:col-span-5">
          <label
            htmlFor="riaa-freq-slider"
            className="flex items-center justify-between text-xs font-medium text-[#161925] mb-1.5"
          >
            <span>Sonda de Frequência (20 Hz – 20 kHz)</span>
            <span className="font-mono text-[#1F2BE0] tabular-nums">
              {probeFreqHz >= 1000
                ? `${(probeFreqHz / 1000).toFixed(2)} kHz`
                : `${probeFreqHz} Hz`}
            </span>
          </label>
          <input
            id="riaa-freq-slider"
            type="range"
            min={0}
            max={1}
            step={0.002}
            value={sliderNorm}
            onChange={(e) => setSliderNorm(Number(e.target.value))}
            className="w-full accent-[#1F2BE0] cursor-pointer"
          />
        </div>

        <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="bg-[#F0EBDE] border border-[#1F2BE0]/15 rounded px-3 py-2">
            <div className="text-[#4C5266]">Pré-ênfase</div>
            <div className="font-mono text-sm font-medium text-[#1F2BE0] tabular-nums mt-0.5">
              {preAtProbe >= 0 ? '+' : ''}
              {preAtProbe.toFixed(1)} dB
            </div>
          </div>
          <div className="bg-[#F0EBDE] border border-[#1F2BE0]/15 rounded px-3 py-2">
            <div className="text-[#4C5266]">De-ênfase</div>
            <div className="font-mono text-sm font-medium text-[#0D7A5F] tabular-nums mt-0.5">
              {deAtProbe >= 0 ? '+' : ''}
              {deAtProbe.toFixed(1)} dB
            </div>
          </div>
          <div className="bg-[#F0EBDE] border border-[#1F2BE0]/15 rounded px-3 py-2">
            <div className="text-[#4C5266]">Soma Líquida</div>
            <div className="font-mono text-sm font-medium text-[#161925] tabular-nums mt-0.5">
              {netAtProbe >= 0 ? '+' : ''}
              {netAtProbe.toFixed(2)} dB
            </div>
          </div>
          <div className="bg-[#F0EBDE] border border-[#1F2BE0]/15 rounded px-3 py-2">
            <div className="text-[#4C5266]">Excursão (c/ vs s/ RIAA)</div>
            <div className="font-mono text-sm font-medium text-[#B91C1C] tabular-nums mt-0.5">
              {dispWithEqAtProbe >= 0 ? '+' : ''}
              {dispWithEqAtProbe.toFixed(1)} / {dispNoEqAtProbe >= 0 ? '+' : ''}
              {dispNoEqAtProbe.toFixed(1)} dB
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
