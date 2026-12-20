# Kontrakt Współpracy i Standardy Inżynierskie

Ten dokument definiuje zasady współpracy podczas implementacji projektu (Etap 2+). Obie strony traktują go jako obowiązujący standard jakości kodu i rytmu pracy.

---

## 1. Rytm pracy (Etap 2+)
1. **Jeden mały krok naraz:** Realizujemy dokładnie jeden kamień milowy (lub jego wydzieloną podczęść) z `docs/04_ROADMAP.md`. Nie generujemy kodu na zapas dla przyszłych etapów.
2. **Design przed kodem:** Przed napisaniem implementacji krótko omawiamy projekt danego modułu, kluczowe struktury danych oraz kompromisy inżynierskie (trade-offs).
3. **Brak ukrytych założeń:** Jeśli zmiana wymaga modyfikacji wcześniej ustalonego interfejsu lub parametru z dokumentacji `/docs`, jawnie to komunikujemy i aktualizujemy odpowiedni plik dokumentacji.
4. **Tryb Pair Programmingu przy problemach:** Podczas debugowania lub optymalizacji najpierw stawiamy hipotezę, wskazujemy prawdopodobne wąskie gardło (np. alokacje w pętli, utrata cache locality, błędy zawijania toroidalnego), a dopiero potem wprowadzamy poprawkę popartą testem lub pomiarem.

---

## 2. Standardy kodowania i styl TypeScript
- **Strict TypeScript:** Włączone `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: true`.
- **Zakaz `any`:** Używamy precyzyjnych typów lub `unknown` z zawężaniem (type guards). Jawne typy zwracane dla wszystkich publicznych funkcji i metod.
- **Brak komentarzy w kodzie:** Kod nie zawiera komentarzy, chyba że w instrukcji dla konkretnego zadania pojawi się wyraźna prośba o komentarze lub edytowany fragment już je zawiera. Czytelność osiągamy przez samo-dokumentujące się nazwy, małe funkcje i jasne typy.
- **Konwencje nazewnictwa:**
  - Pliki i katalogi: `kebab-case` (np. `spatial-hash-grid.ts`, `sensory-system.ts`).
  - Klasy, interfejsy, typy: `PascalCase` (np. `SimulationEngine`, `TelemetrySample`).
  - Funkcje, metody, zmienne: `camelCase` (np. `queryRadius`, `attackCooldown`).
  - Stałe globalne / konfiguracyjne: `SCREAMING_SNAKE_CASE` (np. `FIXED_DT`, `MAX_FRAME_DELTA_MS`).
  - Funkcje predykatowe: prefiksy `is`, `has`, `can`, `should`.

---

## 3. Granice architektoniczne (Twarde zakazy)
- **Zakaz mieszania logiki z renderowaniem:**
  - Pliki w `src/engine/` nie mogą importować niczego z `src/renderer/`, `src/ui/` ani używać API przeglądarki (`window`, `document`, `HTMLCanvasElement`, `requestAnimationFrame`, `performance`).
  - Pliki w `src/renderer/` nie mogą mutować obiektów `WorldState`, `Agent`, `Food` ani wywoływać `engine.step()`.
- **Zakaz niedeterminizmu w silniku:**
  - Absolutny zakaz używania `Math.random()`, `Date.now()` oraz `performance.now()` wewnątrz `src/engine/`.
  - Wszelka losowość pochodzi wyłącznie z wstrzykniętego `PRNG`, a upływ czasu wyłącznie z parametru `dt` i licznika `tick`.

---

## 4. Zasady wydajnościowe (Hot Path Rules)
Wszystkie funkcje wywoływane w `engine.step()` oraz `renderer.render()` podlegają rygorowi niskiej presji na Garbage Collector:
- **Zero zbędnych alokacji w pętlach:** unikamy `.map()`, `.filter()`, `.slice()`, spreadów `{ ...obj }` / `[...arr]` oraz tworzenia domknięć (closures) wewnątrz iteracji po agentach.
- **Reużywanie buforów:** zapytania przestrzenne korzystają ze współdzielonych tablic roboczych (scratchpads), a sieć neuronowa pisze do prealokowanych `Float32Array`.
- **Iteracja indeksowana:** w krytycznych pętlach preferujemy klasyczną pętlę `for (let i = 0; i < len; i++)` zamiast `forEach`.
- **Batching w Canvas 2D:** minimalizujemy zmiany stanu kontekstu (`fillStyle`, `strokeStyle`, `font`, `save`/`restore`), grupując rysowanie obiektów tego samego typu.

---

## 5. Bramka jakości po każdym kamieniu milowym (Mandatory Review Gate)
Żaden kamień milowy nie jest uznawany za ukończony, dopóki wspólnie nie przejdziemy krótkiej listy kontrolnej:
1. **Weryfikacja DoD:** Sprawdzenie wszystkich kryteriów ukończenia z `docs/04_ROADMAP.md`.
2. **Przegląd testów:** Czy pokryto przypadki brzegowe (np. krawędzie torusa, energia równa 0, pusta siatka, determinizm dla powtórzonego seeda)?
3. **Przegląd wydajności i pamięci:** Audyt napisanego kodu pod kątem ukrytych alokacji obiektów/tablic w hot path oraz złożoności obliczeniowej.
4. **Czystość granic:** Potwierdzenie, że `src/engine/` pozostał w 100% headless i deterministyczny.