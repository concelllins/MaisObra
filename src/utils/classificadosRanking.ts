import { ClassificadoItem } from '../types';

export interface EmAltaAdvertiserEntry {
  rank: number;
  advertiserKey: string;
  advertiserName: string;
  bestItem: ClassificadoItem;
  positiveVotes: number;
  totalReviews: number;
  totalStars: number;
  avg: number;
}

export function getAdvertiserIdentityKey(item: ClassificadoItem): string {
  const id = item.anuncianteId?.trim();
  if (id) return `id:${id.toLowerCase()}`;
  const email = item.anuncianteEmail?.trim().toLowerCase();
  if (email) return `email:${email}`;
  const nome = item.anuncianteNome?.trim().toLowerCase();
  if (nome) return `nome:${nome}`;
  return `item:${item.id}`;
}

export function getItemStarStats(item: ClassificadoItem) {
  const list = Array.isArray(item.avaliacoes) ? item.avaliacoes : [];
  let positiveVotes = 0;
  let totalStars = 0;
  for (const av of list) {
    const s = Math.min(5, Math.max(1, Math.round(av.estrelas || 0)));
    totalStars += s;
    if (s >= 4) positiveVotes += 1;
  }
  return {
    positiveVotes,
    totalReviews: list.length,
    totalStars,
    avg: list.length > 0 ? totalStars / list.length : 0,
  };
}

/**
 * Returns the Top N (default 5) catalog advertisers (`anunciantePerfil === 'anunciante'`)
 * with the highest number of positive star ratings (4★ and 5★).
 */
export function getEmAltaTopAdvertisers(
  classificados: ClassificadoItem[],
  limit = 5
): EmAltaAdvertiserEntry[] {
  const map = new Map<
    string,
    {
      advertiserKey: string;
      advertiserName: string;
      positiveVotes: number;
      totalReviews: number;
      totalStars: number;
      bestItem: ClassificadoItem;
      bestItemPositive: number;
      bestItemAvg: number;
    }
  >();

  for (const item of classificados) {
    if (item.anunciantePerfil !== 'anunciante') continue;
    const key = getAdvertiserIdentityKey(item);
    const st = getItemStarStats(item);
    const existing = map.get(key);
    if (!existing) {
      map.set(key, {
        advertiserKey: key,
        advertiserName: item.anuncianteEmpresa || item.anuncianteNome || 'Anunciante',
        positiveVotes: st.positiveVotes,
        totalReviews: st.totalReviews,
        totalStars: st.totalStars,
        bestItem: item,
        bestItemPositive: st.positiveVotes,
        bestItemAvg: st.avg,
      });
    } else {
      existing.positiveVotes += st.positiveVotes;
      existing.totalReviews += st.totalReviews;
      existing.totalStars += st.totalStars;
      const isBetterItem =
        st.positiveVotes > existing.bestItemPositive ||
        (st.positiveVotes === existing.bestItemPositive && st.avg > existing.bestItemAvg) ||
        (st.positiveVotes === existing.bestItemPositive &&
          st.avg === existing.bestItemAvg &&
          (item.criadoEm || '').localeCompare(existing.bestItem.criadoEm || '') > 0);
      if (isBetterItem) {
        existing.bestItem = item;
        existing.bestItemPositive = st.positiveVotes;
        existing.bestItemAvg = st.avg;
      }
    }
  }

  return Array.from(map.values())
    .filter((entry) => entry.positiveVotes > 0)
    .map((entry) => ({
      ...entry,
      avg: entry.totalReviews > 0 ? entry.totalStars / entry.totalReviews : 0,
    }))
    .sort((a, b) => {
      if (b.positiveVotes !== a.positiveVotes) return b.positiveVotes - a.positiveVotes;
      if (b.avg !== a.avg) return b.avg - a.avg;
      if (b.totalStars !== a.totalStars) return b.totalStars - a.totalStars;
      return (b.bestItem.criadoEm || '').localeCompare(a.bestItem.criadoEm || '');
    })
    .slice(0, limit)
    .map((entry, idx) => ({
      rank: idx + 1,
      advertiserKey: entry.advertiserKey,
      advertiserName: entry.advertiserName,
      bestItem: entry.bestItem,
      positiveVotes: entry.positiveVotes,
      totalReviews: entry.totalReviews,
      totalStars: entry.totalStars,
      avg: entry.avg,
    }));
}
