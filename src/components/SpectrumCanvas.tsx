import { useEffect, useRef } from 'react';
import type { AudioFormatSpec } from '../data/formats';
import { getRiaaDeEmphasisDb, getRiaaPreEmphasisDb } from '../audio/riaaMath';

interface SpectrumCanvasProps {
  analyser: AnalyserNode | null;
  sampleRate: number;
  isPlaying: boolean;
  format: AudioFormatSpec;
  grooveRadius: number;
  viewMode: 'spectrum' | 'waveform';
}

const FREQ_TICKS = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 16000, 20000];

function formatTickLabel(hz: number): string {
  if (hz >= 1000) return `${hz / 1000}k`;
  return `${hz}`;
}

function theoreticalFormatGainDb(
  freqHz: number,
  format: AudioFormatSpec,
  grooveRadius: number,
): number {
  const { dsp } = format;

  if (dsp.riaaMode === 'pre-only') {
    return getRiaaPreEmphasisDb(freqHz) - 6;
  }

  if (dsp.riaaMode === 'no-eq-raw') {
    const lowShelf = freqHz < 240 ? 10 * (1 - freqHz / 240) : 0;
    const highDrop = freqHz > 1600 ? -18 * Math.log10(freqHz / 1600) : 0;
    return Math.max(-28, Math.min(12, lowShelf + highDrop));
  }

  if (dsp.riaaMode === 'full-riaa') {
    const netRiaa = getRiaaPreEmphasisDb(freqHz) + getRiaaDeEmphasisDb(freqHz);
    const grooveCutoff = 10500 + grooveRadius * 7000;
    const rolloff =
      freqHz > grooveCutoff ? -24 * Math.log10(freqHz / grooveCutoff) : 0;
    const subsonic = freqHz < 26 ? -18 * Math.log10(26 / Math.max(freqHz, 10)) : 0;
    return Math.max(-36, netRiaa + rolloff + subsonic);
  }

  // Digital lowpass rolloff (24 dB/oct above cutoff)
  const cutoff = dsp.lowpassHz;
  if (freqHz > cutoff) {
    return Math.max(-48, -40 * Math.log10(freqHz / cutoff));
  }
  return 0;
}

export function SpectrumCanvas({
  analyser,
  sampleRate,
  isPlaying,
  format,
  grooveRadius,
  viewMode,
}: SpectrumCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const peakHoldRef = useRef<Float32Array | null>(null);

  useEffect(() => {
    peakHoldRef.current = null;
  }, [format.id, grooveRadius, viewMode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(300, Math.floor(rect.width));
      const height = Math.max(220, Math.floor(rect.height));

      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);

      const padL = 44;
      const padR = 18;
      const padT = 18;
      const padB = 30;
      const plotW = width - padL - padR;
      const plotH = height - padT - padB;

      // Cream surface background
      ctx.fillStyle = '#F7F3EA';
      ctx.fillRect(0, 0, width, height);

      const minFreq = 20;
      const maxFreq = 22000;
      const logMin = Math.log10(minFreq);
      const logMax = Math.log10(maxFreq);
      const freqToX = (hz: number) =>
        padL + ((Math.log10(Math.max(minFreq, Math.min(maxFreq, hz))) - logMin) / (logMax - logMin)) * plotW;

      if (viewMode === 'spectrum') {
        // Horizontal dB grid lines (-90 to 0 dB)
        const dbLines = [0, -15, -30, -45, -60, -75, -90];
        ctx.font = '11px "DM Mono", monospace';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';

        for (const db of dbLines) {
          const y = padT + ((0 - db) / 96) * plotH;
          ctx.strokeStyle = db === 0 ? 'rgba(31, 43, 224, 0.22)' : 'rgba(31, 43, 224, 0.08)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(padL, y);
          ctx.lineTo(padL + plotW, y);
          ctx.stroke();

          ctx.fillStyle = '#4C5266';
          ctx.fillText(`${db}`, padL - 8, y);
        }

        // Vertical log frequency ticks
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        for (const f of FREQ_TICKS) {
          const x = freqToX(f);
          ctx.strokeStyle = 'rgba(31, 43, 224, 0.09)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x, padT);
          ctx.lineTo(x, padT + plotH);
          ctx.stroke();

          ctx.fillStyle = '#4C5266';
          ctx.fillText(formatTickLabel(f), x, padT + plotH + 8);
        }

        // Cutoff vertical marker for lossy / vinyl formats
        const effectiveCutoff =
          format.dsp.riaaMode === 'full-riaa'
            ? 10500 + grooveRadius * 7000
            : format.dsp.lowpassHz;

        if (effectiveCutoff < 20400) {
          const cutX = freqToX(effectiveCutoff);
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = format.dsp.riaaMode === 'no-eq-raw' ? '#B91C1C' : '#B45309';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(cutX, padT);
          ctx.lineTo(cutX, padT + plotH);
          ctx.stroke();
          ctx.restore();

          ctx.fillStyle = format.dsp.riaaMode === 'no-eq-raw' ? '#B91C1C' : '#B45309';
          ctx.textAlign = cutX > padL + plotW - 95 ? 'right' : 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(
            `corte ${(effectiveCutoff / 1000).toFixed(1)} kHz`,
            cutX > padL + plotW - 95 ? cutX - 6 : cutX + 6,
            padT + 4,
          );
        }

        // Theoretical frequency envelope curve (dashed reference)
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = 'rgba(31, 43, 224, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        const steps = 140;
        for (let i = 0; i <= steps; i++) {
          const frac = i / steps;
          const hz = Math.pow(10, logMin + frac * (logMax - logMin));
          const gainDb = theoreticalFormatGainDb(hz, format, grooveRadius);
          // Place theoretical curve around -18 dB baseline so it sits clearly inside chart
          const mappedDb = Math.max(-94, Math.min(-2, -18 + gainDb));
          const x = padL + frac * plotW;
          const y = padT + ((0 - mappedDb) / 96) * plotH;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();

        // Live FFT if playing & analyser ready
        if (isPlaying && analyser) {
          const binCount = analyser.frequencyBinCount;
          const freqData = new Float32Array(binCount);
          analyser.getFloatFrequencyData(freqData);

          if (!peakHoldRef.current || peakHoldRef.current.length !== 160) {
            peakHoldRef.current = new Float32Array(160).fill(-96);
          }
          const peaks = peakHoldRef.current;
          const nyquist = sampleRate / 2;

          ctx.beginPath();
          const pts = 160;
          const yValues: number[] = [];
          for (let i = 0; i < pts; i++) {
            const frac = i / (pts - 1);
            const hz = Math.pow(10, logMin + frac * (logMax - logMin));
            const bin = Math.min(binCount - 1, Math.max(1, Math.round((hz / nyquist) * binCount)));
            const db = Math.max(-96, Math.min(0, freqData[bin] ?? -96));
            peaks[i] = Math.max(db, peaks[i] - 0.35);

            const x = padL + frac * plotW;
            const y = padT + ((0 - db) / 96) * plotH;
            yValues.push(y);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }

          ctx.strokeStyle = '#1F2BE0';
          ctx.lineWidth = 2;
          ctx.stroke();

          // Subtle fill under live curve
          ctx.lineTo(padL + plotW, padT + plotH);
          ctx.lineTo(padL, padT + plotH);
          ctx.closePath();
          ctx.fillStyle = 'rgba(31, 43, 224, 0.1)';
          ctx.fill();

          // Peak hold hairline
          ctx.beginPath();
          for (let i = 0; i < pts; i++) {
            const x = padL + (i / (pts - 1)) * plotW;
            const y = padT + ((0 - peaks[i]) / 96) * plotH;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = 'rgba(22, 25, 37, 0.35)';
          ctx.lineWidth = 1;
          ctx.stroke();
        } else {
          // Static informative label when paused
          ctx.fillStyle = '#4C5266';
          ctx.font = '12px "Hanken Grotesk", sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'bottom';
          ctx.fillText(
            'Linha tracejada: envelope teórico do canal · Clique em Reproduzir para ver o espectro em tempo real',
            padL + 8,
            padT + plotH - 8,
          );
        }
      } else {
        // Time-domain waveform oscilloscope
        const midY = padT + plotH / 2;
        ctx.strokeStyle = 'rgba(31, 43, 224, 0.14)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padL, midY);
        ctx.lineTo(padL + plotW, midY);
        ctx.stroke();

        // Amplitude guide lines (+1 / -1)
        for (const amp of [0.5, -0.5, 0.9, -0.9]) {
          const y = midY - amp * (plotH * 0.44);
          ctx.strokeStyle = 'rgba(31, 43, 224, 0.07)';
          ctx.beginPath();
          ctx.moveTo(padL, y);
          ctx.lineTo(padL + plotW, y);
          ctx.stroke();
        }

        ctx.font = '11px "DM Mono", monospace';
        ctx.fillStyle = '#4C5266';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText('+1.0', padL - 8, midY - plotH * 0.44);
        ctx.fillText('0.0', padL - 8, midY);
        ctx.fillText('-1.0', padL - 8, midY + plotH * 0.44);

        if (isPlaying && analyser) {
          const td = new Float32Array(analyser.fftSize);
          analyser.getFloatTimeDomainData(td);

          // Trigger on rising zero-crossing for stable oscilloscope look
          let startIdx = 0;
          for (let i = 1; i < td.length / 2; i++) {
            if (td[i - 1] < 0 && td[i] >= 0) {
              startIdx = i;
              break;
            }
          }

          const windowSamples = Math.min(1024, td.length - startIdx);
          ctx.beginPath();
          for (let i = 0; i < windowSamples; i++) {
            const x = padL + (i / (windowSamples - 1)) * plotW;
            const val = Math.max(-1, Math.min(1, td[startIdx + i]));
            const y = midY - val * (plotH * 0.44);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = format.dsp.riaaMode === 'no-eq-raw' ? '#B91C1C' : '#1F2BE0';
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          ctx.fillStyle = '#4C5266';
          ctx.font = '12px "Hanken Grotesk", sans-serif';
          ctx.textAlign = 'left';
          ctx.textBaseline = 'bottom';
          ctx.fillText(
            'Osciloscópio no domínio do tempo · Inicie o áudio para observar amplitude e saturação',
            padL + 8,
            padT + plotH - 8,
          );
        }
      }

      // Outer border of plot area
      ctx.strokeStyle = 'rgba(31, 43, 224, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(padL, padT, plotW, plotH);

      ctx.restore();
      if (isPlaying) {
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [analyser, sampleRate, isPlaying, format, grooveRadius, viewMode]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-64 md:h-72 block rounded border border-[#1F2BE0]/20 bg-[#F7F3EA]"
      aria-label="Analisador de espectro e forma de onda em tempo real"
    />
  );
}
