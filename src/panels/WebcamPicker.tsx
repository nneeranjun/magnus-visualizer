import type { Setup } from '../setup';
import { webcamCable } from '../webcamCable';
import { adapter, isWebcam, webcams, type WebcamId } from '../webcams';

export function WebcamPicker({ setup, available, onChange }: {
  setup: Setup; available: boolean; onChange: (id?: WebcamId) => void;
}) {
  const spec = setup.webcam && webcams[setup.webcam];
  const lead = webcamCable(setup);
  return <div>
    <label className="monitor-field stacked-field"><span>Webcam</span>
      <select value={setup.webcam ?? ''} disabled={!available && !spec}
        onChange={({ target }) => onChange(isWebcam(target.value) ? target.value : undefined)}>
        <option value="">None</option>
        {Object.entries(webcams).map(([id, camera]) =>
          <option key={id} value={id} disabled={!available || (setup.ergoArch && camera.mass > adapter.limit)}>
            {camera.name}
          </option>)}
      </select>
    </label>
    {!available ? <small className="secondary">Add a landscape monitor to mount a webcam.</small> :
      spec && <p className="secondary">{setup.ergoArch
        ? `Clipped to the magnetic ErgoArch adapter · ${spec.mass} of ${adapter.limit} g. Fit estimated.`
        : 'Clipped to the top of the monitor.'}
        {lead?.needsExtension && ` Allow extra ${spec.usb} cable. Estimated route ${(lead.length/1000).toFixed(2)} m exceeds the 1.5 m lead.`}
      </p>}
  </div>;
}
