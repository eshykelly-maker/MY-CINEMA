module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
  if (req.method !== 'GET') return res.status(405).json({ error: 'Método não permitido.' });

  const token = process.env.TMDB_ACCESS_TOKEN;
  if (!token) return res.status(500).json({ error: 'A integração ainda não foi configurada. Adicione TMDB_ACCESS_TOKEN nas variáveis de ambiente da Vercel e publique novamente.' });

  const type = req.query.type === 'series' ? 'tv' : req.query.type === 'tv' ? 'tv' : 'movie';
  const query = String(req.query.query || '').trim().slice(0, 120);
  if (!query) return res.status(400).json({ error: 'Informe o título para pesquisar.' });

  const headers = { Authorization: `Bearer ${token}`, accept: 'application/json' };
  const base = 'https://api.themoviedb.org/3';
  const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

  try {
    async function search(language) {
      const url = new URL(`${base}/search/${type}`);
      url.searchParams.set('query', query);
      url.searchParams.set('language', language);
      url.searchParams.set('include_adult', 'false');
      const response = await fetch(url, { headers });
      if (!response.ok) throw new Error(`TMDB respondeu ${response.status} na pesquisa.`);
      return (await response.json()).results || [];
    }

    let results = await search('pt-BR');
    if (!results.length) results = await search('en-US');
    if (!results.length) return res.status(404).json({ error: `Nenhum resultado encontrado para “${query}”.` });

    const titleOf = (item) => type === 'movie' ? (item.title || item.original_title) : (item.name || item.original_name);
    const normalizedQuery = norm(query);
    const exact = results.find(item => [titleOf(item), type === 'movie' ? item.original_title : item.original_name].some(t => norm(t) === normalizedQuery));
    const chosen = exact || results[0];

    const detailUrl = new URL(`${base}/${type}/${chosen.id}`);
    detailUrl.searchParams.set('language', 'pt-BR');
    const detailResponse = await fetch(detailUrl, { headers });
    if (!detailResponse.ok) throw new Error(`TMDB respondeu ${detailResponse.status} ao consultar os detalhes.`);
    const d = await detailResponse.json();

    const title = type === 'movie' ? (d.title || chosen.title || query) : (d.name || chosen.name || query);
    const yearSource = type === 'movie' ? (d.release_date || chosen.release_date) : (d.first_air_date || chosen.first_air_date);
    const year = yearSource ? yearSource.slice(0, 4) : '';
    const genre = (d.genres || []).map(g => g.name).join(', ');
    let runtime = '';
    if (type === 'movie' && d.runtime) {
      const h = Math.floor(d.runtime / 60), m = d.runtime % 60;
      runtime = h ? `${h}h ${String(m).padStart(2, '0')}min` : `${m}min`;
    } else if (type === 'tv') {
      const seasons = d.number_of_seasons || 0;
      const episodes = d.number_of_episodes || 0;
      const avg = (d.episode_run_time || []).find(Boolean);
      runtime = `${seasons} ${seasons === 1 ? 'temporada' : 'temporadas'} · ${episodes} episódios${avg ? ` · ~${avg} min/episódio` : ''}`;
    }

    return res.status(200).json({
      id: d.id,
      title,
      year,
      genre,
      runtime,
      overview: d.overview || chosen.overview || '',
      tmdbRating: typeof d.vote_average === 'number' ? Number(d.vote_average.toFixed(1)) : '',
      poster: d.poster_path ? `https://image.tmdb.org/t/p/w500${d.poster_path}` : '',
      matchTitle: title,
      matchedExactly: !!exact,
      source: 'TMDB'
    });
  } catch (error) {
    return res.status(502).json({ error: error.message || 'Não foi possível consultar o TMDB.' });
  }
}
