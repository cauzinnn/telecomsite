export type FormatId =
  | 'mp3-64'
  | 'mp3-128'
  | 'mp3-320'
  | 'cd'
  | 'dvd'
  | 'flac'
  | 'vinyl-riaa'
  | 'vinyl-no-eq'
  | 'vinyl-pre-only';

export type FormatCategory = 'lossy' | 'pcm' | 'lossless' | 'vinyl';

export interface AudioFormatSpec {
  id: FormatId;
  name: string;
  shortLabel: string;
  category: FormatCategory;
  categoryLabel: string;
  bitrateLabel: string;
  sampleRateLabel: string;
  bitDepthLabel: string;
  nyquistOrBandHz: number;
  bandLabel: string;
  dynamicRangeDb: number;
  compressionLabel: string;
  snrLabel: string;
  summary: string;
  telecomNote: string;
  /** Audio DSP simulation parameters */
  dsp: {
    lowpassHz: number;
    effectiveSampleRate: number;
    bitDepth: number;
    quantizationNoiseLevel: number;
    perceptualSmear: number;
    riaaMode: 'none' | 'full-riaa' | 'no-eq-raw' | 'pre-only';
    surfaceNoiseDb: number;
    harmonicDrive: number;
  };
}

export const AUDIO_FORMATS: AudioFormatSpec[] = [
  {
    id: 'mp3-64',
    name: 'MP3 64 kbps',
    shortLabel: '64 kbps',
    category: 'lossy',
    categoryLabel: 'Compressão com Perdas',
    bitrateLabel: '64 kbps',
    sampleRateLabel: '22,05 – 44,1 kHz',
    bitDepthLabel: 'MDCT (perceptual)',
    nyquistOrBandHz: 11000,
    bandLabel: '20 Hz – 11 kHz',
    dynamicRangeDb: 62,
    compressionLabel: '22:1 (perdas severas)',
    snrLabel: '~60 dB',
    summary:
      'Corte agressivo de altas frequências acima de 11 kHz e descarte intenso de sub-bandas psicoacústicas.',
    telecomNote:
      'Exemplo extremo de codificação de fonte com baixa taxa: surgem pré-eco em transientes e timbre metálico ("swirling").',
    dsp: {
      lowpassHz: 11000,
      effectiveSampleRate: 24000,
      bitDepth: 8,
      quantizationNoiseLevel: 0.004,
      perceptualSmear: 0.65,
      riaaMode: 'none',
      surfaceNoiseDb: -120,
      harmonicDrive: 0.04,
    },
  },
  {
    id: 'mp3-128',
    name: 'MP3 128 kbps',
    shortLabel: '128 kbps',
    category: 'lossy',
    categoryLabel: 'Compressão com Perdas',
    bitrateLabel: '128 kbps',
    sampleRateLabel: '44,1 kHz',
    bitDepthLabel: 'MDCT (perceptual)',
    nyquistOrBandHz: 16000,
    bandLabel: '20 Hz – 16 kHz',
    dynamicRangeDb: 78,
    compressionLabel: '11:1 (perdas médias)',
    snrLabel: '~75 dB',
    summary:
      'Limita a largura de banda em ~16 kHz via mascaramento psicoacústico.',
    telecomNote:
      'Reduz 11× o fluxo de dados; perdas sutis em pratos e reverberação.',
    dsp: {
      lowpassHz: 16000,
      effectiveSampleRate: 34000,
      bitDepth: 10,
      quantizationNoiseLevel: 0.0008,
      perceptualSmear: 0.25,
      riaaMode: 'none',
      surfaceNoiseDb: -120,
      harmonicDrive: 0.015,
    },
  },
  {
    id: 'mp3-320',
    name: 'MP3 320 kbps',
    shortLabel: '320 kbps',
    category: 'lossy',
    categoryLabel: 'Compressão com Perdas',
    bitrateLabel: '320 kbps',
    sampleRateLabel: '44,1 kHz',
    bitDepthLabel: 'MDCT (perceptual)',
    nyquistOrBandHz: 19500,
    bandLabel: '20 Hz – 19,5 kHz',
    dynamicRangeDb: 92,
    compressionLabel: '4,4:1 (quase transparente)',
    snrLabel: '~90 dB',
    summary:
      'Taxa máxima do padrão MP3: preserva quase toda a faixa audível até ~19,5 kHz.',
    telecomNote:
      'Compressão com perdas irreversíveis, porém perceptualmente próxima ao CD.',
    dsp: {
      lowpassHz: 19500,
      effectiveSampleRate: 44100,
      bitDepth: 16,
      quantizationNoiseLevel: 0.0001,
      perceptualSmear: 0.04,
      riaaMode: 'none',
      surfaceNoiseDb: -120,
      harmonicDrive: 0.0,
    },
  },
  {
    id: 'cd',
    name: 'CD Audio (Red Book)',
    shortLabel: 'CD 16/44.1',
    category: 'pcm',
    categoryLabel: 'PCM Linear',
    bitrateLabel: '1.411 kbps',
    sampleRateLabel: '44,1 kHz',
    bitDepthLabel: '16 bit',
    nyquistOrBandHz: 22050,
    bandLabel: '20 Hz – 20 kHz',
    dynamicRangeDb: 96,
    compressionLabel: '1:1 (sem compressão)',
    snrLabel: '96 dB (98 dB c/ dither)',
    summary:
      'Nyquist em 22,05 kHz garante reconstrução exata de toda a faixa audível humana (20 Hz–20 kHz).',
    telecomNote:
      'Sem "escadinhas": o filtro reconstrutor no DAC recupera a onda analógica contínua.',
    dsp: {
      lowpassHz: 20500,
      effectiveSampleRate: 44100,
      bitDepth: 16,
      quantizationNoiseLevel: 0,
      perceptualSmear: 0,
      riaaMode: 'none',
      surfaceNoiseDb: -120,
      harmonicDrive: 0,
    },
  },
  {
    id: 'dvd',
    name: 'DVD-Audio (PCM)',
    shortLabel: 'DVD 24/96',
    category: 'pcm',
    categoryLabel: 'PCM Alta Resolução',
    bitrateLabel: '4.608 kbps',
    sampleRateLabel: '96 kHz',
    bitDepthLabel: '24 bit',
    nyquistOrBandHz: 48000,
    bandLabel: '20 Hz – 44 kHz',
    dynamicRangeDb: 144,
    compressionLabel: '1:1 (sem compressão)',
    snrLabel: '144 dB (teórico)',
    summary:
      '24 bits e 96 kHz ampliam a margem do filtro anti-aliasing e reduzem o ruído de quantização (-144 dB).',
    telecomNote:
      'Na faixa audível (20 Hz–20 kHz) soa transparente como o CD; a vantagem está em captação/edição.',
    dsp: {
      lowpassHz: 22000,
      effectiveSampleRate: 48000,
      bitDepth: 24,
      quantizationNoiseLevel: 0,
      perceptualSmear: 0,
      riaaMode: 'none',
      surfaceNoiseDb: -120,
      harmonicDrive: 0,
    },
  },
  {
    id: 'flac',
    name: 'FLAC (Lossless)',
    shortLabel: 'FLAC 24/96',
    category: 'lossless',
    categoryLabel: 'Compressão Sem Perdas',
    bitrateLabel: '~2.534 kbps (VBR)',
    sampleRateLabel: '96 kHz (ou 44,1)',
    bitDepthLabel: '24 bit',
    nyquistOrBandHz: 48000,
    bandLabel: '20 Hz – 44 kHz',
    dynamicRangeDb: 144,
    compressionLabel: '~1,8:1 (bit-a-bit exato)',
    snrLabel: '144 dB (idêntico ao PCM)',
    summary:
      'Predição linear + codificação Rice reduz o arquivo em ~45% sem descartar nenhum bit.',
    telecomNote:
      'Decodificação bit-a-bit idêntica ao PCM original (mesmo sinal e mesma qualidade do DVD/CD fonte).',
    dsp: {
      lowpassHz: 22000,
      effectiveSampleRate: 48000,
      bitDepth: 24,
      quantizationNoiseLevel: 0,
      perceptualSmear: 0,
      riaaMode: 'none',
      surfaceNoiseDb: -120,
      harmonicDrive: 0,
    },
  },
  {
    id: 'vinyl-riaa',
    name: 'Vinil com RIAA (Pré + Pós)',
    shortLabel: 'Vinil c/ RIAA',
    category: 'vinyl',
    categoryLabel: 'Canal Analógico Condicionado',
    bitrateLabel: 'Analógico contínuo',
    sampleRateLabel: 'Contínuo (mecânico)',
    bitDepthLabel: 'Limitado por SNR',
    nyquistOrBandHz: 16500,
    bandLabel: '30 Hz – 16,5 kHz',
    dynamicRangeDb: 60,
    compressionLabel: 'Equalização RIAA (1954)',
    snrLabel: '55 – 65 dB',
    summary:
      'Pré-ênfase na gravação atenua graves (-19 dB @ 20 Hz) e reforça agudos (+19 dB @ 20 kHz); a de-ênfase restaura o equilíbrio plano.',
    telecomNote:
      'Evita invasão de sulco nos graves (x ∝ 1/f) e mantém os agudos acima do ruído térmico e da rugosidade do PVC.',
    dsp: {
      lowpassHz: 16500,
      effectiveSampleRate: 48000,
      bitDepth: 24,
      quantizationNoiseLevel: 0,
      perceptualSmear: 0,
      riaaMode: 'full-riaa',
      surfaceNoiseDb: -56,
      harmonicDrive: 0.08,
    },
  },
  {
    id: 'vinyl-no-eq',
    name: 'Vinil sem RIAA (Sem Pré e Pós)',
    shortLabel: 'Vinil s/ RIAA',
    category: 'vinyl',
    categoryLabel: 'Canal Físico Não Condicionado',
    bitrateLabel: 'Analógico bruto',
    sampleRateLabel: 'Contínuo (mecânico)',
    bitDepthLabel: 'Saturado / Ruído',
    nyquistOrBandHz: 7500,
    bandLabel: '40 Hz – 7,5 kHz (degradado)',
    dynamicRangeDb: 34,
    compressionLabel: 'Sem equalização',
    snrLabel: '~32 – 38 dB',
    summary:
      'Sem pré-ênfase nem de-ênfase: graves têm excursão excessiva (clipping mecânico/invasão de sulco) e agudos afundam no chiado.',
    telecomNote:
      'Ilustra o dilema físico do Slide 6: para velocidade constante, o deslocamento cresce com 1/f nos graves enquanto os agudos perdem SNR.',
    dsp: {
      lowpassHz: 7500,
      effectiveSampleRate: 48000,
      bitDepth: 24,
      quantizationNoiseLevel: 0,
      perceptualSmear: 0,
      riaaMode: 'no-eq-raw',
      surfaceNoiseDb: -34,
      harmonicDrive: 0.42,
    },
  },
  {
    id: 'vinyl-pre-only',
    name: 'Vinil só com Pré-ênfase (Sem Pós)',
    shortLabel: 'Só Pré-RIAA',
    category: 'vinyl',
    categoryLabel: 'Leitura sem De-ênfase',
    bitrateLabel: 'Analógico sem phono EQ',
    sampleRateLabel: 'Contínuo (mecânico)',
    bitDepthLabel: 'Desbalanceado (±19 dB)',
    nyquistOrBandHz: 17500,
    bandLabel: '20 Hz – 17,5 kHz (+19 dB agudos)',
    dynamicRangeDb: 45,
    compressionLabel: 'Apenas pré-ênfase ativa',
    snrLabel: 'Graves atenuados',
    summary:
      'Disco gravado com padrão RIAA, porém ligado em entrada auxiliar comum sem estágio phono de de-ênfase.',
    telecomNote:
      'O resultado é fino, metálico e estridente: -19 dB em 20 Hz e +19 dB em 20 kHz (diferença de 38 dB entre extremos!).',
    dsp: {
      lowpassHz: 17500,
      effectiveSampleRate: 48000,
      bitDepth: 24,
      quantizationNoiseLevel: 0,
      perceptualSmear: 0,
      riaaMode: 'pre-only',
      surfaceNoiseDb: -48,
      harmonicDrive: 0.06,
    },
  },
];

export const FORMAT_BY_ID: Record<FormatId, AudioFormatSpec> = AUDIO_FORMATS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<FormatId, AudioFormatSpec>,
);
