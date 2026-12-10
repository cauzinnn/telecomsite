import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Play, Square, Upload, Volume2 } from 'lucide-react';
import { AudioLabEngine, type SignalSourceId } from './audio/AudioLabEngine';
import { ComparisonTable } from './components/ComparisonTable';
import { RiaaChart } from './components/RiaaChart';
import { SpectrumCanvas } from './components/SpectrumCanvas';
import { FORMAT_BY_ID, type FormatId } from './data/formats';

const SOURCE_OPTIONS: { id: SignalSourceId; label: string }[] = [
  { id: 'music', label: 'Música' },
  { id: 'sweep', label: 'Varredura 20–20k' },
  { id: 'pink', label: 'Ruído Rosa' },
];

const FORMAT_GROUPS: { title: string; ids: FormatId[] }[] = [
  {
    title: 'MP3 (Com Perdas)',
    ids: ['mp3-64', 'mp3-128', 'mp3-320'],
  },
  {
    title: 'PCM & Lossless',
    ids: ['cd', 'dvd', 'flac'],
  },
  {
    title: 'Vinil (RIAA)',
    ids: ['vinyl-riaa', 'vinyl-no-eq', 'vinyl-pre-only'],
  },
];

export function App() {
  const engineRef = useRef<AudioLabEngine | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedId, setSelectedId] = useState<FormatId>('cd');
  const [sourceId, setSourceId] = useState<SignalSourceId>('music');
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(0.8);
  const [grooveRadius, setGrooveRadius] = useState(0.85);
  const [viewMode, setViewMode] = useState<'spectrum' | 'waveform'>('spectrum');
  const [customFileName, setCustomFileName] = useState('');
  const [uploadError, setUploadError] = useState('');

  if (!engineRef.current) {
    engineRef.current = new AudioLabEngine();
  }

  useEffect(() => {
    const engine = engineRef.current;
    return () => {
      engine?.dispose();
    };
  }, []);

  const currentFormat = FORMAT_BY_ID[selectedId];

  const handleSelectFormat = (id: FormatId) => {
    setSelectedId(id);
    engineRef.current?.setFormat(id);
  };

  const handleSelectSource = (id: SignalSourceId) => {
    setSourceId(id);
    engineRef.current?.setSource(id);
  };

  const handleTogglePlay = async () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (isPlaying) {
      engine.stop();
      setIsPlaying(false);
    } else {
      engine.setFormat(selectedId);
      engine.setSource(sourceId);
      engine.setVolume(volume);
      engine.setGrooveRadius(grooveRadius);
      await engine.play();
      setIsPlaying(true);
    }
  };

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    engineRef.current?.setVolume(val);
  };

  const handleGrooveChange = (val: number) => {
    setGrooveRadius(val);
    engineRef.current?.setGrooveRadius(val);
  };

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !engineRef.current) return;
    setUploadError('');
    try {
      const name = await engineRef.current.loadCustomFile(file);
      setCustomFileName(name);
      setSourceId('file');
      engineRef.current.setSource('file');
      if (!isPlaying) {
        await engineRef.current.play();
        setIsPlaying(true);
      }
    } catch {
      setUploadError('Não foi possível decodificar este arquivo de áudio.');
    }
    e.target.value = '';
  };

  const analyser = engineRef.current?.getAnalyser() ?? null;
  const sampleRate = engineRef.current?.getSampleRate() ?? 48000;
  const effectiveVinylCutoffKHz = (10.5 + grooveRadius * 7.0).toFixed(1);

  return (
    <main className="max-w-[1120px] w-full mx-auto px-5 md:px-8 py-8 md:py-10 space-y-10">
      {/* Simple Title */}
      <section className="space-y-1.5">
        <h1 className="font-serif text-3xl md:text-4xl text-[#161925] leading-tight text-balance">
          Amostragem Digital &amp; Equalização RIAA
        </h1>
        <p className="text-sm text-[#4C5266]">
          Compare em tempo real MP3 (64/128/320 kbps), CD, DVD, FLAC e Vinil com e sem pré/pós-equalização.
        </p>
      </section>

      {/* Audio & Spectrum Comparator */}
      <section id="comparador" className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 bg-[#F7F3EA] border border-[#1F2BE0]/20 rounded p-4 md:p-5 space-y-4">
          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTogglePlay}
                className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isPlaying
                    ? 'bg-[#161925] text-[#F0EBDE] hover:bg-[#2a2f42]'
                    : 'bg-[#1F2BE0] text-[#F0EBDE] hover:bg-[#1620B3]'
                }`}
              >
                {isPlaying ? (
                  <>
                    <Square className="w-3.5 h-3.5" />
                    <span>Parar</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Reproduzir</span>
                  </>
                )}
              </button>

              <div className="inline-flex items-center bg-[#EBE4D3] p-1 rounded border border-[#1F2BE0]/15">
                {SOURCE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSelectSource(opt.id)}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      sourceId === opt.id
                        ? 'bg-[#F7F3EA] text-[#1F2BE0]'
                        : 'text-[#4C5266] hover:text-[#161925]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
                {customFileName && (
                  <button
                    type="button"
                    onClick={() => handleSelectSource('file')}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap max-w-[120px] truncate ${
                      sourceId === 'file'
                        ? 'bg-[#F7F3EA] text-[#1F2BE0]'
                        : 'text-[#4C5266] hover:text-[#161925]'
                    }`}
                    title={customFileName}
                  >
                    {customFileName}
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded border border-[#1F2BE0]/25 text-[#161925] hover:border-[#1F2BE0] hover:text-[#1F2BE0] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Arquivo</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*"
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>

            <div className="flex items-center gap-3">
              <div className="inline-flex items-center bg-[#EBE4D3] p-1 rounded border border-[#1F2BE0]/15">
                <button
                  type="button"
                  onClick={() => setViewMode('spectrum')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    viewMode === 'spectrum'
                      ? 'bg-[#F7F3EA] text-[#1F2BE0]'
                      : 'text-[#4C5266] hover:text-[#161925]'
                  }`}
                >
                  Espectro
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('waveform')}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    viewMode === 'waveform'
                      ? 'bg-[#F7F3EA] text-[#1F2BE0]'
                      : 'text-[#4C5266] hover:text-[#161925]'
                  }`}
                >
                  Onda
                </button>
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs text-[#4C5266]">
                <Volume2 className="w-4 h-4 text-[#161925]" />
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={volume}
                  onChange={(e) => handleVolumeChange(Number(e.target.value))}
                  aria-label="Volume"
                  className="w-16 accent-[#1F2BE0] cursor-pointer"
                />
              </label>
            </div>
          </div>

          {uploadError && (
            <p className="text-xs text-[#B91C1C] font-medium">{uploadError}</p>
          )}

          {/* Spectrum / Waveform Canvas */}
          <SpectrumCanvas
            analyser={analyser}
            sampleRate={sampleRate}
            isPlaying={isPlaying}
            format={currentFormat}
            grooveRadius={grooveRadius}
            viewMode={viewMode}
          />

          {/* Vinyl Groove Position (v = w * r) */}
          {selectedId === 'vinyl-riaa' && (
            <div className="bg-[#F0EBDE] border border-[#1F2BE0]/18 rounded p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-[#4C5266]">
                <span className="font-medium text-[#161925]">Posição da agulha (v = ω · r): </span>
                no miolo do disco a velocidade linear cai e reduz a banda de agudos.
              </div>
              <div className="sm:w-56 shrink-0">
                <div className="flex justify-between font-mono text-xs text-[#1F2BE0] tabular-nums mb-1">
                  <span>{grooveRadius < 0.3 ? 'Miolo' : grooveRadius > 0.7 ? 'Borda' : 'Meio'}</span>
                  <span>~{effectiveVinylCutoffKHz} kHz</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={grooveRadius}
                  onChange={(e) => handleGrooveChange(Number(e.target.value))}
                  aria-label="Posição radial da agulha no disco"
                  className="w-full accent-[#1F2BE0] cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* Selected Format Readout */}
          <div className="pt-3 border-t border-[#1F2BE0]/15 space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-serif text-xl text-[#161925]">{currentFormat.name}</h2>
              <span className="font-mono text-xs text-[#1F2BE0] tabular-nums">
                {currentFormat.bitrateLabel} · {currentFormat.bandLabel} · SNR {currentFormat.snrLabel}
              </span>
            </div>
            <p className="text-sm text-[#4C5266] leading-relaxed">
              {currentFormat.summary} {currentFormat.telecomNote}
            </p>
          </div>
        </div>

        {/* Format Selector */}
        <aside className="lg:col-span-4 space-y-3">
          {FORMAT_GROUPS.map((group) => (
            <div
              key={group.title}
              className="bg-[#F7F3EA] border border-[#1F2BE0]/20 rounded p-3.5 space-y-2"
            >
              <h3 className="text-xs font-medium text-[#4C5266]">{group.title}</h3>
              <div className="space-y-1.5">
                {group.ids.map((id) => {
                  const item = FORMAT_BY_ID[id];
                  const active = selectedId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleSelectFormat(id)}
                      className={`w-full text-left px-3 py-2 rounded border transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                        active
                          ? 'bg-[#1F2BE0] text-[#F0EBDE] border-[#1F2BE0]'
                          : 'bg-[#F0EBDE]/70 text-[#161925] border-[#1F2BE0]/15 hover:border-[#1F2BE0]/50'
                      }`}
                    >
                      <span className="text-sm font-medium truncate">{item.name}</span>
                      <span
                        className={`font-mono text-xs tabular-nums shrink-0 ${
                          active ? 'text-[#F0EBDE]/90' : 'text-[#4C5266]'
                        }`}
                      >
                        {item.shortLabel === item.name
                          ? item.bandLabel
                          : item.bitrateLabel.split(' ')[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>
      </section>

      {/* RIAA Curve */}
      <section className="space-y-3">
        <h2 className="font-serif text-2xl text-[#161925]">
          Curva RIAA (Pré-ênfase e De-ênfase)
        </h2>
        <RiaaChart />
      </section>

      {/* Comparison Table */}
      <section className="space-y-3">
        <h2 className="font-serif text-2xl text-[#161925]">
          Parâmetros Comparativos
        </h2>
        <ComparisonTable selectedId={selectedId} onSelect={handleSelectFormat} />
      </section>
    </main>
  );
}
