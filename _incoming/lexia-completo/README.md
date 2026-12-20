# LexIA Paraguay — Paquete completo

Estudio jurídico inteligente con fuentes oficiales (BACN).

## Estructura

```
lexia-core-public/lexia-app.html     → App principal (abrir en navegador)
lexia-core-public/lexia-integracion.html
lexia-core-src/                      → Módulos TS (bacn, plazo)
lexia-backend/                       → API Node
  src/server-native.mjs              → Servidor listo (sin npm install)
  src/catalog.mjs                    → Catálogo canónico de leyes
  start.sh
```

## Uso rápido (solo frontend)

Abrí en el navegador:

**lexia-core-public/lexia-app.html**

Incluye: Chat IA, Investigación BACN, Plazos, Portales oficiales.

## Uso con backend (recomendado)

```bash
cd lexia-backend
chmod +x start.sh
./start.sh
# o: PORT=8787 node src/server-native.mjs
```

La app detecta automáticamente `http://127.0.0.1:8787`.

### LLM opcional

```bash
export XAI_API_KEY=xai-tu-clave
PORT=8787 node src/server-native.mjs
```

## Disclaimer

Herramienta de apoyo. No sustituye el criterio profesional ni el texto legal vigente en BACN / Gaceta Oficial.
