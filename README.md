# croma-skill

Skill para agentes (Claude Code, Cursor) y cliente TypeScript para usar la [API de Croma](https://docs.usecroma.com) gastando pocos créditos.

| Archivo | Qué es |
|---|---|
| `SKILL.md` | reglas de ahorro y flujo de trabajo |
| `client/croma.ts` | cliente sin dependencias: caché local, fusión de llamadas, presupuesto en créditos, ledger, 402 terminal, 429 con `Retry-After` |
| `client/costs.json` | costo de cada endpoint (1 dataset / 10 live), generado del OpenAPI |
| `scripts/croma-cost.py` | consulta o regenera los costos |
| `references/` | recetas (contratación pública en Colombia) y lecciones |

## Instalar la skill

```bash
ln -s "$PWD" ~/.claude/skills/croma        # Claude Code
```

## Usar el cliente

```bash
cp client/croma.ts client/costs.json <tu-proyecto>/lib/croma/
echo ".croma-cache/" >> <tu-proyecto>/.gitignore
```

## Mantener

```bash
python3 scripts/croma-cost.py --write client/costs.json   # cuando Croma agregue endpoints
node --test client/                                       # pruebas, sin red
```

## Licencia

[MIT](LICENSE) para la skill, el cliente y los scripts. La API, el catálogo de endpoints y su documentación son de Croma y se rigen por [sus términos](https://usecroma.com/en/terms); este repo no los copia, los enlaza. `client/costs.json` solo guarda el costo de cada path, derivado del OpenAPI público.
