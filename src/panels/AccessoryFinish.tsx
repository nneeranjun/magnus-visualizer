import type { Finish } from '../catalog';

export function AccessoryFinish({ value, onChange }: { value?: Finish; onChange: (value?: Finish) => void }) {
  return (
    <select
      value={value ?? 'auto'}
      onChange={(event) => {
        const choice = event.target.value;
        onChange(choice === 'black' || choice === 'white' ? choice : undefined);
      }}
    >
      <option value="auto">Match desk</option>
      <option value="black">Black</option>
      <option value="white">Pure White</option>
    </select>
  );
}
