create table if not exists source_portals (
  id text primary key,
  name text not null,
  institution text not null,
  url text not null,
  role text not null,
  access_note text not null,
  robots_policy text not null,
  sort_order integer not null
);

create table if not exists source_checks (
  id serial primary key,
  portal_id text not null references source_portals (id),
  checked_at timestamptz not null default now(),
  http_status integer,
  reachable boolean not null,
  note text not null
);

create index if not exists source_checks_portal_idx on source_checks (portal_id, checked_at desc);

insert into source_portals (id, name, institution, url, role, access_note, robots_policy, sort_order)
values
  (
    'bacn',
    'Leyes Paraguayas',
    'Biblioteca y Archivo Central del Congreso Nacional',
    'https://www.bacn.gov.py/',
    'Legislación nacional publicada por el Congreso',
    'Se consulta el buscador público buscar.php y las fichas HTML de acceso abierto. No se eluden controles ni se descarga el sitio de forma masiva.',
    'robots.txt público: user-agent * y sitemap, sin cláusula Disallow.',
    1
  ),
  (
    'congreso',
    'Congreso Nacional',
    'Honorable Congreso de la Nación Paraguaya',
    'https://www.congreso.gov.py/',
    'Portal institucional del Poder Legislativo',
    'Solo enlace al portal. No se extrae el contenido interno.',
    'No se declara una política de rastreo en esta integración; se usa únicamente como enlace.',
    2
  ),
  (
    'silpy',
    'SILpy',
    'Sistema de Información Legislativa del Congreso',
    'https://silpy.congreso.gov.py/',
    'Proyectos y trámite legislativo',
    'Solo enlace al sistema oficial. No se automatiza el trámite.',
    'Sin extracción automatizada en esta versión.',
    3
  ),
  (
    'csj',
    'Jurisprudencia',
    'Corte Suprema de Justicia',
    'https://www.csj.gov.py/jurisprudencia/',
    'Fallos de las Salas de la CSJ desde 1995, según el propio portal',
    'La búsqueda se realiza en el sitio oficial. Esta aplicación no copia fallos ni completa citas que el portal no haya devuelto.',
    'Portal público. La consulta útil corre dentro de su interfaz. No se inventan parámetros de búsqueda.',
    4
  ),
  (
    'pj',
    'Poder Judicial',
    'Corte Suprema de Justicia — Poder Judicial',
    'https://www.pj.gov.py/',
    'Información institucional y acceso a servicios judiciales',
    'Solo enlace y comprobación de disponibilidad.',
    'robots.txt público sin reglas de exclusión.',
    5
  ),
  (
    'gaceta',
    'Gaceta Oficial',
    'Dirección de Publicaciones Oficiales — Presidencia',
    'http://www.gacetaoficial.gov.py/',
    'Boletín oficial de la República',
    'No se descarga el boletín. Si el portal no responde o el certificado falla, se informa y no se sustituye el texto.',
    'Acceso automatizado no utilizado. Comprobación de disponibilidad únicamente, con enlace manual.',
    6
  )
on conflict (id) do nothing;
