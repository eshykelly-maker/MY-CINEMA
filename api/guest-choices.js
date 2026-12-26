module.exports = async function handler(req, res) {
  const base = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY;
  if (!base || !key) {
    return res.status(500).json({ error: 'Configure SUPABASE_URL e SUPABASE_ANON_KEY nas variáveis da Vercel.' });
  }

  const endpoint = base.replace(/\/$/, '') + '/rest/v1/guest_choices';
  const headers = {
    apikey: key,
    Authorization: 'Bearer ' + key,
    'Content-Type': 'application/json'
  };

  try {
    if (req.method === 'GET') {
      const url = endpoint + '?select=id,title_id,title,media_type,visitor_name,visitor_id,action,created_at&order=created_at.desc&limit=5000';
      const response = await fetch(url, { headers });
      const data = await response.json();
      if (!response.ok) return res.status(response.status).json({ error: data.message || 'Não foi possível carregar as escolhas.' });
      return res.status(200).json(data);
    }

    if (req.method === 'POST') {
      const body = req.body || {};
      const title_id = String(body.title_id || '').slice(0, 120);
      const title = String(body.title || '').trim().slice(0, 180);
      const media_type = body.media_type === 'series' ? 'series' : 'movie';
      const visitor_name = String(body.visitor_name || '').trim().slice(0, 50);
      const visitor_id = String(body.visitor_id || '').slice(0, 100);
      const action = body.action === 'remove' ? 'remove' : 'add';
      if (!title_id || !title || !visitor_name || !visitor_id) {
        return res.status(400).json({ error: 'Preencha seu nome para registrar a escolha.' });
      }
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { ...headers, Prefer: 'return=representation' },
        body: JSON.stringify({ title_id, title, media_type, visitor_name, visitor_id, action })
      });
      const data = await response.json();
      if (!response.ok) return res.status(response.status).json({ error: data.message || 'Não foi possível salvar a escolha.' });
      return res.status(201).json(data);
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Método não permitido.' });
  } catch (error) {
    return res.status(502).json({ error: error.message || 'Falha ao conectar ao Supabase.' });
  }
};
