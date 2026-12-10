import { AUDIO_FORMATS, type FormatId } from '../data/formats';

interface ComparisonTableProps {
  selectedId: FormatId;
  onSelect: (id: FormatId) => void;
}

export function ComparisonTable({ selectedId, onSelect }: ComparisonTableProps) {
  return (
    <div className="bg-[#F7F3EA] border border-[#1F2BE0]/20 rounded overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse min-w-[780px]">
          <thead>
            <tr className="border-b border-[#1F2BE0]/20 bg-[#EBE4D3]/70 text-xs font-medium text-[#4C5266]">
              <th className="py-3 px-4">Formato / Canal</th>
              <th className="py-3 px-4">Taxa de Bits</th>
              <th className="py-3 px-4">Amostragem</th>
              <th className="py-3 px-4">Banda Útil</th>
              <th className="py-3 px-4">Faixa Dinâmica / SNR</th>
              <th className="py-3 px-4">Compressão / Condicionamento</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1F2BE0]/12 text-sm">
            {AUDIO_FORMATS.map((fmt) => {
              const isSelected = fmt.id === selectedId;
              return (
                <tr
                  key={fmt.id}
                  onClick={() => onSelect(fmt.id)}
                  className={`cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#1F2BE0]/8 text-[#161925]'
                      : 'hover:bg-[#EBE4D3]/50 text-[#161925]'
                  }`}
                >
                  <td className="py-3 px-4 font-medium whitespace-nowrap">
                    <span
                      className={
                        isSelected ? 'text-[#1F2BE0] font-semibold' : 'text-[#161925]'
                      }
                    >
                      {fmt.name}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs tabular-nums whitespace-nowrap">
                    {fmt.bitrateLabel}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs tabular-nums whitespace-nowrap">
                    {fmt.sampleRateLabel}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs tabular-nums whitespace-nowrap">
                    {fmt.bandLabel}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs tabular-nums whitespace-nowrap">
                    {fmt.snrLabel}
                  </td>
                  <td className="py-3 px-4 text-xs text-[#4C5266]">{fmt.compressionLabel}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
