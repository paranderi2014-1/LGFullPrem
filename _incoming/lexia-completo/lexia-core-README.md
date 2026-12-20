# LexIA Paraguay — Núcleo de integración oficial

Estudio jurídico inteligente conectado a fuentes oficiales del Paraguay.

## App

Abrir en el navegador:

```
public/lexia-app.html
```

### Módulos operativos

| Módulo | Descripción |
|--------|-------------|
| **Chat IA** | Asistente fundamentado: detecta área jurídica, consulta BACN en vivo, orienta a portales oficiales, historial en localStorage |
| **Investigación** | Búsqueda directa BACN con enlaces a fichas originales |
| **Plazos** | Días corridos / hábiles, feriados PY, exclusión del día de inicio |
| **Portales** | BACN, Congreso, Poder Judicial, Gaceta Oficial, SILPY |

## Principios

- Solo fuentes oficiales (prioridad BACN)
- Sin invención de leyes, artículos ni fallos
- Enlace obligatorio a la ficha original
- Nota de vigencia cautelosa
- Disclaimer profesional en cada respuesta

## Chat IA — capacidades actuales

1. Mapa jurídico paraguayo (laboral, civil, procesal, penal, niñez, constitucional, migraciones, tránsito, función pública, aranceles, tributario, jurisprudencia)
2. Búsqueda en tiempo real en BACN (`buscar.php?j=si`)
3. Respuestas estructuradas con área, orientación normativa y lista de fuentes
4. Historial persistente (localStorage, últimos 40 mensajes)
5. Limpiar chat

## Archivos

```
lexia-core/
  public/lexia-app.html      ← aplicación completa
  public/lexia-integracion.html
  src/bacn.ts                ← cliente BACN (TypeScript)
  src/plazo.ts               ← motor de plazos
  README.md
```

## Próximo nivel (backend)

Para respuestas aún más profundas (texto de artículos, multi-fuente, RAG):

- Server function con modelo + herramientas web
- Allowlist: bacn.gov.py, pj.gov.py, congreso.gov.py, gacetaoficial.gov.py, silpy.congreso.gov.py
- Prompt estricto: solo citar lo recuperado; si no hay fuente, declararlo
- Extracción de extractos de fichas BACN cuando el HTML sea accesible

## Disclaimer

Herramienta de apoyo. No sustituye el criterio del abogado ni el texto legal vigente publicado en BACN / Gaceta Oficial.
