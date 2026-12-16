const API = (location.hostname === 'localhost' || location.hostname === '127.0.0.1')
  ? '/olympics-api/'
  : 'https://www.zozac.com.au/olympics-api/';
const FETCH_TIMEOUT=6000;
export async function submitBest({nickname,eventId,seasonId,score}) {
  const r=await fetch(`${API}scores`,{method:'POST',signal:AbortSignal.timeout(FETCH_TIMEOUT),headers:{'Content-Type':'application/json'},body:JSON.stringify({nickname,eventId,seasonId,score})});
  if(!r.ok) throw new Error(`Scoreboard unavailable (${r.status})`);
  return r.json();
}
export async function leaderboard(season) {
  const r=await fetch(`${API}leaderboard?season=${encodeURIComponent(season)}`,{signal:AbortSignal.timeout(FETCH_TIMEOUT),headers:{Accept:'application/json'}});
  if(!r.ok) throw new Error('Scoreboard unavailable');
  return r.json();
}
