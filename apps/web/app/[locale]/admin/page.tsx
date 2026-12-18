import { getLocale, getMessages } from '@/lib/i18n';
import { dashboardCounts } from '@/lib/server/adminData';
import { roomManager } from '@/lib/server/rooms';

export default async function AdminDashboard({ params }: { params: Promise<{ locale: string }> }) {
  const m = getMessages(getLocale((await params).locale));
  const d = m.admin.dash;
  const c = await dashboardCounts();
  const manager = roomManager();
  const tiles: [string, number | string][] = [
    [d.users, c.users],
    [d.online, manager ? manager.onlineCount() : '—'],
    [d.active24, c.active24],
    [d.activeGames, manager ? manager.activeGames() : '—'],
    [d.rooms, c.rooms],
    [d.finished, c.finished],
    [d.regDay, c.regDay],
    [d.regWeek, c.regWeek],
    [d.regMonth, c.regMonth],
  ];
  return (
    <>
      <h1>{m.admin.nav.dashboard}</h1>
      {!manager && <p className="form-error">{d.serverOff}</p>}
      <div className="stats admin-tiles">
        {tiles.map(([label, value]) => (
          <div key={label}>
            <strong>{value}</strong>
            <span>{label}</span>
          </div>
        ))}
      </div>
    </>
  );
}
