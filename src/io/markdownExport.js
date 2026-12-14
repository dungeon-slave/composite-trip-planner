import { formatDuration } from '../domain/enums.js';

export async function copyTripMarkdown(trip) {
  const lines = [
    `# ${trip.title}`,
    '',
    '| Вариант | Цена | Время в пути | Стыковка | Туда | Обратно |',
    '| :--- | :--- | :--- | :--- | :--- | :--- |',
  ];

  trip.routes.forEach((r) => {
    const star = r.isFavorite ? '★ ' : '';
    const conn = r.connectionType === 'protected' ? 'Единый билет' : 'Самостыковка';
    const outPath = (r.outboundSegments || []).map((s) => s.from).concat(r.outboundSegments?.slice(-1)[0]?.to || []).join(' → ');
    const inPath = (r.inboundSegments || []).map((s) => s.from).concat(r.inboundSegments?.slice(-1)[0]?.to || []).join(' → ');
    lines.push(
      `| ${star}${r.name} | $${r.price} | ${formatDuration(r.totalDurationMinutes)} | ${conn} | ${outPath} | ${inPath} |`
    );
  });

  const md = lines.join('\n');
  await navigator.clipboard.writeText(md);
  return md;
}
