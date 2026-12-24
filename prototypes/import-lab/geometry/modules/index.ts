import { audio } from './audio';
import { hub } from './hub';
import { keyboard } from './keyboard';
import { speaker } from './speaker';
import { webcam } from './webcam';
import { shared } from './shared';
const families = { audio, hub, keyboard, speaker, webcam };
export type Family = keyof typeof families;
export function validFamily(value: unknown): value is Family {
  return typeof value === 'string' && Object.hasOwn(families, value);
}
export function expand(family: Family | undefined, name: string, args: number[]) {
  if (
    (family !== undefined && !validFamily(family)) ||
    typeof name !== 'string' ||
    !Array.isArray(args) ||
    args.length > 8
  )
    throw Error('Invalid component');
  if (Object.hasOwn(shared, name)) return shared[name](...args);
  if (!family) throw Error('Component requires a family: ' + name);
  const library = families[family];
  if (!Object.hasOwn(library, name)) throw Error('Unknown component for ' + family);
  return library[name](...args);
}
