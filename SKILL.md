---
name: croma
description: Usar la API de Croma (api.croma.run, datos oficiales de gobierno de Colombia y otros 11 países) gastando la menor cantidad de créditos posible. Usar cuando una tarea consulta SECOP, RUES, DIAN (factura por CUFE), Contraloría, Procuraduría, PEP, DANE, TerriData u otra fuente de Croma; cuando hay que integrar Croma en una app; o cuando hay que estimar o reducir el gasto de créditos. Trae un cliente TypeScript sin dependencias con caché, fusión de llamadas, presupuesto duro y ledger, y un script que da el costo real de cada endpoint desde el OpenAPI.
license: MIT (esta skill y el cliente). La API y su catálogo son de Croma, con sus propios términos.
---

# Croma con créditos contados

Croma cobra **1 crédito** por endpoint *dataset* (copia que Croma mantiene) y **10** por endpoint *live* (consulta la fuente al momento). Gratis: respuestas en caché del servidor (`X-Cache: HIT`), requests fallidos, polling de jobs. El saldo llega en cada respuesta en `X-RateLimit-Remaining`. Un `402` = sin créditos hasta `X-RateLimit-Reset`.

El catálogo completo (504 endpoints, parámetros, ejemplos) es de Croma: https://usecroma.com/.well-known/agent-skills/croma-api/SKILL.md y https://usecroma.com/openapi.json. **No adivinar paths ni parámetros**: buscarlos ahí. Esta skill es solo cómo gastar poco.

## Antes de la primera llamada

1. **Precio de cada endpoint**: `python3 scripts/croma-cost.py secop rues dian` (lee el OpenAPI; `x-served-from: dataset` = 1, si no = 10).
2. **Estimar el plan completo** en una tabla `endpoint × llamadas × costo` y mostrarla al usuario si pasa de ~200 créditos. Nunca arrancar una ingesta sin estimado.
3. **Llave**: de organización (`croma_live_...`), en `CROMA_API_KEY`. Las personales dan `401 personal_api_key_not_allowed`. Nunca en el cliente web ni en git.
4. **Explorar con MCP, construir con REST**: en Claude/Cursor conectar `https://api.croma.run/mcp` (OAuth) para descubrir qué devuelve un endpoint con 1–2 llamadas; en la app usar `client/croma.ts`. Mismos créditos; el MCP no tiene caché propia.

## Reglas de ahorro (en orden de impacto)

| # | Regla | Ejemplo |
|---|---|---|
| 1 | **Dataset antes que live.** Casi todo live tiene un gemelo dataset. | `secop/contract-record` (1) en vez de `secop/contract` (10); `secop/process-record` (1) en vez de `secop/process` (10) |
| 2 | **Un endpoint agregado antes que N búsquedas.** | `secop/profile` (1) trae contratos, mayores contratos, sanciones, rep. legal y contacto de un NIT: reemplaza 3–4 búsquedas |
| 3 | **No hacer fan-out si la lista ya trae el dato.** Leer la respuesta de una búsqueda antes de pedir el detalle de cada ítem. | Lección real: barrer `stops-search` por celdas geográficas quemó ~1.000 créditos; el detalle de ruta ya traía las paradas |
| 4 | **Filtrar en el servidor, `per_page: 100`.** Año, departamento, `unspsc_code`, `min_value`, `provider_document`. Nunca bajar páginas para filtrar local. | `400 too_many_results` = acotar, no paginar más |
| 5 | **Caché local por `sha256(path + body canónico)`** y fusión de llamadas idénticas en vuelo. Datasets 7 días, live 24 h. | `client/croma.ts` lo hace |
| 6 | **Nunca `"cache": false`** salvo que el usuario pida explícitamente el dato del minuto. Cobra como nueva. | |
| 7 | **Deduplicar antes de batch.** Cada ítem cobra; Croma deduplica dentro del batch pero no entre batches. | |
| 8 | **Presupuesto duro en créditos**, verificado antes de cada llamada (`CROMA_BUDGET`). Al tope: guardar progreso y parar, reanudable. | |
| 9 | **402 es terminal**: no reintentar en todo el proceso. 429 y 5xx sí (respetar `Retry-After`; los fallidos no cobran, todo es idempotente). | |
| 10 | **Tests con fixtures grabadas una vez.** CI nunca llama a Croma; un `--live` manual con ≤ 2 llamadas. | |
| 11 | **Live solo cuando el dato cambia o es la verificación misma** (RUES vigente, CUFE, antecedentes). El resto, dataset. | |

## Cliente (`client/croma.ts`)

Copiar `client/croma.ts` y `client/costs.json` al proyecto (Node ≥ 22, sin dependencias).

```ts
import { createCroma } from "./croma.ts";

const croma = createCroma({ budget: 500 });          // tope de este proceso
const perfil = await croma.call("/co/secop/profile/v1", { document: "900123456" });
const rues = await croma.call("/co/rues/entity-by-nit/v1", { document_number: "900123456" });
console.log(croma.cost("/co/rues/entity-by-nit/v1")); // 10, sin llamar
console.log(croma.summary());                        // { spent, remaining, calls, saved, by_endpoint }
```

Orden de resolución: caché local → llamada idéntica en vuelo → red. Cada llamada queda en `.croma-cache/ledger.jsonl` con `source` (`local`/`coalesced`/`server-cache`/`network`/`error`) y créditos. Para guardar la caché en una base (ClickHouse, Postgres, KV) pasar `store: { get, set }`.

`.croma-cache/` va en `.gitignore`: los términos de Croma no permiten redistribuir respuestas.

## Recetas por caso

`references/colombia-contratacion.md`: validación de proveedor y factura para contratación pública (SECOP, RUES, DIAN, Contraloría, Procuraduría, PEP), con costo por proveedor.

`references/lecciones.md`: qué quemó créditos en proyectos anteriores y cómo se arregló.

## Cierre de cualquier tarea con Croma

Reportar `croma.summary()`: créditos gastados, ahorrados por caché y saldo restante. Si gastó más del estimado, decir por qué.
