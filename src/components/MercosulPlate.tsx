interface MercosulPlateProps {
  placa: string;
  size?: 'sm' | 'md' | 'lg';
}

export function MercosulPlate({ placa, size = 'md' }: MercosulPlateProps) {
  const sizeClasses = {
    sm: 'text-xs px-2 py-0.5 rounded border-[1.5px] border-t-[5px]',
    md: 'text-sm px-2.5 py-1 rounded-md border-2 border-t-[6px]',
    lg: 'text-base px-3.5 py-1.5 rounded-md border-2 border-t-[8px]',
  }[size];

  return (
    <span
      className={`inline-flex flex-col items-center justify-center font-mono font-extrabold tracking-wider uppercase bg-white text-slate-950 border-slate-900 border-t-[#0B3D91] select-all whitespace-nowrap shrink-0 ${sizeClasses}`}
    >
      {placa}
    </span>
  );
}
