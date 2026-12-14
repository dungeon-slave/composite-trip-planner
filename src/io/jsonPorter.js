import { parseImportedJson } from '../domain/validators.js';

export function exportTripToJson(trip) {
  const slug = (trip.title || `${trip.originCode}_${trip.destinationCode}`)
    .toLowerCase()
    .replace(/[^a-zа-я0-9]+/gi, '_')
    .replace(/^_|_$/g, '');

  const payload = {
    schemaVersion: '2.0',
    exportedAt: new Date().toISOString(),
    trip,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug || 'trip'}_routes.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function readTripsFromJsonFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(String(e.target.result || '{}'));
        const trips = parseImportedJson(parsed);
        resolve(trips);
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = () => reject(new Error('Не удалось прочитать выбранный файл.'));
    reader.readAsText(file);
  });
}
