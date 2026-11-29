import { formatTime } from './dailyApi.js';

export function DailyLiveScoring({ live }) {
  if (!live || live.status === 'fresh') return null;
  const updatedAt = live.updatedAtMs === null ? null : new Date(live.updatedAtMs);
  return <p className="hds-live-scoring" role="status">
    <strong>Live updates delayed</strong>
    {updatedAt && <> · Updated <time dateTime={updatedAt.toISOString()}>{formatTime(updatedAt)}</time></>}
  </p>;
}
